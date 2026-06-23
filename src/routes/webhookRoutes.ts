import { Router, Request, Response } from 'express';
import crypto from 'crypto';
import logger from '../config/logger.js';
import prisma from '../config/db.js';
import { processInteractionJob } from '../services/queue.js';

const router = Router();

/**
 * GET /webhooks/fb
 * Verification Endpoint for Meta Webhooks.
 */
router.get('/fb', (req: Request, res: Response) => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];

  if (mode === 'subscribe' && token === process.env.META_VERIFY_TOKEN) {
    logger.info('Meta webhook verified successfully');
    res.status(200).send(challenge);
  } else {
    logger.warn('Meta webhook verification failed: Token mismatch or missing mode');
    res.sendStatus(403);
  }
});

/**
 * POST /webhooks/fb
 * Real-time Webhook Notification Endpoint.
 * Parses events and queues them in BullMQ instantly to prevent timeouts.
 */
router.post('/fb', async (req: Request, res: Response) => {
  const signature = req.headers['x-hub-signature-256'] as string | undefined;
  const rawBody = (req as any).rawBody;

  if (!verifyFacebookSignature(rawBody, signature)) {
    logger.warn('[Webhook] Rejecting request: Invalid signature');
    return res.status(401).json({ error: 'Invalid signature' });
  }

  const body = req.body;

  if (body.object === 'page') {
    try {
      for (const entry of body.entry) {
        const fbPageId = entry.id;

        // 1. Fetch connected page from database
        const page = await prisma.page.findUnique({
          where: { fbPageId },
        });

        if (!page) {
          logger.warn(`[Webhook] Event received for disconnected page: ${fbPageId}. Skipping.`);
          continue;
        }

        // 2. Process Messenger messages (Direct Messages)
        if (entry.messaging) {
          for (const messagingEvent of entry.messaging) {
            // Filter out system echo messages sent by the page/bot itself
            if (messagingEvent.message && !messagingEvent.message.is_echo) {
              const senderId = messagingEvent.sender.id;
              const messageText = messagingEvent.message.text;
              const messageId = messagingEvent.message.mid;

              if (messageText) {
                logger.info(`[Webhook] Queueing Messenger DM from sender ${senderId} on Page ${fbPageId}`);
                
                await processInteractionJob({
                  pageId: page.id,
                  fbThreadId: senderId, // Sender PSID forms the unique Messenger thread key
                  senderId,
                  senderName: 'Messenger User',
                  messageContent: messageText,
                  type: 'MESSENGER',
                  fbMessageId: messageId,
                });
              }
            }
          }
        }

        // 3. Process Public Feed Changes (Post Comments)
        if (entry.changes) {
          for (const change of entry.changes) {
            if (change.field === 'feed') {
              const { item, verb, comment_id, parent_id, message, sender_id, sender_name } = change.value;

              // Process only newly added comments
              if (item === 'comment' && verb === 'add') {
                // Ignore comments left by the page itself
                if (sender_id === fbPageId) {
                  logger.debug('[Webhook] Ignoring self comment on post.');
                  continue;
                }

                logger.info(`[Webhook] Queueing comment from ${sender_name || sender_id} on Page ${fbPageId}`);

                // Determine thread parent: comment on child or comment on parent
                const threadId = parent_id || comment_id;

                await processInteractionJob({
                  pageId: page.id,
                  fbThreadId: threadId, // Feed comment thread identified by post or parent comment id
                  senderId: sender_id,
                  senderName: sender_name || 'Facebook User',
                  messageContent: message,
                  type: 'COMMENT',
                  fbMessageId: comment_id,
                });
              }
            }
          }
        }
      }

      // Immediately respond with 200 OK within 2 seconds
      res.status(200).send('EVENT_RECEIVED');
    } catch (err: any) {
      logger.error(`[Webhook] Error queuing events: ${err.message}`);
      res.status(500).send('ERROR_PROCESSING');
    }
  } else {
    res.sendStatus(404);
  }
});

/**
 * Helper utility to keep your autonomous agent secure.
 * Verification checks Meta's cryptographic signatures on webhook payloads.
 */
function verifyFacebookSignature(payload: string | Buffer | undefined, signature: string | undefined): boolean {
  const appSecret = process.env.META_APP_SECRET;
  if (!signature || !appSecret || !payload) return false;
  
  const hash = crypto
    .createHmac('sha256', appSecret)
    .update(payload)
    .digest('hex');
  return `sha256=${hash}` === signature;
}

export default router;
