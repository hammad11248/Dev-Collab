import { Router } from 'express';
import {
  changePassword,
  deleteAccount,
  getMe,
  login,
  logout,
  register,
} from '../controllers/authController.js';
import { loginLimiter, protect } from '../middleware/authMiddleware.js';
import { validate } from '../middleware/validate.js';
import {
  changePasswordSchema,
  deleteAccountSchema,
  loginSchema,
  registerSchema,
} from '../validators/authValidator.js';

const router = Router();

router.post('/register', validate(registerSchema), register);
router.post('/login', loginLimiter, validate(loginSchema), login);
router.post('/logout', logout);
router.get('/me', protect, getMe);
router.patch('/change-password', protect, validate(changePasswordSchema), changePassword);
router.delete('/account', protect, validate(deleteAccountSchema), deleteAccount);

export default router;
