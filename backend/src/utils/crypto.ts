import crypto from 'node:crypto';

export function generateReference(prefix: string): string {
  const year = new Date().getFullYear();
  const rand = crypto.randomInt(100000, 999999);
  return `${prefix}-${year}-${rand}`;
}

export function generateInviteCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let part = '';
  for (let i = 0; i < 6; i++) {
    part += chars[crypto.randomInt(0, chars.length)];
  }
  return `OFF-${part}-SD`;
}

export function signReceiptPayload(payload: Record<string, unknown>): string {
  const secret = process.env.JWT_SECRET || 'haqqak_taarif_fallback_secret';
  return crypto
    .createHmac('sha256', secret)
    .update(JSON.stringify(payload))
    .digest('hex')
    .slice(0, 24)
    .toUpperCase();
}
