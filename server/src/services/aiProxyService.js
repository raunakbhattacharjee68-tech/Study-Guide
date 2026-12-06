import fs from 'fs/promises'

const endpoints = {
  notes: '/api/v1/upload-notes',
  syllabus: '/api/v1/upload-syllabus',
  pyq: '/api/v1/upload-pyq',
}

export async function forwardPdf({ kind, courseId, userId, file }) {
  const path = endpoints[kind]
  if (!path) {
    throw new Error(`Unknown upload kind: ${kind}`)
  }
  if (!file) {
    throw new Error('PDF file is required')
  }

  const bytes = await fs.readFile(file.path)
  const form = new FormData()
  form.append('file', new Blob([bytes], { type: 'application/pdf' }), file.originalname)
  form.append('course_id', courseId)
  form.append('user_id', userId)

  const base = process.env.AI_SERVICE_URL || 'http://localhost:8000'
  const response = await fetch(`${base}${path}`, { method: 'POST', body: form })
  await fs.unlink(file.path).catch(() => {})

  if (!response.ok) {
    const detail = await response.text()
    throw new Error(detail || `AI service upload failed (${response.status})`)
  }

  return response.json()
}
