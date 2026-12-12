import axios from 'axios'

const isDev = import.meta.env.DEV

const api = axios.create({
  baseURL: isDev ? '/api' : (import.meta.env.VITE_API_URL || 'https://api.studyguide.ai'),
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json',
  },
})

// Request interceptor for auth
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('token')
    if (token) {
      config.headers.Authorization = `Bearer ${token}`
    }
    if (config.data instanceof FormData) {
      if (typeof config.headers?.delete === 'function') {
        config.headers.delete('Content-Type')
      } else if (config.headers) {
        delete config.headers['Content-Type']
      }
    }
    return config
  },
  (error) => Promise.reject(error)
)

// Response interceptor for error handling
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const requestUrl = error.config?.url || ''
    const isAuthSubmission = ['/auth/login', '/auth/register', '/auth/google']
      .some((path) => requestUrl.endsWith(path))

    if (error.response?.status === 401 && !isAuthSubmission) {
      localStorage.removeItem('token')
      delete api.defaults.headers.common['Authorization']
      window.location.href = '/login'
    }
    return Promise.reject(error)
  }
)

// AI Service API (Python FastAPI)
const aiApi = axios.create({
  baseURL: isDev ? '/ai-api' : (import.meta.env.VITE_AI_API_URL || 'https://ai.studyguide.ai/api/v1'),
  timeout: 120000, // Longer timeout for AI operations
  headers: {
    'Content-Type': 'application/json',
  },
})

aiApi.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('token')
    if (token) {
      config.headers.Authorization = `Bearer ${token}`
    }
    return config
  },
  (error) => Promise.reject(error)
)

export { api, aiApi }
export default api