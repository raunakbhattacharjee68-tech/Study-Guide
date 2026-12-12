import { Router } from 'express'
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

router.post('/', validate(createSessionSchema), createSession)
router.get('/:sessionId', getSessionById)
router.get('/', listSessions)
router.patch('/:sessionId', validate(updateSessionSchema), updateSession)
router.post('/:sessionId/chat', validate(chatSessionSchema), chatSession)
router.post('/:sessionId/wrap-up', wrapUpSession)
router.post('/:sessionId/end', endSession)
router.get('/:sessionId/messages', getSessionMessages)
router.post('/:sessionId/messages', addSessionMessage)

export default router
