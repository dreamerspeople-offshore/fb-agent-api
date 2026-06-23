import { OpenAIEmbeddings } from '@langchain/openai';
import prisma from '../config/db.js';
import logger from '../config/logger.js';

const embeddings = new OpenAIEmbeddings({
  openAIApiKey: process.env.OPENAI_API_KEY,
});

/**
 * Generates an embedding vector for a given text.
 */
export async function generateEmbedding(text: string): Promise<number[]> {
  try {
    const res = await embeddings.embedQuery(text);
    return res;
  } catch (error: any) {
    logger.error(`Error generating embedding: ${error.message}`);
    // Return a mock embedding if API key is not configured for testing
    if (process.env.OPENAI_API_KEY === 'your_openai_api_key' || !process.env.OPENAI_API_KEY) {
      logger.warn('Mock embedding returned. Please set OPENAI_API_KEY for real semantic search.');
      return new Array(1536).fill(0).map(() => Math.random());
    }
    throw error;
  }
}

/**
 * Splits text into overlapping chunks.
 */
export function splitTextIntoChunks(text: string, chunkSize = 800, chunkOverlap = 100): string[] {
  if (!text) return [];
  const chunks: string[] = [];
  let i = 0;
  while (i < text.length) {
    const chunk = text.substring(i, i + chunkSize).trim();
    if (chunk) {
      chunks.push(chunk);
    }
    i += chunkSize - chunkOverlap;
  }
  return chunks;
}

/**
 * Calculates the cosine similarity between two vectors.
 */
export function cosineSimilarity(vecA: number[], vecB: number[]): number {
  if (vecA.length !== vecB.length) return 0;
  let dotProduct = 0.0;
  let normA = 0.0;
  let normB = 0.0;
  for (let i = 0; i < vecA.length; i++) {
    dotProduct += vecA[i] * vecB[i];
    normA += vecA[i] * vecA[i];
    normB += vecB[i] * vecB[i];
  }
  if (normA === 0 || normB === 0) return 0.0;
  return dotProduct / (Math.sqrt(normA) * Math.sqrt(normB));
}

/**
 * Ingests a new document into the page's knowledge base.
 */
export async function ingestDocument(
  pageId: string,
  name: string,
  description: string | null,
  fullText: string
): Promise<any> {
  logger.info(`Ingesting document "${name}" for page ${pageId}`);

  // Create KnowledgeBase record
  const knowledgeBase = await prisma.knowledgeBase.create({
    data: {
      pageId,
      name,
      description,
    },
  });

  const chunks = splitTextIntoChunks(fullText);
  logger.info(`Split document into ${chunks.length} chunks`);

  for (let i = 0; i < chunks.length; i++) {
    const chunkText = chunks[i];
    const embedding = await generateEmbedding(chunkText);

    await prisma.document.create({
      data: {
        knowledgeBaseId: knowledgeBase.id,
        content: chunkText,
        embedding,
        metadata: {
          chunkIndex: i,
          documentName: name,
        },
      },
    });
  }

  logger.info(`Successfully ingested document "${name}"`);
  return knowledgeBase;
}

/**
 * Performs a vector search across the knowledge base of a page.
 */
export async function queryKnowledgeBase(
  pageId: string,
  queryText: string,
  limit = 3
): Promise<Array<{ content: string; similarity: number; documentName: string }>> {
  logger.info(`Querying knowledge base for page ${pageId}: "${queryText}"`);

  // Generate embedding for query
  const queryVector = await generateEmbedding(queryText);

  // Retrieve all KnowledgeBases for this page and their documents
  const knowledgeBases = await prisma.knowledgeBase.findMany({
    where: { pageId },
    include: {
      documents: true,
    },
  });

  const results: Array<{ content: string; similarity: number; documentName: string }> = [];

  for (const kb of knowledgeBases) {
    for (const doc of kb.documents) {
      if (!doc.embedding || doc.embedding.length === 0) continue;

      const similarity = cosineSimilarity(queryVector, doc.embedding);
      results.push({
        content: doc.content,
        similarity,
        documentName: kb.name,
      });
    }
  }

  // Sort by similarity descending
  results.sort((a, b) => b.similarity - a.similarity);

  // Return top results
  return results.slice(0, limit);
}
