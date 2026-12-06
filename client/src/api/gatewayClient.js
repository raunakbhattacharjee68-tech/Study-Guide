import axios from 'axios'

const gatewayClient = axios.create({
  baseURL: import.meta.env.VITE_GATEWAY_URL || 'http://localhost:4000',
})

gatewayClient.interceptors.request.use((config) => {
  const token = localStorage.getItem('token')
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

export const authApi = {
  register: (body) => gatewayClient.post('/api/auth/register', body),
  login: (body) => gatewayClient.post('/api/auth/login', body),
  me: () => gatewayClient.get('/api/auth/me'),
}

export const courseApi = {
  list: () => gatewayClient.get('/api/courses'),
  get: (courseId) => gatewayClient.get(`/api/courses/${courseId}`),
  create: (body) => gatewayClient.post('/api/courses', body),
  update: (courseId, body) => gatewayClient.put(`/api/courses/${courseId}`, body),
  remove: (courseId) => gatewayClient.delete(`/api/courses/${courseId}`),
}

export const uploadApi = {
  notes: (courseId, file) => {
    const form = new FormData()
    form.append('file', file)
    return gatewayClient.post(`/api/courses/${courseId}/upload/notes`, form)
  },
  syllabus: (courseId, file) => {
    const form = new FormData()
    form.append('file', file)
    return gatewayClient.post(`/api/courses/${courseId}/upload/syllabus`, form)
  },
  pyq: (courseId, file) => {
    const form = new FormData()
    form.append('file', file)
    return gatewayClient.post(`/api/courses/${courseId}/upload/pyq`, form)
  },
}

export const masteryApi = {
  graph: (courseId) => gatewayClient.get(`/api/mastery/${courseId}/graph`),
  update: (courseId, body) => gatewayClient.put(`/api/mastery/${courseId}`, body),
  pyqPriority: (courseId) => gatewayClient.get(`/api/mastery/${courseId}/pyq-priority`),
}

export const sessionApi = {
  list: (params) => gatewayClient.get('/api/sessions', { params }),
  get: (sessionId) => gatewayClient.get(`/api/sessions/${sessionId}`),
  create: (body) => gatewayClient.post('/api/sessions', body),
}

export default gatewayClient
