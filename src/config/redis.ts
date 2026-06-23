import Redis from 'ioredis';
import dotenv from 'dotenv';
import logger from './logger.js';

dotenv.config();

const redisConfig = {
  host: process.env.REDIS_HOST || 'localhost',
  port: Number(process.env.REDIS_PORT) || 6379,
  maxRetriesPerRequest: null, // Required by BullMQ
};

export const redisConnection = new Redis(redisConfig);

let hasLoggedOfflineWarning = false;

redisConnection.on('error', (err: any) => {
  if (err.code === 'ECONNREFUSED') {
    if (!hasLoggedOfflineWarning) {
      console.warn('\n⚠️  [Redis Connection Warning] Unable to connect to Redis on localhost:6379.');
      console.warn('   👉 BullMQ background queue tasks (scheduling, webhooks) require Redis to function.');
      console.warn('   👉 Fix: Run "docker run --name redis -p 6379:6379 -d redis" to start Redis in the background.\n');
      hasLoggedOfflineWarning = true;
    }
  } else {
    logger.error('Redis unexpected error:', err.message);
  }
});

redisConnection.on('connect', () => {
  console.log('✅ Connected to Redis successfully. Background queue workers are active.');
  hasLoggedOfflineWarning = false; // Reset indicator
});

