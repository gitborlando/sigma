import { useSyncExternalStore } from 'react'

const compactQuery = '(max-height: 660px)'

const subscribe = (notify: () => void) => {
  const media = window.matchMedia?.(compactQuery)
  media?.addEventListener('change', notify)
  return () => media?.removeEventListener('change', notify)
}

const rowHeight = () => (window.matchMedia?.(compactQuery).matches ? 28 : 32)

export const useCompactRowHeight = (): 28 | 32 =>
  useSyncExternalStore<28 | 32>(subscribe, rowHeight, () => 32)
