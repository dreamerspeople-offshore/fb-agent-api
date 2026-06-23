import { Router } from 'express';
import { handleAgentTask } from '../controllers/agentController.js';
import { authenticate } from '../middleware/auth.js';

const router = Router();

router.post('/task', authenticate, handleAgentTask);

export default router;
