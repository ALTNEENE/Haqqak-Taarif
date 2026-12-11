import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import cors from 'cors';
import authRoutes from './routes/auth.routes.js';
import sudaPassRoutes from './routes/suda-pass-sim.routes.js';
import violationsRoutes from './routes/violations.routes.js';
import officerRoutes from './routes/officer.routes.js';
import adminRoutes from './routes/admin.routes.js';

const PORT = Number(process.env.PORT) || 5000;
const app = express();

const allowedOrigins = Array.from(
  new Set(
    [
      process.env.FRONTEND_URL,
      'https://traffic-violation-frontend.onrender.com',
      'http://localhost:5173',
      'http://127.0.0.1:5173',
    ].filter(Boolean) as string[],
  ),
);

app.use(
  cors({
    origin: allowedOrigins,
    credentials: true,
  }),
);
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true }));

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'Haqqak Taarif API' });
});

app.use('/api/auth', authRoutes);
app.use('/api/sudapass', sudaPassRoutes);
app.use('/api/violations', violationsRoutes);
app.use('/api/officer', officerRoutes);
app.use('/api/admin', adminRoutes);

app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  console.error('Unhandled error:', err);
  const message = err instanceof Error ? err.message : 'حدث خطأ غير متوقع في الخادم';
  res.status(500).json({ message });
});

app.listen(PORT, () => {
  console.log(`🚀 Haqqak Taarif API server running on http://localhost:${PORT}`);
});
