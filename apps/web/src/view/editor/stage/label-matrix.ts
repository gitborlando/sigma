import { type IXY } from '@gitborlando/geo'
import { Matrix, MRect } from 'src/editor/geometry'

export const getUprightLabelMatrix = (
  screenMatrix: Matrix,
  zoom: number,
  height: number,
  anchors: IXY[],
) => {
  const labelBasis = screenMatrix.clone()
  if (Matrix.isFlipped(labelBasis)) {
    labelBasis.append(Matrix.identity().scale(1, -1).translate(0, height))
  }

  for (const [index, anchor] of anchors.entries()) {
    const matrix = labelBasis.clone().append(
      Matrix.identity()
        .rotate(index * 90)
        .shift(anchor),
    )
    const { rotation } = new MRect(1, 1, matrix)
    if (rotation <= 45 || rotation >= 315) {
      matrix.append(Matrix.identity().scale(1 / zoom, 1 / zoom))
      return `matrix(${matrix.tuple().join(',')})`
    }
  }
}
