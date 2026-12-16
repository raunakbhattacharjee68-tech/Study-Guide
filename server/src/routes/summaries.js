import { Router } from 'express'
import { validate } from '../middleware/validate.js'
import { createSummarySchema } from '../validators/summaryValidator.js'
import {
  createSummary,
  deleteSummary,
  getSummaryById,
  listSummaries,
} from '../controllers/summaryController.js'

const router = Router()

router.get('/', listSummaries)
router.post('/', validate(createSummarySchema), createSummary)
router.get('/:summaryId', getSummaryById)
router.delete('/:summaryId', deleteSummary)

export default router
