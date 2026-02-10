require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const { connectDatabase } = require('./config/database');
const { apiLimiter } = require('./middleware/rateLimiter');
const { notFound, errorHandler } = require('./middleware/errorHandler');
const { startEmailScheduler } = require('./jobs/emailScheduler');
const logger = require('./utils/logger');
const { HTTP_STATUS, CORS } = require('./config/constants');

/**
 * OutreachAI Backend Server
 * Express.js server with MongoDB, authentication, and background jobs
 */

// Create Express app
const app = express();

// Trust proxy (for deployment behind reverse proxies)
app.set('trust proxy', 1);

// Middleware
app.use(helmet()); // Security headers
app.use(cors({
  origin: CORS.ALLOWED_ORIGINS,
  credentials: CORS.CREDENTIALS
}));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Request logging middleware
app.use((req, res, next) => {
  const start = Date.now();

  res.on('finish', () => {
    const duration = Date.now() - start;
    logger.logRequest(req, res, duration);
  });

  next();
});

// Apply rate limiting to API routes
app.use('/api', apiLimiter);

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    environment: process.env.NODE_ENV || 'development'
  });
});

// Root endpoint
app.get('/', (req, res) => {
  res.json({
    name: 'OutreachAI API',
    version: '1.0.0',
    description: 'AI-powered B2B sales outreach automation',
    documentation: '/api/docs'
  });
});

// API Routes
app.use('/api/auth', require('./routes/auth'));
app.use('/api/campaigns', require('./routes/campaigns'));
app.use('/api/leads', require('./routes/leads'));
app.use('/api/analytics', require('./routes/analytics'));
app.use('/api/track', require('./routes/tracking'));

// 404 handler
app.use(notFound);

// Global error handler
app.use(errorHandler);

// Server configuration
const PORT = process.env.PORT || 5000;
const NODE_ENV = process.env.NODE_ENV || 'development';

// Start server
const startServer = async () => {
  try {
    // Connect to MongoDB
    await connectDatabase();

    // Start Express server
    const server = app.listen(PORT, () => {
      logger.info('='.repeat(50));
      logger.info('OutreachAI Backend Server');
      logger.info('='.repeat(50));
      logger.info(`Environment: ${NODE_ENV}`);
      logger.info(`Port: ${PORT}`);
      logger.info(`URL: http://localhost:${PORT}`);
      logger.info(`Health: http://localhost:${PORT}/health`);
      logger.info('='.repeat(50));
    });

    // Start background jobs
    if (NODE_ENV === 'production' || process.env.ENABLE_CRON === 'true') {
      logger.info('Starting background jobs...');
      startEmailScheduler();
      logger.info('Background jobs started');
    } else {
      logger.info('Background jobs disabled in development');
      logger.info('Set ENABLE_CRON=true to enable');
    }

    // Graceful shutdown
    const gracefulShutdown = async (signal) => {
      logger.info(`${signal} received. Starting graceful shutdown...`);

      server.close(() => {
        logger.info('HTTP server closed');
      });

      try {
        const { disconnectDatabase } = require('./config/database');
        await disconnectDatabase();

        const { closeRedisConnection } = require('./config/redis');
        await closeRedisConnection();

        logger.info('Graceful shutdown completed');
        process.exit(0);
      } catch (error) {
        logger.error('Error during shutdown:', error);
        process.exit(1);
      }
    };

    // Handle shutdown signals
    process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
    process.on('SIGINT', () => gracefulShutdown('SIGINT'));

    // Handle uncaught errors
    process.on('uncaughtException', (error) => {
      logger.error('Uncaught Exception:', error);
      process.exit(1);
    });

    process.on('unhandledRejection', (reason, promise) => {
      logger.error('Unhandled Rejection at:', promise, 'reason:', reason);
      process.exit(1);
    });

  } catch (error) {
    logger.error('Failed to start server:', error);
    process.exit(1);
  }
};

// Start the server
startServer();

module.exports = app;
