import { Router } from 'express'
import { z } from 'zod'
import multer from 'multer'
import { Document } from '@models/Document'
import { authMiddleware } from '@middleware/auth'
import { validate } from '@middleware/validate'

const router = Router()

// Configure multer for file uploads
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 50 * 1024 * 1024 }, // 50MB
  fileFilter: (req, file, cb) => {
    const allowedTypes = [
      'application/pdf',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'text/plain',
      'text/markdown',
      'application/x-latex',
    ]
    if (allowedTypes.includes(file.mimetype)) {
      cb(null, true)
    } else {
      cb(new Error('Invalid file type. Supported: PDF, DOCX, TXT, MD, TEX'))
    }
  },
})

const documentQuerySchema = z.object({
  query: z.object({
    courseId: z.string().optional(),
    type: z.enum(['notes', 'pyq', 'syllabus', 'reference']).optional(),
    page: z.coerce.number().min(1).default(1),
    limit: z.coerce.number().min(1).max(100).default(20),
  }),
})

// Upload document
router.post(
  '/upload',
  authMiddleware,
  upload.array('files', 10),
  async (req, res, next) => {
    try {
      const files = req.files as Express.Multer.File[]
      const { courseId, type = 'notes' } = req.body

      if (!files || files.length === 0) {
        return res.status(400).json({ error: 'No files uploaded' })
      }

      const documents = await Promise.all(
        files.map(async (file) => {
          const doc = await Document.create({
            userId: req.userId,
            courseId,
            type,
            originalName: file.originalname,
            mimeType: file.mimetype,
            size: file.size,
            status: 'pending',
            // File buffer will be processed by ingestion service
            buffer: file.buffer,
          })
          return doc
        })
      )

      // Trigger ingestion via Python service
      // TODO: Call python-service /api/v1/ingestion/upload

      res.status(201).json({ documents })
    } catch (error) {
      next(error)
    }
  }
)

// List documents
router.get('/', authMiddleware, validate(documentQuerySchema), async (req, res, next) => {
  try {
    const { courseId, type, page, limit } = req.query
    const query: any = { userId: req.userId }
    if (courseId) query.courseId = courseId
    if (type) query.type = type

    const [documents, total] = await Promise.all([
      Document.find(query)
        .sort({ createdAt: -1 })
        .skip((Number(page) - 1) * Number(limit))
        .limit(Number(limit)),
      Document.countDocuments(query),
    ])

    res.json({
      documents,
      pagination: {
        page: Number(page),
        limit: Number(limit),
        total,
        pages: Math.ceil(total / Number(limit)),
      },
    })
  } catch (error) {
    next(error)
  }
})

// Get document by ID
router.get('/:documentId', authMiddleware, async (req, res, next) => {
  try {
    const document = await Document.findOne({
      _id: req.params.documentId,
      userId: req.userId,
    })
    if (!document) {
      return res.status(404).json({ error: 'Document not found' })
    }
    res.json({ document })
  } catch (error) {
    next(error)
  }
})

// Delete document
router.delete('/:documentId', authMiddleware, async (req, res, next) => {
  try {
    const document = await Document.findOneAndDelete({
      _id: req.params.documentId,
      userId: req.userId,
    })
    if (!document) {
      return res.status(404).json({ error: 'Document not found' })
    }
    // TODO: Also delete from Qdrant
    res.json({ message: 'Document deleted' })
  } catch (error) {
    next(error)
  }
})

// Get document processing status
router.get('/:documentId/status', authMiddleware, async (req, res, next) => {
  try {
    const document = await Document.findOne({
      _id: req.params.documentId,
      userId: req.userId,
    })
    if (!document) {
      return res.status(404).json({ error: 'Document not found' })
    }
    res.json({ status: document.status, progress: document.progress })
  } catch (error) {
    next(error)
  }
})

export default router