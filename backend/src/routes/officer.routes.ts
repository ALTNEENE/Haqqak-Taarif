import { Router } from 'express';
import {
  createViolation,
  getOfficerViolations,
  lookupCitizen,
  lookupVehicle,
} from '../controllers/officer.controllers.js';
import { authMiddleware } from '../middlewares/auth.middleware.js';
import { officerMiddleware } from '../middlewares/officer.middleware.js';

const router = Router();

router.use(authMiddleware, officerMiddleware);

router.get('/lookup/vehicle/:plateNumber', lookupVehicle);
router.get('/lookup/citizen/:nationalNumber', lookupCitizen);
router.post('/violations', createViolation);
router.get('/violations', getOfficerViolations);

export default router;
