import { css } from '@emotion/css'
import { type FC } from 'react'
import { classes } from 'src/view/styles/classes'
import { measureVectorPathBounds, vectorPathToSvgD } from 'src/editor/geometry/path'

const iconSize = 16
const fallbackPath = 'M5 10H15'

export const LayerNodeTreePathIcon: FC<{ node: S.Path }> = ({ node }) => {
  const { d, viewBox } = getPathIconInfo(node.points)

  return (
    <svg
      width={iconSize}
      height={iconSize}
      viewBox={viewBox}
      fill='none'
      aria-hidden='true'
      className={cls()}>
      <path
        d={d}
        stroke='currentColor'
        strokeWidth='1'
        strokeLinecap='round'
        strokeLinejoin='round'
        vectorEffect='non-scaling-stroke'
      />
    </svg>
  )
}

const getPathIconInfo = (points: S.Point[]) => {
  if (points.length < 2) {
    return { d: fallbackPath, viewBox: `0 0 ${iconSize} ${iconSize}` }
  }

  const { x, y, width, height } = measureVectorPathBounds(points)
  const padding = Math.max(width, height) * 0.1

  return {
    d: vectorPathToSvgD(points),
    viewBox: `${x - padding} ${y - padding} ${width + padding * 2} ${height + padding * 2}`,
  }
}

const cls = classes(css`
  @layer local-components {
    display: block;
    flex: 0 0 var(--icon-size-sm);
    width: var(--icon-size-sm);
    height: var(--icon-size-sm);
  }
`)
