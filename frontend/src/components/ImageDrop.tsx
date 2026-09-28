import { useEffect, useMemo, useState } from 'react'

const ACCEPTED = ['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml']
const MAX_BYTES = 10 * 1024 * 1024

/** Picks (or drops) one image and shows it as a die-cut sticker preview. */
export default function ImageDrop({ file, onChange }: { file: File | null; onChange: (file: File | null) => void }) {
  const preview = useMemo(() => (file ? URL.createObjectURL(file) : null), [file])
  const [problem, setProblem] = useState<string | null>(null)
  const [dragging, setDragging] = useState(false)

  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview)
  }, [preview])

  function accept(candidate: File | undefined) {
    if (!candidate) return
    if (!ACCEPTED.includes(candidate.type)) return setProblem('Use a PNG, JPEG, WebP or SVG image.')
    if (candidate.size > MAX_BYTES) return setProblem('Images must be 10 MB or smaller.')
    setProblem(null)
    onChange(candidate)
  }

  return (
    <div>
      <label
        className={`image-drop${dragging ? ' dragging' : ''}${preview ? ' has-image' : ''}`}
        onDragOver={(e) => { e.preventDefault(); setDragging(true) }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => { e.preventDefault(); setDragging(false); accept(e.dataTransfer.files[0]) }}
      >
        <input type="file" accept={ACCEPTED.join(',')} onChange={(e) => accept(e.target.files?.[0])} />
        {preview ? (
          <div className="sticker-art sticker-art-lg"><img src={preview} alt="Your sticker preview" /></div>
        ) : (
          <span>
            <strong>Drop your artwork here</strong>
            <br />or click to choose a file · PNG with transparency gives the best die-cut
          </span>
        )}
      </label>
      {problem && <p className="error-note">{problem}</p>}
    </div>
  )
}
