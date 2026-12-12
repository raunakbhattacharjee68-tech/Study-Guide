import { Router } from 'express'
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

router.post('/', validate(createQuizSchema), createQuiz)
router.get('/:quizId', getQuizById)
router.get('/', listQuizzes)
router.post('/:quizId/submit', validate(submitQuizSchema), submitQuiz)
router.get('/:quizId/results', getQuizResults)

export default router
