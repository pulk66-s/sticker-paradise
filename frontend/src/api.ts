// Typed client for the generated Trust API (`/api`) and the auth service
// (`/auth`). Decimal amounts arrive as strings ("3.50") — see money.ts.

export type Visibility = 'catalog' | 'community' | 'private'

export interface Sticker {
  id: number
  creator_id: number
  title: string
  description: string
  image_key: string
  visibility: Visibility
  base_price: string
  created_at: string
}

export interface Size {
  id: number
  label: string
  width_mm: number
  height_mm: number
  price: string
}

export interface Material {
  id: number
  label: string
  surcharge: string
}

export interface CartItem {
  id: number
  user_id: number
  sticker_id: number
  size_id: number
  material_id: number
  quantity: number
}

export type OrderStatus = 'pending' | 'paid' | 'failed' | 'canceled' | 'refunded' | 'payment_error'

export interface Order {
  id: number
  user_id: number
  status: OrderStatus
  total: string
  currency: string
  purchase_id: string | null
  checkout_url: string | null
  created_at: string
}

export interface OrderItem {
  id: number
  order_id: number
  sticker_id: number
  title: string
  image_key: string
  size_label: string
  material_label: string
  quantity: number
  unit_price: string
}

export interface AuthUser {
  id: number
  name: string
  email: string
}

export class ApiError extends Error {
  readonly status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

const TOKEN_KEY = 'sticker-paradise.token'

export function getToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY)
  } catch {
    return null
  }
}

export function setToken(token: string | null) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token)
    else localStorage.removeItem(TOKEN_KEY)
  } catch {
    // Private mode / blocked storage: the session just won't survive a reload.
  }
}

/** Use case errors arrive as `{"message": "EmptyCart(\"your cart is empty\")"}`. */
function readableError(status: number, body: unknown): string {
  const raw =
    body && typeof body === 'object' && 'message' in body ? String((body as { message: unknown }).message) : ''
  const quoted = raw.match(/^\w+\("(.*)"\)$/s)
  if (quoted) return quoted[1].replace(/\\"/g, '"')
  if (raw === 'NotFound' || status === 404) return 'Not found.'
  if (status === 401) return 'Please sign in again.'
  if (status === 403) return "You don't have access to this."
  return raw || `Request failed (${status}).`
}

async function request<T>(url: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers)
  if (init.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json')
  const token = getToken()
  if (token) headers.set('Authorization', `Bearer ${token}`)

  const response = await fetch(url, { ...init, headers })
  const text = await response.text()
  const body = text ? JSON.parse(text) : null
  if (!response.ok) throw new ApiError(response.status, readableError(response.status, body))
  return body as T
}

const api = (path: string, init?: RequestInit) => request<unknown>(`/api${path}`, init)
const page = 'limit=100&offset=0'

export const Api = {
  catalog: () => api(`/stickers?${page}`).then((r) => (r as { stickers: Sticker[] }).stickers),
  community: () => api(`/stickers/community?${page}`).then((r) => (r as { stickers: Sticker[] }).stickers),
  sticker: (id: number) => api(`/stickers/${id}`) as Promise<Sticker>,
  myStickers: () => api(`/me/stickers?${page}`).then((r) => (r as { stickers: Sticker[] }).stickers),
  mySticker: (id: number) => api(`/me/stickers/${id}`).then((r) => (r as { sticker: Sticker }).sticker),
  deleteMySticker: (id: number) => api(`/me/stickers/${id}`, { method: 'DELETE' }),
  sizes: () => api(`/sizes?${page}`).then((r) => (r as { sizes: Size[] }).sizes),
  materials: () => api(`/materials?${page}`).then((r) => (r as { materials: Material[] }).materials),

  requestUpload: (contentType: string) =>
    api('/uploads/sticker', { method: 'POST', body: JSON.stringify({ content_type: contentType }) }) as Promise<{
      key: string
      upload_url: string
    }>,
  createSticker: (input: { title: string; description: string; image_key: string; visibility: Visibility }) =>
    api('/stickers', { method: 'POST', body: JSON.stringify(input) }) as Promise<Sticker>,

  cart: () => api(`/cart?${page}`).then((r) => (r as { cart_items: CartItem[] }).cart_items),
  addToCart: (item: Omit<CartItem, 'id' | 'user_id'>) =>
    api('/cart/items', { method: 'POST', body: JSON.stringify(item) }),
  updateCartItem: (item: CartItem) =>
    api(`/cart/items/${item.id}`, { method: 'PUT', body: JSON.stringify(item) }),
  removeCartItem: (id: number) => api(`/cart/items/${id}`, { method: 'DELETE' }),
  checkout: () =>
    api('/checkout', { method: 'POST', body: JSON.stringify({ currency: 'eur' }) }) as Promise<{
      order_id: number
      checkout_url: string
    }>,

  orders: () => api(`/orders?${page}`).then((r) => (r as { orders: Order[] }).orders),
  order: (id: number) => api(`/orders/${id}`).then((r) => (r as { order: Order }).order),
  orderItems: (id: number) =>
    api(`/orders/${id}/items?${page}`).then((r) => (r as { order_items: OrderItem[] }).order_items),
  refreshOrder: (id: number) => api(`/orders/${id}/refresh`, { method: 'POST', body: '{}' }) as Promise<Order>,

  admin: {
    createSticker: (input: {
      title: string
      description: string
      image_key: string
      visibility: Visibility
      base_price: string
    }) => api('/admin/stickers', { method: 'POST', body: JSON.stringify(input) }),
    deleteSticker: (id: number) => api(`/admin/stickers/${id}`, { method: 'DELETE' }),
    createSize: (input: Omit<Size, 'id'>) =>
      api('/admin/sizes', { method: 'POST', body: JSON.stringify({ id: 0, ...input }) }),
    deleteSize: (id: number) => api(`/admin/sizes/${id}`, { method: 'DELETE' }),
    createMaterial: (input: Omit<Material, 'id'>) =>
      api('/admin/materials', { method: 'POST', body: JSON.stringify({ id: 0, ...input }) }),
    deleteMaterial: (id: number) => api(`/admin/materials/${id}`, { method: 'DELETE' }),
  },
}

interface AuthResponse {
  status: 'Success' | 'Error'
  user?: AuthUser
  token?: string
  message?: string
}

async function authCall(path: string, body: object): Promise<{ user: AuthUser; token: string }> {
  const response = await request<AuthResponse>(`/auth/${path}`, { method: 'POST', body: JSON.stringify(body) })
  if (response.status !== 'Success' || !response.user || !response.token) {
    throw new ApiError(400, response.message ?? 'Authentication failed.')
  }
  return { user: response.user, token: response.token }
}

export const AuthApi = {
  login: (email: string, password: string) => authCall('login', { email, password }),
  register: (name: string, email: string, password: string) => authCall('register', { name, email, password }),
}

/** Uploads straight to the bucket with the presigned URL from `requestUpload`. */
export async function uploadImage(file: File): Promise<string> {
  const ticket = await Api.requestUpload(file.type)
  const response = await fetch(ticket.upload_url, {
    method: 'PUT',
    body: file,
    headers: { 'Content-Type': file.type },
  })
  if (!response.ok) throw new ApiError(response.status, 'The image upload failed.')
  return ticket.key
}

const assetBase = import.meta.env.VITE_ASSET_BASE_URL ?? 'http://localhost:9000/stickers'
export const imageUrl = (key: string) => `${assetBase}/${key}`
