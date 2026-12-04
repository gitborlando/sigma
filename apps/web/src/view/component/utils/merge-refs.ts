import type { MutableRefObject, Ref, RefCallback } from 'react'

export function mergeRefs<T>(...refs: (Ref<T> | undefined)[]): RefCallback<T> {
  return (value) => {
    for (const ref of refs) {
      if (typeof ref === 'function') {
        ref(value)
        continue
      }
      if (ref) (ref as MutableRefObject<T | null>).current = value
    }
  }
}
