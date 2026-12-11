import fs from 'fs/promises'

const endpoints = {
  notes: '/api/v1/ingestion/upload-notes',
  syllabus: '/api/v1/ingestion/upload-syllabus',
  pyq: '/api/v1/ingestion/upload-pyq',
}

export async function forwardPdf({ kind, courseId, userId, file }) {
  const path = endpoints[kind]
  if (!path) {
    throw new Error(`Unknown upload kind: ${kind}`)
  }
  if (!file) {
    throw new Error('PDF file is required')
  }

  const bytes = file.buffer || (await fs.readFile(file.path))
  const form = new FormData()
  form.append('file', new Blob([bytes], { type: 'application/pdf' }), file.originalname)
  form.append('course_id', String(courseId))
  form.append('user_id', String(userId))

  const base = process.env.AI_SERVICE_URL || 'http://localhost:8000'
  const response = await fetch(`${base}${path}`, { method: 'POST', body: form })
  if (file.path) {
    await fs.unlink(file.path).catch(() => {})
  }

  if (!response.ok) {
    const detail = await response.text()
    throw new Error(detail || `AI service upload failed (${response.status})`)
  }

  return response.json()
}

export async function callAiService(path, { method = 'POST', body } = {}) {
  const base = process.env.AI_SERVICE_URL || 'http://localhost:8000'
  const options = {
    method,
    headers: { 'Content-Type': 'application/json' },
  }
  if (body !== undefined) {
    options.body = JSON.stringify(body)
  }

  const response = await fetch(`${base}${path}`, options)
  if (!response.ok) {
    const detail = await response.text()
    const error = new Error(detail || `AI service request failed (${response.status})`)
    error.statusCode = response.status
    throw error
  }

  return response.json()
}

export function studyRoomChat({ userId, courseId, sessionId, message, context = {} }) {
  return callAiService('/api/v1/agents/study-room', {
    body: {
      user_id: String(userId),
      course_id: String(courseId),
      session_id: String(sessionId || 'default'),
      message,
      context,
    },
  })
}

export function studyRoomWrapUp({ userId, courseId, sessionId, mistakeLog }) {
  const context = { action: 'wrap_up' }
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

export function generateQuizDrill({ userId, courseId, topic = '', numQuestions = 5 }) {
  return callAiService('/api/v1/agents/quizmaster', {
    body: {
      user_id: String(userId),
      course_id: String(courseId),
      message: topic || 'Generate exam drill',
      context: {
        action: 'generate',
        topic,
        num_questions: numQuestions,
      },
    },
  })
}

export function gradeQuizDrill({ userId, courseId, sessionId, submissions }) {
  return callAiService('/api/v1/agents/quizmaster', {
    body: {
      user_id: String(userId),
      course_id: String(courseId),
      session_id: String(sessionId || 'default'),
      message: 'Grade quiz drill',
      context: {
        action: 'grade',
        submissions,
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
