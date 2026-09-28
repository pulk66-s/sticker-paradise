import type { OrderStatus } from './api'

export const statusLabel: Record<OrderStatus, string> = {
  pending: 'Awaiting payment',
  paid: 'Paid',
  failed: 'Payment failed',
  canceled: 'Canceled',
  refunded: 'Refunded',
  payment_error: 'Payment unavailable',
}
