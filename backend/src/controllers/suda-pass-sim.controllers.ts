import crypto from 'node:crypto';
import type { Request, Response } from 'express';
import { prisma } from '../db/prisma.js';
import { signAccessToken } from '../utils/jwt.js';
import { logAudit } from '../utils/audit.js';

function maskPhone(phone: string): string {
  if (phone.length < 6) return '***';
  return `${phone.slice(0, 4)}****${phone.slice(-2)}`;
}

export async function initiateSudaPass(req: Request, res: Response) {
  const { nationalNumber } = req.body as { nationalNumber?: string };
  if (!nationalNumber || !nationalNumber.trim()) {
    return res.status(400).json({ message: 'يرجى إدخال الرقم الوطني المسجل في منصة SudaPass' });
  }

  const cleanNumber = nationalNumber.trim();
  const citizen = await prisma.sudaPassCitizen.findUnique({
    where: { nationalNumber: cleanNumber },
  });

  if (!citizen || !citizen.isActive) {
    return res.status(404).json({
      message: 'هذا الرقم الوطني غير مسجل في منصة SudaPass الوطنية للهوية الرقمية',
    });
  }

  const txToken = `SP3DS-${crypto.randomBytes(12).toString('hex').toUpperCase()}`;
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000);

  await prisma.sudaPassSession.create({
    data: {
      txToken,
      nationalNumber: cleanNumber,
      status: 'PENDING',
      expiresAt,
    },
  });

  return res.json({
    txToken,
    redirectUrl: `/sudapass/3ds-verify?tx=${txToken}`,
    expiresAt,
  });
}

export async function getSudaPassSession(req: Request, res: Response) {
  const txToken = String(req.params.txToken || '').trim();
  if (!txToken) {
    return res.status(400).json({ message: 'رمز الجلسة مفقود' });
  }

  const session = await prisma.sudaPassSession.findUnique({ where: { txToken } });
  if (!session) {
    return res.status(404).json({ message: 'طلب التحقق غير موجود في منصة SudaPass' });
  }

  if (session.status === 'PENDING' && session.expiresAt < new Date()) {
    await prisma.sudaPassSession.update({
      where: { id: session.id },
      data: { status: 'EXPIRED' },
    });
    session.status = 'EXPIRED';
  }

  const citizen = await prisma.sudaPassCitizen.findUnique({
    where: { nationalNumber: session.nationalNumber },
    include: { vehicles: { select: { plateNumber: true, model: true, color: true } } },
  });

  if (!citizen) {
    return res.status(404).json({ message: 'بيانات المواطن غير متوفرة' });
  }

  return res.json({
    session: {
      txToken: session.txToken,
      status: session.status,
      expiresAt: session.expiresAt,
      createdAt: session.createdAt,
    },
    citizen: {
      fullName: citizen.fullName,
      nationalNumber: citizen.nationalNumber,
      maskedPhone: maskPhone(citizen.phone),
      licenseNumber: citizen.licenseNumber,
      vehiclesCount: citizen.vehicles.length,
    },
  });
}

export async function confirmSudaPassSession(req: Request, res: Response) {
  const { txToken } = req.body as { txToken?: string };
  if (!txToken) {
    return res.status(400).json({ message: 'رمز معاملة SudaPass مطلوب' });
  }

  const session = await prisma.sudaPassSession.findUnique({ where: { txToken } });
  if (!session) {
    return res.status(404).json({ message: 'جلسة التحقق غير موجودة' });
  }

  if (session.status !== 'PENDING') {
    return res.status(400).json({ message: 'تمت معالجة طلب التحقق هذا مسبقاً' });
  }

  if (session.expiresAt < new Date()) {
    await prisma.sudaPassSession.update({
      where: { id: session.id },
      data: { status: 'EXPIRED' },
    });
    return res.status(400).json({ message: 'انتهت مهلة التحقق في SudaPass، يرجى المحاولة مجدداً' });
  }

  const spCitizen = await prisma.sudaPassCitizen.findUnique({
    where: { nationalNumber: session.nationalNumber },
  });
  if (!spCitizen) {
    return res.status(404).json({ message: 'سجل المواطن غير موجود في SudaPass' });
  }

  const user = await prisma.$transaction(async (tx) => {
    await tx.sudaPassSession.update({
      where: { id: session.id },
      data: { status: 'VERIFIED', verifiedAt: new Date() },
    });

    const upserted = await tx.user.upsert({
      where: { nationalNumber: spCitizen.nationalNumber },
      update: {
        name: spCitizen.fullName,
        phone: spCitizen.phone,
      },
      create: {
        name: spCitizen.fullName,
        phone: spCitizen.phone,
        nationalNumber: spCitizen.nationalNumber,
        role: 'USER',
      },
    });

    await tx.vehicle.updateMany({
      where: { sudaPassCitizenId: spCitizen.id, userId: null },
      data: { userId: upserted.id },
    });

    return upserted;
  });

  const token = signAccessToken({
    userId: user.id,
    role: user.role,
    name: user.name,
    nationalNumber: user.nationalNumber,
    badgeNumber: null,
  });

  await logAudit({
    actorId: user.id,
    actorRole: 'USER',
    actorName: user.name,
    action: 'CITIZEN_SUDAPASS_LOGIN',
    entityType: 'SudaPassSession',
    entityId: session.txToken,
    severity: 'INFO',
    details: { nationalNumber: user.nationalNumber },
    ipAddress: req.ip,
  });

  return res.json({
    token,
    user: {
      id: user.id,
      name: user.name,
      phone: user.phone,
      nationalNumber: user.nationalNumber,
      role: user.role,
    },
  });
}

export async function cancelSudaPassSession(req: Request, res: Response) {
  const { txToken } = req.body as { txToken?: string };
  if (!txToken) return res.status(400).json({ message: 'رمز الجلسة مطلوب' });

  await prisma.sudaPassSession.updateMany({
    where: { txToken, status: 'PENDING' },
    data: { status: 'CANCELLED' },
  });

  return res.json({ cancelled: true });
}
