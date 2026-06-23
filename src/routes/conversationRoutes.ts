import { Router } from 'express';
import {
  listConversations,
  getConversation,
  replyToConversation,
  updateConversationStatus,
} from '../controllers/conversationController.js';
import { authenticate } from '../middleware/auth.js';

const router = Router();

router.get('/pages/:pageId/conversations', authenticate, listConversations);
router.get('/pages/:pageId/conversations/:conversationId', authenticate, getConversation);
router.post('/pages/:pageId/conversations/:conversationId/reply', authenticate, replyToConversation);
router.put('/pages/:pageId/conversations/:conversationId/status', authenticate, updateConversationStatus);

export default router;
