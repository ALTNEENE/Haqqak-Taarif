import { Router } from 'express';
import {
  getMyAppeals,
  getMyPayments,
  getMyViolations,
  getPublicViolationTypes,
  inquireByReference,
  payViolations,
  submitAppeal,
  verifyReceiptOrTicket,
} from '../controllers/violations.controller.js';
import { authMiddleware } from '../middlewares/auth.middleware.js';

const router = Router();

// Public routes
router.get('/types', getPublicViolationTypes);
router.get('/inquire/:referenceNumber', inquireByReference);
router.get('/verify/:code', verifyReceiptOrTicket);

// Authenticated citizen routes
router.get('/my', authMiddleware, getMyViolations);
router.get('/my/payments', authMiddleware, getMyPayments);
router.get('/my/appeals', authMiddleware, getMyAppeals);
router.post('/pay', authMiddleware, payViolations);
router.post('/appeals', authMiddleware, submitAppeal);

export default router;
