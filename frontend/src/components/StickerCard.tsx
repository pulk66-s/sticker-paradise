import { Link } from 'react-router-dom'
import type { Sticker } from '../api'
import { formatCents, toCents } from '../money'
import StickerArt from './StickerArt'

export default function StickerCard({ sticker, fromCents, children }: {
  sticker: Sticker
  /** Cheapest size + material, without the sticker's own base price. */
  fromCents?: number
  children?: React.ReactNode
}) {
  return (
    <article className="sticker-card">
      <Link to={`/stickers/${sticker.id}`} className="sticker-card-link">
        <StickerArt imageKey={sticker.image_key} alt={sticker.title} />
        <h3>{sticker.title}</h3>
        {fromCents !== undefined && (
          <p className="price">from {formatCents(fromCents + toCents(sticker.base_price))}</p>
        )}
      </Link>
      {children}
    </article>
  )
}
