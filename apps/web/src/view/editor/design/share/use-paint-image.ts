import { useEffect, useState } from 'react'
import { DEFAULT_FILL_IMAGE } from 'src/shared/assets'
import { useGlobalServices } from 'src/view/hooks/use-services'

export const usePaintImage = (fill: S.Fill) => {
  const { imageMgr } = useGlobalServices()
  const key = fill.type === 'image' ? fill.url || DEFAULT_FILL_IMAGE : undefined
  const [loaded, setLoaded] = useState<{ key: string; src: string }>()

  useEffect(() => {
    if (!key || imageMgr.getImage(key)) return
    let active = true
    void imageMgr.getImageAsync(key).then((image) => {
      if (active && image) setLoaded({ key, src: image.image.src })
    })
    return () => {
      active = false
    }
  }, [imageMgr, key])

  if (!key) return
  return (
    imageMgr.getImage(key)?.image.src ??
    (loaded?.key === key ? loaded.src : undefined)
  )
}
