import { Navigate, Route, Routes } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { PrivateRoute } from '../components/auth/PrivateRoute'
import Login from './auth/Login'
import Register from './auth/Register'
import LandingPage from './LandingPage'
import StudyApp from './StudyApp'

function App() {
  const { isAuthenticated } = useAuth()

  return (
    <Routes>
      <Route path="/" element={<LandingPage />} />
      <Route
        path="/app"
        element={
          <PrivateRoute>
            <StudyApp />
          </PrivateRoute>
        }
      />
      <Route path="/login" element={isAuthenticated ? <Navigate to="/app" replace /> : <Login />} />
      <Route path="/register" element={isAuthenticated ? <Navigate to="/app" replace /> : <Register />} />

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}

export default App
