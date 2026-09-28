import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { Api, ApiError, type CartItem } from '../api'
import { formatCents, toCents } from '../money'
import StickerArt from '../components/StickerArt'
import ErrorNote from '../components/ErrorNote'

async function anySticker(id: number) {
  try {
    return await Api.sticker(id)
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return Api.mySticker(id)
    throw error
  }
}

export default function Cart() {
  const queryClient = useQueryClient()
  const cart = useQuery({ queryKey: ['cart'], queryFn: Api.cart })
  const sizes = useQuery({ queryKey: ['sizes'], queryFn: Api.sizes })
  const materials = useQuery({ queryKey: ['materials'], queryFn: Api.materials })
  const stickerIds = [...new Set(cart.data?.map((item) => item.sticker_id) ?? [])]
  const stickers = useQueries({
    queries: stickerIds.map((id) => ({ queryKey: ['sticker', id, true], queryFn: () => anySticker(id) })),
  })
  const stickerById = new Map(stickers.flatMap((q) => (q.data ? [[q.data.id, q.data] as const] : [])))

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['cart'] })
  const update = useMutation({ mutationFn: Api.updateCartItem, onSuccess: refresh })
  const remove = useMutation({ mutationFn: Api.removeCartItem, onSuccess: refresh })
  const checkout = useMutation({
    mutationFn: Api.checkout,
    onSuccess: ({ checkout_url }) => window.location.assign(checkout_url),
    onSettled: () => {
      refresh()
      queryClient.invalidateQueries({ queryKey: ['orders'] })
    },
  })

  const unitCents = (item: CartItem) => {
    const sticker = stickerById.get(item.sticker_id)
    const size = sizes.data?.find((s) => s.id === item.size_id)
    const material = materials.data?.find((m) => m.id === item.material_id)
    return sticker && size && material
      ? toCents(sticker.base_price) + toCents(size.price) + toCents(material.surcharge)
      : undefined
  }
  const subtotal = cart.data?.reduce((sum, item) => sum + (unitCents(item) ?? 0) * item.quantity, 0) ?? 0

  if (cart.error) return <ErrorNote error={cart.error} />
  if (!cart.data) return <p className="empty">Loading your cart…</p>
  if (cart.data.length === 0) {
    return <p className="empty">Your cart is empty. <Link to="/">Find something to stick</Link>.</p>
  }

  return (
    <div className="cart">
      <section className="section-head"><h1>Cart</h1></section>
      <ul className="cart-lines">
        {cart.data.map((item) => {
          const sticker = stickerById.get(item.sticker_id)
          const unit = unitCents(item)
          return (
            <li key={item.id} className="cart-line">
              {sticker && <StickerArt imageKey={sticker.image_key} alt={sticker.title} size="sm" />}
              <div className="cart-line-info">
                <Link to={`/stickers/${item.sticker_id}`}><strong>{sticker?.title ?? '…'}</strong></Link>
                <span className="muted">
                  {sizes.data?.find((s) => s.id === item.size_id)?.label} ·{' '}
                  {materials.data?.find((m) => m.id === item.material_id)?.label}
                </span>
              </div>
              <input className="qty" type="number" min={1} max={1000} value={item.quantity} aria-label="Quantity"
                onChange={(e) => {
                  const quantity = Math.max(1, Math.min(1000, Number(e.target.value) || 1))
                  update.mutate({ ...item, quantity })
                }} />
              <span className="price">{unit !== undefined ? formatCents(unit * item.quantity) : '—'}</span>
              <button className="link danger" onClick={() => remove.mutate(item.id)} aria-label="Remove">✕</button>
            </li>
          )
        })}
      </ul>
      <div className="cart-summary">
        <div><span className="muted">Subtotal</span> <strong className="price big">{formatCents(subtotal)}</strong></div>
        <p className="muted small">Final prices are confirmed at checkout. You'll pay on a secure Stripe page.</p>
        <button className="button wide" disabled={checkout.isPending} onClick={() => checkout.mutate()}>
          {checkout.isPending ? 'Preparing checkout…' : 'Checkout'}
        </button>
        <ErrorNote error={checkout.error ?? update.error ?? remove.error} />
      </div>
    </div>
  )
}
