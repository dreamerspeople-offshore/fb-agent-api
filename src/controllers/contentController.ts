import { Request, Response } from 'express';
import { z } from 'zod';
import prisma from '../config/db.js';
import { graph } from '../agents/graph.js';
import { HumanMessage } from '@langchain/core/messages';
import { schedulePost } from '../services/queue.js';
import { postToFacebookFeed } from '../services/facebook.js';
import logger from '../config/logger.js';

const generateSuggestSchema = z.object({
  topic: z.string().optional(),
});

const createPostSchema = z.object({
  caption: z.string().min(1),
  mediaUrls: z.array(z.string()).default([]),
  status: z.enum(['PENDING', 'APPROVED', 'SCHEDULED']),
  scheduledAt: z.string().datetime().optional().nullable(),
});

const updatePostSchema = z.object({
  caption: z.string().min(1).optional(),
  mediaUrls: z.array(z.string()).optional(),
  status: z.enum(['PENDING', 'APPROVED', 'SCHEDULED', 'PUBLISHED', 'FAILED']).optional(),
  scheduledAt: z.string().datetime().optional().nullable(),
});

/**
 * Leverage LangGraph agents (Researcher + Creator) to generate brand-voice post suggestions.
 */
export const generatePostSuggestion = async (req: Request, res: Response) => {
  const { pageId } = req.params;
  const userId = (req as any).user.id;

  try {
    const page = await prisma.page.findFirst({
      where: { id: pageId, userId },
      include: { agentConfig: true },
    });

    if (!page) {
      return res.status(404).json({ error: 'Page not found or unauthorized' });
    }

    const { topic } = generateSuggestSchema.parse(req.body);
    const brandVoice = page.agentConfig?.brandVoice || 'Helpful and professional.';

    logger.info(`Running content generation agents for Page ${pageId}`);

    const prompt = topic
      ? `Conduct research and generate a single highly-engaging Facebook post caption about: ${topic}. Format it with spacing and emojis.`
      : `Research recent industry news or highly relevant trends and generate a stellar Facebook post caption. Format it with spacing and emojis.`;

    // Invoke LangGraph (routes Supervisor -> Researcher -> Creator -> Critic -> supervisor -> FINISH)
    const result = (await graph.invoke({
      messages: [new HumanMessage(prompt)],
      pageId,
      conversationId: '',
      escalated: false,
      context: {
        brandVoice,
      },
      reasoning: [],
    })) as any;

    const lastMsg = result.messages[result.messages.length - 1];
    const reasoning = result.reasoning;

    res.json({
      caption: lastMsg?.content || 'Failed to generate suggestion.',
      reasoning,
    });
  } catch (error: any) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: 'Validation failed', details: error.errors });
    }
    logger.error(`Content Gen Agent Error: ${error.stack}`);
    res.status(500).json({ error: 'Failed to generate post suggestion', details: error.message });
  }
};

/**
 * List all posts (drafts, scheduled, published) for a Facebook Page.
 */
export const listPosts = async (req: Request, res: Response) => {
  const { pageId } = req.params;
  const userId = (req as any).user.id;

  try {
    const page = await prisma.page.findFirst({
      where: { id: pageId, userId },
    });

    if (!page) {
      return res.status(404).json({ error: 'Page not found or unauthorized' });
    }

    const posts = await prisma.post.findMany({
      where: { pageId },
      orderBy: { createdAt: 'desc' },
    });

    res.json(posts);
  } catch (error: any) {
    res.status(500).json({ error: 'Failed to retrieve posts' });
  }
};

/**
 * Create a new Post (draft, approved, or scheduled).
 */
export const createPost = async (req: Request, res: Response) => {
  const { pageId } = req.params;
  const userId = (req as any).user.id;

  try {
    const page = await prisma.page.findFirst({
      where: { id: pageId, userId },
    });

    if (!page) {
      return res.status(404).json({ error: 'Page not found or unauthorized' });
    }

    const data = createPostSchema.parse(req.body);

    const post = await prisma.post.create({
      data: {
        pageId,
        caption: data.caption,
        mediaUrls: data.mediaUrls,
        status: data.status,
        scheduledAt: data.scheduledAt ? new Date(data.scheduledAt) : null,
      },
    });

    // If post is scheduled and approved, add to BullMQ queue
    if (data.status === 'SCHEDULED' && data.scheduledAt) {
      logger.info(`Queueing scheduled post ${post.id} for ${data.scheduledAt}`);
      await schedulePost(post.id, new Date(data.scheduledAt));
    }

    res.status(201).json({
      message: 'Post created successfully',
      post,
    });
  } catch (error: any) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: 'Validation failed', details: error.errors });
    }
    res.status(500).json({ error: 'Failed to create post' });
  }
};

/**
 * Edit/update a Post. Re-schedules BullMQ job if status or scheduleDate shifts.
 */
export const updatePost = async (req: Request, res: Response) => {
  const { pageId, postId } = req.params;
  const userId = (req as any).user.id;

  try {
    const page = await prisma.page.findFirst({
      where: { id: pageId, userId },
    });

    if (!page) {
      return res.status(404).json({ error: 'Page not found or unauthorized' });
    }

    const data = updatePostSchema.parse(req.body);

    const updates: any = {};
    if (data.caption !== undefined) updates.caption = data.caption;
    if (data.mediaUrls !== undefined) updates.mediaUrls = data.mediaUrls;
    if (data.status !== undefined) updates.status = data.status;
    if (data.scheduledAt !== undefined) {
      updates.scheduledAt = data.scheduledAt ? new Date(data.scheduledAt) : null;
    }

    const post = await prisma.post.update({
      where: { id: postId, pageId },
      data: updates,
    });

    // Re-schedule in queue if updated to SCHEDULED
    if (post.status === 'SCHEDULED' && post.scheduledAt) {
      logger.info(`Re-queueing scheduled post ${post.id} for ${post.scheduledAt}`);
      await schedulePost(post.id, post.scheduledAt);
    }

    res.json({
      message: 'Post updated successfully',
      post,
    });
  } catch (error: any) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: 'Validation failed', details: error.errors });
    }
    res.status(500).json({ error: 'Failed to update post' });
  }
};

/**
 * Force manual immediate publication or schedule approval.
 */
export const approvePost = async (req: Request, res: Response) => {
  const { pageId, postId } = req.params;
  const userId = (req as any).user.id;

  try {
    const page = await prisma.page.findFirst({
      where: { id: pageId, userId },
    });

    if (!page) {
      return res.status(404).json({ error: 'Page not found or unauthorized' });
    }

    const post = await prisma.post.findFirst({
      where: { id: postId, pageId },
    });

    if (!post) {
      return res.status(404).json({ error: 'Post not found' });
    }

    // 1. If post has scheduledAt, schedule it in the background
    if (post.scheduledAt) {
      const updated = await prisma.post.update({
        where: { id: postId },
        data: { status: 'SCHEDULED' },
      });
      await schedulePost(postId, post.scheduledAt);
      logger.info(`Post ${postId} approved and scheduled.`);
      return res.json({ message: 'Post approved and scheduled in background.', post: updated });
    }

    // 2. If no scheduledAt, post immediately using Meta API
    logger.info(`Publishing post immediately on page ${page.name}`);
    const resFeed = await postToFacebookFeed(page.fbPageId, page.accessToken, post.caption, post.mediaUrls[0]);

    const updated = await prisma.post.update({
      where: { id: postId },
      data: {
        fbPostId: resFeed.fbPostId,
        status: 'PUBLISHED',
        publishedAt: new Date(),
      },
    });

    await prisma.auditLog.create({
      data: {
        pageId,
        agentName: 'Operator',
        action: 'POST_PUBLISHED',
        details: `Operator manually approved and published post ${postId} immediately.`,
      },
    });

    res.json({
      message: 'Post approved and published immediately to Facebook',
      post: updated,
    });
  } catch (error: any) {
    logger.error(`Approve Post Error: ${error.message}`);
    res.status(500).json({ error: 'Failed to approve and publish post', details: error.message });
  }
};

/**
 * Delete a post.
 */
export const deletePost = async (req: Request, res: Response) => {
  const { pageId, postId } = req.params;
  const userId = (req as any).user.id;

  try {
    const page = await prisma.page.findFirst({
      where: { id: pageId, userId },
    });

    if (!page) {
      return res.status(404).json({ error: 'Page not found or unauthorized' });
    }

    await prisma.post.delete({
      where: { id: postId, pageId },
    });

    logger.info(`Post ${postId} deleted successfully`);

    res.json({ message: 'Post deleted successfully' });
  } catch (error: any) {
    res.status(500).json({ error: 'Failed to delete post' });
  }
};
