import { Worker } from 'bullmq';
import { redisConnection } from '../config/redis.js';
import prisma from '../config/db.js';
import { graph } from '../agents/graph.js';
import { HumanMessage, AIMessage } from '@langchain/core/messages';
import { postToFacebookFeed, getPageInsights } from './facebook.js';
import logger from '../config/logger.js';

export const agentWorker = new Worker(
  'agent-tasks',
  async (job) => {
    logger.info(`[Worker] Processing job ${job.id} of type ${job.name}`);

    try {
      // 1. Publish Scheduled Post
      if (job.name === 'publish-post') {
        const { postId } = job.data;
        const post = await prisma.post.findUnique({
          where: { id: postId },
          include: { page: true },
        });

        if (!post) {
          logger.error(`[Worker] Post ${postId} not found for publishing.`);
          return;
        }

        if (post.status !== 'APPROVED' && post.status !== 'SCHEDULED') {
          logger.warn(`[Worker] Post ${postId} is in status ${post.status}. Skipping publish.`);
          return;
        }

        logger.info(`[Worker] Publishing scheduled post ${postId} to page ${post.page.name}`);

        const res = await postToFacebookFeed(
          post.page.fbPageId,
          post.page.accessToken,
          post.caption,
          post.mediaUrls[0] // Treat first mediaUrl as link if present
        );

        await prisma.post.update({
          where: { id: postId },
          data: {
            fbPostId: res.fbPostId,
            status: 'PUBLISHED',
            publishedAt: new Date(),
          },
        });

        await prisma.auditLog.create({
          data: {
            pageId: post.pageId,
            agentName: 'System',
            action: 'POST_PUBLISHED',
            details: `Successfully published scheduled post ${postId}. Facebook Post ID: ${res.fbPostId}`,
          },
        });

        logger.info(`[Worker] Post ${postId} successfully published.`);
      }

      // 2. Pull Page Insights (Scheduled Nightly)
      if (job.name === 'pull-insights') {
        const { pageId } = job.data;
        const page = await prisma.page.findUnique({ where: { id: pageId } });

        if (!page) {
          logger.error(`[Worker] Page ${pageId} not found for pulling insights.`);
          return;
        }

        logger.info(`[Worker] Pulling insights for page ${page.name}`);

        const metrics = ['page_impressions', 'page_post_engagements', 'page_views_total'];
        const insights = await getPageInsights(page.fbPageId, page.accessToken, metrics, 'day');

        for (const item of insights) {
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
            agentName: 'System',
            action: 'INSIGHTS_PULLED',
            details: `Scheduled job successfully pulled daily insights for page ${page.name}.`,
          },
        });

        logger.info(`[Worker] Insights successfully pulled for page ${pageId}`);
      }

      // 3. Process Customer Interaction (LangGraph Workflow)
      if (job.name === 'process-interaction') {
        const {
          pageId,
          fbThreadId,
          senderId,
          senderName,
          messageContent,
          type,
          fbMessageId,
        } = job.data;

        logger.info(`[Worker] Processing incoming ${type} from ${senderName || senderId} on thread ${fbThreadId}`);

        // Find or create active conversation
        let conversation = await prisma.conversation.findUnique({
          where: { fbThreadId },
          include: { page: true },
        });

        if (!conversation) {
          const page = await prisma.page.findUnique({ where: { id: pageId } });
          if (!page) {
            logger.error(`[Worker] Page ${pageId} not found for processing interaction.`);
            return;
          }

          conversation = await prisma.conversation.create({
            data: {
              pageId,
              fbThreadId,
              senderId,
              senderName,
              type,
              status: 'ACTIVE',
            },
            include: { page: true },
          });
        }

        // Add incoming user message to the database
        const userMsg = await prisma.message.create({
          data: {
            conversationId: conversation.id,
            senderId,
            senderName,
            content: messageContent,
            role: 'user',
            fbMessageId,
          },
        });

        // Guardrail: Skip if conversation is escalated to human operator
        if (conversation.status === 'ESCALATED') {
          logger.info(`[Worker] Conversation ${conversation.id} is ESCALATED. Bypassing AI generation.`);
          return;
        }

        // Load recent message history for context
        const recentDbMessages = await prisma.message.findMany({
          where: { conversationId: conversation.id },
          orderBy: { createdAt: 'asc' },
          take: 15,
        });

        const graphMessages = recentDbMessages.map((m) => {
          if (m.role === 'user') {
            return new HumanMessage({ content: m.content, name: m.senderName || undefined });
          } else {
            return new AIMessage({ content: m.content });
          }
        });

        // Load page AgentConfig
        let agentConfig = await prisma.agentConfig.findUnique({
          where: { pageId: conversation.pageId },
        });

        if (!agentConfig) {
          agentConfig = await prisma.agentConfig.create({
            data: {
              pageId: conversation.pageId,
              brandVoice: 'Helpful, professional, and polite customer assistant.',
            },
          });
        }

        logger.info(`[Worker] Invoking LangGraph workflow for conversation ${conversation.id}`);

        // Execute LangGraph
        const result = (await graph.invoke({
          messages: graphMessages,
          pageId: conversation.pageId,
          conversationId: conversation.id,
          escalated: false,
          context: {
            senderId,
            senderName,
            type, // MESSENGER or COMMENT
            brandVoice: agentConfig.brandVoice,
          },
          reasoning: [],
        })) as any;

        // Save AI reply to database transcripts if generated
        const lastGraphMsg = result.messages[result.messages.length - 1];
        if (lastGraphMsg && lastGraphMsg._getType() === 'ai' && lastGraphMsg.content) {
          // Check if this AI message was already saved by tools
          const existingAiMsg = await prisma.message.findFirst({
            where: {
              conversationId: conversation.id,
              role: 'assistant',
              content: lastGraphMsg.content,
            },
          });

          if (!existingAiMsg) {
            logger.info(`[Worker] Saving final AI generated response to Message table`);
            await prisma.message.create({
              data: {
                conversationId: conversation.id,
                senderId: conversation.page.fbPageId,
                senderName: conversation.page.name,
                content: lastGraphMsg.content,
                role: 'assistant',
              },
            });
          }
        }

        logger.info(`[Worker] Successfully completed LangGraph execution for conversation ${conversation.id}`);
      }
    } catch (error: any) {
      logger.error(`[Worker] Error processing job ${job.id}: ${error.stack}`);
      throw error;
    }
  },
  { connection: redisConnection }
);

agentWorker.on('completed', (job) => {
  logger.info(`[Worker] Job ${job.id} completed successfully.`);
});

agentWorker.on('failed', (job, err) => {
  logger.error(`[Worker] Job ${job?.id} failed with error: ${err.message}`);
});
