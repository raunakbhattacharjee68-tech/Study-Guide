import { Router } from 'express'
import { authMiddleware } from '../middleware/auth.js'
import { validate } from '../middleware/validate.js'
import { createQuizSchema, submitQuizSchema } from '../validators/quizValidator.js'
import {
  createQuiz,
  getQuizById,
  getQuizResults,
  listQuizzes,
  submitQuiz,
} from '../controllers/quizController.js'

const router = Router()

router.post('/', authMiddleware, validate(createQuizSchema), createQuiz)
router.get('/:quizId', authMiddleware, getQuizById)
router.get('/', authMiddleware, listQuizzes)
router.post('/:quizId/submit', authMiddleware, validate(submitQuizSchema), submitQuiz)
router.get('/:quizId/results', authMiddleware, getQuizResults)

export default router
