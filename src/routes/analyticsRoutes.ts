import { Router } from 'express';
import { getInsights, triggerRealtimeInsightsPull, listAuditLogs } from '../controllers/analyticsController.js';
import { authenticate } from '../middleware/auth.js';

const router = Router();

router.get('/pages/:pageId/insights', authenticate, getInsights);
router.post('/pages/:pageId/insights/sync', authenticate, triggerRealtimeInsightsPull);
router.get('/pages/:pageId/audit-logs', authenticate, listAuditLogs);

export default router;
