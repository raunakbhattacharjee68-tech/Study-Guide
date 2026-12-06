import { Router } from 'express'
import { z } from 'zod'
import { authMiddleware } from '../middleware/auth.js'
import { validate } from '../middleware/validate.js'

const router = Router()

// This endpoint provides the WebSocket connection info
// Actual WebSocket handling is in index.js

const tokenSchema = z.object({
  body: z.object({
    sessionId: z.string(),
  }),
})

// Get WebSocket token for session
router.post('/ws-token', authMiddleware, validate(tokenSchema), async (req, res, next) => {
  try {
    const { sessionId } = req.body

    // TODO: Verify session ownership
    // Generate short-lived token for WebSocket auth
    const wsToken = `ws_${Date.now()}_${Math.random().toString(36).slice(2)}`

    // Store in Redis with TTL
    // await redis.setex(`ws:${wsToken}`, 3600, JSON.stringify({ userId: req.userId, sessionId }))

    res.json({
      wsToken,
      wsUrl: process.env.WS_URL || 'ws://localhost:4000',
      expiresIn: 3600,
    })
  } catch (error) {
    next(error)
  }
})

// Get realtime status
router.get('/status', authMiddleware, async (req, res, next) => {
  try {
    // TODO: Get active connections, queue status, etc.
    res.json({
      connected: true,
      activeSessions: 0,
      queueLength: 0,
    })
  } catch (error) {
    next(error)
  }
})

export default router