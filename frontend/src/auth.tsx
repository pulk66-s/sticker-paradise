import { useCallback, useMemo, useState, type ReactNode } from 'react'
import { AuthApi, getToken, setToken, type AuthUser } from './api'
import { SessionContext, type Session } from './session'

const USER_KEY = 'sticker-paradise.user'

function storedUser(): AuthUser | null {
  try {
    const raw = localStorage.getItem(USER_KEY)
    return raw && getToken() ? (JSON.parse(raw) as AuthUser) : null
  } catch {
    return null
  }
}

function remember(user: AuthUser | null) {
  try {
    if (user) localStorage.setItem(USER_KEY, JSON.stringify(user))
    else localStorage.removeItem(USER_KEY)
  } catch {
    // ignore — see setToken
  }
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(storedUser)

  const signIn = useCallback((session: { user: AuthUser; token: string }) => {
    setToken(session.token)
    remember(session.user)
    setUser(session.user)
  }, [])

  const logout = useCallback(() => {
    setToken(null)
    remember(null)
    setUser(null)
  }, [])

  const value = useMemo<Session>(
    () => ({
      user,
      signedIn: user !== null,
      login: async (email, password) => signIn(await AuthApi.login(email, password)),
      register: async (name, email, password) => signIn(await AuthApi.register(name, email, password)),
      logout,
    }),
    [user, signIn, logout],
  )

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
}
