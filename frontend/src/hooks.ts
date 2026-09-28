import { useQuery } from '@tanstack/react-query'
import { Api } from './api'
import { toCents } from './money'

/** Cheapest size + material in cents — a sticker's "from" price minus its own premium. */
export function useStartingPrice() {
  const sizes = useQuery({ queryKey: ['sizes'], queryFn: Api.sizes })
  const materials = useQuery({ queryKey: ['materials'], queryFn: Api.materials })
  if (!sizes.data?.length || !materials.data?.length) return undefined
  return Math.min(...sizes.data.map((s) => toCents(s.price))) + Math.min(...materials.data.map((m) => toCents(m.surcharge)))
}
