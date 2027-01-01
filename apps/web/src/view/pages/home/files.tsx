import { observer } from 'mobx-react-lite'
import { useEffect, useRef, useState } from 'react'
import { css, keyframes } from '@emotion/css'
import { classes } from 'src/view/styles/classes'
import { t } from 'src/shared/i18n'
import type { FileDto } from 'src/global/api/file'
import { useInfiniteQuery, useMutation } from '@tanstack/react-query'
import dayjs from 'dayjs'
import { Link, useNavigate } from 'react-router'
import { Dialog } from 'src/view/component/control/dialog'
import { Input } from 'src/view/component/control/input'
import { Menu } from 'src/view/component/control/menu'
import { Segments } from 'src/view/component/control/segments'
import { G } from 'src/view/component/primitive/grid'
import { Lucide } from 'src/view/component/primitive/lucide'
import {
  Ellipsis,
  FileText,
  FolderOpen,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react'
import { toast } from 'src/view/component/control/toast'
import { Btn } from 'src/view/component/primitive/btn'
import { Text } from 'src/view/component/primitive/text'
import { useGlobalServices } from 'src/view/hooks/use-services'
import {
  cardCls,
  dialogCls,
  gridCls,
  sectionCls,
} from 'src/view/pages/home/gallery-styles'
import { invalidateQuery, QUERY_KEY } from 'src/view/query'

type FilesProps = {
  userId?: string
  loading: boolean
  sessionError: boolean
  busy: boolean
  signIn: () => void
  create: () => void
}

export const HomeFilesComp = observer((props: FilesProps) => {
  const { fileAPI } = useGlobalServices()
  const { userId, loading, sessionError } = props
  const [trash, setTrash] = useState(false)
  const [search, setSearch] = useState('')
  const [q, setQuery] = useState('')
  const scope = trash ? 'trash' : 'active'

  useEffect(() => {
    const timer = setTimeout(() => setQuery(search.trim()), 300)
    return () => clearTimeout(timer)
  }, [search])

  const {
    data: pages,
    hasNextPage,
    fetchNextPage,
    isError,
    isFetching,
    isLoading,
  } = useInfiniteQuery({
    queryKey: [QUERY_KEY.listFiles, userId, scope, q],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => fileAPI.listFiles({ scope, q, cursor: pageParam }),
    getNextPageParam: (page) => page.nextCursor,
    enabled: !!userId,
  })
  const files = pages?.pages.flatMap((page) => page.items)

  return (
    <section className={sectionCls()} aria-label={t('my files')}>
      {userId ? (
        <FileFilters
          scope={scope}
          setTrash={setTrash}
          search={search}
          setSearch={setSearch}
        />
      ) : (
        <h2>{t('my files')}</h2>
      )}
      {(loading || isLoading) && <FileSkeletons />}
      {userId && !!files?.length && (
        <div className={gridCls()}>
          {files.map((file) => (
            <FileCard key={file.id} file={file} trash={trash} />
          ))}
        </div>
      )}
      {(isError || sessionError) && <p role='alert'>{t('files unavailable')}</p>}
      {hasNextPage && (
        <div className={cls('pagination')}>
          <Btn
            variant='outline'
            disabled={isFetching}
            onClick={() => void fetchNextPage()}>
            {t('load more')}
          </Btn>
        </div>
      )}
      {!loading && !isLoading && !files?.length && !isError && !sessionError && (
        <EmptyFiles {...props} trash={trash} query={q} />
      )}
    </section>
  )
})

const FileSkeletons = observer(() => (
  <div className={gridCls()} role='status' aria-label={t('loading files')}>
    {[0, 1, 2, 3].map((index) => (
      <div key={index} className={cls('skeleton')} />
    ))}
  </div>
))

const EmptyFiles = observer(
  ({
    userId,
    signIn,
    create,
    busy,
    trash,
    query,
  }: FilesProps & { trash: boolean; query: string }) => {
    let message = trash ? t('empty trash') : t('no files')
    if (query) message = t('no results')
    if (!userId) message = t('sign in to view files')

    return (
      <div className={cls('empty')}>
        <Lucide icon={trash ? Trash2 : FolderOpen} size='var(--size-sm)' />
        {message}
        {!userId && (
          <Btn variant='soft' onClick={signIn}>
            {t('sign in')}
          </Btn>
        )}
        {userId && !trash && !query && (
          <Btn
            variant='soft'
            icon={<Lucide icon={Plus} />}
            disabled={busy}
            onClick={create}>
            {t('new file')}
          </Btn>
        )}
      </div>
    )
  },
)

type FilterProps = {
  scope: string
  setTrash: (trash: boolean) => void
  search: string
  setSearch: (search: string) => void
}

const FileFilters = observer(
  ({ scope, setTrash, search, setSearch }: FilterProps) => (
    <div className={sectionCls('filters')}>
      <Segments
        size='md'
        value={scope}
        onChange={(value) => setTrash(value === 'trash')}
        options={[
          { label: t('my files'), value: 'active' },
          { label: t('trash'), value: 'trash' },
        ]}
      />
      <Input
        className={sectionCls('search')}
        size='md'
        prefix={<Lucide icon={Search} />}
        suffix={
          search && (
            <Btn
              aria-label={t('clear search')}
              icon={<Lucide icon={X} />}
              onClick={() => setSearch('')}
            />
          )
        }
        onKeyDown={(event) => {
          if (event.key !== 'Escape' || event.nativeEvent.isComposing) return
          event.preventDefault()
          event.currentTarget.blur()
          setSearch('')
        }}
        aria-label={t('search files')}
        placeholder={t('search files')}
        value={search}
        onChange={setSearch}
      />
    </div>
  ),
)

type FileCommand = 'rename' | 'permanent' | 'restore' | 'remove'

const useFileActions = (file: FileDto) => {
  const { fileAction, fileAPI } = useGlobalServices()
  const [dialog, setDialog] = useState<'rename' | 'permanent'>()
  const [name, setName] = useState(file.name)

  const mutation = useMutation({
    mutationFn: async (command: FileCommand) => {
      if (command === 'rename')
        await fileAPI.updateFile(file.id, { name: name.trim() })
      if (command === 'permanent')
        await fileAction.permanentDeleteFile(file.id, file.docEpoch)
      if (command === 'restore') await fileAction.restoreFile(file.id)
      if (command === 'remove') await fileAction.deleteFile(file.id)
    },
    onSuccess: (_, command) => {
      const messages = {
        rename: 'file renamed',
        permanent: 'file permanently deleted',
        restore: 'file restored',
        remove: 'file removed',
      }
      toast.success(t(messages[command]))
      invalidateQuery([QUERY_KEY.listFiles])
    },
    onError: () => toast.error(t('operation failed')),
  })

  const changeDialog = (next?: 'rename' | 'permanent') => {
    mutation.reset()
    setDialog(next)
  }

  return { mutation, dialog, changeDialog, name, setName }
}

const FileCard = observer(({ file, trash }: { file: FileDto; trash: boolean }) => {
  const navigate = useNavigate()
  const path = `/fileId/${file.id}`
  const { mutation, dialog, changeDialog, name, setName } = useFileActions(file)
  const preview = <FilePreview file={file} />

  const menus = trash
    ? [
        [
          { name: t('restore'), callback: () => mutation.mutate('restore') },
          {
            name: t('permanent delete'),
            danger: true,
            callback: () => changeDialog('permanent'),
          },
        ],
      ]
    : [
        [
          { name: t('open'), callback: () => navigate(path) },
          {
            name: t('rename'),
            callback: () => {
              setName(file.name)
              changeDialog('rename')
            },
          },
          {
            name: t('move to trash'),
            danger: true,
            callback: () => mutation.mutate('remove'),
          },
        ],
      ]

  return (
    <>
      <Menu
        triggerType='context'
        menus={menus}
        open={mutation.isPending ? false : undefined}>
        <article className={cardCls()}>
          {trash ? (
            preview
          ) : (
            <Link
              className={cardCls('link')}
              to={path}
              aria-label={file.name || t('untitled')}>
              {preview}
            </Link>
          )}
          <Menu menus={menus}>
            <Btn
              className={cardCls('more')}
              size='sm'
              disabled={mutation.isPending}
              aria-label={t('file actions')}
              icon={<Lucide icon={Ellipsis} />}
            />
          </Menu>
        </article>
      </Menu>
      {dialog && (
        <FileDialog
          rename={dialog === 'rename'}
          name={dialog === 'rename' ? name : file.name}
          setName={setName}
          busy={mutation.isPending}
          failed={mutation.isError}
          close={() => changeDialog()}
          submit={() => mutation.mutate(dialog, { onSuccess: () => changeDialog() })}
        />
      )}
    </>
  )
})

const FilePreview = observer(({ file }: { file: FileDto }) => (
  <>
    <FileCover file={file} />
    <div className={cardCls('caption')}>
      <G horizontal='auto minmax(0, 1fr)' gap='var(--space-md)' ai='center'>
        <Lucide icon={FileText} className={cardCls('icon')} />
        <Text title={file.name} truncate>
          <strong>{file.name || t('untitled')}</strong>
        </Text>
      </G>
      <time>
        {t('edited at')} {dayjs(file.editedAt).format('YYYY/MM/DD HH:mm')}
      </time>
    </div>
  </>
))

type FileDialogProps = {
  rename: boolean
  name: string
  setName: (name: string) => void
  busy: boolean
  failed: boolean
  close: () => void
  submit: () => void
}

const FileDialog = observer(
  ({ rename, name, setName, busy, failed, close, submit }: FileDialogProps) => {
    const nameInput = useRef<HTMLInputElement>(null)
    return (
      <Dialog
        open
        className={dialogCls()}
        closeLabel={t('close')}
        initialFocusEl={() => nameInput.current}
        title={rename ? t('rename') : t('permanent delete')}
        onOpenChange={(open) => {
          if (!open && !busy) close()
        }}>
        <form
          onSubmit={(event) => {
            event.preventDefault()
            if (!busy && (!rename || name.trim())) submit()
          }}>
          <G vertical gap='var(--space-xl)'>
            {rename ? (
              <Input
                ref={nameInput}
                size='lg'
                aria-label={t('rename')}
                value={name}
                onChange={setName}
              />
            ) : (
              <Text variant='common' tone='body'>
                {t('permanent warning', { name })}
              </Text>
            )}
            {failed && (
              <Text role='alert' tone='danger'>
                {t('operation failed')}
              </Text>
            )}
            <G horizontal jc='end' gap='var(--space-md)'>
              <Btn variant='outline' disabled={busy} onClick={close}>
                {t('cancel')}
              </Btn>
              <Btn
                type='submit'
                variant={rename ? 'solid' : 'danger'}
                disabled={busy || (rename && !name.trim())}>
                {rename ? t('save') : t('permanent delete')}
              </Btn>
            </G>
          </G>
        </form>
      </Dialog>
    )
  },
)

const FileCover = observer(({ file }: { file: FileDto }) => {
  const { thumbnailStore } = useGlobalServices()
  const [failedCover, setFailedCover] = useState<string>()
  const remoteId = file.coverAssetId !== failedCover && file.coverAssetId
  const cover = remoteId
    ? `/api/assets/${remoteId}/content`
    : thumbnailStore.previews.get(file.id)
  useEffect(() => {
    if (!remoteId) void thumbnailStore.get(file.id)
  }, [file.id, remoteId, thumbnailStore])

  return (
    <div className={cardCls('file-cover')}>
      {cover && (
        <img
          draggable={false}
          src={cover}
          alt=''
          onError={() => remoteId && setFailedCover(remoteId)}
        />
      )}
      {file.visibility !== 'private' && (
        <Text className={cardCls('visibility')}>{t(file.visibility)}</Text>
      )}
    </div>
  )
})

const sheen = keyframes`
  to { background-position: -220% 0; }
`

const cls = classes(css`
  @layer local-components {
    &-pagination {
      margin-top: var(--space-2xl);
      text-align: center;
    }
    &-empty {
      display: grid;
      justify-items: center;
      gap: var(--space-xl);
      padding: 55px 24px;
      border: var(--border-width) dashed var(--border-strong);
      border-radius: 16px;
      text-align: center;
      color: var(--text-secondary);
      background: color-mix(in srgb, var(--bg-surface) 55%, transparent);
    }
    &-skeleton {
      aspect-ratio: 1.4;
      border-radius: var(--radius-lg);
      background: linear-gradient(
          105deg,
          var(--bg-hover) 20%,
          var(--bg-subtle) 50%,
          var(--bg-hover) 80%
        )
        0 0 / 220% 100%;
      @media (prefers-reduced-motion: no-preference) {
        animation: ${sheen} 1.8s infinite linear;
      }
    }
  }
`)
