import { css } from '@emotion/css'
import { useMutation, useQuery } from '@tanstack/react-query'
import {
  ChevronDown,
  Cloud,
  CloudCheck,
  CloudOff,
  CloudUpload,
  RotateCcw,
} from 'lucide-react'
import { observer } from 'mobx-react-lite'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { getLanguage, setLanguage, t } from 'src/shared/i18n'
import { EditableText } from 'src/view/component/control/editable-text'
import { Menu } from 'src/view/component/control/menu'
import { Popover } from 'src/view/component/control/popover'
import { toast } from 'src/view/component/control/toast'
import { BrandMark } from 'src/view/component/primitive/brand-mark'
import { Btn } from 'src/view/component/primitive/btn'
import { G } from 'src/view/component/primitive/grid'
import { Lucide } from 'src/view/component/primitive/lucide'
import { Text } from 'src/view/component/primitive/text'
import { SaveDraft } from 'src/view/editor/header/share'
import { useEditorServices, useGlobalServices } from 'src/view/hooks/use-services'
import { AuthDialog } from 'src/view/pages/home/auth-dialog'
import { QUERY_KEY } from 'src/view/query'
import { classes } from 'src/view/styles/classes'

export const DocumentHeader = observer(() => {
  const { session, yDoc, pageAction } = useEditorServices()
  const [editing, setEditing] = useState(false)
  const name = yDoc.observedMeta('name')
  return (
    <div className={cls()} data-local={session.saveState === 'local-saved'}>
      <DocumentMenu />
      <EditableText
        editing={editing && !yDoc.readOnly}
        value={name}
        title={name}
        onCommit={(next) => {
          pageAction.renameDoc(next)
          setEditing(false)
        }}
        onCancel={() => setEditing(false)}
        onDoubleClick={yDoc.readOnly ? undefined : () => setEditing(true)}
      />
      <SessionStatus />
    </div>
  )
})

const DocumentMenu = observer(() => {
  const { command, docExporter } = useEditorServices()
  const { fileAction, authAPI, uploader } = useGlobalServices()
  const { data: user, isLoading } = useQuery({
    queryKey: [QUERY_KEY.getUser],
    queryFn: authAPI.getUser,
  })
  const [authOpen, setAuthOpen] = useState(false)
  const navigate = useNavigate()
  const operation = useMutation({
    mutationFn: async (kind: 'import' | 'cloud') => {
      if (kind === 'cloud') {
        if (!user) return setAuthOpen(true)
        const file = await fileAction.newFile()
        return navigate(`/fileId/${file.id}`)
      }
      const [file] = await uploader.open({ accept: '.json,application/json' })
      if (!file) return
      const { mode, id } = await fileAction.importJsonDoc(await file.text())
      return navigate(`/${mode === 'cloud' ? 'fileId' : 'draft'}/${id}`)
    },
    onError: (error) => {
      toast.error(
        error instanceof SyntaxError ? t('invalid json') : t('operation failed'),
      )
    },
  })
  const available = () => !isLoading && !operation.isPending
  const language = getLanguage().startsWith('zh') ? 'en' : 'zh'
  return (
    <>
      <Menu
        menus={[
          [{ name: t('return home'), callback: () => navigate('/') }],
          [
            {
              name: t('new draft'),
              callback: () => navigate(`/draft/${crypto.randomUUID()}`),
            },
            {
              name: t('new cloud file'),
              when: available,
              callback: () => operation.mutate('cloud'),
            },
          ],
          [
            {
              name: t('import json'),
              when: available,
              callback: () => operation.mutate('import'),
            },
            { name: t('export project JSON'), callback: docExporter.exportJson },
          ],
          [
            {
              name: t('command palette'),
              shortcut: 'ctrl+k',
              callback: command.openPalette,
            },
            {
              name: language === 'en' ? 'English' : '中文',
              callback: () => setLanguage(language),
            },
          ],
        ]}>
        <Btn aria-label={t('main menu')} className={cls('menu')}>
          <BrandMark size={26} className={cls('brand')} />
          <Lucide icon={ChevronDown} />
        </Btn>
      </Menu>
      {authOpen && <AuthDialog open onOpenChange={setAuthOpen} />}
    </>
  )
})

const SessionStatus = observer(() => {
  const { session } = useEditorServices()
  const state = session.saveState
  if (state === 'local-saved')
    return (
      <G fit horizontal ai='center' gap='var(--space-xs)'>
        <Text role='status' tone='secondary'>
          {t('local draft')}
        </Text>
        {session.sessionId.startsWith('template:') && <ResetDraft />}
        <SaveDraft />
      </G>
    )
  if (state === 'ephemeral' || state === 'read-only')
    return (
      <Text role='status' tone='secondary'>
        {state === 'ephemeral' ? t('demo mode') : t('read only')}
      </Text>
    )
  const [icon, label] = (
    {
      'cloud-pending': [Cloud, t('sync pending')],
      'cloud-syncing': [CloudUpload, t('syncing')],
      'cloud-synced': [CloudCheck, t('synced')],
      'cloud-error': [CloudOff, t('sync failed')],
    } as const
  )[state]
  return (
    <span role='status' title={label} aria-label={label}>
      <Lucide icon={icon} size={20} />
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

const cls = classes(css`
  @layer local-components {
    display: grid;
    width: 100%;
    grid-template-columns: auto minmax(0, 1fr) auto;
    align-items: center;
    gap: var(--space-xs);
    &-brand {
      margin-right: 1px;
    }
    & .div,
    & .input {
      padding-inline: 0;
      font-size: 13.5px;
      font-weight: 630;
      letter-spacing: -0.35px;
    }
    & .input input {
      font: inherit;
      letter-spacing: inherit;
    }
    &[data-local='true'] {
      padding-block: var(--space-xs);
      grid-template-columns: auto minmax(0, 1fr);
      row-gap: 0;
      & > :last-child {
        grid-column: 1 / -1;
        justify-self: end;
      }
      & button[data-size],
      & .input[data-size] {
        height: var(--size-xs);
      }
    }
    &[data-local='true'] &-menu[data-size] {
      height: 26px;
    }
    &-menu[data-size] {
      border: 0;
      margin-inline-start: calc(-1 * var(--space-sm));
      padding-inline: var(--space-sm);
      gap: var(--space-2xs);
    }
    &-confirm {
      max-width: var(--floating-panel-width);
    }
  }
`)
