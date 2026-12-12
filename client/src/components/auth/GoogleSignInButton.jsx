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

  useEffect(() => {
    credentialHandlerRef.current = handleCredential
  }, [handleCredential])

  useEffect(() => {
    let active = true
    const container = buttonRef.current

    if (!clientId) {
      return () => {
        active = false
      }
    }

    loadGoogleIdentity()
      .then(() => {
        if (!active || !container) return

        window.google.accounts.id.initialize({
          client_id: clientId,
          callback: (response) => {
            if (response.credential) {
              credentialHandlerRef.current?.(response.credential)
            }
          },
        })

        container.replaceChildren()
        window.google.accounts.id.renderButton(container, {
          type: 'standard',
          theme: 'outline',
          size: 'large',
          text,
          shape: 'rectangular',
          logo_alignment: 'left',
          width: Math.min(360, Math.max(200, Math.floor(container.clientWidth))),
        })
      })
      .catch((loadError) => {
        if (active) setError(loadError.message)
      })

    return () => {
      active = false
      container?.replaceChildren()
    }
  }, [clientId, text])

  const displayError = !clientId
    ? 'Google sign-in is not configured. Set VITE_GOOGLE_CLIENT_ID to enable it.'
    : error

  return (
    <div className="google-signin">
      <div ref={buttonRef} className="google-signin-control" aria-busy={loading} />
      {loading && <span className="google-signin-status" role="status">Signing in...</span>}
      {displayError && <span className="google-signin-error" role="alert">{displayError}</span>}
    </div>
  )
}
