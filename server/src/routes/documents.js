import { Router } from 'express'
import { upload } from '../middleware/upload.js'
import { validate } from '../middleware/validate.js'
import { documentQuerySchema } from '../validators/documentValidator.js'
import {
  deleteDocument,
  getDocumentById,
  getReadiness,
  listDocuments,
  uploadDocuments,
} from '../controllers/documentController.js'

const router = Router()

router.post('/upload', upload.array('files', 10), uploadDocuments)
router.get('/', validate(documentQuerySchema), listDocuments)
router.get('/readiness/:courseId', getReadiness)
router.get('/:documentId', getDocumentById)
router.delete('/:documentId', deleteDocument)

export default router
