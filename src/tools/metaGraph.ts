import { DynamicStructuredTool } from '@langchain/core/tools';
import { z } from 'zod';
import axios from 'axios';
import prisma from '../config/db.js';

const META_BASE_URL = 'https://graph.facebook.com/v19.0';

export const postToFacebook = new DynamicStructuredTool({
  name: 'post_to_facebook',
  description: 'Post content to a Facebook page.',
  schema: z.object({
    pageId: z.string().describe('Internal page ID'),
    message: z.string().describe('Caption for the post'),
    link: z.string().optional().describe('Optional link to share'),
    published: z.boolean().default(true).describe('Whether to publish immediately or save as draft'),
  }),
  func: async ({ pageId, message, link, published }) => {
    const page = await prisma.page.findUnique({ where: { id: pageId } });
    if (!page) return 'Page not found';

    try {
      const response = await axios.post(`${META_BASE_URL}/${page.fbPageId}/feed`, {
        message,
        link,
        published,
        access_token: page.accessToken,
      });

      await prisma.post.create({
        data: {
          pageId,
          fbPostId: response.data.id,
          caption: message,
          status: published ? 'PUBLISHED' : 'APPROVED',
          publishedAt: published ? new Date() : null,
        },
      });

      return `Successfully posted. ID: ${response.data.id}`;
    } catch (error: any) {
      return `Error posting to Facebook: ${error.response?.data?.error?.message || error.message}`;
    }
  },
});

export const getPageInsights = new DynamicStructuredTool({
  name: 'get_page_insights',
  description: 'Fetch performance metrics for a Facebook page.',
  schema: z.object({
    pageId: z.string().describe('Internal page ID'),
    metrics: z.array(z.string()).describe('List of metrics to fetch (e.g., page_impressions, page_post_engagements)'),
    period: z.enum(['day', 'week', 'days_28', 'month']).default('day'),
  }),
  func: async ({ pageId, metrics, period }) => {
    const page = await prisma.page.findUnique({ where: { id: pageId } });
    if (!page) return 'Page not found';

    try {
      const response = await axios.get(`${META_BASE_URL}/${page.fbPageId}/insights`, {
        params: {
          metric: metrics.join(','),
          period,
          access_token: page.accessToken,
        },
      });

      return JSON.stringify(response.data.data);
    } catch (error: any) {
      return `Error fetching insights: ${error.response?.data?.error?.message || error.message}`;
    }
  },
});

export const replyToComment = new DynamicStructuredTool({
  name: 'reply_to_comment',
  description: 'Reply to a comment on a Facebook post.',
  schema: z.object({
    pageId: z.string().describe('Internal page ID'),
    commentId: z.string().describe('The ID of the comment to reply to'),
    message: z.string().describe('The reply content'),
  }),
  func: async ({ pageId, commentId, message }) => {
    const page = await prisma.page.findUnique({ where: { id: pageId } });
    if (!page) return 'Page not found';

    try {
      const response = await axios.post(`${META_BASE_URL}/${commentId}/comments`, {
        message,
        access_token: page.accessToken,
      });

      return `Successfully replied to comment. ID: ${response.data.id}`;
    } catch (error: any) {
      return `Error replying to comment: ${error.response?.data?.error?.message || error.message}`;
    }
  },
});
