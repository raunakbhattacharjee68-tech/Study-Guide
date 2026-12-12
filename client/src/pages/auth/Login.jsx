import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AlertCircle, ArrowRight } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import GoogleSignInButton from '../../components/auth/GoogleSignInButton'

export default function Login() {
  const navigate = useNavigate()
  const { login } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      await login(email, password)
      navigate('/app')
    } catch (err) {
      setError(err.response?.data?.error || 'Sign in failed. Check your credentials and try again.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="auth-shell">
      <aside className="auth-aside">
        <Link className="wordmark wordmark--inv" to="/">
          StudyGroup<span>AI</span>
        </Link>
        <div>
          <h2>Pick up each subject right where you left off.</h2>
          <p>
            Your text syllabi, lecture notes, past papers, study chats, and graded quizzes stay
            organized separately for every subject.
          </p>
        </div>
        <span style={{ fontSize: 13, color: 'var(--p-inv-muted)' }}>
          © {new Date().getFullYear()} StudyGroup AI
        </span>
      </aside>

      <main className="auth-main">
        <div className="auth-card">
          <h1>Sign in</h1>
          <p>Access your subjects, Study Room, and Exam & Quiz Arena.</p>

          <GoogleSignInButton text="signin_with" />

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 12,
              margin: '20px 0',
              fontSize: 13,
              color: 'var(--p-muted)',
            }}
          >
            <span style={{ flex: 1, height: 1, background: 'var(--p-line)' }} />
            <span>or sign in with email</span>
            <span style={{ flex: 1, height: 1, background: 'var(--p-line)' }} />
          </div>

          {error && (
            <div className="alert-box alert-box--err" role="alert">
              <AlertCircle size={16} />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit}>
            <div className="field-group">
              <label htmlFor="email">Email</label>
              <input
                id="email"
                type="email"
                className="field-input"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@university.edu"
                required
              />
            </div>

            <div className="field-group">
              <label htmlFor="password">Password</label>
              <input
                id="password"
                type="password"
                className="field-input"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                required
              />
            </div>

            <button
              type="submit"
              className="btn btn--primary"
              disabled={loading}
              style={{ width: '100%', marginTop: 8 }}
            >
              {loading ? 'Signing in...' : 'Sign in'}
              {!loading && <ArrowRight size={16} className="btn-arrow" />}
            </button>
          </form>

          <p style={{ marginTop: 20, marginBottom: 0, fontSize: 14, color: 'var(--p-muted)', textAlign: 'center' }}>
            New to StudyGroup AI?{' '}
            <Link to="/register" style={{ color: 'var(--p-accent)', fontWeight: 500 }}>
              Create account
            </Link>
          </p>
        </div>
      </main>
    </div>
  )
}
