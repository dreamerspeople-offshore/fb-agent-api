import { Request, Response } from 'express';
import { z } from 'zod';
import prisma from '../config/db.js';
import { getLongLivedUserAccessToken, getUserPages } from '../services/facebook.js';
import logger from '../config/logger.js';

const callbackSchema = z.object({
  code: z.string(),
  redirectUri: z.string(),
});

/**
 * Generate Meta OAuth Authorize redirect URL.
 */
export const getOAuthUrl = async (req: Request, res: Response) => {
  const appId = process.env.META_APP_ID;
  const redirectUri = req.query.redirectUri as string;

  if (!appId) {
    return res.status(500).json({ error: 'META_APP_ID environment variable is missing' });
  }

  if (!redirectUri) {
    return res.status(400).json({ error: 'redirectUri query parameter is required' });
  }

  // Scopes requested for autonomous Page AI management
  const scopes = [
    'pages_show_list',
    'pages_read_engagement',
    'pages_manage_posts',
    'pages_manage_metadata',
    'pages_messaging',
    'pages_read_user_content',
    'publish_to_groups',
  ].join(',');

  const oauthUrl = `https://www.facebook.com/v19.0/dialog/oauth?client_id=${appId}&redirect_uri=${encodeURIComponent(
    redirectUri
  )}&scope=${scopes}`;

  res.json({ oauthUrl });
};

/**
 * Handle Facebook OAuth callback to sync Pages.
 */
export const handleCallback = async (req: Request, res: Response) => {
  try {
    const { code, redirectUri } = callbackSchema.parse(req.body);
    const userId = (req as any).user.id;

    // 1. Upgrade code to Long-lived User Access Token
    const userAccessToken = await getLongLivedUserAccessToken(code, redirectUri);

    // 2. Fetch pages user has control over
    const pages = await getUserPages(userAccessToken);

    const syncedPages = [];

    // 3. Sync each page to our database under the logged in User
    for (const p of pages) {
      const page = await prisma.page.upsert({
        where: { fbPageId: p.fbPageId },
        update: {
          name: p.name,
          accessToken: p.accessToken,
          category: p.category,
        },
        create: {
          fbPageId: p.fbPageId,
          name: p.name,
          accessToken: p.accessToken,
          category: p.category,
          userId,
        },
      });

      // Automatically create a default AgentConfig if none exists
      await prisma.agentConfig.upsert({
        where: { pageId: page.id },
        update: {},
        create: {
          pageId: page.id,
          brandVoice: `Helpful and professional customer representative for ${page.name}.`,
          enabledAgents: ['Researcher', 'Creator', 'Critic', 'Moderator', 'Analyst', 'Scheduler'],
          humanApproval: true,
        },
      });

      syncedPages.push({ id: page.id, name: page.name, fbPageId: page.fbPageId });
    }

    logger.info(`Synced ${syncedPages.length} Facebook Pages for user ${userId}`);

    res.json({
      message: 'Facebook Pages synced successfully',
      pages: syncedPages,
    });
  } catch (error: any) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: 'Validation failed', details: error.errors });
    }
    logger.error(`OAuth Callback Error: ${error.message}`);
    res.status(500).json({ error: 'OAuth exchange and Page sync failed', details: error.message });
  }
};

/**
 * List all synced Facebook Pages for the active administrator.
 */
export const listPages = async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user.id;
    const pages = await prisma.page.findMany({
      where: { userId },
      select: {
        id: true,
        fbPageId: true,
        name: true,
        category: true,
        createdAt: true,
        agentConfig: {
          select: {
            brandVoice: true,
            humanApproval: true,
            modelName: true,
          },
        },
      },
    });

    res.json(pages);
  } catch (error: any) {
    res.status(500).json({ error: 'Failed to retrieve Facebook Pages' });
  }
};

/**
 * Disconnect/delete a page from the active User.
 */
export const deletePage = async (req: Request, res: Response) => {
  const { pageId } = req.params;

  try {
    const userId = (req as any).user.id;

    // Verify ownership
    const page = await prisma.page.findFirst({
      where: { id: pageId, userId },
    });

    if (!page) {
      return res.status(404).json({ error: 'Page not found or unauthorized' });
    }

    await prisma.page.delete({
      where: { id: pageId },
    });

    logger.info(`Page ${pageId} disconnected successfully`);

    res.json({ message: 'Facebook Page disconnected successfully' });
  } catch (error: any) {
    res.status(500).json({ error: 'Failed to disconnect page' });
  }
};
