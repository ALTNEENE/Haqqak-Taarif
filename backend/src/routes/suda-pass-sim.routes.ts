import { Router } from 'express';
import {
  cancelSudaPassSession,
  confirmSudaPassSession,
  getSudaPassSession,
  initiateSudaPass,
} from '../controllers/suda-pass-sim.controllers.js';

const router = Router();

router.post('/initiate', initiateSudaPass);
router.get('/session/:txToken', getSudaPassSession);
router.post('/confirm', confirmSudaPassSession);
router.post('/cancel', cancelSudaPassSession);

export default router;
