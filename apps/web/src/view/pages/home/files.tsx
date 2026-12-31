import { observer } from 'mobx-react-lite'
import { useEffect, useState } from 'react'
import { t } from 'src/shared/i18n'
import type { FileDto } from 'src/global/api/file'
import { useInfiniteQuery, useMutation, useQuery } from '@tanstack/react-query'
import dayjs from 'dayjs'
import { Link, useNavigate } from 'react-router'
import { Dialog } from 'src/view/component/control/dialog'
import { Input } from 'src/view/component/control/input'
import { Menu, type MenuItem } from 'src/view/component/control/menu'
import { Segments } from 'src/view/component/control/segments'
import { G } from 'src/view/component/primitive/grid'
import { Lucide } from 'src/view/component/primitive/lucide'
import { Ellipsis } from 'lucide-react'
import { ScrollArea } from 'src/view/component/control/scroll-area'
import { Btn } from 'src/view/component/primitive/btn'
import { Text } from 'src/view/component/primitive/text'
import { useGlobalServices } from 'src/view/hooks/use-services'
import { cardCls, gridCls, sectionCls } from 'src/view/pages/home/gallery-styles'
import { TemplateGallery } from 'src/view/pages/home/template-gallery'
import { invalidateQuery, QUERY_KEY } from 'src/view/query'

export const HomeFilesComp = observer(() => {
  const { fileAPI, authAPI } = useGlobalServices()
  const [trash, setTrash] = useState(false)
  const [search, setSearch] = useState('')
  const [q, setQuery] = useState('')
  const scope = trash ? 'trash' : 'active'

  useEffect(() => {
    const timer = setTimeout(() => setQuery(search.trim()), 300)
    return () => clearTimeout(timer)
  }, [search])

  const { data: user } = useQuery({
    queryKey: [QUERY_KEY.getUser],
    queryFn: authAPI.getUser,
  })
  const {
    data: pages,
    hasNextPage,
    fetchNextPage,
    isError,
    isFetching,
  } = useInfiniteQuery({
    queryKey: [QUERY_KEY.listFiles, user?.id, scope, q],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => fileAPI.listFiles({ scope, q, cursor: pageParam }),
    getNextPageParam: (page) => page.nextCursor,
    enabled: !!user,
  })
  const files = pages?.pages.flatMap((page) => page.items)

  let emptyMessage = t('sign in to view files')
  if (user) emptyMessage = t('no files')
  if (user && trash) emptyMessage = t('empty trash')
  if (user && q) emptyMessage = t('no results')
  if (isFetching) emptyMessage = t('loading files')
  if (isError) emptyMessage = t('files unavailable')

  return (
    <ScrollArea>
      <TemplateGallery />
      <section className={sectionCls()} aria-label={t('my files')}>
        {user ? (
          <FileFilters
            scope={scope}
            setTrash={setTrash}
            search={search}
            setSearch={setSearch}
          />
        ) : (
          <h2>{t('my files')}</h2>
        )}
        {user && files?.length ? (
          <div className={gridCls()}>
            {files.map((file) => (
              <FileCard key={file.id} file={file} trash={trash} />
            ))}
            {hasNextPage && (
              <Btn disabled={isFetching} onClick={() => void fetchNextPage()}>
                {t('load more')}
              </Btn>
            )}
          </div>
        ) : (
          <Text tone='muted'>{emptyMessage}</Text>
        )}
      </section>
    </ScrollArea>
  )
})

type FilterProps = {
  scope: string
  setTrash: (trash: boolean) => void
  search: string
  setSearch: (search: string) => void
}

const FileFilters = ({ scope, setTrash, search, setSearch }: FilterProps) => (
  <G horizontal fit gap='var(--space-xl)' className={sectionCls('filters')}>
    <Segments
      value={scope}
      onChange={(value) => setTrash(value === 'trash')}
      options={[
        { label: t('my files'), value: 'active' },
        { label: t('trash'), value: 'trash' },
      ]}
    />
    <Input
      aria-label={t('search files')}
      placeholder={t('search files')}
      value={search}
      onChange={setSearch}
    />
  </G>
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
    onSuccess: () => invalidateQuery([QUERY_KEY.listFiles]),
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
  const preview = <FileCover file={file} />

  const menus = trash
    ? [
        [
          { name: t('restore'), callback: () => mutation.mutate('restore') },
          { name: t('permanent delete'), callback: () => changeDialog('permanent') },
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
          { name: t('move to trash'), callback: () => mutation.mutate('remove') },
        ],
      ]

  return (
    <>
      <Menu triggerType='context' menus={menus}>
        <article className={cardCls()}>
          {trash ? (
            preview
          ) : (
            <Link to={path} aria-label={file.name}>
              {preview}
            </Link>
          )}
          <div className={cardCls('caption')}>
            <FileCaption file={file} menus={menus} busy={mutation.isPending} />
            {mutation.isError && !dialog && (
              <Text role='alert' tone='danger'>
                {t('operation failed')}
              </Text>
            )}
          </div>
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

type CaptionProps = { file: FileDto; menus: MenuItem[][]; busy: boolean }
const FileCaption = observer(({ file, menus, busy }: CaptionProps) => (
  <>
    <G horizontal='minmax(0, 1fr) auto' ai='center'>
      <Text variant='head' truncate>
        {file.name || t('untitled')}
      </Text>
      <Menu menus={menus}>
        <Btn
          size='xs'
          disabled={busy}
          aria-label={t('file actions')}
          icon={<Lucide icon={Ellipsis} />}
        />
      </Menu>
    </G>
    <Text tone='muted'>
      {t('edited at')} {dayjs(file.editedAt).format('YYYY/MM/DD HH:mm')}
    </Text>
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
  ({ rename, name, setName, busy, failed, close, submit }: FileDialogProps) => (
    <Dialog
      open
      title={rename ? t('rename') : t('permanent delete')}
      onOpenChange={close}>
      <form
        onSubmit={(event) => {
          event.preventDefault()
          if (!busy && (!rename || name.trim())) submit()
        }}>
        <G vertical gap='var(--space-xl)'>
          {rename ? (
            <Input
              autoFocus
              aria-label={t('rename')}
              value={name}
              onChange={setName}
            />
          ) : (
            <Text>{t('permanent warning', { name })}</Text>
          )}
          {failed && (
            <Text role='alert' tone='danger'>
              {t('operation failed')}
            </Text>
          )}
          <G horizontal jc='end' gap='var(--space-md)'>
            <Btn onClick={close}>{t('cancel')}</Btn>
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
  ),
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
    <div className={cardCls('cover')}>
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
