import path from 'path'
import { Course } from '../models/Course.js'
import { Document } from '../models/Document.js'
import { Summary } from '../models/Summary.js'
import { generateDocumentSummary } from '../services/aiProxyService.js'

export async function createSummary(req, res, next) {
  try {
    const { courseId, mode = 'summary', documentIds, title } = req.body

    const subject = await Course.findOne({ _id: courseId, userId: req.userId })
    if (!subject) {
      return res.status(404).json({ error: 'Subject not found' })
    }

    const docs = await Document.find({
      _id: { $in: documentIds },
      userId: req.userId,
      courseId,
      status: 'completed',
    })

    if (!docs.length) {
      return res.status(400).json({
        error: 'No completed PDFs matched your selection for this subject.',
      })
    }

    // Preserve the user's selection order
    const docById = new Map(docs.map((d) => [String(d._id), d]))
    const orderedDocs = documentIds
      .map((id) => docById.get(String(id)))
      .filter(Boolean)

    const aiDocs = orderedDocs.map((doc) => ({
      document_id: path.parse(doc.originalName || '').name,
      file_hash: doc.fileHash || '',
      title: doc.originalName || String(doc._id),
    }))

    const generated = await generateDocumentSummary({
      userId: req.userId,
      courseId,
      mode,
      documents: aiDocs,
      syllabusText: subject.syllabusText || '',
      subjectName: subject.name || '',
    })

    const modeLabel = mode === 'formulas' ? 'Formula Sheet' : 'PDF Summary'
    const defaultTitle =
      orderedDocs.length === 1
        ? `${path.parse(orderedDocs[0].originalName || '').name} · ${modeLabel}`
        : `${subject.name} · ${modeLabel} (${orderedDocs.length} PDFs)`

    const summary = await Summary.create({
      userId: req.userId,
      courseId,
      title: title?.trim() || defaultTitle,
      mode,
      documentIds: orderedDocs.map((d) => d._id),
      documentNames: orderedDocs.map((d) => d.originalName),
      content: generated.markdown || '',
      chunkCount: generated.chunk_count || 0,
    })

    res.status(201).json({ summary })
  } catch (error) {
    next(error)
  }
}

export async function listSummaries(req, res, next) {
  try {
    const { courseId, mode, limit = 30 } = req.query
    const filter = { userId: req.userId }
    if (courseId) filter.courseId = courseId
    if (mode) filter.mode = mode

    const summaries = await Summary.find(filter)
      .sort({ createdAt: -1 })
      .limit(Math.min(Number(limit) || 30, 100))

    res.json({ summaries })
  } catch (error) {
    next(error)
  }
}

export async function getSummaryById(req, res, next) {
  try {
    const summary = await Summary.findOne({
      _id: req.params.summaryId,
      userId: req.userId,
    })
    if (!summary) {
      return res.status(404).json({ error: 'Summary not found' })
    }
    res.json({ summary })
  } catch (error) {
    next(error)
  }
}

export async function deleteSummary(req, res, next) {
  try {
    const summary = await Summary.findOneAndDelete({
      _id: req.params.summaryId,
      userId: req.userId,
    })
    if (!summary) {
      return res.status(404).json({ error: 'Summary not found' })
    }
    res.json({ message: 'Summary deleted', summaryId: summary._id })
  } catch (error) {
    next(error)
  }
}
