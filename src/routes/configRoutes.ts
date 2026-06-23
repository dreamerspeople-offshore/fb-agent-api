import { Router } from 'express';
import {
  getConfig,
  updateConfig,
  listRules,
  createRule,
  updateRule,
  deleteRule,
} from '../controllers/configController.js';
import { authenticate } from '../middleware/auth.js';

const router = Router();

router.get('/pages/:pageId/config', authenticate, getConfig);
router.put('/pages/:pageId/config', authenticate, updateConfig);

router.get('/pages/:pageId/rules', authenticate, listRules);
router.post('/pages/:pageId/rules', authenticate, createRule);
router.put('/pages/:pageId/rules/:ruleId', authenticate, updateRule);
router.delete('/pages/:pageId/rules/:ruleId', authenticate, deleteRule);

export default router;
