import { Redis } from 'ioredis'

let redisClient = null

export const connectRedis = async () => {
  if (redisClient) {
    return redisClient
  }

  const url = process.env.REDIS_URL || process.env.UPSTASH_REDIS_URL
  if (!url) {
    console.warn('⚠️ No Redis URL configured (REDIS_URL or UPSTASH_REDIS_URL), skipping Redis connection')
    return null
  }

  try {
    redisClient = new Redis(url, {
      maxRetriesPerRequest: 3,
      retryStrategy: (times) => {
        if (times > 3) {
          console.error('Redis max retries reached')
          return null
        }
        return Math.min(times * 200, 2000)
      },
      lazyConnect: true,
    })

    redisClient.on('connect', () => {
      console.log('✅ Redis connected')
    })

    redisClient.on('error', (err) => {
      console.error('Redis error:', err)
    })

    redisClient.on('close', () => {
      console.log('Redis connection closed')
    })

    await redisClient.connect()
    return redisClient
  } catch (error) {
    console.error('Redis connection failed:', error)
    // Don't throw - Redis is optional for serverless
    return null
  }
}

export const getRedisClient = () => redisClient

export const disconnectRedis = async () => {
  if (redisClient) {
    await redisClient.quit()
    redisClient = null
    console.log('Redis disconnected')
  }
}