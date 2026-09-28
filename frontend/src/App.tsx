import { Navigate, NavLink, Route, Routes, useLocation } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { Api } from './api'
import { useSession } from './session'
import Shop from './pages/Shop'
import StickerPage from './pages/StickerPage'
import Create from './pages/Create'
import MyStickers from './pages/MyStickers'
import Cart from './pages/Cart'
import Orders from './pages/Orders'
import OrderPage from './pages/OrderPage'
import Login from './pages/Login'
import Admin from './pages/Admin'

function RequireSession({ children }: { children: ReactNode }) {
  const { signedIn } = useSession()
  const location = useLocation()
  return signedIn ? children : <Navigate to={`/login?next=${encodeURIComponent(location.pathname)}`} replace />
}

function Header() {
  const { user, signedIn, logout } = useSession()
  const cart = useQuery({ queryKey: ['cart'], queryFn: Api.cart, enabled: signedIn })
  const count = cart.data?.reduce((sum, item) => sum + item.quantity, 0) ?? 0

  return (
    <header className="site-header">
      <NavLink to="/" className="brand">
        <span className="brand-mark" aria-hidden>✦</span> Sticker Paradise
      </NavLink>
      <nav className="nav">
        <NavLink to="/" end>Shop</NavLink>
        <NavLink to="/community">Community</NavLink>
        <NavLink to="/create">Create</NavLink>
        {signedIn && <NavLink to="/me/stickers">My stickers</NavLink>}
        {signedIn && <NavLink to="/orders">Orders</NavLink>}
      </nav>
      <div className="nav-end">
        <NavLink to="/cart" className="cart-link">
          Cart{count > 0 && <span className="badge">{count}</span>}
        </NavLink>
        {signedIn ? (
          <details className="account">
            <summary>{user?.name}</summary>
            <div className="account-menu">
              <NavLink to="/admin">Admin</NavLink>
              <button type="button" className="link" onClick={logout}>Sign out</button>
            </div>
          </details>
        ) : (
          <NavLink to="/login" className="button small">Sign in</NavLink>
        )}
      </div>
    </header>
  )
}

export default function App() {
  return (
    <>
      <Header />
      <main className="page">
        <Routes>
          <Route path="/" element={<Shop kind="catalog" />} />
          <Route path="/community" element={<Shop kind="community" />} />
          <Route path="/stickers/:id" element={<StickerPage />} />
          <Route path="/create" element={<RequireSession><Create /></RequireSession>} />
          <Route path="/me/stickers" element={<RequireSession><MyStickers /></RequireSession>} />
          <Route path="/cart" element={<RequireSession><Cart /></RequireSession>} />
          <Route path="/orders" element={<RequireSession><Orders /></RequireSession>} />
          <Route path="/orders/:id" element={<RequireSession><OrderPage /></RequireSession>} />
          <Route path="/admin" element={<RequireSession><Admin /></RequireSession>} />
          <Route path="/login" element={<Login />} />
          <Route path="*" element={<p className="empty">This page peeled off. <NavLink to="/">Back to the shop</NavLink></p>} />
        </Routes>
      </main>
      <footer className="site-footer">Made with Trust · stickers printed with love</footer>
    </>
  )
}
