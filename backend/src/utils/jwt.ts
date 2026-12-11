import jwt from 'jsonwebtoken';
import type { Role } from '../generated/prisma/enums.js';

const getJwtSecret = (): string => {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error('JWT_SECRET is not configured');
  }
  return secret;
};

export interface AuthTokenPayload {
  userId: string;
  role: Role;
  name: string;
  nationalNumber: string;
  badgeNumber?: string | null;
}

export interface ChallengeTokenPayload {
  purpose: '2FA_CHALLENGE';
  userId: string;
  role: Role;
}

export function signAccessToken(payload: AuthTokenPayload): string {
  const days = Number(process.env.JWT_DAYS || 7);
  return jwt.sign(payload, getJwtSecret(), { expiresIn: `${days}d` });
}

export function verifyAccessToken(token: string): AuthTokenPayload {
  return jwt.verify(token, getJwtSecret()) as AuthTokenPayload;
}

export function signChallengeToken(userId: string, role: Role): string {
  const payload: ChallengeTokenPayload = {
    purpose: '2FA_CHALLENGE',
    userId,
    role,
  };
  return jwt.sign(payload, getJwtSecret(), { expiresIn: '5m' });
}

export function verifyChallengeToken(token: string): ChallengeTokenPayload {
  const decoded = jwt.verify(token, getJwtSecret()) as ChallengeTokenPayload;
  if (decoded.purpose !== '2FA_CHALLENGE') {
    throw new Error('Invalid challenge token purpose');
  }
  return decoded;
}
