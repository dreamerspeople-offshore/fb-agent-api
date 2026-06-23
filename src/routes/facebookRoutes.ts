import { Router } from 'express';
import { getOAuthUrl, handleCallback, listPages, deletePage } from '../controllers/facebookController.js';
import { authenticate } from '../middleware/auth.js';

const router = Router();

router.get('/oauth/url', authenticate, getOAuthUrl);
router.post('/oauth/callback', authenticate, handleCallback);
router.get('/pages', authenticate, listPages);
router.delete('/pages/:pageId', authenticate, deletePage);

export default router;
