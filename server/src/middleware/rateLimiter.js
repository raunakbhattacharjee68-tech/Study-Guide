import { Redis } from 'ioredis'

const redis = new Redis(process.env.REDIS_URL || 'redis://localhost:6379')

const RATE_LIMIT_WINDOW = 60 * 1000 // 1 minute
const RATE_LIMIT_MAX = 100 // requests per window

export const rateLimiter = async (req, res, next) => {
  try {
    const key = `ratelimit:${req.ip}:${req.path}`
    const current = await redis.incr(key)

    if (current === 1) {
      await redis.pexpire(key, RATE_LIMIT_WINDOW)
    }

    const ttl = await redis.pttl(key)
    const resetTime = Date.now() + ttl

    res.set({
      'X-RateLimit-Limit': RATE_LIMIT_MAX,
      'X-RateLimit-Remaining': Math.max(0, RATE_LIMIT_MAX - current),
      'X-RateLimit-Reset': Math.ceil(resetTime / 1000),
    })

    if (current > RATE_LIMIT_MAX) {
      return res.status(429).json({
        error: 'Too many requests',
        retryAfter: Math.ceil(ttl / 1000),
      })
    }

    next()
  } catch (error) {
    // Fail open - don't block requests if Redis is down
    console.error('Rate limiter error:', error)
    next()
  }
}

// Stricter rate limiter for auth endpoints
export const authRateLimiter = async (req, res, next) => {
  try {
    const key = `ratelimit:auth:${req.ip}`
    const current = await redis.incr(key)

    if (current === 1) {
      await redis.pexpire(key, 15 * 60 * 1000) // 15 minutes
    }

    if (current > 10) { // 10 requests per 15 minutes
      return res.status(429).json({
        error: 'Too many authentication attempts',
        retryAfter: 900,
      })
    }

    next()
  } catch (error) {
    console.error('Auth rate limiter error:', error)
    next()
  }
}