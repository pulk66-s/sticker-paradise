import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { Api } from '../api'
import StickerCard from '../components/StickerCard'
import ErrorNote from '../components/ErrorNote'
import { useStartingPrice } from '../hooks'

export default function Shop({ kind }: { kind: 'catalog' | 'community' }) {
  const stickers = useQuery({
    queryKey: ['stickers', kind],
    queryFn: kind === 'catalog' ? Api.catalog : Api.community,
  })
  const from = useStartingPrice()

  return (
    <>
      {kind === 'catalog' ? (
        <section className="hero">
          <h1>Stick it <em>everywhere</em>.</h1>
          <p>Die-cut vinyl stickers, printed to order. Pick one from the shop, or turn your own art into a sticker.</p>
          <Link to="/create" className="button">Design your own</Link>
        </section>
      ) : (
        <section className="section-head">
          <h1>Community</h1>
          <p>Designs made and shared by other sticker lovers.</p>
        </section>
      )}
      <ErrorNote error={stickers.error} />
      {stickers.isPending && <p className="empty">Peeling stickers…</p>}
      {stickers.data?.length === 0 && (
        <p className="empty">
          Nothing here yet. <Link to="/create">Be the first to publish one</Link>.
        </p>
      )}
      <div className="sticker-grid">
        {stickers.data?.map((sticker) => <StickerCard key={sticker.id} sticker={sticker} fromCents={from} />)}
      </div>
    </>
  )
}
