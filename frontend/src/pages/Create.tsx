import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { Api, uploadImage, type Visibility } from '../api'
import ImageDrop from '../components/ImageDrop'
import ErrorNote from '../components/ErrorNote'

export default function Create() {
  const [file, setFile] = useState<File | null>(null)
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [visibility, setVisibility] = useState<Visibility>('private')
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  const create = useMutation({
    mutationFn: async () => {
      const image_key = await uploadImage(file!)
      return Api.createSticker({ title, description, image_key, visibility })
    },
    onSuccess: (sticker) => {
      queryClient.invalidateQueries({ queryKey: ['my-stickers'] })
      queryClient.invalidateQueries({ queryKey: ['stickers', 'community'] })
      navigate(`/stickers/${sticker.id}`)
    },
  })

  function submit(event: FormEvent) {
    event.preventDefault()
    if (file && title.trim()) create.mutate()
  }

  return (
    <form className="create" onSubmit={submit}>
      <section className="section-head">
        <h1>Make a sticker</h1>
        <p>Upload your artwork — we trace a white die-cut border around it.</p>
      </section>
      <div className="create-grid">
        <ImageDrop file={file} onChange={setFile} />
        <div className="stack">
          <label className="field">
            Title
            <input value={title} maxLength={80} required onChange={(e) => setTitle(e.target.value)} placeholder="Grumpy toast" />
          </label>
          <label className="field">
            Description <small>(optional)</small>
            <textarea value={description} rows={3} onChange={(e) => setDescription(e.target.value)} />
          </label>
          <fieldset className="choices">
            <legend>Who can see it?</legend>
            <label className={`choice${visibility === 'private' ? ' selected' : ''}`}>
              <input type="radio" name="visibility" checked={visibility === 'private'} onChange={() => setVisibility('private')} />
              Just me
            </label>
            <label className={`choice${visibility === 'community' ? ' selected' : ''}`}>
              <input type="radio" name="visibility" checked={visibility === 'community'} onChange={() => setVisibility('community')} />
              Share with the community
            </label>
          </fieldset>
          <button className="button wide" disabled={!file || !title.trim() || create.isPending}>
            {create.isPending ? 'Uploading…' : 'Create sticker'}
          </button>
          <ErrorNote error={create.error} />
        </div>
      </div>
    </form>
  )
}
