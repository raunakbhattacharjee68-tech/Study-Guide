import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  forwardPdf,
  generateDocumentSummary,
  generateQuizDrill,
  getExamPriority,
  gradeQuizDrill,
  studyRoomChat,
  studyRoomWrapUp,
  verifyClaim,
} from '../src/services/aiProxyService.js'

describe('aiProxyService', () => {
  const originalFetch = global.fetch

  afterEach(() => {
    global.fetch = originalFetch
    vi.restoreAllMocks()
  })

  function mockJsonFetch(payload, status = 200) {
    const fn = vi.fn().mockResolvedValue({
      ok: status >= 200 && status < 300,
      status,
      json: async () => payload,
      text: async () => JSON.stringify(payload),
    })
    global.fetch = fn
    return fn
  }

  it('calls Study Room chat endpoint with snake_case payload', async () => {
    const fetchMock = mockJsonFetch({ agent: 'tutor', response: 'TCP uses 3-way handshake.' })
    const res = await studyRoomChat({
      userId: 'u1',
      courseId: 'c1',
      sessionId: 's1',
      message: 'How does TCP connect?',
    })

    expect(res.agent).toBe('tutor')
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toMatch(/\/api\/v1\/agents\/study-room$/)
    expect(init.method).toBe('POST')
    expect(JSON.parse(init.body)).toEqual({
      user_id: 'u1',
      course_id: 'c1',
      session_id: 's1',
      message: 'How does TCP connect?',
      context: {
        syllabus_text: '',
        subject_name: '',
      },
    })
  })

  it('calls Study Room wrap-up with action=wrap_up', async () => {
    const fetchMock = mockJsonFetch({ agent: 'summarizer', response: '# Cheat Sheet' })
    const res = await studyRoomWrapUp({
      userId: 'u1',
      courseId: 'c1',
      sessionId: 's1',
    })

    expect(res.response).toBe('# Cheat Sheet')
    const body = JSON.parse(fetchMock.mock.calls[0][1].body)
    expect(body.context.action).toBe('wrap_up')
  })

  it('calls Quizmaster generate and grade endpoints', async () => {
    const fetchMock = mockJsonFetch({ agent: 'quizmaster', questions: [] })
    await generateQuizDrill({ userId: 'u1', courseId: 'c1', topic: 'SQL', numQuestions: 5 })
    const genBody = JSON.parse(fetchMock.mock.calls[0][1].body)
    expect(genBody.context).toEqual({
      action: 'generate',
      topic: 'SQL',
      num_questions: 5,
      syllabus_text: '',
      subject_name: '',
    })

    await gradeQuizDrill({
      userId: 'u1',
      courseId: 'c1',
      sessionId: 's1',
      submissions: [{ question_id: 'q1', topic: 'SQL', question: 'Q?', user_answer: 'A' }],
    })
    const gradeBody = JSON.parse(fetchMock.mock.calls[1][1].body)
    expect(gradeBody.context.action).toBe('grade')
    expect(gradeBody.context.submissions).toHaveLength(1)
  })

  it('calls PYQ Ranker exam-priority GET endpoint and Verifier POST endpoint', async () => {
    const fetchMock = mockJsonFetch({ rankings: [] })
    await getExamPriority({ userId: 'u1', courseId: 'c1' })
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/api\/v1\/mastery\/exam-priority\/u1\/c1$/)
    expect(fetchMock.mock.calls[0][1].method).toBe('GET')

    await verifyClaim({ userId: 'u1', courseId: 'c1', claim: 'UDP is reliable' })
    expect(fetchMock.mock.calls[1][0]).toMatch(/\/api\/v1\/verification\/verify$/)
  })

  it('forwards notes and pyq PDFs to ingestion endpoints and rejects syllabus PDFs', async () => {
    const fetchMock = mockJsonFetch({ chunks_indexed: 3 })
    const file = { originalname: 'doc.pdf', buffer: Buffer.from('%PDF-1.4') }

    await forwardPdf({ kind: 'notes', courseId: 'c1', userId: 'u1', file })
    await forwardPdf({ kind: 'pyq', courseId: 'c1', userId: 'u1', file })

    expect(fetchMock.mock.calls[0][0]).toMatch(/\/api\/v1\/ingestion\/upload-notes$/)
    expect(fetchMock.mock.calls[1][0]).toMatch(/\/api\/v1\/ingestion\/upload-pyq$/)

    await expect(
      forwardPdf({ kind: 'syllabus', courseId: 'c1', userId: 'u1', file })
    ).rejects.toThrow(/Unknown upload kind: syllabus/)
  })

  it('calls Summarizer documents endpoint for PDF summaries and formula sheets', async () => {
    const fetchMock = mockJsonFetch({
      agent: 'summarizer',
      mode: 'formulas',
      markdown: '# Formula Sheet',
      documents_processed: [{ document_id: 'lec1', title: 'lec1.pdf', chunk_count: 4 }],
      chunk_count: 4,
    })

    const res = await generateDocumentSummary({
      userId: 'u1',
      courseId: 'c1',
      mode: 'formulas',
      documents: [{ document_id: 'lec1', file_hash: 'abc', title: 'lec1.pdf' }],
      syllabusText: 'Unit 1',
      subjectName: 'Algorithms',
    })

    expect(res.markdown).toBe('# Formula Sheet')
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/api\/v1\/agents\/summarizer\/documents$/)
    const body = JSON.parse(fetchMock.mock.calls[0][1].body)
    expect(body).toEqual({
      user_id: 'u1',
      course_id: 'c1',
      mode: 'formulas',
      documents: [{ document_id: 'lec1', file_hash: 'abc', title: 'lec1.pdf' }],
      syllabus_text: 'Unit 1',
      subject_name: 'Algorithms',
    })
  })
})
