import { Router } from 'express'
import { z } from 'zod'
import { Quiz } from '../models/Quiz.js'
import { authMiddleware } from '../middleware/auth.js'
import { validate } from '../middleware/validate.js'

const router = Router()

const createQuizSchema = z.object({
  body: z.object({
    courseId: z.string(),
    topicIds: z.array(z.string()).optional(),
    questionCount: z.number().min(1).max(50).default(10),
    difficulty: z.enum(['easy', 'medium', 'hard', 'mixed']).default('mixed'),
    source: z.enum(['pyq', 'generated', 'mixed']).default('mixed'),
    timeLimit: z.number().min(1).max(180).optional(), // minutes
  }),
})

const submitQuizSchema = z.object({
  body: z.object({
    answers: z.array(z.object({
      questionId: z.string(),
      answer: z.union([z.string(), z.array(z.string()), z.number()]),
    })),
  }),
  params: z.object({
    quizId: z.string(),
  }),
})

// Create quiz
router.post('/', authMiddleware, validate(createQuizSchema), async (req, res, next) => {
  try {
    // TODO: Call python-service /api/v1/agents/quizmaster to generate questions
    const quiz = await Quiz.create({
      userId: req.userId,
      ...req.body,
      status: 'generating',
    })

    // Trigger quiz generation via Python service
    // TODO: Call python-service

    res.status(201).json({ quiz })
  } catch (error) {
    next(error)
  }
})

// Get quiz by ID
router.get('/:quizId', authMiddleware, async (req, res, next) => {
  try {
    const quiz = await Quiz.findOne({ _id: req.params.quizId, userId: req.userId })
    if (!quiz) {
      return res.status(404).json({ error: 'Quiz not found' })
    }
    res.json({ quiz })
  } catch (error) {
    next(error)
  }
})

// List quizzes
router.get('/', authMiddleware, async (req, res, next) => {
  try {
    const { courseId, status, page = 1, limit = 20 } = req.query
    const query = { userId: req.userId }
    if (courseId) query.courseId = courseId
    if (status) query.status = status

    const [quizzes, total] = await Promise.all([
      Quiz.find(query)
        .sort({ createdAt: -1 })
        .skip((Number(page) - 1) * Number(limit))
        .limit(Number(limit)),
      Quiz.countDocuments(query),
    ])

    res.json({
      quizzes,
      pagination: { page: Number(page), limit: Number(limit), total },
    })
  } catch (error) {
    next(error)
  }
})

// Submit quiz answers
router.post('/:quizId/submit', authMiddleware, validate(submitQuizSchema), async (req, res, next) => {
  try {
    const quiz = await Quiz.findOne({ _id: req.params.quizId, userId: req.userId })
    if (!quiz) {
      return res.status(404).json({ error: 'Quiz not found' })
    }

    // TODO: Call python-service /api/v1/verification/verify for grading
    // For now, placeholder grading
    const results = req.body.answers.map((a) => ({
      questionId: a.questionId,
      isCorrect: Math.random() > 0.5,
      explanation: 'Explanation placeholder',
      citation: { documentId: 'doc_1', page: 42 },
    }))

    const score = results.filter((result) => result.isCorrect).length / results.length

    quiz.status = 'completed'
    quiz.results = results
    quiz.score = score
    quiz.completedAt = new Date()
    await quiz.save()

    // TODO: Trigger mastery update via python-service

    res.json({ quiz, results, score })
  } catch (error) {
    next(error)
  }
})

// Get quiz results
router.get('/:quizId/results', authMiddleware, async (req, res, next) => {
  try {
    const quiz = await Quiz.findOne({ _id: req.params.quizId, userId: req.userId })
    if (!quiz) {
      return res.status(404).json({ error: 'Quiz not found' })
    }
    if (quiz.status !== 'completed') {
      return res.status(400).json({ error: 'Quiz not completed yet' })
    }
    res.json({ quiz })
  } catch (error) {
    next(error)
  }
})

export default router