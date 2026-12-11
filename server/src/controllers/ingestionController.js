import { Document } from '../models/Document.js'

export async function triggerIngestion(req, res, next) {
  try {
    const { documentIds } = req.body

    const documents = await Document.find({
      _id: { $in: documentIds },
      userId: req.userId,
    })

    if (documents.length !== documentIds.length) {
      return res.status(404).json({ error: 'Some documents not found' })
    }

    await Document.updateMany(
      { _id: { $in: documentIds } },
      { status: 'processing', progress: 0 }
    )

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
}

export async function getIngestionStatus(req, res, next) {
  try {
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
}

export async function retryIngestion(req, res, next) {
  try {
    const document = await Document.findOneAndUpdate(
      { _id: req.params.documentId, userId: req.userId },
      { status: 'pending', progress: 0, error: null },
      { new: true }
    )

    if (!document) {
      return res.status(404).json({ error: 'Document not found' })
    }

    res.json({ document, message: 'Ingestion queued for retry' })
  } catch (error) {
    next(error)
  }
}
