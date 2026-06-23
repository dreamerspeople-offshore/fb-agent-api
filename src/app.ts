import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import dotenv from 'dotenv';
import logger from './config/logger.js';

// Route Imports
import authRoutes from './routes/authRoutes.js';
import facebookRoutes from './routes/facebookRoutes.js';
import configRoutes from './routes/configRoutes.js';
import conversationRoutes from './routes/conversationRoutes.js';
import contentRoutes from './routes/contentRoutes.js';
import knowledgeRoutes from './routes/knowledgeRoutes.js';
import analyticsRoutes from './routes/analyticsRoutes.js';
import webhookRoutes from './routes/webhookRoutes.js';
import agentRoutes from './routes/agentRoutes.js'; // Retained for compatibility

dotenv.config();

const app = express();

// Global Security & Request Logging Middlewares
app.use(helmet());
app.use(cors());
app.use(
  express.json({
    verify: (req: any, res, buf) => {
      req.rawBody = buf;
    },
  })
);
app.use(
  morgan('combined', {
    stream: { write: (message) => logger.info(message.trim()) },
  })
);

// Health check endpoint (Public)
app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date() });
});

// Webhook receiver endpoint (Public / Verified by Meta)
app.use('/webhooks', webhookRoutes);

// Protected Features / REST API endpoints
app.use('/api/auth', authRoutes);
app.use('/api/facebook', facebookRoutes);
app.use('/api/config', configRoutes);
app.use('/api/conversations', conversationRoutes);
app.use('/api/content', contentRoutes);
app.use('/api/knowledge', knowledgeRoutes);
app.use('/api/analytics', analyticsRoutes);
app.use('/api/agents', agentRoutes); // Compatibility endpoint

// Catch-all 404 Route handler
app.use((req, res, next) => {
  res.status(404).json({ error: 'Endpoint not found' });
});

// Centralized Global Error Handling Middleware (with Pino logging)
app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
  logger.error(`[Express Error] Path: ${req.path} | Error: ${err.message}\nStack: ${err.stack}`);
  
  const status = err.status || 500;
  res.status(status).json({
    error: err.message || 'Something went wrong!',
    ...(process.env.NODE_ENV === 'development' && { details: err.stack }),
  });
});

export default app;
