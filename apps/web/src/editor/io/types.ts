import type { IRect } from '@gitborlando/geo'
import type { Elem } from 'src/editor/render/elem/elem'
import type { TextBreaker } from 'src/editor/render/text-break/text-breaker'

export type ImportedGraphic = { root: S.Node; children: S.Node[]; svg?: true }
export type SvgBox = { x: number; y: number; width: number; height: number }

export type SvgExportOptions = {
  roots: Elem[]
  bounds: IRect
  background?: string
  textBreaker: TextBreaker
  imageUrl: (fill: S.FillImage) => string
}
