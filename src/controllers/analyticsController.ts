import { Request, Response } from 'express';
import { z } from 'zod';
import prisma from '../config/db.js';
import { agentQueue } from '../services/queue.js';
import logger from '../config/logger.js';

const getInsightsSchema = z.object({
  metric: z.string().optional(),
  period: z.string().optional(),
});

/**
 * Retrieve Facebook Page performance insights from the database.
 */
export const getInsights = async (req: Request, res: Response) => {
  const { pageId } = req.params;
  const userId = (req as any).user.id;

  try {
    const page = await prisma.page.findFirst({
      where: { id: pageId, userId },
    });

    if (!page) {
      return res.status(404).json({ error: 'Page not found or unauthorized' });
    }

    const { metric, period } = getInsightsSchema.parse(req.query);

    const whereClause: any = { pageId };
    if (metric) whereClause.metric = metric;
    if (period) whereClause.period = period;

    const insights = await prisma.insight.findMany({
      where: whereClause,
      orderBy: { createdAt: 'desc' },
      take: 100, // Safe limit for graph UI
    });

    res.json(insights);
  } catch (error: any) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: 'Validation failed', details: error.errors });
    }
    res.status(500).json({ error: 'Failed to retrieve page insights' });
  }
};

/**
 * Manually trigger a real-time Insights Pull task via BullMQ.
 */
export const triggerRealtimeInsightsPull = async (req: Request, res: Response) => {
  const { pageId } = req.params;
  const userId = (req as any).user.id;

  try {
    const page = await prisma.page.findFirst({
      where: { id: pageId, userId },
    });

    if (!page) {
      return res.status(404).json({ error: 'Page not found or unauthorized' });
    }

    logger.info(`Operator manually triggered real-time insights pull for Page: ${pageId}`);

    // Add job to BullMQ
    const job = await agentQueue.add('pull-insights', { pageId });

    res.json({
      message: 'Insights pull job enqueued successfully in background worker queue',
      jobId: job.id,
    });
  } catch (error: any) {
    res.status(500).json({ error: 'Failed to enqueue insights job', details: error.message });
  }
};

/**
 * Retrieve chronological Audit Logs of Agent actions, tool executions, and manual operations.
 */
export const listAuditLogs = async (req: Request, res: Response) => {
  const { pageId } = req.params;
  const userId = (req as any).user.id;

  try {
    const page = await prisma.page.findFirst({
      where: { id: pageId, userId },
    });

    if (!page) {
      return res.status(404).json({ error: 'Page not found or unauthorized' });
    }

    const logs = await prisma.auditLog.findMany({
      where: { pageId },
      orderBy: { createdAt: 'desc' },
      take: 200, // Chronological log list capping
    });

    res.json(logs);
  } catch (error: any) {
    res.status(500).json({ error: 'Failed to retrieve audit logs' });
  }
};
