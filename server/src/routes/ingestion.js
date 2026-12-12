import { Router } from 'express'
import { validate } from '../middleware/validate.js'
import { triggerIngestionSchema } from '../validators/ingestionValidator.js'
import {
  getIngestionStatus,
  retryIngestion,
  triggerIngestion,
} from '../controllers/ingestionController.js'

const router = Router()

router.post('/trigger', validate(triggerIngestionSchema), triggerIngestion)
router.get('/status/:jobId', getIngestionStatus)
router.post('/retry/:documentId', retryIngestion)

export default router
