import * as OTPAuth from 'otpauth';
import QRCode from 'qrcode';

const ISSUER = 'Haqqak Taarif (حقك تعرف)';

export function generateTotpSecret(): string {
  const secret = new OTPAuth.Secret({ size: 20 });
  return secret.base32;
}

export function createTotpInstance(accountLabel: string, secretBase32: string): OTPAuth.TOTP {
  return new OTPAuth.TOTP({
    issuer: ISSUER,
    label: accountLabel,
    algorithm: 'SHA1',
    digits: 6,
    period: 30,
    secret: OTPAuth.Secret.fromBase32(secretBase32),
  });
}

export async function buildTotpQrDataUrl(accountLabel: string, secretBase32: string): Promise<{
  otpauthUri: string;
  qrDataUrl: string;
}> {
  const totp = createTotpInstance(accountLabel, secretBase32);
  const otpauthUri = totp.toString();
  const qrDataUrl = await QRCode.toDataURL(otpauthUri, { width: 220, margin: 1 });
  return { otpauthUri, qrDataUrl };
}

export function verifyTotpCode(accountLabel: string, secretBase32: string, token: string): boolean {
  const cleanToken = token.replace(/\s+/g, '');
  if (!/^\d{6}$/.test(cleanToken)) return false;
  const totp = createTotpInstance(accountLabel, secretBase32);
  const delta = totp.validate({ token: cleanToken, window: 1 });
  return delta !== null;
}

export function getCurrentTotpCode(accountLabel: string, secretBase32: string): string {
  const totp = createTotpInstance(accountLabel, secretBase32);
  return totp.generate();
}
