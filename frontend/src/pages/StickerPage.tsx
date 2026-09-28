import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Api, ApiError } from '../api'
import { useSession } from '../session'
import { formatCents, toCents } from '../money'
import StickerArt from '../components/StickerArt'
import ErrorNote from '../components/ErrorNote'

const visibilityLabel = { catalog: 'Shop original', community: 'Community design', private: 'Private design' }

export default function StickerPage() {
  const id = Number(useParams().id)
  const { signedIn } = useSession()
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  // Private designs are only served by the owner-scoped route.
  const sticker = useQuery({
    queryKey: ['sticker', id, signedIn],
    queryFn: async () => {
      try {
        return await Api.sticker(id)
      } catch (error) {
        if (signedIn && error instanceof ApiError && error.status === 404) return Api.mySticker(id)
        throw error
      }
    },
  })
  const sizes = useQuery({ queryKey: ['sizes'], queryFn: Api.sizes })
  const materials = useQuery({ queryKey: ['materials'], queryFn: Api.materials })

  const [chosenSize, setSizeId] = useState<number>()
  const [chosenMaterial, setMaterialId] = useState<number>()
  const [quantity, setQuantity] = useState(1)
  // Default to the second size (usually the popular medium) and first material.
  const sizeId = chosenSize ?? (sizes.data?.[1] ?? sizes.data?.[0])?.id
  const materialId = chosenMaterial ?? materials.data?.[0]?.id

  const add = useMutation({
    mutationFn: () => Api.addToCart({ sticker_id: id, size_id: sizeId!, material_id: materialId!, quantity }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['cart'] })
      navigate('/cart')
    },
  })

  if (sticker.error) return <ErrorNote error={sticker.error} />
  if (!sticker.data) return <p className="empty">Loading…</p>
  const s = sticker.data
  const size = sizes.data?.find((x) => x.id === sizeId)
  const material = materials.data?.find((x) => x.id === materialId)
  const unit = size && material ? toCents(s.base_price) + toCents(size.price) + toCents(material.surcharge) : undefined

  return (
    <div className="product">
      <div className="product-art">
        <StickerArt imageKey={s.image_key} alt={s.title} size="lg" />
      </div>
      <div className="product-info">
        <span className="pill">{visibilityLabel[s.visibility]}</span>
        <h1>{s.title}</h1>
        {s.description && <p className="lede">{s.description}</p>}

        <fieldset className="choices">
          <legend>Size</legend>
          {sizes.data?.map((x) => (
            <label key={x.id} className={`choice${x.id === sizeId ? ' selected' : ''}`}>
              <input type="radio" name="size" checked={x.id === sizeId} onChange={() => setSizeId(x.id)} />
              {x.label}
            </label>
          ))}
        </fieldset>
        <fieldset className="choices">
          <legend>Material</legend>
          {materials.data?.map((x) => (
            <label key={x.id} className={`choice${x.id === materialId ? ' selected' : ''}`}>
              <input type="radio" name="material" checked={x.id === materialId} onChange={() => setMaterialId(x.id)} />
              {x.label}
              {toCents(x.surcharge) > 0 && <small> +{formatCents(toCents(x.surcharge))}</small>}
            </label>
          ))}
        </fieldset>

        <div className="buy-row">
          <label className="quantity">
            Qty
            <input type="number" min={1} max={1000} value={quantity}
              onChange={(e) => setQuantity(Math.max(1, Math.min(1000, Number(e.target.value) || 1)))} />
          </label>
          <strong className="price big">{unit !== undefined ? formatCents(unit * quantity) : '—'}</strong>
        </div>
        {signedIn ? (
          <button className="button wide" disabled={!unit || add.isPending} onClick={() => add.mutate()}>
            {add.isPending ? 'Adding…' : 'Add to cart'}
          </button>
        ) : (
          <Link className="button wide" to={`/login?next=/stickers/${id}`}>Sign in to order</Link>
        )}
        <ErrorNote error={add.error} />
      </div>
    </div>
  )
}
