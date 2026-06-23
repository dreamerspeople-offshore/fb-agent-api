import { Request, Response } from 'express';
import { z } from 'zod';
import prisma from '../config/db.js';
import logger from '../config/logger.js';

const agentConfigUpdateSchema = z.object({
  brandVoice: z.string().optional(),
  modelName: z.string().optional(),
  temperature: z.number().min(0).max(2).optional(),
  enabledAgents: z.array(z.string()).optional(),
  humanApproval: z.boolean().optional(),
  rulesEnabled: z.boolean().optional(),
});

const createRuleSchema = z.object({
  trigger: z.string().min(1),
  type: z.enum(['AUTO_REPLY', 'FLAG', 'ESCALATE', 'IGNORE']),
  response: z.string().optional(),
  isActive: z.boolean().default(true),
});

const updateRuleSchema = z.object({
  trigger: z.string().min(1).optional(),
  type: z.enum(['AUTO_REPLY', 'FLAG', 'ESCALATE', 'IGNORE']).optional(),
  response: z.string().optional(),
  isActive: z.boolean().optional(),
});

/**
 * Retrieve the Agent Configuration for a Facebook Page.
 */
export const getConfig = async (req: Request, res: Response) => {
  const { pageId } = req.params;
  const userId = (req as any).user.id;

  try {
    const page = await prisma.page.findFirst({
      where: { id: pageId, userId },
    });

    if (!page) {
      return res.status(404).json({ error: 'Page not found or unauthorized' });
    }

    let config = await prisma.agentConfig.findUnique({
      where: { pageId },
    });

    if (!config) {
      config = await prisma.agentConfig.create({
        data: {
          pageId,
          brandVoice: 'Helpful and professional assistant.',
        },
      });
    }

    res.json(config);
  } catch (error: any) {
    res.status(500).json({ error: 'Failed to retrieve agent configuration' });
  }
};

/**
 * Update Agent Configuration for a Facebook Page.
 */
export const updateConfig = async (req: Request, res: Response) => {
  const { pageId } = req.params;
  const userId = (req as any).user.id;

  try {
    const page = await prisma.page.findFirst({
      where: { id: pageId, userId },
    });

    if (!page) {
      return res.status(404).json({ error: 'Page not found or unauthorized' });
    }

    const updates = agentConfigUpdateSchema.parse(req.body);

    const config = await prisma.agentConfig.upsert({
      where: { pageId },
      update: updates,
      create: {
        pageId,
        brandVoice: updates.brandVoice || 'Helpful and professional assistant.',
        modelName: updates.modelName || 'gpt-4-turbo-preview',
        temperature: updates.temperature ?? 0.7,
        enabledAgents: updates.enabledAgents || ['Researcher', 'Creator', 'Critic', 'Moderator', 'Analyst', 'Scheduler'],
        humanApproval: updates.humanApproval ?? true,
        rulesEnabled: updates.rulesEnabled ?? true,
      },
    });

    logger.info(`Agent Configuration updated successfully for page ${pageId}`);

    res.json({
      message: 'Agent configuration updated successfully',
      config,
    });
  } catch (error: any) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: 'Validation failed', details: error.errors });
    }
    res.status(500).json({ error: 'Failed to update configuration' });
  }
};

/**
 * List all Custom Rules for a Facebook Page.
 */
export const listRules = async (req: Request, res: Response) => {
  const { pageId } = req.params;
  const userId = (req as any).user.id;

  try {
    const page = await prisma.page.findFirst({
      where: { id: pageId, userId },
    });

    if (!page) {
      return res.status(404).json({ error: 'Page not found or unauthorized' });
    }

    const rules = await prisma.rule.findMany({
      where: { pageId },
      orderBy: { createdAt: 'desc' },
    });

    res.json(rules);
  } catch (error: any) {
    res.status(500).json({ error: 'Failed to list rules' });
  }
};

/**
 * Create a Custom Moderation or Auto-Reply Rule.
 */
export const createRule = async (req: Request, res: Response) => {
  const { pageId } = req.params;
  const userId = (req as any).user.id;

  try {
    const page = await prisma.page.findFirst({
      where: { id: pageId, userId },
    });

    if (!page) {
      return res.status(404).json({ error: 'Page not found or unauthorized' });
    }

    const data = createRuleSchema.parse(req.body);

    if (data.type === 'AUTO_REPLY' && !data.response) {
      return res.status(400).json({ error: 'Response content is required for AUTO_REPLY type rules' });
    }

    const rule = await prisma.rule.create({
      data: {
        pageId,
        ...data,
      },
    });

    logger.info(`Custom rule created successfully for page ${pageId}`);

    res.status(201).json({
      message: 'Rule created successfully',
      rule,
    });
  } catch (error: any) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: 'Validation failed', details: error.errors });
    }
    res.status(500).json({ error: 'Failed to create rule' });
  }
};

/**
 * Update an existing custom rule.
 */
export const updateRule = async (req: Request, res: Response) => {
  const { pageId, ruleId } = req.params;
  const userId = (req as any).user.id;

  try {
    // Verify ownership
    const page = await prisma.page.findFirst({
      where: { id: pageId, userId },
    });

    if (!page) {
      return res.status(404).json({ error: 'Page not found or unauthorized' });
    }

    const updates = updateRuleSchema.parse(req.body);

    const rule = await prisma.rule.update({
      where: { id: ruleId, pageId },
      data: updates,
    });

    logger.info(`Rule ${ruleId} updated successfully`);

    res.json({
      message: 'Rule updated successfully',
      rule,
    });
  } catch (error: any) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: 'Validation failed', details: error.errors });
    }
    res.status(500).json({ error: 'Failed to update rule' });
  }
};

/**
 * Delete a custom rule.
 */
export const deleteRule = async (req: Request, res: Response) => {
  const { pageId, ruleId } = req.params;
  const userId = (req as any).user.id;

  try {
    const page = await prisma.page.findFirst({
      where: { id: pageId, userId },
    });

    if (!page) {
      return res.status(404).json({ error: 'Page not found or unauthorized' });
    }

    await prisma.rule.delete({
      where: { id: ruleId, pageId },
    });

    logger.info(`Rule ${ruleId} deleted successfully`);

    res.json({ message: 'Rule deleted successfully' });
  } catch (error: any) {
    res.status(500).json({ error: 'Failed to delete rule' });
  }
};
