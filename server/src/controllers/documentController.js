import crypto from 'crypto'
import { Course } from '../models/Course.js'
import { Document } from '../models/Document.js'
import { forwardPdf } from '../services/aiProxyService.js'

export async function getCourseDocumentReadiness(userId, courseId) {
  const [course, docs] = await Promise.all([
    Course.findOne({ _id: courseId, userId }, { syllabusText: 1, syllabus: 1, name: 1 }),
    Document.find(
      { userId, courseId, status: { $ne: 'failed' } },
      { type: 1 }
    ),
  ])
  const types = new Set(docs.map((d) => d.type))
  const hasSyllabus = Boolean(
    (course?.syllabusText && course.syllabusText.trim().length > 0) ||
    (Array.isArray(course?.syllabus) && course.syllabus.length > 0) ||
    types.has('syllabus')
  )
  const hasNotes = types.has('notes')
  const hasPyq = types.has('pyq')

  const missingForMode1 = []
  if (!hasSyllabus) missingForMode1.push('syllabus')
  if (!hasNotes) missingForMode1.push('notes')

  const missingForMode2 = [...missingForMode1]
  if (!hasPyq) missingForMode2.push('pyq')

  return {
    hasSyllabus,
    hasNotes,
    hasPyq,
    mode1Ready: hasSyllabus && hasNotes,
    mode2Ready: hasSyllabus && hasNotes && hasPyq,
    missingForMode1,
    missingForMode2,
  }
}

export async function uploadDocuments(req, res, next) {
  try {
    const files = req.files
    const { courseId, type = 'notes' } = req.body

    if (!files || files.length === 0) {
      return res.status(400).json({ error: 'No files uploaded' })
    }
    if (!courseId) {
      return res.status(400).json({ error: 'Subject (courseId) is required' })
    }
    if (type === 'syllabus') {
      return res.status(400).json({
        error: 'Syllabus must be entered as text on the subject, not uploaded as a PDF.',
      })
    }

    const subject = await Course.findOne({ _id: courseId, userId: req.userId }, { _id: 1 })
    if (!subject) {
      return res.status(404).json({ error: 'Subject not found' })
    }

    const seenHashes = new Set()
    const documents = []
    const duplicates = []

    for (const file of files) {
      const fileHash = crypto.createHash('sha256').update(file.buffer).digest('hex')

      if (seenHashes.has(fileHash)) {
        duplicates.push({
          originalName: file.originalname,
          fileHash,
          existingDocumentId: null,
        })
        continue
      }

      const existing = await Document.findOne({
        userId: req.userId,
        courseId,
        type,
        fileHash,
        status: { $ne: 'failed' },
      })
      if (existing) {
        duplicates.push({
          originalName: file.originalname,
          fileHash,
          existingDocumentId: existing._id,
        })
        continue
      }

      seenHashes.add(fileHash)

      const needsAiExtraction = ['notes', 'pyq'].includes(type)

      let doc
      try {
        doc = await Document.create({
          userId: req.userId,
          courseId,
          type,
          originalName: file.originalname,
          mimeType: file.mimetype,
          size: file.size,
          fileHash: needsAiExtraction ? null : fileHash,
          status: 'pending',
        })
      } catch (err) {
        if (err?.code === 11000) {
          duplicates.push({
            originalName: file.originalname,
            fileHash,
            existingDocumentId: null,
          })
          continue
        }
        throw err
      }

      if (needsAiExtraction) {
        try {
          const indexed = await forwardPdf({
            kind: type,
            courseId,
            userId: req.userId,
            file,
          })
          doc.fileHash = fileHash
          doc.status = 'completed'
          doc.progress = 100
          doc.chunkCount = indexed.chunks_indexed || 0
          doc.pageCount = indexed.page_count || 0
          await doc.save()
        } catch (err) {
          if (err?.code === 11000) {
            await Document.deleteOne({ _id: doc._id })
            duplicates.push({
              originalName: file.originalname,
              fileHash,
              existingDocumentId: null,
            })
            continue
          }
          doc.status = 'failed'
          doc.error = err.message
          doc.fileHash = null
          await doc.save()
        }
      }

      documents.push(doc)
    }

    const readiness = await getCourseDocumentReadiness(req.userId, courseId)
    if (documents.length === 0 && duplicates.length > 0) {
      return res.status(409).json({
        error: 'Duplicate document(s) already uploaded',
        documents,
        duplicates,
        readiness,
      })
    }

    res.status(201).json({ documents, duplicates, readiness })
  } catch (error) {
    next(error)
  }
}

export async function listDocuments(req, res, next) {
  try {
    const { courseId, type, page, limit } = req.query
    const query = { userId: req.userId }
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
}

export async function getReadiness(req, res, next) {
  try {
    const course = await Course.findOne({ _id: req.params.courseId, userId: req.userId })
    if (!course) {
      return res.status(404).json({ error: 'Subject not found' })
    }
    const readiness = await getCourseDocumentReadiness(req.userId, req.params.courseId)
    res.json(readiness)
  } catch (error) {
    next(error)
  }
}

export async function getDocumentById(req, res, next) {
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
}

export async function deleteDocument(req, res, next) {
  try {
    const document = await Document.findOneAndDelete({
      _id: req.params.documentId,
      userId: req.userId,
    })
    if (!document) {
      return res.status(404).json({ error: 'Document not found' })
    }
    res.json({ message: 'Document deleted' })
  } catch (error) {
    next(error)
  }
}
