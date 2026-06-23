import { Request, Response } from 'express';
import { z } from 'zod';
import prisma from '../config/db.js';
import { sendMessengerMessage, replyToComment } from '../services/facebook.js';
import logger from '../config/logger.js';

const manualReplySchema = z.object({
  message: z.string().min(1),
});

const statusUpdateSchema = z.object({
  status: z.enum(['ACTIVE', 'ESCALATED', 'RESOLVED']),
});

/**
 * List all conversations (Messenger/Comment threads) for a Page.
 */
export const listConversations = async (req: Request, res: Response) => {
  const { pageId } = req.params;
  const userId = (req as any).user.id;

  try {
    // Verify user owns the page
    const page = await prisma.page.findFirst({
      where: { id: pageId, userId },
    });

    if (!page) {
      return res.status(404).json({ error: 'Page not found or unauthorized' });
    }

    const conversations = await prisma.conversation.findMany({
      where: { pageId },
      orderBy: { lastMessageAt: 'desc' },
      include: {
        messages: {
          orderBy: { createdAt: 'desc' },
          take: 1, // Get the most recent message as a preview
        },
      },
    });

    res.json(conversations);
  } catch (error: any) {
    res.status(500).json({ error: 'Failed to retrieve conversations' });
  }
};

/**
 * Retrieve a specific conversation thread and its message transcript history.
 */
export const getConversation = async (req: Request, res: Response) => {
  const { pageId, conversationId } = req.params;
  const userId = (req as any).user.id;

  try {
    const page = await prisma.page.findFirst({
      where: { id: pageId, userId },
    });

    if (!page) {
      return res.status(404).json({ error: 'Page not found or unauthorized' });
    }

    const conversation = await prisma.conversation.findFirst({
      where: { id: conversationId, pageId },
      include: {
        messages: {
          orderBy: { createdAt: 'asc' },
        },
      },
    });

    if (!conversation) {
      return res.status(404).json({ error: 'Conversation not found' });
    }

    res.json(conversation);
  } catch (error: any) {
    res.status(500).json({ error: 'Failed to retrieve conversation details' });
  }
};

/**
 * Send a manual human-override response to a conversation.
 * Sends immediately to Facebook (Messenger DM or Post Comment reply) and resolves the escalation state.
 */
export const replyToConversation = async (req: Request, res: Response) => {
  const { pageId, conversationId } = req.params;
  const userId = (req as any).user.id;

  try {
    const page = await prisma.page.findFirst({
      where: { id: pageId, userId },
    });

    if (!page) {
      return res.status(404).json({ error: 'Page not found or unauthorized' });
    }

    const { message } = manualReplySchema.parse(req.body);

    const conversation = await prisma.conversation.findFirst({
      where: { id: conversationId, pageId },
    });

    if (!conversation) {
      return res.status(404).json({ error: 'Conversation not found' });
    }

    logger.info(`Operator sending manual reply on conversation ${conversationId}`);

    let fbMessageId = '';

    // 1. Send direct to Meta Graph APIs
    if (conversation.type === 'MESSENGER') {
      const res = await sendMessengerMessage(page.accessToken, conversation.senderId, message);
      fbMessageId = res.fbMessageId;
    } else {
      // COMMENT type
      const res = await replyToComment(page.accessToken, conversation.fbThreadId, message);
      fbMessageId = res.fbCommentId;
    }

    // 2. Add manual assistant reply to message history
    const manualMsg = await prisma.message.create({
      data: {
        conversationId,
        senderId: page.fbPageId,
        senderName: `${page.name} (Operator)`,
        content: message,
        role: 'assistant',
        fbMessageId,
      },
    });

    // 3. Mark thread as RESOLVED since human operator intervened
    await prisma.conversation.update({
      where: { id: conversationId },
      data: {
        status: 'RESOLVED',
        lastMessageAt: new Date(),
      },
    });

    // 4. Log audit trail
    await prisma.auditLog.create({
      data: {
        pageId,
        agentName: 'Operator',
        action: 'MANUAL_REPLY_SENT',
        details: `Operator replied on ${conversation.type} thread. Message: "${message}"`,
      },
    });

    res.json({
      message: 'Reply sent successfully, conversation marked as RESOLVED',
      data: manualMsg,
    });
  } catch (error: any) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: 'Validation failed', details: error.errors });
    }
    logger.error(`Manual Reply Error: ${error.message}`);
    res.status(500).json({ error: 'Failed to send reply', details: error.message });
  }
};

/**
 * Manually update conversation status (e.g. resolve or escalate).
 */
export const updateConversationStatus = async (req: Request, res: Response) => {
  const { pageId, conversationId } = req.params;
  const userId = (req as any).user.id;

  try {
    const page = await prisma.page.findFirst({
      where: { id: pageId, userId },
    });

    if (!page) {
      return res.status(404).json({ error: 'Page not found or unauthorized' });
    }

    const { status } = statusUpdateSchema.parse(req.body);

    const conversation = await prisma.conversation.update({
      where: { id: conversationId, pageId },
      data: { status },
    });

    await prisma.auditLog.create({
      data: {
        pageId,
        agentName: 'Operator',
        action: 'STATUS_UPDATED',
        details: `Operator manually set status to ${status}`,
      },
    });

    res.json({
      message: `Conversation status set to ${status} successfully`,
      conversation,
    });
  } catch (error: any) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: 'Validation failed', details: error.errors });
    }
    res.status(500).json({ error: 'Failed to update status' });
  }
};
