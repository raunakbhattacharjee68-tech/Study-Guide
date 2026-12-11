import { Router } from 'express'
import { authMiddleware } from '../middleware/auth.js'
import { validate } from '../middleware/validate.js'
import { triggerIngestionSchema } from '../validators/ingestionValidator.js'
import {
  getIngestionStatus,
  retryIngestion,
  triggerIngestion,
} from '../controllers/ingestionController.js'

const router = Router()

router.post('/trigger', authMiddleware, validate(triggerIngestionSchema), triggerIngestion)
router.get('/status/:jobId', authMiddleware, getIngestionStatus)
router.post('/retry/:documentId', authMiddleware, retryIngestion)

export default router
