import { Router } from 'express';
import {
  listKnowledgeBases,
  ingestDocumentEndpoint,
  queryKnowledgeBaseEndpoint,
  deleteKnowledgeBase,
} from '../controllers/knowledgeController.js';
import { authenticate } from '../middleware/auth.js';

const router = Router();

router.get('/pages/:pageId/knowledge', authenticate, listKnowledgeBases);
router.post('/pages/:pageId/knowledge/ingest', authenticate, ingestDocumentEndpoint);
router.post('/pages/:pageId/knowledge/query', authenticate, queryKnowledgeBaseEndpoint);
router.delete('/pages/:pageId/knowledge/:kbId', authenticate, deleteKnowledgeBase);

export default router;
