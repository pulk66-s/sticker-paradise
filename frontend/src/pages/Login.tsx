import { useState, type FormEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useSession } from '../session'
import ErrorNote from '../components/ErrorNote'

export default function Login() {
  const [params] = useSearchParams()
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<unknown>(null)
  const [busy, setBusy] = useState(false)
  const { login, register } = useSession()
  const navigate = useNavigate()

  async function submit(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    try {
      if (mode === 'login') await login(email, password)
      else await register(name, email, password)
      const next = params.get('next')
      navigate(next?.startsWith('/') ? next : '/')
    } catch (e) {
      setError(e)
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="auth-card" onSubmit={submit}>
      <h1>{mode === 'login' ? 'Welcome back' : 'Join Sticker Paradise'}</h1>
      {params.get('expired') && <p className="muted">Your session expired — please sign in again.</p>}
      {mode === 'register' && (
        <label className="field">Name<input value={name} required onChange={(e) => setName(e.target.value)} autoComplete="name" /></label>
      )}
      <label className="field">Email<input type="email" value={email} required onChange={(e) => setEmail(e.target.value)} autoComplete="email" /></label>
      <label className="field">Password<input type="password" value={password} required minLength={mode === 'register' ? 8 : undefined}
        onChange={(e) => setPassword(e.target.value)} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} /></label>
      <button className="button wide" disabled={busy}>{mode === 'login' ? 'Sign in' : 'Create account'}</button>
      <ErrorNote error={error} />
      <button type="button" className="link" onClick={() => setMode(mode === 'login' ? 'register' : 'login')}>
        {mode === 'login' ? 'New here? Create an account' : 'Already have an account? Sign in'}
      </button>
    </form>
  )
}
