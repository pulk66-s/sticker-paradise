import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { Api, uploadImage } from '../api'
import { formatAmount } from '../money'
import ImageDrop from '../components/ImageDrop'
import ErrorNote from '../components/ErrorNote'
import StickerArt from '../components/StickerArt'

/** Catalog management. Every action is checked server-side against the
 *  `catalog`/`write` permission — without it the API answers 403. */
export default function Admin() {
  return (
    <>
      <section className="section-head">
        <h1>Admin</h1>
        <p>Manage the shop catalog, sizes and materials.</p>
      </section>
      <div className="admin-grid">
        <CatalogAdmin />
        <div className="stack">
          <SizesAdmin />
          <MaterialsAdmin />
        </div>
      </div>
    </>
  )
}

function CatalogAdmin() {
  const queryClient = useQueryClient()
  const catalog = useQuery({ queryKey: ['stickers', 'catalog'], queryFn: Api.catalog })
  const [file, setFile] = useState<File | null>(null)
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [basePrice, setBasePrice] = useState('1.00')
  const done = () => queryClient.invalidateQueries({ queryKey: ['stickers'] })

  const create = useMutation({
    mutationFn: async () => {
      const image_key = await uploadImage(file!)
      await Api.admin.createSticker({ title, description, image_key, visibility: 'catalog', base_price: basePrice })
    },
    onSuccess: () => {
      setFile(null)
      setTitle('')
      setDescription('')
      done()
    },
  })
  const remove = useMutation({ mutationFn: Api.admin.deleteSticker, onSuccess: done })

  function submit(event: FormEvent) {
    event.preventDefault()
    create.mutate()
  }

  return (
    <section className="panel">
      <h2>Catalog</h2>
      <form className="stack" onSubmit={submit}>
        <ImageDrop file={file} onChange={setFile} />
        <label className="field">Title<input value={title} required onChange={(e) => setTitle(e.target.value)} /></label>
        <label className="field">Description<input value={description} onChange={(e) => setDescription(e.target.value)} /></label>
        <label className="field">Design premium (added to size + material)
          <input type="number" step="0.01" min="0" value={basePrice} onChange={(e) => setBasePrice(e.target.value)} />
        </label>
        <button className="button" disabled={!file || !title || create.isPending}>Add to catalog</button>
        <ErrorNote error={create.error ?? remove.error} />
      </form>
      <ul className="admin-list">
        {catalog.data?.map((s) => (
          <li key={s.id}>
            <StickerArt imageKey={s.image_key} alt={s.title} size="sm" />
            <span>{s.title}</span>
            <span className="muted">+{formatAmount(s.base_price)}</span>
            <button className="link danger" onClick={() => confirm(`Remove “${s.title}”?`) && remove.mutate(s.id)}>Remove</button>
          </li>
        ))}
      </ul>
    </section>
  )
}

function SizesAdmin() {
  const queryClient = useQueryClient()
  const sizes = useQuery({ queryKey: ['sizes'], queryFn: Api.sizes })
  const [label, setLabel] = useState('')
  const [mm, setMm] = useState(60)
  const [price, setPrice] = useState('3.00')
  const done = () => queryClient.invalidateQueries({ queryKey: ['sizes'] })
  const create = useMutation({
    mutationFn: () => Api.admin.createSize({ label, width_mm: mm, height_mm: mm, price }),
    onSuccess: () => { setLabel(''); done() },
  })
  const remove = useMutation({ mutationFn: Api.admin.deleteSize, onSuccess: done })

  return (
    <section className="panel">
      <h2>Sizes</h2>
      <ul className="admin-list">
        {sizes.data?.map((s) => (
          <li key={s.id}>
            <span>{s.label}</span>
            <span className="muted">{formatAmount(s.price)}</span>
            <button className="link danger" onClick={() => remove.mutate(s.id)}>Remove</button>
          </li>
        ))}
      </ul>
      <form className="inline-form" onSubmit={(e) => { e.preventDefault(); create.mutate() }}>
        <input placeholder="Label" value={label} required onChange={(e) => setLabel(e.target.value)} />
        <input type="number" min={10} aria-label="Width in mm" value={mm} onChange={(e) => setMm(Number(e.target.value))} />
        <input type="number" step="0.01" min="0" aria-label="Price" value={price} onChange={(e) => setPrice(e.target.value)} />
        <button className="button small">Add</button>
      </form>
      <ErrorNote error={create.error ?? remove.error} />
    </section>
  )
}

function MaterialsAdmin() {
  const queryClient = useQueryClient()
  const materials = useQuery({ queryKey: ['materials'], queryFn: Api.materials })
  const [label, setLabel] = useState('')
  const [surcharge, setSurcharge] = useState('0.50')
  const done = () => queryClient.invalidateQueries({ queryKey: ['materials'] })
  const create = useMutation({
    mutationFn: () => Api.admin.createMaterial({ label, surcharge }),
    onSuccess: () => { setLabel(''); done() },
  })
  const remove = useMutation({ mutationFn: Api.admin.deleteMaterial, onSuccess: done })

  return (
    <section className="panel">
      <h2>Materials</h2>
      <ul className="admin-list">
        {materials.data?.map((m) => (
          <li key={m.id}>
            <span>{m.label}</span>
            <span className="muted">+{formatAmount(m.surcharge)}</span>
            <button className="link danger" onClick={() => remove.mutate(m.id)}>Remove</button>
          </li>
        ))}
      </ul>
      <form className="inline-form" onSubmit={(e) => { e.preventDefault(); create.mutate() }}>
        <input placeholder="Label" value={label} required onChange={(e) => setLabel(e.target.value)} />
        <input type="number" step="0.01" min="0" aria-label="Surcharge" value={surcharge} onChange={(e) => setSurcharge(e.target.value)} />
        <button className="button small">Add</button>
      </form>
      <ErrorNote error={create.error ?? remove.error} />
    </section>
  )
}
