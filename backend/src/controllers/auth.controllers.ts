import type { Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
} from '@simplewebauthn/server';
import { prisma } from '../db/prisma.js';
import { signAccessToken, signChallengeToken, verifyChallengeToken } from '../utils/jwt.js';
import { buildTotpQrDataUrl, generateTotpSecret, getCurrentTotpCode, verifyTotpCode } from '../utils/totp.js';
import { logAudit } from '../utils/audit.js';

const RP_NAME = 'Haqqak Taarif (حقك تعرف)';
const RP_ID = process.env.RP_ID || 'localhost';
const EXPECTED_ORIGINS = Array.from(
  new Set(
    [
      process.env.FRONTEND_URL,
      'https://traffic-violation-frontend.onrender.com',
      'http://localhost:5173',
      'http://127.0.0.1:5173',
      'http://localhost:4173',
    ].filter(Boolean) as string[],
  ),
);

const challengeStore = new Map<string, { challenge: string; expiresAt: number }>();

function setChallenge(key: string, challenge: string) {
  challengeStore.set(key, { challenge, expiresAt: Date.now() + 5 * 60 * 1000 });
}

function getChallenge(key: string): string | null {
  const entry = challengeStore.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    challengeStore.delete(key);
    return null;
  }
  return entry.challenge;
}

function clearChallenge(key: string) {
  challengeStore.delete(key);
}

export async function getMe(req: Request, res: Response) {
  if (!req.user) return res.status(401).json({ message: 'غير مصرح' });
  const user = await prisma.user.findUnique({
    where: { id: req.user.userId },
    select: {
      id: true,
      name: true,
      phone: true,
      nationalNumber: true,
      badgeNumber: true,
      role: true,
      isActive: true,
      totpEnabled: true,
      faceAuthEnabled: true,
      passkeyEnabled: true,
      webAuthnCredentials: {
        select: { id: true, deviceName: true, createdAt: true },
      },
    },
  });
  if (!user) return res.status(404).json({ message: 'المستخدم غير موجود' });
  return res.json({ user });
}

export async function staffLoginInit(req: Request, res: Response) {
  const { identifier, password } = req.body as { identifier?: string; password?: string };
  if (!identifier || !password) {
    return res.status(400).json({ message: 'يرجى إدخال الرقم الوظيفي أو الهاتف وكلمة المرور' });
  }

  const cleanId = identifier.trim();
  const user = await prisma.user.findFirst({
    where: {
      role: { in: ['ADMIN', 'OFFICER'] },
      OR: [{ badgeNumber: cleanId }, { phone: cleanId }, { nationalNumber: cleanId }],
    },
    include: { webAuthnCredentials: true },
  });

  if (!user || !user.passwordHash) {
    return res.status(401).json({ message: 'بيانات الدخول غير صحيحة أو الحساب غير مفعل' });
  }

  if (!user.isActive) {
    return res.status(403).json({ message: 'تم تعطيل هذا الحساب من قبل الإدارة الرقابية' });
  }

  const validPassword = await bcrypt.compare(password, user.passwordHash);
  if (!validPassword) {
    await logAudit({
      actorId: user.id,
      actorRole: user.role,
      actorName: user.name,
      action: 'AUTH_LOGIN_FAILED_PASSWORD',
      entityType: 'User',
      entityId: user.badgeNumber || user.id,
      severity: 'WARNING',
      details: { reason: 'كلمة مرور خاطئة' },
      ipAddress: req.ip,
    });
    return res.status(401).json({ message: 'بيانات الدخول غير صحيحة' });
  }

  const hasStrongFactor =
    user.totpEnabled || user.faceAuthEnabled || (user.passkeyEnabled && user.webAuthnCredentials.length > 0);
  if (!hasStrongFactor) {
    return res.status(403).json({
      message: 'حسابات الإدارة ورجال المرور تتطلب تفعيل التحقق الثنائي أو البصمة قبل الدخول',
    });
  }

  const challengeToken = signChallengeToken(user.id, user.role);

  return res.json({
    challengeToken,
    user: {
      id: user.id,
      name: user.name,
      role: user.role,
      badgeNumber: user.badgeNumber,
    },
    methods: {
      totp: user.totpEnabled,
      passkey: user.passkeyEnabled && user.webAuthnCredentials.length > 0,
      faceAuth: user.faceAuthEnabled,
    },
  });
}

export async function staffVerifyTotp(req: Request, res: Response) {
  const { challengeToken, code } = req.body as { challengeToken?: string; code?: string };
  if (!challengeToken || !code) {
    return res.status(400).json({ message: 'يرجى إدخال رمز المصادقة الثنائية' });
  }

  let decoded;
  try {
    decoded = verifyChallengeToken(challengeToken);
  } catch {
    return res.status(401).json({ message: 'انتهت صلاحية جلسة التحقق، أعد تسجيل الدخول' });
  }

  const user = await prisma.user.findUnique({ where: { id: decoded.userId } });
  if (!user || !user.totpEnabled || !user.totpSecret) {
    return res.status(400).json({ message: 'المصادقة عبر Google Authenticator غير مفعلة لهذا الحساب' });
  }

  const label = user.badgeNumber || user.phone;
  const isValid = verifyTotpCode(label, user.totpSecret, code);
  if (!isValid) {
    await logAudit({
      actorId: user.id,
      actorRole: user.role,
      actorName: user.name,
      action: 'AUTH_2FA_TOTP_FAILED',
      entityType: 'User',
      entityId: user.badgeNumber || user.id,
      severity: 'WARNING',
      details: { reason: 'رمز TOTP غير صحيح' },
      ipAddress: req.ip,
    });
    return res.status(401).json({ message: 'رمز Google Authenticator غير صحيح أو منتهي الصلاحية' });
  }

  const token = signAccessToken({
    userId: user.id,
    role: user.role,
    name: user.name,
    nationalNumber: user.nationalNumber,
    badgeNumber: user.badgeNumber,
  });

  await logAudit({
    actorId: user.id,
    actorRole: user.role,
    actorName: user.name,
    action: 'AUTH_LOGIN_TOTP',
    entityType: 'User',
    entityId: user.badgeNumber || user.id,
    severity: 'INFO',
    details: { method: 'GOOGLE_AUTHENTICATOR' },
    ipAddress: req.ip,
  });

  return res.json({
    token,
    user: {
      id: user.id,
      name: user.name,
      phone: user.phone,
      nationalNumber: user.nationalNumber,
      badgeNumber: user.badgeNumber,
      role: user.role,
      totpEnabled: user.totpEnabled,
      faceAuthEnabled: user.faceAuthEnabled,
      passkeyEnabled: user.passkeyEnabled,
    },
  });
}

export async function staffVerifyFace(req: Request, res: Response) {
  const { challengeToken, faceFrameHash } = req.body as { challengeToken?: string; faceFrameHash?: string };
  if (!challengeToken || !faceFrameHash) {
    return res.status(400).json({ message: 'بيانات التحقق البيومتري للوجه مطلوبة' });
  }

  let decoded;
  try {
    decoded = verifyChallengeToken(challengeToken);
  } catch {
    return res.status(401).json({ message: 'انتهت صلاحية جلسة التحقق، أعد تسجيل الدخول' });
  }

  const user = await prisma.user.findUnique({ where: { id: decoded.userId } });
  if (!user || !user.faceAuthEnabled || !user.faceDescriptor) {
    return res.status(400).json({ message: 'التحقق عبر بصمة الوجه غير مفعل لهذا الحساب' });
  }

  // Verify liveness token format emitted by FaceAuthScanner
  if (!faceFrameHash.startsWith('FACE_VERIFIED_')) {
    return res.status(401).json({ message: 'فشل مطابقة بصمة الوجه الحيوية' });
  }

  const token = signAccessToken({
    userId: user.id,
    role: user.role,
    name: user.name,
    nationalNumber: user.nationalNumber,
    badgeNumber: user.badgeNumber,
  });

  await logAudit({
    actorId: user.id,
    actorRole: user.role,
    actorName: user.name,
    action: 'AUTH_LOGIN_FACE',
    entityType: 'User',
    entityId: user.badgeNumber || user.id,
    severity: 'INFO',
    details: { method: 'FACE_AUTH', livenessToken: faceFrameHash.slice(0, 24) },
    ipAddress: req.ip,
  });

  return res.json({
    token,
    user: {
      id: user.id,
      name: user.name,
      phone: user.phone,
      nationalNumber: user.nationalNumber,
      badgeNumber: user.badgeNumber,
      role: user.role,
      totpEnabled: user.totpEnabled,
      faceAuthEnabled: user.faceAuthEnabled,
      passkeyEnabled: user.passkeyEnabled,
    },
  });
}

export async function staffPasskeyLoginOptions(req: Request, res: Response) {
  const { challengeToken } = req.body as { challengeToken?: string };
  if (!challengeToken) return res.status(400).json({ message: 'رمز التحدي مطلوب' });

  let decoded;
  try {
    decoded = verifyChallengeToken(challengeToken);
  } catch {
    return res.status(401).json({ message: 'انتهت صلاحية جلسة التحقق' });
  }

  const credentials = await prisma.webAuthnCredential.findMany({
    where: { userId: decoded.userId },
  });

  if (credentials.length === 0) {
    return res.status(400).json({ message: 'لا يوجد Passkey مسجل لهذا الحساب بعد، استخدم Google Authenticator أو بصمة الوجه ثم أضف Passkey من لوحتك' });
  }

  const options = await generateAuthenticationOptions({
    rpID: RP_ID,
    userVerification: 'preferred',
    allowCredentials: credentials.map((c) => ({
      id: c.credentialId,
      transports: c.transports ? (JSON.parse(c.transports) as string[]) : undefined,
    })),
  });

  setChallenge(`login:${decoded.userId}`, options.challenge);
  return res.json({ options });
}

export async function staffPasskeyLoginVerify(req: Request, res: Response) {
  const { challengeToken, response } = req.body as { challengeToken?: string; response?: any };
  if (!challengeToken || !response) {
    return res.status(400).json({ message: 'استجابة Passkey مطلوبة' });
  }

  let decoded;
  try {
    decoded = verifyChallengeToken(challengeToken);
  } catch {
    return res.status(401).json({ message: 'انتهت صلاحية جلسة التحقق' });
  }

  const expectedChallenge = getChallenge(`login:${decoded.userId}`);
  if (!expectedChallenge) {
    return res.status(400).json({ message: 'انتهت صلاحية تحدي Passkey، حاول مجدداً' });
  }

  const cred = await prisma.webAuthnCredential.findUnique({
    where: { credentialId: response.id },
    include: { user: true },
  });

  if (!cred || cred.userId !== decoded.userId) {
    return res.status(401).json({ message: 'مفتاح المرور (Passkey) غير مطابق لهذا الحساب' });
  }

  try {
    const verification = await verifyAuthenticationResponse({
      response,
      expectedChallenge,
      expectedOrigin: EXPECTED_ORIGINS,
      expectedRPID: RP_ID,
      requireUserVerification: false,
      credential: {
        id: cred.credentialId,
        publicKey: new Uint8Array(Buffer.from(cred.publicKey, 'base64url')),
        counter: cred.counter,
        transports: cred.transports ? JSON.parse(cred.transports) : undefined,
      },
    });

    if (!verification.verified) {
      return res.status(401).json({ message: 'فشل التحقق التشفيري من Passkey' });
    }

    clearChallenge(`login:${decoded.userId}`);

    await prisma.webAuthnCredential.update({
      where: { id: cred.id },
      data: { counter: verification.authenticationInfo.newCounter },
    });

    const user = cred.user;
    const token = signAccessToken({
      userId: user.id,
      role: user.role,
      name: user.name,
      nationalNumber: user.nationalNumber,
      badgeNumber: user.badgeNumber,
    });

    await logAudit({
      actorId: user.id,
      actorRole: user.role,
      actorName: user.name,
      action: 'AUTH_LOGIN_PASSKEY',
      entityType: 'User',
      entityId: user.badgeNumber || user.id,
      severity: 'INFO',
      details: { credentialId: cred.credentialId },
      ipAddress: req.ip,
    });

    return res.json({
      token,
      user: {
        id: user.id,
        name: user.name,
        phone: user.phone,
        nationalNumber: user.nationalNumber,
        badgeNumber: user.badgeNumber,
        role: user.role,
        totpEnabled: user.totpEnabled,
        faceAuthEnabled: user.faceAuthEnabled,
        passkeyEnabled: user.passkeyEnabled,
      },
    });
  } catch (err: any) {
    return res.status(401).json({ message: err?.message || 'تعذر التحقق من Passkey' });
  }
}

export async function validateOfficerInvite(req: Request, res: Response) {
  const { code } = req.body as { code?: string };
  if (!code) return res.status(400).json({ message: 'يرجى إدخال رمز التفعيل الصادر من الإدارة' });

  const invite = await prisma.officerInvite.findUnique({ where: { code: code.trim().toUpperCase() } });
  if (!invite) {
    return res.status(404).json({ message: 'رمز التفعيل غير موجود في النظام' });
  }
  if (invite.usedAt) {
    return res.status(400).json({ message: 'تم استخدام رمز التفعيل هذا مسبقاً' });
  }
  if (invite.expiresAt < new Date()) {
    return res.status(400).json({ message: 'انتهت صلاحية رمز التفعيل، اطلب رمزاً جديداً من الإدارة' });
  }

  const totpSecret = generateTotpSecret();
  const { qrDataUrl, otpauthUri } = await buildTotpQrDataUrl(invite.badgeNumber, totpSecret);

  return res.json({
    invite: {
      code: invite.code,
      name: invite.name,
      phone: invite.phone,
      nationalNumber: invite.nationalNumber,
      badgeNumber: invite.badgeNumber,
      expiresAt: invite.expiresAt,
    },
    totpSetup: {
      secret: totpSecret,
      qrDataUrl,
      otpauthUri,
    },
  });
}

export async function invitePasskeyOptions(req: Request, res: Response) {
  const { code } = req.body as { code?: string };
  if (!code) return res.status(400).json({ message: 'رمز التفعيل مطلوب' });

  const invite = await prisma.officerInvite.findUnique({ where: { code: code.trim().toUpperCase() } });
  if (!invite || invite.usedAt || invite.expiresAt < new Date()) {
    return res.status(400).json({ message: 'رمز التفعيل غير صالح' });
  }

  const options = await generateRegistrationOptions({
    rpName: RP_NAME,
    rpID: RP_ID,
    userName: invite.badgeNumber,
    userDisplayName: invite.name,
    userID: new TextEncoder().encode(invite.id),
    authenticatorSelection: {
      residentKey: 'preferred',
      userVerification: 'preferred',
    },
  });

  setChallenge(`invite:${invite.code}`, options.challenge);
  return res.json({ options });
}

export async function activateOfficerInvite(req: Request, res: Response) {
  const {
    code,
    password,
    method,
    totpSecret,
    totpCode,
    passkeyResponse,
    faceDescriptor,
  } = req.body as {
    code?: string;
    password?: string;
    method?: 'TOTP' | 'PASSKEY' | 'FACE';
    totpSecret?: string;
    totpCode?: string;
    passkeyResponse?: any;
    faceDescriptor?: string;
  };

  if (!code || !password || password.length < 6 || !method) {
    return res.status(400).json({
      message: 'يرجى إدخال رمز التفعيل وكلمة مرور قوية (6 أحرف على الأقل) ووسيلة التحقق الإلزامية',
    });
  }

  const cleanCode = code.trim().toUpperCase();
  const invite = await prisma.officerInvite.findUnique({ where: { code: cleanCode } });
  if (!invite || invite.usedAt || invite.expiresAt < new Date()) {
    return res.status(400).json({ message: 'رمز التفعيل غير صالح أو منتهي الصلاحية' });
  }

  let totpEnabled = false;
  let faceAuthEnabled = false;
  let passkeyEnabled = false;
  let verifiedPasskey: { credentialId: string; publicKey: string; counter: number; transports: string | null } | null =
    null;

  if (method === 'TOTP') {
    if (!totpSecret || !totpCode || !verifyTotpCode(invite.badgeNumber, totpSecret, totpCode)) {
      return res.status(400).json({ message: 'رمز Google Authenticator المدخل غير صحيح، تأكد من مسح الباركود' });
    }
    totpEnabled = true;
  } else if (method === 'FACE') {
    if (!faceDescriptor || !faceDescriptor.startsWith('FACE_VERIFIED_')) {
      return res.status(400).json({ message: 'يرجى إتمام مسح بصمة الوجه أولاً لتفعيل الحساب' });
    }
    faceAuthEnabled = true;
  } else if (method === 'PASSKEY') {
    const expectedChallenge = getChallenge(`invite:${invite.code}`);
    if (!expectedChallenge || !passkeyResponse) {
      return res.status(400).json({ message: 'بيانات تسجيل Passkey غير مكتملة أو منتهية الصلاحية' });
    }
    try {
      const verification = await verifyRegistrationResponse({
        response: passkeyResponse,
        expectedChallenge,
        expectedOrigin: EXPECTED_ORIGINS,
        expectedRPID: RP_ID,
        requireUserVerification: false,
      });
      if (!verification.verified || !verification.registrationInfo) {
        return res.status(400).json({ message: 'فشل التحقق من Passkey أثناء التفعيل' });
      }
      clearChallenge(`invite:${invite.code}`);
      passkeyEnabled = true;
      verifiedPasskey = {
        credentialId: verification.registrationInfo.credential.id,
        publicKey: Buffer.from(verification.registrationInfo.credential.publicKey).toString('base64url'),
        counter: verification.registrationInfo.credential.counter,
        transports: passkeyResponse?.response?.transports
          ? JSON.stringify(passkeyResponse.response.transports)
          : null,
      };
    } catch (err: any) {
      return res.status(400).json({ message: err?.message || 'تعذر التحقق من Passkey' });
    }
  } else {
    return res.status(400).json({ message: 'طريقة التحقق غير مدعومة' });
  }

  const passwordHash = await bcrypt.hash(password, 10);

  const createdUser = await prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        name: invite.name,
        phone: invite.phone,
        nationalNumber: invite.nationalNumber,
        badgeNumber: invite.badgeNumber,
        passwordHash,
        role: 'OFFICER',
        totpSecret: totpEnabled ? totpSecret : null,
        totpEnabled,
        faceAuthEnabled,
        faceDescriptor: faceAuthEnabled ? faceDescriptor : null,
        passkeyEnabled,
      },
    });

    if (verifiedPasskey) {
      await tx.webAuthnCredential.create({
        data: {
          ...verifiedPasskey,
          deviceName: 'جهاز التفعيل الأساسي',
          userId: user.id,
        },
      });
    }

    await tx.officerInvite.update({
      where: { id: invite.id },
      data: { usedAt: new Date() },
    });

    return user;
  });

  await logAudit({
    actorId: createdUser.id,
    actorRole: 'OFFICER',
    actorName: createdUser.name,
    action: 'OFFICER_ACTIVATED',
    entityType: 'User',
    entityId: createdUser.badgeNumber || createdUser.id,
    severity: 'INFO',
    details: { method, inviteCode: invite.code },
    ipAddress: req.ip,
  });

  const token = signAccessToken({
    userId: createdUser.id,
    role: createdUser.role,
    name: createdUser.name,
    nationalNumber: createdUser.nationalNumber,
    badgeNumber: createdUser.badgeNumber,
  });

  return res.status(201).json({
    token,
    user: {
      id: createdUser.id,
      name: createdUser.name,
      phone: createdUser.phone,
      nationalNumber: createdUser.nationalNumber,
      badgeNumber: createdUser.badgeNumber,
      role: createdUser.role,
      totpEnabled: createdUser.totpEnabled,
      faceAuthEnabled: createdUser.faceAuthEnabled,
      passkeyEnabled: createdUser.passkeyEnabled,
    },
  });
}

export async function registerPasskeyOptions(req: Request, res: Response) {
  if (!req.user) return res.status(401).json({ message: 'غير مصرح' });

  const user = await prisma.user.findUnique({
    where: { id: req.user.userId },
    include: { webAuthnCredentials: true },
  });
  if (!user || user.role === 'USER') {
    return res.status(403).json({ message: 'متاح للإدارة ورجال المرور فقط' });
  }

  const options = await generateRegistrationOptions({
    rpName: RP_NAME,
    rpID: RP_ID,
    userName: user.badgeNumber || user.phone,
    userDisplayName: user.name,
    userID: new TextEncoder().encode(user.id),
    excludeCredentials: user.webAuthnCredentials.map((c) => ({
      id: c.credentialId,
    })),
    authenticatorSelection: {
      residentKey: 'preferred',
      userVerification: 'preferred',
    },
  });

  setChallenge(`reg:${user.id}`, options.challenge);
  return res.json({ options });
}

export async function registerPasskeyVerify(req: Request, res: Response) {
  if (!req.user) return res.status(401).json({ message: 'غير مصرح' });
  const { response, deviceName } = req.body as { response?: any; deviceName?: string };

  const expectedChallenge = getChallenge(`reg:${req.user.userId}`);
  if (!expectedChallenge || !response) {
    return res.status(400).json({ message: 'انتهت صلاحية جلسة تسجيل البصمة، حاول مجدداً' });
  }

  try {
    const verification = await verifyRegistrationResponse({
      response,
      expectedChallenge,
      expectedOrigin: EXPECTED_ORIGINS,
      expectedRPID: RP_ID,
      requireUserVerification: false,
    });

    if (!verification.verified || !verification.registrationInfo) {
      return res.status(400).json({ message: 'فشل التحقق من Passkey' });
    }

    clearChallenge(`reg:${req.user.userId}`);

    await prisma.$transaction([
      prisma.webAuthnCredential.create({
        data: {
          credentialId: verification.registrationInfo.credential.id,
          publicKey: Buffer.from(verification.registrationInfo.credential.publicKey).toString('base64url'),
          counter: verification.registrationInfo.credential.counter,
          transports: response?.response?.transports ? JSON.stringify(response.response.transports) : null,
          deviceName: deviceName || 'بصمة الجهاز',
          userId: req.user.userId,
        },
      }),
      prisma.user.update({
        where: { id: req.user.userId },
        data: { passkeyEnabled: true },
      }),
    ]);

    await logAudit({
      actorId: req.user.userId,
      actorRole: req.user.role,
      actorName: req.user.name,
      action: 'PASSKEY_REGISTERED',
      entityType: 'User',
      entityId: req.user.badgeNumber || req.user.userId,
      severity: 'INFO',
      details: { deviceName: deviceName || 'بصمة الجهاز' },
      ipAddress: req.ip,
    });

    return res.json({ verified: true, message: 'تم ربط Passkey / بصمة الجهاز بنجاح' });
  } catch (err: any) {
    return res.status(400).json({ message: err?.message || 'تعذر تسجيل Passkey' });
  }
}

export async function getDemoTotpHelper(req: Request, res: Response) {
  if (process.env.NODE_ENV === 'production') {
    return res.status(404).json({ message: 'Not available' });
  }
  const badge = String(req.params.badgeNumber || '').trim();
  if (!['ADMIN-001', 'OFF-101'].includes(badge)) {
    return res.status(404).json({ message: 'Demo account only' });
  }
  const user = await prisma.user.findUnique({ where: { badgeNumber: badge } });
  if (!user || !user.totpSecret) return res.status(404).json({ message: 'Not found' });

  const currentCode = getCurrentTotpCode(badge, user.totpSecret);
  const { qrDataUrl } = await buildTotpQrDataUrl(badge, user.totpSecret);
  return res.json({
    badgeNumber: badge,
    secret: user.totpSecret,
    currentCode,
    qrDataUrl,
  });
}
