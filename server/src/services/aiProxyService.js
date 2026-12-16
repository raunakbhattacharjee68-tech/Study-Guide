import fs from 'fs/promises'

const endpoints = {
  notes: '/api/v1/ingestion/upload-notes',
  pyq: '/api/v1/ingestion/upload-pyq',
}

const AI_TIMEOUT_MS = Number(process.env.AI_SERVICE_TIMEOUT_MS || 60000)
const AI_UPLOAD_TIMEOUT_MS = Number(process.env.AI_UPLOAD_TIMEOUT_MS || 180000)

function buildInternalHeaders(extra = {}) {
  const headers = { ...extra }
  if (process.env.INTERNAL_API_SECRET) {
    headers['X-Internal-Token'] = process.env.INTERNAL_API_SECRET
  }
  return headers
}

async function fetchWithTimeout(url, options, timeoutMs) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    return await fetch(url, { ...options, signal: controller.signal })
  } catch (err) {
    if (err.name === 'AbortError') {
      const timeoutErr = new Error(`AI service request timed out after ${timeoutMs}ms`)
      timeoutErr.statusCode = 504
      throw timeoutErr
    }
    const networkErr = new Error(`AI service unreachable: ${err.message}`)
    networkErr.statusCode = 502
    throw networkErr
  } finally {
    clearTimeout(timer)
  }
}

export async function forwardPdf({ kind, courseId, userId, file }) {
  const path = endpoints[kind]
  if (!path) {
    const err = new Error(`Unknown upload kind: ${kind}`)
    err.statusCode = 400
    throw err
  }
  if (!file) {
    const err = new Error('PDF file is required')
    err.statusCode = 400
    throw err
  }

  const bytes = file.buffer || (await fs.readFile(file.path))
  const form = new FormData()
  form.append(
    'file',
    new Blob([bytes], { type: file.mimetype || 'application/pdf' }),
    file.originalname
  )
  form.append('course_id', String(courseId))
  form.append('user_id', String(userId))

  const base = process.env.AI_SERVICE_URL || 'http://localhost:8000'
  let response
  try {
    response = await fetchWithTimeout(
      `${base}${path}`,
      { method: 'POST', headers: buildInternalHeaders(), body: form },
      AI_UPLOAD_TIMEOUT_MS
    )
  } finally {
    if (file.path) {
      await fs.unlink(file.path).catch(() => {})
    }
  }

  if (!response.ok) {
    const detail = await response.text()
    const error = new Error(detail || `AI service upload failed (${response.status})`)
    error.statusCode = response.status
    throw error
  }

  return response.json()
}

export async function callAiService(path, { method = 'POST', body, timeoutMs = AI_TIMEOUT_MS } = {}) {
  const base = process.env.AI_SERVICE_URL || 'http://localhost:8000'
  const options = {
    method,
    headers: buildInternalHeaders({ 'Content-Type': 'application/json' }),
  }
  if (body !== undefined) {
    options.body = JSON.stringify(body)
  }

  const response = await fetchWithTimeout(`${base}${path}`, options, timeoutMs)
  if (!response.ok) {
    const detail = await response.text()
    const error = new Error(detail || `AI service request failed (${response.status})`)
    error.statusCode = response.status
    throw error
  }

  return response.json()
}

export function studyRoomChat({
  userId,
  courseId,
  sessionId,
  message,
  context = {},
  syllabusText = '',
  subjectName = '',
}) {
  return callAiService('/api/v1/agents/study-room', {
    body: {
      user_id: String(userId),
      course_id: String(courseId),
      session_id: String(sessionId || 'default'),
      message,
      context: {
        ...context,
        syllabus_text: syllabusText || '',
        subject_name: subjectName || '',
      },
    },
  })
}

export function studyRoomWrapUp({
  userId,
  courseId,
  sessionId,
  mistakeLog,
  syllabusText = '',
  subjectName = '',
}) {
  const context = {
    action: 'wrap_up',
    syllabus_text: syllabusText || '',
    subject_name: subjectName || '',
  }
  if (Array.isArray(mistakeLog)) {
    context.mistake_log = mistakeLog
  }
  return callAiService('/api/v1/agents/study-room', {
    body: {
      user_id: String(userId),
      course_id: String(courseId),
      session_id: String(sessionId || 'default'),
      message: 'Wrap up session',
      context,
    },
  })
}

export function generateQuizDrill({
  userId,
  courseId,
  topic = '',
  numQuestions = 5,
  syllabusText = '',
  subjectName = '',
  hasPyq,
}) {
  return callAiService('/api/v1/agents/quizmaster', {
    body: {
      user_id: String(userId),
      course_id: String(courseId),
      message: topic || 'Generate exam drill',
      context: {
        action: 'generate',
        topic,
        num_questions: numQuestions,
        syllabus_text: syllabusText || '',
        subject_name: subjectName || '',
        ...(hasPyq !== undefined ? { has_pyq: Boolean(hasPyq) } : {}),
      },
    },
  })
}

export function gradeQuizDrill({
  userId,
  courseId,
  sessionId,
  submissions,
  syllabusText = '',
  subjectName = '',
}) {
  return callAiService('/api/v1/agents/quizmaster', {
    body: {
      user_id: String(userId),
      course_id: String(courseId),
      session_id: String(sessionId || 'default'),
      message: 'Grade quiz drill',
      context: {
        action: 'grade',
        submissions,
        syllabus_text: syllabusText || '',
        subject_name: subjectName || '',
      },
    },
  })
}

export function getExamPriority({ userId, courseId }) {
  return callAiService(
    `/api/v1/mastery/exam-priority/${encodeURIComponent(String(userId))}/${encodeURIComponent(String(courseId))}`,
    { method: 'GET' }
  )
}

export function verifyClaim({ userId, courseId, claim, context = '' }) {
  return callAiService('/api/v1/verification/verify', {
    body: {
      user_id: String(userId),
      course_id: String(courseId),
      claim,
      context,
    },
  })
}

export function extractSyllabusTopics({ userId, courseId, syllabusText }) {
  return callAiService('/api/v1/ingestion/extract-syllabus', {
    body: {
      user_id: String(userId),
      course_id: String(courseId),
      syllabus_text: syllabusText || '',
    },
  })
}

export function generateDocumentSummary({
  userId,
  courseId,
  mode = 'summary',
  documents = [],
  syllabusText = '',
  subjectName = '',
}) {
  return callAiService('/api/v1/agents/summarizer/documents', {
    body: {
      user_id: String(userId),
      course_id: String(courseId),
      mode,
      documents,
      syllabus_text: syllabusText || '',
      subject_name: subjectName || '',
    },
    timeoutMs: Math.max(AI_TIMEOUT_MS, 120000),
  })
}
