import { Router } from 'express';
import {
  generatePostSuggestion,
  listPosts,
  createPost,
  updatePost,
  approvePost,
  deletePost,
} from '../controllers/contentController.js';
import { authenticate } from '../middleware/auth.js';

const router = Router();

router.post('/pages/:pageId/posts/suggest', authenticate, generatePostSuggestion);
router.get('/pages/:pageId/posts', authenticate, listPosts);
router.post('/pages/:pageId/posts', authenticate, createPost);
router.put('/pages/:pageId/posts/:postId', authenticate, updatePost);
router.post('/pages/:pageId/posts/:postId/approve', authenticate, approvePost);
router.delete('/pages/:pageId/posts/:postId', authenticate, deletePost);

export default router;
