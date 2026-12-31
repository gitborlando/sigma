import { css } from '@emotion/css'
import { observer } from 'mobx-react-lite'
import { type FC, useState } from 'react'
import { useNavigate } from 'react-router'
import { Popover } from 'src/view/component/control/popover'
import { Text } from 'src/view/component/primitive/text'
import { t } from 'src/shared/i18n'
import { Assets } from 'src/view/assets/assets'
import { G } from 'src/view/component/primitive/grid'
import { classes } from 'src/view/styles/classes'
import { match } from '@gitborlando/utils'
import {
  ArrowUp,
  Check,
  Cloud,
  Menu as MenuIcon,
  PenTool,
  Redo,
  RotateCcw,
  Undo,
  X,
} from 'lucide-react'
import { IStageCreateType } from 'src/editor/stage/interact/create'
import { Btn } from 'src/view/component/primitive/btn'
import { EditableText } from 'src/view/component/control/editable-text'
import { Tooltip } from 'src/view/component/control/tooltip'
import { Lucide } from 'src/view/component/primitive/lucide'
import { Menu } from 'src/view/component/control/menu'
import { Icon } from 'src/view/component/primitive/svg-icon'
import { EditorHeaderHistoryComp } from 'src/view/editor/header/history'
import { EditorHeaderSettingComp } from 'src/view/editor/header/setting'
import { EditorHeaderZoomComp } from 'src/view/editor/header/zoom'
import { useEditorServices } from 'src/view/hooks/use-services'
import { CommandPaletteButton } from 'src/view/editor/command-palette'
import { Collaborators } from 'src/view/editor/header/collaborators'
import { SaveDraft, SharePopover } from 'src/view/editor/header/share'

export const EditorHeaderComp: FC<{}> = observer(({}) => {
  const { stageViewport, stageCreate } = useEditorServices()
  const navigate = useNavigate()

  return (
    <G
      center
      horizontal='1fr auto 1fr'
      className={cls()}
      style={{ height: stageViewport.bound.top }}>
      <G center horizontal gap={4} jc='flex-start'>
        <Menu menus={[[{ name: t('return home'), callback: () => navigate('/') }]]}>
          <Btn
            icon={<Lucide size={20} icon={MenuIcon} />}
            size='md'
            variant='ghost'
          />
        </Menu>
        <DocNameComp />
        <SessionStatusComp />
      </G>
      <G center horizontal className={cls('centerGroup')}>
        <UndoGroup />
        <G center horizontal gap={4}>
          <StageOperateIcon type='select' />
          <StageOperateIcon type='move' />
        </G>
        <G center horizontal gap={4}>
          {stageCreate.createTypes.map((type) => (
            <CreateShapeIcon key={type} type={type} />
          ))}
          <PenToolButton />
        </G>
      </G>
      <G center horizontal gap='var(--space-md)' jc='flex-end'>
        <CommandPaletteButton />
        <Collaborators />
        <SharePopover />
        <EditorHeaderHistoryComp />
        <EditorHeaderSettingComp />
        <EditorHeaderZoomComp />
      </G>
    </G>
  )
})

const SessionStatusComp = observer(() => {
  const { session } = useEditorServices()
  const state = session.saveState
  if (state === 'local-saved' || state === 'ephemeral' || state === 'read-only') {
    const label = match(state, {
      'local-saved': t('local draft'),
      ephemeral: t('demo mode'),
      'read-only': t('read only'),
    })
    return (
      <G fit horizontal ai='center' gap='var(--space-xs)'>
        <Text role='status' tone='secondary' className={cls('badge')}>
          {label}
        </Text>
        {state === 'local-saved' && session.sessionId.startsWith('template:') && (
          <ResetDraft />
        )}
        {state === 'local-saved' && <SaveDraft />}
      </G>
    )
  }
  const StatusIcon = match(state, {
    'cloud-pending': null,
    'cloud-syncing': () => ArrowUp,
    'cloud-synced': () => Check,
    'cloud-error': () => X,
  })
  const label = match(state, {
    'cloud-pending': t('sync pending'),
    'cloud-syncing': t('syncing'),
    'cloud-synced': t('synced'),
    'cloud-error': t('sync failed'),
  })
  return (
    <span
      className={cls('syncStatus')}
      title={label}
      aria-label={label}
      role='status'>
      <Cloud size={20} strokeWidth={1.5} />
      {StatusIcon && (
        <StatusIcon className={cls('syncStatus-icon')} size={8} strokeWidth={2} />
      )}
    </span>
  )
})

const ResetDraft = observer(() => {
  const { session } = useEditorServices()
  const [open, setOpen] = useState(false)
  const confirm = () => {
    setOpen(false)
    void session.resetDraft()
  }
  return (
    <Popover
      open={open}
      onOpenChange={setOpen}
      trigger={
        <Btn
          title={t('reset template')}
          aria-label={t('reset template')}
          disabled={session.loadState === 'loading'}
          icon={<Lucide icon={RotateCcw} />}
        />
      }>
      <G vertical gap='var(--space-lg)' className={cls('confirm')}>
        <Text>{t('reset template confirm')}</Text>
        <G horizontal jc='end' gap='var(--space-sm)'>
          <Btn size='sm' onClick={() => setOpen(false)}>
            {t('cancel')}
          </Btn>
          <Btn size='sm' variant='danger' onClick={confirm}>
            {t('confirm reset')}
          </Btn>
        </G>
      </G>
    </Popover>
  )
})

const DocNameComp: FC<{}> = observer(({}) => {
  const [canEdit, setCanEdit] = useState(false)
  const { yDoc, pageAction } = useEditorServices()
  const docName = yDoc.observedMeta('name')

  const handleRename = (name: string) => {
    pageAction.renameDoc(name)
    setCanEdit(false)
  }

  return (
    <EditableText
      className={docNameCls()}
      editing={canEdit && !yDoc.readOnly}
      value={docName}
      onCommit={handleRename}
      onCancel={() => setCanEdit(false)}
      onDoubleClick={yDoc.readOnly ? undefined : () => setCanEdit(true)}
    />
  )
})

const StageOperateIcon: FC<{ type: 'select' | 'move' }> = observer(({ type }) => {
  const { stageInteract } = useEditorServices()
  const isActive = stageInteract.interaction === type

  return (
    <Btn
      size='md'
      active={isActive}
      icon={
        <Icon className={cls('centerGroup-icon')} src={Assets.editor.header[type]} />
      }
      onClick={() => stageInteract.setInteraction(type)}
    />
  )
})

const CreateShapeIcon: FC<{ type: IStageCreateType }> = observer(({ type }) => {
  const { stageCreate, stageInteract, yDoc } = useEditorServices()
  const isActive =
    stageInteract.interaction === 'create' && stageCreate.createType === type

  return (
    <Btn
      size='md'
      icon={
        <Icon className={cls('centerGroup-icon')} src={Assets.editor.node[type]} />
      }
      active={isActive}
      disabled={yDoc.readOnly}
      onClick={() => stageInteract.startCreate(type)}
    />
  )
})

const PenToolButton = observer(() => {
  const { stageInteract, yDoc } = useEditorServices()
  const label = t('pen')

  return (
    <Tooltip content={label} shortcut={['P']}>
      <Btn
        size='md'
        aria-label={label}
        active={stageInteract.interaction === 'pen'}
        disabled={yDoc.readOnly}
        icon={<Lucide icon={PenTool} />}
        onClick={() => stageInteract.setInteraction('pen')}
      />
    </Tooltip>
  )
})

const UndoGroup: FC<{}> = observer(() => {
  const { undo, historyAction, yDoc } = useEditorServices()
  return (
    <G horizontal gap={4}>
      <Btn
        size='md'
        icon={<Lucide icon={Undo} />}
        disabled={yDoc.readOnly || !undo.canUndo}
        onClick={historyAction.undo}
      />
      <Btn
        size='md'
        icon={<Lucide icon={Redo} />}
        disabled={yDoc.readOnly || !undo.canRedo}
        onClick={historyAction.redo}
      />
    </G>
  )
})

const cls = classes(css`
  @layer local-components {
    padding-inline: 8px;
    border-bottom: 1px solid var(--border-color);

    &-badge {
      padding: var(--space-xs) var(--space-md);
      background: var(--bg-subtle);
      border-radius: var(--radius-sm);
      white-space: nowrap;
    }
    &-confirm {
      max-width: var(--floating-panel-width);
    }
    &-syncStatus {
      position: relative;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 20px;
      height: 20px;

      &-icon {
        position: absolute;
        left: 50%;
        top: 55%;
        transform: translate(-50%, -50%);
      }
    }

    &-centerGroup {
      justify-content: center;
      & > *:not(:last-child)::after {
        content: '';
        display: block;
        width: 1px;
        height: 20px;
        background-color: var(--border-color);
        margin-top: 6px;
        margin-left: 4px;
        margin-right: 8px;
      }
      &-icon {
        width: 20px;
        height: 20px;
      }
    }
  }
`)

const docNameCls = classes(css`
  @layer local-components {
    & .div {
      font-size: 14px;
      line-height: 14px;
      font-weight: 600;
      transform: translateY(1px);
    }
    & .input {
      height: 14px;
      & input {
        font-size: 14px;
        line-height: 14px;
      }
    }
  }
`)
