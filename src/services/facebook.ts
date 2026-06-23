import axios from 'axios';
import logger from '../config/logger.js';

const META_BASE_URL = 'https://graph.facebook.com/v19.0';

/**
 * Exchange the Facebook OAuth Authorization Code for a Short-Lived User Access Token,
 * and then upgrade it to a Long-Lived User Access Token.
 */
export async function getLongLivedUserAccessToken(code: string, redirectUri: string): Promise<string> {
  const appId = process.env.META_APP_ID;
  const appSecret = process.env.META_APP_SECRET;

  try {
    // 1. Get Short-lived Access Token
    logger.info('Exchanging OAuth code for short-lived access token');
    const tokenResponse = await axios.get(`${META_BASE_URL}/oauth/access_token`, {
      params: {
        client_id: appId,
        redirect_uri: redirectUri,
        client_secret: appSecret,
        code,
      },
    });

    const shortLivedToken = tokenResponse.data.access_token;

    // 2. Exchange for Long-lived Access Token
    logger.info('Upgrading to long-lived user access token');
    const longLivedResponse = await axios.get(`${META_BASE_URL}/oauth/access_token`, {
      params: {
        grant_type: 'fb_exchange_token',
        client_id: appId,
        client_secret: appSecret,
        fb_exchange_token: shortLivedToken,
      },
    });

    return longLivedResponse.data.access_token;
  } catch (error: any) {
    const errMsg = error.response?.data?.error?.message || error.message;
    logger.error(`Error in getLongLivedUserAccessToken: ${errMsg}`);
    throw new Error(`Failed to authenticate with Facebook: ${errMsg}`);
  }
}

/**
 * Fetch all pages managed by the user, including their Page Access Tokens.
 */
export async function getUserPages(userAccessToken: string): Promise<Array<{
  fbPageId: string;
  name: string;
  accessToken: string;
  category: string;
}>> {
  try {
    logger.info('Fetching user managed Facebook pages');
    const response = await axios.get(`${META_BASE_URL}/me/accounts`, {
      params: {
        access_token: userAccessToken,
      },
    });

    return response.data.data.map((item: any) => ({
      fbPageId: item.id,
      name: item.name,
      accessToken: item.access_token,
      category: item.category,
    }));
  } catch (error: any) {
    const errMsg = error.response?.data?.error?.message || error.message;
    logger.error(`Error in getUserPages: ${errMsg}`);
    throw new Error(`Failed to retrieve Facebook Pages: ${errMsg}`);
  }
}

/**
 * Publish a feed post (status update) immediately to a Facebook Page.
 */
export async function postToFacebookFeed(
  fbPageId: string,
  accessToken: string,
  message: string,
  link?: string
): Promise<{ fbPostId: string }> {
  try {
    logger.info(`Posting update to Facebook page ${fbPageId}`);
    const response = await axios.post(`${META_BASE_URL}/${fbPageId}/feed`, {
      message,
      link,
      access_token: accessToken,
    });

    return { fbPostId: response.data.id };
  } catch (error: any) {
    const errMsg = error.response?.data?.error?.message || error.message;
    logger.error(`Error in postToFacebookFeed: ${errMsg}`);
    throw new Error(`Failed to post to Facebook: ${errMsg}`);
  }
}

/**
 * Send a direct message (DM) through Facebook Messenger Send API.
 */
export async function sendMessengerMessage(
  accessToken: string,
  recipientId: string,
  messageText: string
): Promise<{ fbMessageId: string }> {
  try {
    logger.info(`Sending Messenger message to recipient ${recipientId}`);
    const response = await axios.post(
      `${META_BASE_URL}/me/messages`,
      {
        recipient: { id: recipientId },
        message: { text: messageText },
      },
      {
        params: { access_token: accessToken },
      }
    );

    return { fbMessageId: response.data.message_id };
  } catch (error: any) {
    const errMsg = error.response?.data?.error?.message || error.message;
    logger.error(`Error in sendMessengerMessage: ${errMsg}`);
    throw new Error(`Failed to send Messenger message: ${errMsg}`);
  }
}

/**
 * Reply to a comment on a Facebook Page post.
 */
export async function replyToComment(
  accessToken: string,
  commentId: string,
  message: string
): Promise<{ fbCommentId: string }> {
  try {
    logger.info(`Replying to Facebook comment ${commentId}`);
    const response = await axios.post(
      `${META_BASE_URL}/${commentId}/comments`,
      {
        message,
      },
      {
        params: { access_token: accessToken },
      }
    );

    return { fbCommentId: response.data.id };
  } catch (error: any) {
    const errMsg = error.response?.data?.error?.message || error.message;
    logger.error(`Error in replyToComment: ${errMsg}`);
    throw new Error(`Failed to reply to comment: ${errMsg}`);
  }
}

/**
 * Pull specific insights metrics for a Facebook Page.
 */
export async function getPageInsights(
  fbPageId: string,
  accessToken: string,
  metrics: string[],
  period = 'day'
): Promise<any[]> {
  try {
    logger.info(`Fetching insights for page ${fbPageId} (metrics: ${metrics.join(',')}, period: ${period})`);
    const response = await axios.get(`${META_BASE_URL}/${fbPageId}/insights`, {
      params: {
        metric: metrics.join(','),
        period,
        access_token: accessToken,
      },
    });

    return response.data.data;
  } catch (error: any) {
    const errMsg = error.response?.data?.error?.message || error.message;
    logger.error(`Error fetching page insights: ${errMsg}`);
    throw new Error(`Failed to get Page Insights: ${errMsg}`);
  }
}
