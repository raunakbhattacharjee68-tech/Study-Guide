import { Router } from 'express'
import { z } from 'zod'
import { Session } from '../models/Session.js'
import { authMiddleware } from '../middleware/auth.js'
import { validate } from '../middleware/validate.js'

const router = Router()

const createSessionSchema = z.object({
  body: z.object({
    courseId: z.string(),
    mode: z.enum(['study_room', 'quiz_arena']),
    initialContext: z.object({
      topicIds: z.array(z.string()).optional(),
      quizId: z.string().optional(),
      documentIds: z.array(z.string()).optional(),
    }).optional(),
  }),
})

const updateSessionSchema = z.object({
  body: z.object({
    context: z.object({
      currentTopic: z.string().optional(),
      messages: z.array(z.any()).optional(),
      quizState: z.any().optional(),
    }).optional(),
    status: z.enum(['active', 'paused', 'completed', 'abandoned']).optional(),
  }),
  params: z.object({
    sessionId: z.string(),
  }),
})

// Create session
router.post('/', authMiddleware, validate(createSessionSchema), async (req, res, next) => {
  try {
    const session = await Session.create({
      userId: req.userId,
      ...req.body,
      status: 'active',
      startedAt: new Date(),
    })
    res.status(201).json({ session })
  } catch (error) {
    next(error)
  }
})

// Get session by ID
router.get('/:sessionId', authMiddleware, async (req, res, next) => {
  try {
    const session = await Session.findOne({
      _id: req.params.sessionId,
      userId: req.userId,
    })
    if (!session) {
      return res.status(404).json({ error: 'Session not found' })
    }
    res.json({ session })
  } catch (error) {
    next(error)
  }
})

// List sessions
router.get('/', authMiddleware, async (req, res, next) => {
  try {
    const { courseId, mode, status, page = 1, limit = 20 } = req.query
    const query = { userId: req.userId }
    if (courseId) query.courseId = courseId
    if (mode) query.mode = mode
    if (status) query.status = status

    const [sessions, total] = await Promise.all([
      Session.find(query)
        .sort({ startedAt: -1 })
        .skip((Number(page) - 1) * Number(limit))
        .limit(Number(limit)),
      Session.countDocuments(query),
    ])

    res.json({
      sessions,
      pagination: { page: Number(page), limit: Number(limit), total },
    })
  } catch (error) {
    next(error)
  }
})

// Update session
router.patch('/:sessionId', authMiddleware, validate(updateSessionSchema), async (req, res, next) => {
  try {
    const session = await Session.findOneAndUpdate(
      { _id: req.params.sessionId, userId: req.userId },
      req.body,
      { new: true }
    )
    if (!session) {
      return res.status(404).json({ error: 'Session not found' })
    }
    res.json({ session })
  } catch (error) {
    next(error)
  }
})

// End session
router.post('/:sessionId/end', authMiddleware, async (req, res, next) => {
  try {
    const session = await Session.findOneAndUpdate(
      { _id: req.params.sessionId, userId: req.userId },
      { status: 'completed', endedAt: new Date() },
      { new: true }
    )
    if (!session) {
      return res.status(404).json({ error: 'Session not found' })
    }

    // TODO: Trigger summarizer agent for wrap-up
    // Call python-service /api/v1/agents/summarizer

    res.json({ session })
  } catch (error) {
    next(error)
  }
})

// Get session messages (for study room)
router.get('/:sessionId/messages', authMiddleware, async (req, res, next) => {
  try {
    const session = await Session.findOne({
      _id: req.params.sessionId,
      userId: req.userId,
    })
    if (!session) {
      return res.status(404).json({ error: 'Session not found' })
    }
    res.json({ messages: session.context?.messages || [] })
  } catch (error) {
    next(error)
  }
})

// Add message to session
router.post('/:sessionId/messages', authMiddleware, async (req, res, next) => {
  try {
    const { role, content, agent, citations, metadata } = req.body

    const session = await Session.findOneAndUpdate(
      { _id: req.params.sessionId, userId: req.userId },
      {
        $push: {
          'context.messages': {
            role,
            content,
            agent,
            citations,
            metadata,
            timestamp: new Date(),
          },
        },
      },
      { new: true }
    )

    if (!session) {
      return res.status(404).json({ error: 'Session not found' })
    }

    res.json({ message: session.context?.messages?.slice(-1)[0] })
  } catch (error) {
    next(error)
  }
})

export default router