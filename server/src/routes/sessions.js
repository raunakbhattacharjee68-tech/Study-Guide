import { Router } from 'express'
import { authMiddleware } from '../middleware/auth.js'
import { validate } from '../middleware/validate.js'
import {
  chatSessionSchema,
  createSessionSchema,
  updateSessionSchema,
} from '../validators/sessionValidator.js'
import {
  addSessionMessage,
  chatSession,
  createSession,
  endSession,
  getSessionById,
  getSessionMessages,
  listSessions,
  updateSession,
  wrapUpSession,
} from '../controllers/sessionController.js'

const router = Router()

router.post('/', authMiddleware, validate(createSessionSchema), createSession)
router.get('/:sessionId', authMiddleware, getSessionById)
router.get('/', authMiddleware, listSessions)
router.patch('/:sessionId', authMiddleware, validate(updateSessionSchema), updateSession)
router.post('/:sessionId/chat', authMiddleware, validate(chatSessionSchema), chatSession)
router.post('/:sessionId/wrap-up', authMiddleware, wrapUpSession)
router.post('/:sessionId/end', authMiddleware, endSession)
router.get('/:sessionId/messages', authMiddleware, getSessionMessages)
router.post('/:sessionId/messages', authMiddleware, addSessionMessage)

export default router
