import { Queue } from 'bullmq';
import { redisConnection } from '../config/redis.js';

export const agentQueue = new Queue('agent-tasks', {
  connection: redisConnection,
});

/**
 * Schedule a Facebook Page feed post publish task.
 */
export const schedulePost = async (postId: string, date: Date) => {
  const delay = date.getTime() - Date.now();
  await agentQueue.add('publish-post', { postId }, { delay: Math.max(0, delay) });
};

/**
 * Register a repeating daily job to pull page insights analytics.
 */
export const runAnalyticsJob = async (pageId: string) => {
  await agentQueue.add(
    'pull-insights',
    { pageId },
    {
      repeat: {
        pattern: '0 0 * * *', // Run every night at midnight
      },
    }
  );
};

/**
 * Enqueue an interaction (Messenger message or Post Comment) for async agent processing.
 */
export const processInteractionJob = async (data: {
  pageId: string;
  fbThreadId: string;
  senderId: string;
  senderName: string | null;
  messageContent: string;
  type: 'MESSENGER' | 'COMMENT';
  fbMessageId?: string;
}) => {
  await agentQueue.add('process-interaction', data);
};
