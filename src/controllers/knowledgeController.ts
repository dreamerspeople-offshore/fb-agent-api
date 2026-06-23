import { Request, Response } from 'express';
import { z } from 'zod';
import prisma from '../config/db.js';
import { ingestDocument, queryKnowledgeBase } from '../services/rag.js';
import logger from '../config/logger.js';

const createKbSchema = z.object({
  name: z.string().min(1),
  description: z.string().optional(),
});

const ingestDocSchema = z.object({
  name: z.string().min(1),
  description: z.string().optional().nullable(),
  content: z.string().min(10, 'Document content must be at least 10 characters long'),
});

const queryKbSchema = z.object({
  query: z.string().min(1),
  limit: z.number().int().min(1).max(10).default(3),
});

/**
 * List all knowledge base profiles configured for a Facebook Page.
 */
export const listKnowledgeBases = async (req: Request, res: Response) => {
  const { pageId } = req.params;
  const userId = (req as any).user.id;

  try {
    const page = await prisma.page.findFirst({
      where: { id: pageId, userId },
    });

    if (!page) {
      return res.status(404).json({ error: 'Page not found or unauthorized' });
    }

    const kbs = await prisma.knowledgeBase.findMany({
      where: { pageId },
      include: {
        _count: {
          select: { documents: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    res.json(kbs);
  } catch (error: any) {
    res.status(500).json({ error: 'Failed to retrieve knowledge bases' });
  }
};

/**
 * Ingest full text documents, execute recursive chunking and generate OpenAI embeddings.
 */
export const ingestDocumentEndpoint = async (req: Request, res: Response) => {
  const { pageId } = req.params;
  const userId = (req as any).user.id;

  try {
    const page = await prisma.page.findFirst({
      where: { id: pageId, userId },
    });

    if (!page) {
      return res.status(404).json({ error: 'Page not found or unauthorized' });
    }

    const { name, description, content } = ingestDocSchema.parse(req.body);

    logger.info(`Starting document ingestion via API: "${name}"`);

    // Ingest and split documents
    const kb = await ingestDocument(pageId, name, description || null, content);

    res.status(201).json({
      message: 'Document successfully split and ingested into RAG vector repository',
      knowledgeBase: kb,
    });
  } catch (error: any) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: 'Validation failed', details: error.errors });
    }
    logger.error(`Ingest Document Error: ${error.stack}`);
    res.status(500).json({ error: 'Failed to ingest document', details: error.message });
  }
};

/**
 * Query/Preview RAG search results for testing similarity coefficients.
 */
export const queryKnowledgeBaseEndpoint = async (req: Request, res: Response) => {
  const { pageId } = req.params;
  const userId = (req as any).user.id;

  try {
    const page = await prisma.page.findFirst({
      where: { id: pageId, userId },
    });

    if (!page) {
      return res.status(404).json({ error: 'Page not found or unauthorized' });
    }

    const { query, limit } = queryKbSchema.parse(req.body);

    const matches = await queryKnowledgeBase(pageId, query, limit);

    res.json({
      query,
      results: matches,
    });
  } catch (error: any) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: 'Validation failed', details: error.errors });
    }
    res.status(500).json({ error: 'RAG search query execution failed', details: error.message });
  }
};

/**
 * Delete knowledge base profile and purge all embedded text chunks.
 */
export const deleteKnowledgeBase = async (req: Request, res: Response) => {
  const { pageId, kbId } = req.params;
  const userId = (req as any).user.id;

  try {
    const page = await prisma.page.findFirst({
      where: { id: pageId, userId },
    });

    if (!page) {
      return res.status(404).json({ error: 'Page not found or unauthorized' });
    }

    await prisma.knowledgeBase.delete({
      where: { id: kbId, pageId },
    });

    logger.info(`KnowledgeBase ${kbId} deleted successfully`);

    res.json({ message: 'Knowledge base profile and associated chunks deleted successfully' });
  } catch (error: any) {
    res.status(500).json({ error: 'Failed to delete knowledge base' });
  }
};
