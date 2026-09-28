// Prices arrive as Decimal strings; do display-only arithmetic in cents so
// the cart subtotal never shows float drift. The server always re-prices.

export const toCents = (amount: string | number) => Math.round(Number(amount) * 100)

export function formatCents(cents: number, currency = 'eur') {
  return new Intl.NumberFormat(undefined, { style: 'currency', currency: currency.toUpperCase() }).format(cents / 100)
}

export const formatAmount = (amount: string, currency = 'eur') => formatCents(toCents(amount), currency)
