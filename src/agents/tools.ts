import { DynamicStructuredTool } from '@langchain/core/tools';
import { z } from 'zod';
import prisma from '../config/db.js';
import { queryKnowledgeBase } from '../services/rag.js';
import {
  postToFacebookFeed,
  sendMessengerMessage,
  replyToComment,
  getPageInsights,
} from '../services/facebook.js';
import logger from '../config/logger.js';

/**
 * Tool: Query Brand Knowledge Base (RAG)
 */
export const queryKnowledgeBaseTool = new DynamicStructuredTool({
  name: 'query_knowledge_base',
  description: 'Search the brand knowledge base for product details, FAQ answers, operational hours, or policies.',
  schema: z.object({
    pageId: z.string().describe('Internal page ID'),
    query: z.string().describe('The search query for semantic knowledge lookup'),
  }),
  func: async ({ pageId, query }) => {
    try {
      const results = await queryKnowledgeBase(pageId, query, 3);
      if (results.length === 0) {
        return 'No relevant information found in the knowledge base. Answer to the best of your general ability, but be clear if you are unsure.';
      }
      return results
        .map(
          (r) =>
            `[From Knowledge Base "${r.documentName}" (Confidence: ${r.similarity.toFixed(
              2
            )})]:\n${r.content}`
        )
        .join('\n\n');
    } catch (err: any) {
      logger.error(`Error querying knowledge base tool: ${err.message}`);
      return `Failed to query knowledge base: ${err.message}`;
    }
  },
});

/**
 * Tool: Check Moderation Rules
 */
export const checkModerationRulesTool = new DynamicStructuredTool({
  name: 'check_moderation_rules',
  description: 'Check if there are any specific keyword triggers or custom auto-reply, flags, or escalation rules matching user content.',
  schema: z.object({
    pageId: z.string().describe('Internal page ID'),
    content: z.string().describe('The message content to test against custom brand rules'),
  }),
  func: async ({ pageId, content }) => {
    try {
      const rules = await prisma.rule.findMany({
        where: { pageId, isActive: true },
      });

      for (const rule of rules) {
        const regex = new RegExp(`\\b${rule.trigger}\\b`, 'i');
        if (regex.test(content)) {
          return JSON.stringify({
            matched: true,
            type: rule.type,
            response: rule.response,
            trigger: rule.trigger,
          });
        }
      }
      return JSON.stringify({ matched: false });
    } catch (err: any) {
      logger.error(`Error in checkModerationRulesTool: ${err.message}`);
      return JSON.stringify({ matched: false, error: err.message });
    }
  },
});

/**
 * Tool: Escalate Conversation
 */
export const escalateConversationTool = new DynamicStructuredTool({
  name: 'escalate_conversation',
  description: 'Mark the message thread or comment thread as ESCALATED in the CRM to request a human operator.',
  schema: z.object({
    conversationId: z.string().describe('Internal database conversation ID'),
    reason: z.string().describe('Reason details for human operator attention'),
  }),
  func: async ({ conversationId, reason }) => {
    try {
      const conversation = await prisma.conversation.update({
        where: { id: conversationId },
        data: { status: 'ESCALATED' },
      });

      await prisma.auditLog.create({
        data: {
          pageId: conversation.pageId,
          agentName: 'Moderator',
          action: 'ESCALATION',
          details: `Escalated conversation ${conversationId}. Reason: ${reason}`,
        },
      });

      return `Successfully escalated conversation. Status marked as ESCALATED. Human operator will take over.`;
    } catch (err: any) {
      logger.error(`Error in escalateConversationTool: ${err.message}`);
      return `Failed to escalate conversation: ${err.message}`;
    }
  },
});

/**
 * Tool: Reply to Page Comment
 */
export const replyToCommentTool = new DynamicStructuredTool({
  name: 'reply_to_comment',
  description: 'Reply to a comment left by a user on a Facebook Post.',
  schema: z.object({
    pageId: z.string().describe('Internal page ID'),
    commentId: z.string().describe('The Facebook comment ID to respond to'),
    message: z.string().describe('The reply response content'),
  }),
  func: async ({ pageId, commentId, message }) => {
    try {
      const page = await prisma.page.findUnique({ where: { id: pageId } });
      if (!page) return 'Page not found';

      const res = await replyToComment(page.accessToken, commentId, message);

      await prisma.auditLog.create({
        data: {
          pageId,
          agentName: 'Moderator',
          action: 'COMMENT_REPLY_SENT',
          details: `Replied to comment ${commentId}. Message: "${message}"`,
        },
      });

      return `Successfully replied to comment. Comment ID: ${res.fbCommentId}`;
    } catch (err: any) {
      logger.error(`Error in replyToCommentTool: ${err.message}`);
      return `Failed to reply to comment: ${err.message}`;
    }
  },
});

/**
 * Tool: Send Messenger Message (Direct Message)
 */
export const sendMessengerMessageTool = new DynamicStructuredTool({
  name: 'send_messenger_message',
  description: 'Send a private direct message (DM) through Facebook Messenger to a user.',
  schema: z.object({
    pageId: z.string().describe('Internal page ID'),
    recipientId: z.string().describe('The customer Page-Scoped ID (PSID) to message'),
    message: z.string().describe('The direct message text content'),
  }),
  func: async ({ pageId, recipientId, message }) => {
    try {
      const page = await prisma.page.findUnique({ where: { id: pageId } });
      if (!page) return 'Page not found';

      const res = await sendMessengerMessage(page.accessToken, recipientId, message);

      await prisma.auditLog.create({
        data: {
          pageId,
          agentName: 'Moderator',
          action: 'MESSENGER_SENT',
          details: `Sent Messenger DM to PSID ${recipientId}. Message: "${message}"`,
        },
      });

      return `Successfully sent Messenger message. Message ID: ${res.fbMessageId}`;
    } catch (err: any) {
      logger.error(`Error in sendMessengerMessageTool: ${err.message}`);
      return `Failed to send Messenger message: ${err.message}`;
    }
  },
});

/**
 * Tool: Post to Facebook Page Feed
 */
export const postToFacebookTool = new DynamicStructuredTool({
  name: 'post_to_facebook',
  description: 'Publish a caption immediately as a status feed update on the Facebook Page.',
  schema: z.object({
    pageId: z.string().describe('Internal page ID'),
    message: z.string().describe('Caption message of the post'),
    link: z.string().optional().describe('Optional link URL attached to the post'),
  }),
  func: async ({ pageId, message, link }) => {
    try {
      const page = await prisma.page.findUnique({ where: { id: pageId } });
      if (!page) return 'Page not found';

      const res = await postToFacebookFeed(page.fbPageId, page.accessToken, message, link);

      await prisma.post.create({
        data: {
          pageId,
          fbPostId: res.fbPostId,
          caption: message,
          status: 'PUBLISHED',
          publishedAt: new Date(),
        },
      });

      await prisma.auditLog.create({
        data: {
          pageId,
          agentName: 'Scheduler',
          action: 'POST_PUBLISHED',
          details: `Published post to page. Post ID: ${res.fbPostId}`,
        },
      });

      return `Successfully published post to Facebook page. Post ID: ${res.fbPostId}`;
    } catch (err: any) {
      logger.error(`Error in postToFacebookTool: ${err.message}`);
      return `Failed to post to Facebook: ${err.message}`;
    }
  },
});

/**
 * Tool: Get Page Insights
 */
export const getPageInsightsTool = new DynamicStructuredTool({
  name: 'get_page_insights',
  description: 'Pull core daily Facebook Page metrics and performance figures into the database.',
  schema: z.object({
    pageId: z.string().describe('Internal page ID'),
    metrics: z.array(z.string()).describe('Metrics to pull (e.g. ["page_impressions", "page_post_engagements"])'),
  }),
  func: async ({ pageId, metrics }) => {
    try {
      const page = await prisma.page.findUnique({ where: { id: pageId } });
      if (!page) return 'Page not found';

      const insightsData = await getPageInsights(page.fbPageId, page.accessToken, metrics, 'day');

      for (const item of insightsData) {
        await prisma.insight.create({
          data: {
            pageId,
            metric: item.name,
            period: item.period,
            value: item.values,
            date: new Date(),
          },
        });
      }

      await prisma.auditLog.create({
        data: {
          pageId,
          agentName: 'Analyst',
          action: 'METRICS_PULLED',
          details: `Pulled metrics: ${metrics.join(', ')}`,
        },
      });

      return `Successfully pulled and stored ${metrics.length} metrics for page insights.`;
    } catch (err: any) {
      logger.error(`Error in getPageInsightsTool: ${err.message}`);
      return `Failed to pull page insights: ${err.message}`;
    }
  },
});
