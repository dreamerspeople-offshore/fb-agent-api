import app from './app.js';
import logger from './config/logger.js';
import { agentWorker } from './services/worker.js';

const PORT = process.env.PORT || 3000;

const server = app.listen(PORT, () => {
  logger.info(`Server is running on port ${PORT}`);
  logger.info(`Worker is processing background jobs...`);
});

process.on('SIGTERM', () => {
  logger.info('SIGTERM received. Shutting down gracefully...');
  server.close(async () => {
    await agentWorker.close();
    logger.info('Server and worker closed.');
    process.exit(0);
  });
});
