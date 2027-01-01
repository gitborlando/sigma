import { css } from '@emotion/css'
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignStartHorizontal,
  AlignStartVertical,
  Circle,
  Folder,
  Frame,
  Layers,
  Minus,
  PenTool,
  Square,
  Type,
} from 'lucide-react'
import { observer } from 'mobx-react-lite'
import { Fragment } from 'react'
import { t } from 'src/shared/i18n'
import { PanelSection } from 'src/view/component/pattern/panel-section'
import { Btn } from 'src/view/component/primitive/btn'
import { Divider } from 'src/view/component/primitive/divider'
import { Lucide } from 'src/view/component/primitive/lucide'
import { useEditorServices } from 'src/view/hooks/use-services'
import { classes } from 'src/view/styles/classes'

const alignIcons = {
  alignLeft: AlignStartVertical,
  alignCenter: AlignCenterVertical,
  alignRight: AlignEndVertical,
  verticalTop: AlignStartHorizontal,
  verticalCenter: AlignCenterHorizontal,
  verticalBottom: AlignEndHorizontal,
}

const icons = {
  frame: Frame,
  group: Folder,
  rect: Square,
  ellipse: Circle,
  line: Minus,
  text: Type,
  path: PenTool,
}

export const DesignAlignComp = observer(() => {
  const { select, selectionProjection, geometryAction } = useEditorServices()
  const { alignTypes, canAlign } = selectionProjection
  const nodes = select.observedSelectedNodes
  const single = nodes.length === 1 ? nodes[0] : undefined
  const name = single
    ? single.name || t('untitled')
    : t('selected nodes', { count: nodes.length })

  return (
    <PanelSection
      className={cls('selection')}
      bordered={false}
      title={
        <span className={cls('name')} title={name}>
          {name}
        </span>
      }
      icon={<Lucide icon={single ? icons[single.variant] : Layers} />}>
      <div className={cls()}>
        {alignTypes.map((type) => (
          <Fragment key={type}>
            {type === 'verticalTop' && (
              <Divider orientation='vertical' length={13} space={3} />
            )}
            <Btn
              size='xs'
              title={t(type)}
              aria-label={t(type)}
              disabled={!canAlign}
              onClick={() => geometryAction.alignSelected(type)}
              icon={<Lucide icon={alignIcons[type]} />}
            />
          </Fragment>
        ))}
      </div>
    </PanelSection>
  )
})

const cls = classes(css`
  @layer local-components {
    display: flex;
    align-items: center;
    height: var(--size-xs);
    gap: 1px;
    &-selection[data-bordered] {
      padding-block: 9px var(--space-lg);
    }
    &-selection > :first-child {
      min-height: 26px;
    }
    &-selection > [data-part='content'] {
      margin-top: var(--space-sm);
    }
    & > button {
      flex: 1;
      min-width: 21px;
      border-radius: var(--radius-sm);
    }
    &-name {
      max-width: calc(
        var(--island-width) - 2 *
          var(--space-xl) - var(--icon-size-sm) - var(--space-sm)
      );
      font-size: var(--font-size-md);
      font-weight: var(--font-weight-heading);
      white-space: nowrap;
      text-overflow: ellipsis;
      overflow: hidden;
    }
  }
`)
