import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AlertCircle, ArrowRight } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import GoogleSignInButton from '../../components/auth/GoogleSignInButton'

export default function Register() {
  const navigate = useNavigate()
  const { register } = useAuth()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      await register(name, email, password)
      navigate('/app')
    } catch (err) {
      setError(err.response?.data?.error || 'Could not create account. Please try again.')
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
          <h2>One focused workspace for every subject you take.</h2>
          <p>
            Add each subject with its plain-text syllabus, upload lecture notes and past papers,
            and study with page-cited answers.
          </p>
        </div>
        <span style={{ fontSize: 13, color: 'var(--p-inv-muted)' }}>
          © {new Date().getFullYear()} StudyGroup AI
        </span>
      </aside>

      <main className="auth-main">
        <div className="auth-card">
          <h1>Create account</h1>
          <p>Start organizing your subjects, notes, and exam drills.</p>

          <GoogleSignInButton text="signup_with" />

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
            <span>or sign up with email</span>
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
              <label htmlFor="name">Full name</label>
              <input
                id="name"
                type="text"
                className="field-input"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your name"
                required
              />
            </div>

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
                placeholder="At least 6 characters"
                minLength={6}
                required
              />
            </div>

            <button
              type="submit"
              className="btn btn--primary"
              disabled={loading}
              style={{ width: '100%', marginTop: 8 }}
            >
              {loading ? 'Creating account...' : 'Create account'}
              {!loading && <ArrowRight size={16} className="btn-arrow" />}
            </button>
          </form>

          <p style={{ marginTop: 20, marginBottom: 0, fontSize: 14, color: 'var(--p-muted)', textAlign: 'center' }}>
            Already have an account?{' '}
            <Link to="/login" style={{ color: 'var(--p-accent)', fontWeight: 500 }}>
              Sign in
            </Link>
          </p>
        </div>
      </main>
    </div>
  )
}
