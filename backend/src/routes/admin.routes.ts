import { Router } from 'express';
import {
  createFeeType,
  getAdminAnomalies,
  getAdminAppeals,
  getAdminDashboard,
  getAdminViolations,
  getAuditLogs,
  getFeeSchedule,
  getOfficersAndInvites,
  inviteOfficer,
  reviewAppeal,
  updateFeeType,
} from '../controllers/admin.controllers.js';
import { authMiddleware } from '../middlewares/auth.middleware.js';
import { adminMiddleware } from '../middlewares/admin.middleware.js';

const router = Router();

router.use(authMiddleware, adminMiddleware);

router.get('/dashboard', getAdminDashboard);
router.get('/anomalies', getAdminAnomalies);
router.get('/violations', getAdminViolations);
router.get('/appeals', getAdminAppeals);
router.patch('/appeals/:id/review', reviewAppeal);
router.get('/fees', getFeeSchedule);
router.post('/fees', createFeeType);
router.patch('/fees/:id', updateFeeType);
router.get('/officers', getOfficersAndInvites);
router.post('/officers/invite', inviteOfficer);
router.get('/audit-logs', getAuditLogs);

export default router;
