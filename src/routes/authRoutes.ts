import { Router } from 'express';
import { signUp, login, getApiKey, regenerateApiKey } from '../controllers/authController.js';
import { authenticate } from '../middleware/auth.js';

const router = Router();

router.post('/signup', signUp);
router.post('/login', login);
router.get('/api-key', authenticate, getApiKey);
router.post('/api-key/regenerate', authenticate, regenerateApiKey);

export default router;
