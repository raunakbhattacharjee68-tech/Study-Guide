import { Router } from 'express'
import { authMiddleware } from '../middleware/auth.js'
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

router.post('/upload', authMiddleware, upload.array('files', 10), uploadDocuments)
router.get('/', authMiddleware, validate(documentQuerySchema), listDocuments)
router.get('/readiness/:courseId', authMiddleware, getReadiness)
router.get('/:documentId', authMiddleware, getDocumentById)
router.delete('/:documentId', authMiddleware, deleteDocument)

export default router
