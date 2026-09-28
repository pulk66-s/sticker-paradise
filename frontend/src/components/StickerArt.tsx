import { imageUrl } from '../api'

/** A sticker image with a white die-cut border traced around its shape. */
export default function StickerArt({ imageKey, src, alt, size = 'md' }: {
  imageKey?: string
  src?: string
  alt: string
  size?: 'sm' | 'md' | 'lg'
}) {
  return (
    <div className={`sticker-art sticker-art-${size}`}>
      <img src={src ?? (imageKey ? imageUrl(imageKey) : '')} alt={alt} loading="lazy" draggable={false} />
    </div>
  )
}
