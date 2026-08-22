import Redis, { RedisOptions } from 'ioredis';
import { env } from './env';

const redisOptions: RedisOptions = {
  host: env.REDIS_HOST,
  port: env.REDIS_PORT,
  password: env.REDIS_PASSWORD || undefined,
  maxRetriesPerRequest: null, // Required by BullMQ
  enableReadyCheck: false,
  retryStrategy(times) {
    const delay = Math.min(times * 50, 2000);
    return delay;
  },
};

export const redisConnection = new Redis(redisOptions);

redisConnection.on('error', (err) => {
  if (process.env.NODE_ENV !== 'test') {
    console.error('[Redis Error]', err.message);
  }
});

redisConnection.on('connect', () => {
  if (process.env.NODE_ENV !== 'test') {
    console.log('[Redis] Connected successfully');
  }
});
