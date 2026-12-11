import type { NextFunction, Request, Response } from 'express';

export function officerMiddleware(req: Request, res: Response, next: NextFunction) {
  if (!req.user) {
    return res.status(401).json({ message: 'غير مصرح بالوصول' });
  }
  if (req.user.role !== 'OFFICER') {
    return res.status(403).json({ message: 'هذه الواجهة مخصصة لرجال المرور فقط' });
  }
  return next();
}
