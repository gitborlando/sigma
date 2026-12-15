import { themeColor } from 'src/shared/color'

const hue = 280

const root = document.documentElement
root.style.setProperty('--hue', String(hue))
root.style.setProperty('--color', themeColor(70))
root.style.setProperty('--color-light', themeColor(70))
root.style.setProperty('--color-bg', themeColor(93))
root.style.setProperty('--color-bg-half', themeColor(98))
