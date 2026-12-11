import type { NextFunction, Request, Response } from 'express';
import { verifyAccessToken, type AuthTokenPayload } from '../utils/jwt.js';

declare global {
  namespace Express {
    interface Request {
      user?: AuthTokenPayload;
    }
  }
}

export function authMiddleware(req: Request, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ message: 'يرجى تسجيل الدخول للوصول إلى هذه الخدمة' });
  }

  const token = authHeader.slice(7).trim();
  try {
    const payload = verifyAccessToken(token);
    req.user = payload;
    return next();
  } catch {
    return res.status(401).json({ message: 'انتهت صلاحية الجلسة أو رمز التحقق غير صالح' });
  }
}
