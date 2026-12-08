import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'

const GOOGLE_IDENTITY_SCRIPT = 'https://accounts.google.com/gsi/client'
let googleScriptPromise

function loadGoogleIdentity() {
  if (window.google?.accounts?.id) return Promise.resolve()

  if (!googleScriptPromise) {
    googleScriptPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script')
      script.src = GOOGLE_IDENTITY_SCRIPT
      script.async = true
      script.defer = true
      script.onload = resolve
      script.onerror = () => {
        googleScriptPromise = undefined
        reject(new Error('Google sign-in could not be loaded. Please try again.'))
      }
      document.head.appendChild(script)
    })
  }

  return googleScriptPromise
}

export default function GoogleSignInButton({ text = 'signin_with' }) {
  const buttonRef = useRef(null)
  const credentialHandlerRef = useRef(null)
  const navigate = useNavigate()
  const { loginWithGoogle } = useAuth()
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID

  const handleCredential = useCallback(async (credential) => {
    if (loading) return

    setError('')
    setLoading(true)
    try {
      await loginWithGoogle(credential)
      navigate('/app')
    } catch (loginError) {
      const apiUnavailable = loginError.response?.status === 502 || loginError.code === 'ERR_NETWORK'
      setError(
        apiUnavailable
          ? 'Could not reach the API server. Start the server and make sure MongoDB is available.'
          : loginError.response?.data?.error || 'Google sign-in failed. Please try again.'
      )
    } finally {
      setLoading(false)
    }
  }, [loading, loginWithGoogle, navigate])

  credentialHandlerRef.current = handleCredential

  useEffect(() => {
    let active = true

    if (!clientId) {
      setError('Google sign-in is not configured. Set VITE_GOOGLE_CLIENT_ID to enable it.')
      return () => {
        active = false
      }
    }

    setError('')
    loadGoogleIdentity()
      .then(() => {
        if (!active || !buttonRef.current) return

        window.google.accounts.id.initialize({
          client_id: clientId,
          callback: (response) => {
            if (response.credential) {
              credentialHandlerRef.current?.(response.credential)
            }
          },
        })

        buttonRef.current.replaceChildren()
        window.google.accounts.id.renderButton(buttonRef.current, {
          type: 'standard',
          theme: 'outline',
          size: 'large',
          text,
          shape: 'rectangular',
          logo_alignment: 'left',
          width: Math.min(360, Math.max(200, Math.floor(buttonRef.current.clientWidth))),
        })
      })
      .catch((loadError) => {
        if (active) setError(loadError.message)
      })

    return () => {
      active = false
      buttonRef.current?.replaceChildren()
    }
  }, [clientId, text])

  return (
    <div className="google-signin">
      <div ref={buttonRef} className="google-signin-control" aria-busy={loading} />
      {loading && <span className="google-signin-status" role="status">Signing in...</span>}
      {error && <span className="google-signin-error" role="alert">{error}</span>}
    </div>
  )
}
