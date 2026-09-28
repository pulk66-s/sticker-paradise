import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import { Api } from '../api'
import { formatAmount } from '../money'
import StickerArt from '../components/StickerArt'
import ErrorNote from '../components/ErrorNote'
import { statusLabel } from '../labels'

export default function OrderPage() {
  const id = Number(useParams().id)
  const [params] = useSearchParams()
  const justPaid = params.get('paid') === '1'
  const queryClient = useQueryClient()

  const order = useQuery({
    queryKey: ['order', id],
    queryFn: () => Api.order(id),
    // Right after checkout the payment may take a few seconds to settle.
    refetchInterval: (query) => (justPaid && query.state.data?.status === 'pending' ? 3000 : false),
  })
  const items = useQuery({ queryKey: ['order-items', id], queryFn: () => Api.orderItems(id) })
  const refresh = useMutation({
    mutationFn: () => Api.refreshOrder(id),
    onSuccess: (updated) => {
      queryClient.setQueryData(['order', id], updated)
      queryClient.invalidateQueries({ queryKey: ['orders'] })
    },
  })

  // Ask the payment system directly (webhooks can't reach a local API).
  const { mutate } = refresh
  const pending = order.data?.status === 'pending'
  useEffect(() => {
    if (!pending) return
    mutate()
    if (!justPaid) return
    const timer = setInterval(() => mutate(), 4000)
    return () => clearInterval(timer)
  }, [pending, justPaid, mutate])

  if (order.error) return <ErrorNote error={order.error} />
  if (!order.data) return <p className="empty">Loading…</p>
  const o = order.data

  return (
    <div className="order">
      <section className="section-head">
        <h1>Order #{o.id}</h1>
        <span className={`status status-${o.status}`}>{statusLabel[o.status]}</span>
      </section>
      {o.status === 'paid' && justPaid && <p className="success-note">Thank you! Your stickers are headed to the printer.</p>}
      {o.status === 'pending' && o.checkout_url && (
        <p><a className="button" href={o.checkout_url}>Complete payment</a></p>
      )}
      <ErrorNote error={items.error ?? refresh.error} />
      <ul className="cart-lines">
        {items.data?.map((item) => (
          <li key={item.id} className="cart-line">
            <StickerArt imageKey={item.image_key} alt={item.title} size="sm" />
            <div className="cart-line-info">
              <strong>{item.title}</strong>
              <span className="muted">{item.size_label} · {item.material_label}</span>
            </div>
            <span className="muted">× {item.quantity}</span>
            <span className="price">{formatAmount(item.unit_price, o.currency)}</span>
          </li>
        ))}
      </ul>
      <div className="cart-summary">
        <div><span className="muted">Total</span> <strong className="price big">{formatAmount(o.total, o.currency)}</strong></div>
      </div>
    </div>
  )
}
