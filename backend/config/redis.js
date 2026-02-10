const Redis = require('ioredis');
const logger = require('../utils/logger');

/**
 * Redis Configuration for Bull Queue
 * Uses Upstash Redis (free tier) for job queue management
 */

let redisClient = null;

/**
 * Create Redis connection
 * @returns {Redis} Redis client instance
 */
const createRedisConnection = () => {
  try {
    const REDIS_URL = process.env.REDIS_URL;

    if (!REDIS_URL) {
      logger.warn('REDIS_URL not configured - Bull queue features will be limited');
      return null;
    }

    // Parse Redis URL (format: redis://username:password@host:port)
    const redisOptions = {
      maxRetriesPerRequest: null,
      enableReadyCheck: false,
      retryStrategy: (times) => {
        const delay = Math.min(times * 50, 2000);
        logger.warn(`Redis retry attempt ${times}, waiting ${delay}ms`);
        return delay;
      },
      reconnectOnError: (err) => {
        logger.error('Redis connection error:', err.message);
        return true;
      }
    };

    redisClient = new Redis(REDIS_URL, redisOptions);

    redisClient.on('connect', () => {
      logger.info('Redis connected successfully');
    });

    redisClient.on('ready', () => {
      logger.info('Redis ready to accept commands');
    });

    redisClient.on('error', (err) => {
      logger.error('Redis error:', err.message);
    });

    redisClient.on('close', () => {
      logger.warn('Redis connection closed');
    });

    redisClient.on('reconnecting', () => {
      logger.info('Redis reconnecting...');
    });

    return redisClient;

  } catch (error) {
    logger.error('Failed to create Redis connection:', error.message);
    return null;
  }
};

/**
 * Get Redis client instance
 * @returns {Redis|null}
 */
const getRedisClient = () => {
  if (!redisClient) {
    redisClient = createRedisConnection();
  }
  return redisClient;
};

/**
 * Close Redis connection
 * @returns {Promise<void>}
 */
const closeRedisConnection = async () => {
  if (redisClient) {
    try {
      await redisClient.quit();
      logger.info('Redis connection closed successfully');
      redisClient = null;
    } catch (error) {
      logger.error('Error closing Redis connection:', error.message);
      // Force close if graceful close fails
      if (redisClient) {
        redisClient.disconnect();
        redisClient = null;
      }
    }
  }
};

/**
 * Check if Redis is connected
 * @returns {boolean}
 */
const isRedisConnected = () => {
  return redisClient && redisClient.status === 'ready';
};

/**
 * Ping Redis to check connection
 * @returns {Promise<boolean>}
 */
const pingRedis = async () => {
  try {
    if (!redisClient) return false;
    const result = await redisClient.ping();
    return result === 'PONG';
  } catch (error) {
    logger.error('Redis ping failed:', error.message);
    return false;
  }
};

// Graceful shutdown on app termination
process.on('SIGINT', async () => {
  await closeRedisConnection();
  logger.info('Redis connection closed due to app termination');
});

process.on('SIGTERM', async () => {
  await closeRedisConnection();
  logger.info('Redis connection closed due to app termination');
});

module.exports = {
  createRedisConnection,
  getRedisClient,
  closeRedisConnection,
  isRedisConnected,
  pingRedis
};
