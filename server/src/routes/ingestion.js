import { Router } from 'express'
import { z } from 'zod'
import { Document } from '../models/Document.js'
import { authMiddleware } from '../middleware/auth.js'
import { validate } from '../middleware/validate.js'

const router = Router()

const triggerIngestionSchema = z.object({
  body: z.object({
    documentIds: z.array(z.string()).min(1),
  }),
})

// Trigger ingestion for documents
router.post('/trigger', authMiddleware, validate(triggerIngestionSchema), async (req, res, next) => {
  try {
    const { documentIds } = req.body

    // Verify ownership
    const documents = await Document.find({
      _id: { $in: documentIds },
      userId: req.userId,
    })

    if (documents.length !== documentIds.length) {
      return res.status(404).json({ error: 'Some documents not found' })
    }

    // Update status to processing
    await Document.updateMany(
      { _id: { $in: documentIds } },
      { status: 'processing', progress: 0 }
    )

    // TODO: Call python-service /api/v1/ingestion/process
    // For now, return job info
    const jobId = `job_${Date.now()}`

    res.json({
      jobId,
      documentIds,
      status: 'processing',
      message: 'Ingestion started',
    })
  } catch (error) {
    next(error)
  }
})

// Get ingestion status
router.get('/status/:jobId', authMiddleware, async (req, res, next) => {
  try {
    // TODO: Fetch from Redis/python-service
    res.json({
      jobId: req.params.jobId,
      status: 'processing',
      progress: 50,
      documentsProcessed: 1,
      totalDocuments: 2,
    })
  } catch (error) {
    next(error)
  }
})

// Retry failed ingestion
router.post('/retry/:documentId', authMiddleware, async (req, res, next) => {
  try {
    const document = await Document.findOneAndUpdate(
      { _id: req.params.documentId, userId: req.userId },
      { status: 'pending', progress: 0, error: null },
      { new: true }
    )

    if (!document) {
      return res.status(404).json({ error: 'Document not found' })
    }

    // TODO: Trigger ingestion via python-service

    res.json({ document, message: 'Ingestion queued for retry' })
  } catch (error) {
    next(error)
  }
})

export default router