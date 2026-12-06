import { Routes, Route, Navigate } from 'react-router-dom'
import { useAuth } from './context/AuthContext'
import Layout from './components/layout/Layout'
import Login from './pages/auth/Login'
import Register from './pages/auth/Register'
import Dashboard from './pages/dashboard/Dashboard'
import StudyRoom from './pages/study-room/StudyRoom'
import QuizArena from './pages/quiz-arena/QuizArena'
import Ingestion from './pages/ingestion/Ingestion'
import Settings from './pages/settings/Settings'
import { PrivateRoute } from './components/auth/PrivateRoute'

function App() {
  const { isAuthenticated } = useAuth()

  return (
    <Routes>
      {/* Public routes */}
      <Route path="/login" element={isAuthenticated ? <Navigate to="/dashboard" replace /> : <Login />} />
      <Route path="/register" element={isAuthenticated ? <Navigate to="/dashboard" replace /> : <Register />} />

      {/* Protected routes */}
      <Route element={<PrivateRoute><Layout /></PrivateRoute>}>
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/study-room/:sessionId?" element={<StudyRoom />} />
        <Route path="/quiz-arena/:sessionId?" element={<QuizArena />} />
        <Route path="/ingestion" element={<Ingestion />} />
        <Route path="/settings" element={<Settings />} />
      </Route>

      {/* Redirect root */}
      <Route path="/" element={<Navigate to="/dashboard" replace />} />
      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
  )
}

export default App