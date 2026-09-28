import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { Api } from '../api'
import StickerCard from '../components/StickerCard'
import ErrorNote from '../components/ErrorNote'
import { useStartingPrice } from '../hooks'

export default function MyStickers() {
  const stickers = useQuery({ queryKey: ['my-stickers'], queryFn: Api.myStickers })
  const from = useStartingPrice()
  const queryClient = useQueryClient()
  const remove = useMutation({
    mutationFn: Api.deleteMySticker,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['my-stickers'] })
      queryClient.invalidateQueries({ queryKey: ['stickers'] })
    },
  })

  return (
    <>
      <section className="section-head">
        <h1>My stickers</h1>
        <p>Your designs — private ones are only visible to you.</p>
      </section>
      <ErrorNote error={stickers.error ?? remove.error} />
      {stickers.data?.length === 0 && (
        <p className="empty">No designs yet. <Link to="/create">Make your first sticker</Link>.</p>
      )}
      <div className="sticker-grid">
        {stickers.data?.map((sticker) => (
          <StickerCard key={sticker.id} sticker={sticker} fromCents={from}>
            <div className="card-actions">
              <span className="pill">{sticker.visibility}</span>
              <button className="link danger" disabled={remove.isPending}
                onClick={() => confirm(`Delete “${sticker.title}”?`) && remove.mutate(sticker.id)}>
                Delete
              </button>
            </div>
          </StickerCard>
        ))}
      </div>
    </>
  )
}
