import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { authApi } from '../api/gatewayClient'

export default function LoginPage() {
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    try {
      const { data } = await authApi.login({ email, password })
      if (data.token) localStorage.setItem('token', data.token)
      navigate('/dashboard')
    } catch (err) {
      setError(err.response?.data?.message || 'Login failed')
    }
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-4">
      <h1 className="text-2xl font-semibold text-slate-900">Sign in</h1>
      <form onSubmit={handleSubmit} className="mt-6 flex flex-col gap-3">
        <input className="rounded-md border border-slate-300 px-3 py-2" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email" required />
        <input className="rounded-md border border-slate-300 px-3 py-2" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password" required />
        {error && <p className="text-sm text-rose-600">{error}</p>}
        <button type="submit" className="rounded-md bg-slate-900 px-3 py-2 text-white">Continue</button>
      </form>
    </main>
  )
}
