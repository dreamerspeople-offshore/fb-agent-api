import { Request, Response } from 'express';
import { graph } from '../agents/graph.js';
import { HumanMessage } from '@langchain/core/messages';
import logger from '../config/logger.js';

export const handleAgentTask = async (req: Request, res: Response) => {
  const { prompt, pageId } = req.body;

  if (!prompt || !pageId) {
    return res.status(400).json({ error: 'Prompt and pageId are required' });
  }

  try {
    logger.info(`Starting agent workflow for prompt: "${prompt}" on page: ${pageId}`);

    const result = await graph.invoke({
      messages: [new HumanMessage(prompt)],
      pageId: pageId,
      context: { userId: (req as any).user.id },
      reasoning: [],
    }) as any;

    res.json({
      reply: result.messages[result.messages.length - 1].content,
      reasoning: result.reasoning,
      logs: result.messages.map((m: any) => ({
        role: m._getType(),
        content: m.content,
        name: m.name,
      })),
    });
  } catch (error: any) {
    logger.error(`Error in agent workflow: ${error.message}`);
    res.status(500).json({ error: 'Failed to process task', details: error.message });
  }
};
