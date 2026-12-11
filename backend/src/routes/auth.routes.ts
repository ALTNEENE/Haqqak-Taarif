import { Router } from 'express';
import {
  activateOfficerInvite,
  getDemoTotpHelper,
  getMe,
  invitePasskeyOptions,
  registerPasskeyOptions,
  registerPasskeyVerify,
  staffLoginInit,
  staffPasskeyLoginOptions,
  staffPasskeyLoginVerify,
  staffVerifyFace,
  staffVerifyTotp,
  validateOfficerInvite,
} from '../controllers/auth.controllers.js';
import { authMiddleware } from '../middlewares/auth.middleware.js';

const router = Router();

router.get('/me', authMiddleware, getMe);
router.post('/staff/login/init', staffLoginInit);
router.post('/staff/login/verify-totp', staffVerifyTotp);
router.post('/staff/login/verify-face', staffVerifyFace);
router.post('/staff/login/passkey/options', staffPasskeyLoginOptions);
router.post('/staff/login/passkey/verify', staffPasskeyLoginVerify);

router.post('/staff/invite/validate', validateOfficerInvite);
router.post('/staff/invite/passkey/options', invitePasskeyOptions);
router.post('/staff/invite/activate', activateOfficerInvite);

router.post('/staff/passkey/register/options', authMiddleware, registerPasskeyOptions);
router.post('/staff/passkey/register/verify', authMiddleware, registerPasskeyVerify);

router.get('/staff/demo-totp/:badgeNumber', getDemoTotpHelper);

export default router;
