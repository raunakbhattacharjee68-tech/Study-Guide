const streamBase = () => import.meta.env.VITE_AI_STREAM_URL || 'http://localhost:8000'

function authHeaders() {
  const token = localStorage.getItem('token')
  return {
    'Content-Type': 'application/json',
    Accept: 'text/event-stream',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  }
}

/**
 * Read a Server-Sent Events response and yield each `data:` payload.
 */
export async function* readSse(response) {
  if (!response.ok || !response.body) {
    const detail = await response.text().catch(() => '')
    throw new Error(detail || `Stream failed (${response.status})`)
  }

  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''

  while (true) {
    const { value, done } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })

    const chunks = buffer.split('\n\n')
    buffer = chunks.pop() ?? ''

    for (const chunk of chunks) {
      const data = chunk
        .split('\n')
        .filter((line) => line.startsWith('data:'))
        .map((line) => line.slice(5).trim())
        .join('\n')
      if (!data || data === '[DONE]') continue
      try {
        yield JSON.parse(data)
      } catch {
        yield { token: data }
      }
    }
  }
}

export async function streamStudyRoom(body, { signal } = {}) {
  const response = await fetch(`${streamBase()}/api/v1/study-room/stream`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify(body),
    signal,
  })
  return readSse(response)
}

export async function streamTutor(body, { signal } = {}) {
  const response = await fetch(`${streamBase()}/api/v1/tutor/stream`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify(body),
    signal,
  })
  return readSse(response)
}

export async function streamQuiz(body, { signal } = {}) {
  const response = await fetch(`${streamBase()}/api/v1/quiz-arena/run`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify(body),
    signal,
  })
  return readSse(response)
}
