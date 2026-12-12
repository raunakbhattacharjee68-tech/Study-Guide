import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'
import { fileURLToPath } from 'url'

const clientDirectory = path.dirname(fileURLToPath(import.meta.url))
const projectDirectory = path.resolve(clientDirectory, '..')
const serverDirectory = path.resolve(projectDirectory, 'server')

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, projectDirectory, '')
  const clientEnv = loadEnv(mode, clientDirectory, 'VITE_')
  const serverEnv = loadEnv(mode, serverDirectory, '')
  const googleClientId = env.VITE_GOOGLE_CLIENT_ID || clientEnv.VITE_GOOGLE_CLIENT_ID
  const apiTarget = env.VITE_API_URL
    || clientEnv.VITE_API_URL
    || `http://localhost:${serverEnv.PORT || 4000}`

  return {
    plugins: [react()],
    envDir: projectDirectory,
    define: googleClientId
      ? {
          'import.meta.env.VITE_GOOGLE_CLIENT_ID': JSON.stringify(googleClientId),
        }
      : {},
    resolve: {
      alias: {
        '@': path.resolve(clientDirectory, './src'),
        '@components': path.resolve(clientDirectory, './src/components'),
        '@pages': path.resolve(clientDirectory, './src/pages'),
        '@hooks': path.resolve(clientDirectory, './src/hooks'),
        '@context': path.resolve(clientDirectory, './src/context'),
        '@services': path.resolve(clientDirectory, './src/services'),
        '@utils': path.resolve(clientDirectory, './src/utils'),
        '@types': path.resolve(clientDirectory, './src/types'),
        '@assets': path.resolve(clientDirectory, './src/assets'),
      },
    },
    server: {
      port: 3000,
      host: true,
      headers: {
        'Cross-Origin-Opener-Policy': 'same-origin-allow-popups',
      },
      proxy: {
        '/api': {
          target: apiTarget,
          changeOrigin: true,
        },
        '/ai-api': {
          target: env.VITE_AI_SERVICE_URL || clientEnv.VITE_AI_SERVICE_URL || 'http://localhost:8000',
          changeOrigin: true,
          rewrite: (pathname) => pathname.replace(/^\/ai-api/, '/api/v1'),
        },
      },
    },
    build: {
      outDir: 'dist',
      sourcemap: true,
    },
  }
})