import crypto from 'crypto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mockForwardPdf = vi.fn()
const mockCourseFindOne = vi.fn()
const mockFindOne = vi.fn()
const mockCreate = vi.fn()
const mockFind = vi.fn()

vi.mock('../src/middleware/auth.js', () => ({
  authMiddleware: (req, _res, next) => {
    req.userId = 'user-1'
    next()
  },
}))

vi.mock('../src/services/aiProxyService.js', () => ({
  forwardPdf: (...args) => mockForwardPdf(...args),
}))

vi.mock('../src/models/Course.js', () => ({
  Course: {
    findOne: (...args) => mockCourseFindOne(...args),
  },
}))

vi.mock('../src/models/Document.js', () => ({
  Document: {
    findOne: (...args) => mockFindOne(...args),
    create: (...args) => mockCreate(...args),
    find: (...args) => mockFind(...args),
  },
}))

const { default: documentsRouter } = await import('../src/routes/documents.js')

function getUploadHandler() {
  const layer = documentsRouter.stack.find(
    (entry) => entry.route?.path === '/upload' && entry.route.methods.post
  )
  return layer.route.stack[layer.route.stack.length - 1].handle
}

async function callUpload({ courseId = 'course-1', type = 'notes', files }) {
  const handler = getUploadHandler()
  const req = {
    userId: 'user-1',
    body: { courseId, type },
    files: files.map(({ name, content }) => ({
      originalname: name,
      mimetype: 'application/pdf',
      size: content.length,
      buffer: content,
    })),
  }

  let statusCode = 200
  let jsonBody = null
  const res = {
    status(code) {
      statusCode = code
      return this
    },
    json(payload) {
      jsonBody = payload
      return this
    },
  }
  const next = vi.fn((err) => {
    if (err) throw err
  })

  await handler(req, res, next)
  return { status: statusCode, body: jsonBody }
}

describe('POST /api/documents/upload', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockCourseFindOne.mockResolvedValue({ _id: 'course-1', name: 'OS', syllabusText: 'Unit 1: Processes' })
    mockFind.mockResolvedValue([{ type: 'notes' }])
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('saves fileHash and pageCount only after extraction succeeds', async () => {
    const pdfBytes = Buffer.from('%PDF-1.4 unique content')
    const expectedHash = crypto.createHash('sha256').update(pdfBytes).digest('hex')
    const savedDoc = {
      _id: 'doc-1',
      fileHash: null,
      pageCount: 0,
      chunkCount: 0,
      save: vi.fn().mockResolvedValue(undefined),
    }

    mockFindOne.mockResolvedValue(null)
    mockCreate.mockResolvedValue(savedDoc)
    mockForwardPdf.mockResolvedValue({ chunks_indexed: 12, page_count: 7 })

    const { status, body } = await callUpload({
      files: [{ name: 'notes.pdf', content: pdfBytes }],
    })

    expect(status).toBe(201)
    expect(mockCreate).toHaveBeenCalledWith(
      expect.objectContaining({ fileHash: null })
    )
    expect(savedDoc.fileHash).toBe(expectedHash)
    expect(savedDoc.pageCount).toBe(7)
    expect(savedDoc.chunkCount).toBe(12)
    expect(savedDoc.save).toHaveBeenCalledTimes(1)
    expect(body.duplicates).toEqual([])
  })

  it('does not save fileHash when PDF extraction fails', async () => {
    const pdfBytes = Buffer.from('%PDF-1.4 failing content')
    const savedDoc = {
      _id: 'doc-2',
      fileHash: null,
      status: 'pending',
      error: null,
      save: vi.fn().mockResolvedValue(undefined),
    }

    mockFindOne.mockResolvedValue(null)
    mockCreate.mockResolvedValue(savedDoc)
    mockForwardPdf.mockRejectedValue(
      new Error('Gemini (gemini-3.1-flash-lite) could not transcribe the PDF: 503 UNAVAILABLE')
    )

    const { status, body } = await callUpload({
      files: [{ name: 'scanned.pdf', content: pdfBytes }],
    })

    expect(status).toBe(201)
    expect(mockCreate).toHaveBeenCalledWith(
      expect.objectContaining({ fileHash: null })
    )
    expect(savedDoc.status).toBe('failed')
    expect(savedDoc.fileHash).toBeNull()
    expect(savedDoc.error).toContain('503 UNAVAILABLE')
    expect(savedDoc.save).toHaveBeenCalledTimes(1)
    expect(body.documents).toHaveLength(1)
  })

  it('rejects duplicate document with 409 and skips MongoDB/Qdrant', async () => {
    const pdfBytes = Buffer.from('%PDF-1.4 duplicate content')
    const expectedHash = crypto.createHash('sha256').update(pdfBytes).digest('hex')

    mockFindOne.mockResolvedValue({ _id: 'existing-doc', fileHash: expectedHash })

    const { status, body } = await callUpload({
      files: [{ name: 'notes.pdf', content: pdfBytes }],
    })

    expect(status).toBe(409)
    expect(mockCreate).not.toHaveBeenCalled()
    expect(mockForwardPdf).not.toHaveBeenCalled()
    expect(body.duplicates).toEqual([
      {
        originalName: 'notes.pdf',
        fileHash: expectedHash,
        existingDocumentId: 'existing-doc',
      },
    ])
  })

  it('rejects syllabus PDF uploads with 400', async () => {
    const pdfBytes = Buffer.from('%PDF-1.4 syllabus content')
    const { status, body } = await callUpload({
      type: 'syllabus',
      files: [{ name: 'syllabus.pdf', content: pdfBytes }],
    })

    expect(status).toBe(400)
    expect(body.error).toMatch(/text/i)
    expect(mockCreate).not.toHaveBeenCalled()
    expect(mockForwardPdf).not.toHaveBeenCalled()
  })
})
