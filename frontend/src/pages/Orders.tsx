import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { Api } from '../api'
import { statusLabel } from '../labels'
import { formatAmount } from '../money'
import ErrorNote from '../components/ErrorNote'

export default function Orders() {
  const orders = useQuery({ queryKey: ['orders'], queryFn: Api.orders })
  const sorted = [...(orders.data ?? [])].sort((a, b) => b.id - a.id)

  return (
    <>
      <section className="section-head"><h1>Orders</h1></section>
      <ErrorNote error={orders.error} />
      {orders.data?.length === 0 && <p className="empty">No orders yet.</p>}
      <ul className="order-list">
        {sorted.map((order) => (
          <li key={order.id}>
            <Link to={`/orders/${order.id}`} className="order-row">
              <strong>Order #{order.id}</strong>
              <span className="muted">{new Date(order.created_at).toLocaleDateString()}</span>
              <span className={`status status-${order.status}`}>{statusLabel[order.status]}</span>
              <span className="price">{formatAmount(order.total, order.currency)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  )
}
