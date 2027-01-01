import { Angle, XY } from '@gitborlando/geo'
import Color from 'color'

export type IRGBA = { r: number; g: number; b: number; a: number }

const rgb = (r: number | string, g: number | string, b: number | string) =>
  `rgb(${r},${g},${b})`

const hslRgb = (h: number, s: number, l: number) => Color.hsl(h, s, l).rgb().string()

export const COLOR = {
  random: () => hslRgb(Math.random() * 360, 100, 50),
  white: hslRgb(0, 0, 100),
  black: hslRgb(0, 0, 0),
  gray: rgb(217, 217, 217),
  blue: hslRgb(220, 100, 50),
  pinkRed: hslRgb(280, 100, 50),
}

export const rgba = (r: number, g: number, b: number, a = 1) =>
  `rgba(${r},${g},${b},${a})`

export const rgbaFromObject = (object: IRGBA) =>
  rgba(object.r, object.g, object.b, object.a)

export const rgbToRgba = (rgbString: string, alpha: number) =>
  Color(rgbString).alpha(alpha).rgb().string()

export const readCssColor = (token: string, fallback: string): string => {
  if (typeof document === 'undefined') return fallback

  const rootStyle = getComputedStyle(document.documentElement)
  return rootStyle.getPropertyValue(token).trim() || fallback
}

export const makeLinearGradientCss = ({ start, end, stops }: S.FillLinear) => {
  const degree = Angle.sweep(XY.vector(end, start)) + 90
  return `linear-gradient(${degree}deg, ${stops[0].color} 0%, ${stops
    .map(({ color, offset }) => `${color} ${offset * 100}%`)
    .join(', ')}, ${stops[stops.length - 1].color} 100%)`
}
