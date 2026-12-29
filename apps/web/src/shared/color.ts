import { Angle, XY } from '@gitborlando/geo'
import Color from 'color'

export type IRGBA = { r: number; g: number; b: number; a: number }

export const COLOR = {
  random: () => hslRgb(Math.random() * 360, 100, 50),
  white: hslRgb(0, 0, 100),
  black: hslRgb(0, 0, 0),
  gray: rgb(217, 217, 217),
  blue: hslRgb(220, 100, 50),
  pinkRed: hslRgb(280, 100, 50),
}

function rgb(r: number | string, g: number | string, b: number | string) {
  return `rgb(${r},${g},${b})`
}

export function rgba(r: number, g: number, b: number, a: number = 1) {
  return `rgba(${r},${g},${b},${a})`
}

export function rgbaFromObject(object: IRGBA) {
  return rgba(object.r, object.g, object.b, object.a)
}

export function rgbToRgba(rgbString: string, alpha: number) {
  return Color(rgbString).alpha(alpha).rgb().string()
}

function hslRgb(h: number, s: number, l: number) {
  return Color.hsl(h, s, l).rgb().string()
}

export const themeColor = (lightness = 50) => hslRgb(280, 100, lightness)

export function makeLinearGradientCss({ start, end, stops }: S.FillLinear) {
  const degree = Angle.sweep(XY.vector(end, start)) + 90
  return `linear-gradient(${degree}deg, ${stops[0].color} 0%, ${stops
    .map(({ color, offset }) => `${color} ${offset * 100}%`)
    .join(', ')}, ${stops[stops.length - 1].color} 100%)`
}
