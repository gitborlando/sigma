import { css, keyframes } from '@emotion/css'
import {
  ChevronDown,
  Circle,
  Frame,
  Hand,
  Image,
  MousePointer2,
  PenTool,
  Slash,
  Square,
  Type,
} from 'lucide-react'
import { observer } from 'mobx-react-lite'
import { useId } from 'react'
import { t } from 'src/shared/i18n'
import { Menu } from 'src/view/component/control/menu'
import { toast } from 'src/view/component/control/toast'
import { Tooltip } from 'src/view/component/control/tooltip'
import { Island } from 'src/view/component/pattern/island'
import { Btn } from 'src/view/component/primitive/btn'
import { Divider } from 'src/view/component/primitive/divider'
import { Lucide } from 'src/view/component/primitive/lucide'
import { shell } from 'src/view/editor/shell/layout'
import { useEditorServices, useGlobalServices } from 'src/view/hooks/use-services'
import { classes } from 'src/view/styles/classes'

const icons = {
  frame: Frame,
  rect: Square,
  ellipse: Circle,
  line: Slash,
  text: Type,
}

const CreateTool = observer(({ type }: { type: keyof typeof icons }) => {
  const { stageInteract, stageCreate, yDoc } = useEditorServices()
  return (
    <Tooltip content={t(type)}>
      <Btn
        aria-label={t(type)}
        disabled={yDoc.readOnly}
        active={
          stageInteract.interaction === 'create' && stageCreate.createType === type
        }
        icon={<Lucide icon={icons[type]} size={19} />}
        onClick={() => stageInteract.startCreate(type)}
      />
    </Tooltip>
  )
})

const ShapeTools = observer(() => {
  const { stageInteract, stageCreate, yDoc } = useEditorServices()
  const shapes = stageCreate.shapeTypes.map((type) => ({
    name: t(type),
    icon: <Lucide icon={icons[type]} />,
    callback: () => stageInteract.startCreate(type),
  }))

  return (
    <>
      <CreateTool type={stageCreate.lastShape} />
      <Menu menus={[shapes]} positioning={{ placement: 'top' }}>
        <Btn
          aria-label={t('shape options')}
          disabled={yDoc.readOnly}
          icon={<Lucide icon={ChevronDown} size={13} />}
        />
      </Menu>
    </>
  )
})

export const ToolbarIsland = observer(() => {
  const { stageInteract, yDoc, command } = useEditorServices()
  const { uploader } = useGlobalServices()
  const mode = stageInteract.interaction
  const insert = async () => {
    const files = await uploader.open({ accept: 'image/*', multiple: true })
    if (!files.length) return

    await command.importFiles(files)
  }
  return (
    <Island variant='bar' className={shell('tools')}>
      <Tooltip content={t('select')}>
        <Btn
          aria-label={t('select')}
          active={mode === 'select'}
          icon={
            <Lucide
              icon={MousePointer2}
              fill={mode === 'select' ? 'currentColor' : 'none'}
              size={19}
            />
          }
          onClick={() => stageInteract.setInteraction('select')}
        />
      </Tooltip>
      <Tooltip content={t('hand')}>
        <Btn
          aria-label={t('hand')}
          active={mode === 'move'}
          icon={<Lucide icon={Hand} size={19} />}
          onClick={() => stageInteract.setInteraction('move')}
        />
      </Tooltip>
      <Divider orientation='vertical' space={3} length={20} />
      <CreateTool type='frame' />
      <ShapeTools />
      <Tooltip content={t('pen')} shortcut={['P']}>
        <Btn
          aria-label={t('pen')}
          disabled={yDoc.readOnly}
          active={mode === 'pen'}
          icon={<Lucide icon={PenTool} size={19} />}
          onClick={() => stageInteract.setInteraction('pen')}
        />
      </Tooltip>
      <CreateTool type='text' />
      <Tooltip content={t('insert image')}>
        <Btn
          aria-label={t('insert image')}
          disabled={yDoc.readOnly}
          icon={<Lucide icon={Image} size={19} />}
          onClick={insert}
        />
      </Tooltip>
      <Divider orientation='vertical' space={3} length={20} />
      <Tooltip content={t('ai assistant')}>
        <Btn
          className={aurora()}
          aria-label={t('ai assistant')}
          icon={<Aurora />}
          onClick={() => toast.info(t('ai assistant coming soon'))}
        />
      </Tooltip>
    </Island>
  )
})

const Aurora = () => {
  const id = useId()
  return (
    <svg width='27' height='27' viewBox='0 0 32 32' aria-hidden='true'>
      <defs>
        <linearGradient id={`${id}-light`} x1='0' y1='0' x2='1' y2='1'>
          <stop stopColor='#42eaff' />
          <stop offset='.34' stopColor='#408aff' />
          <stop offset='.61' stopColor='#6342ff' />
          <stop offset='1' stopColor='#f17aff' />
        </linearGradient>
        <linearGradient id={`${id}-fold`} x2='.35' y2='1'>
          <stop stopColor='#b8fdff' />
          <stop offset='.52' stopColor='#8784ff' />
          <stop offset='1' stopColor='#5229ef' />
        </linearGradient>
      </defs>
      <path
        fill={`url(#${id}-light)`}
        d='M13 3.8Q14 1 15 3.8C17 11 19 13 26.2 15Q29 16 26.2 17C19 19 17 21 15 28.2Q14 31 13 28.2C11 21 9 19 1.8 17Q-1 16 1.8 15C9 13 11 11 13 3.8Z'
      />
      <path
        fill={`url(#${id}-fold)`}
        d='M14 2.4C14 12 12 15 1 16C11 16 14 20 14 29.6C16 19 18 17 27 16C17 16 14 12 14 2.4Z'
      />
      <path
        fill='white'
        d='M14 9Q14.8 15.2 21 16Q14.8 16.8 14 23Q13.2 16.8 7 16Q13.2 15.2 14 9Z'
      />
      <path
        fill='#a564ff'
        d='M25 0Q25.8 5.2 31 6Q25.8 6.8 25 12Q24.2 6.8 19 6Q24.2 5.2 25 0Z'
      />
    </svg>
  )
}

const flash = keyframes`
  45% { transform: scale(1.3) rotate(90deg); }
  to { transform: rotate(180deg); }
`
const aurora = classes(css`
  @layer local-components {
    & svg {
      filter: drop-shadow(var(--aurora-shadow));
    }
    &&:hover {
      background: var(--aurora-hover);
    }
    @media (prefers-reduced-motion: no-preference) {
      & svg {
        transition: transform 240ms ease;
      }
      &:hover svg {
        transform: rotate(-8deg) scale(1.08);
      }
      &:hover path:last-child {
        transform-box: fill-box;
        transform-origin: center;
        animation: ${flash} 620ms ease-out;
      }
    }
  }
`)
