import { observer } from 'mobx-react-lite'
import { useEffect, useState } from 'react'
import { t } from 'src/shared/i18n'
import type { FileDto } from 'src/global/api/file'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import dayjs from 'dayjs'
import { Link } from 'react-router'
import { ScrollArea } from 'src/view/component/control/scroll-area'
import { Btn } from 'src/view/component/primitive/btn'
import { Text } from 'src/view/component/primitive/text'
import { useContextMenu } from 'src/view/features/context-menu'
import { useGlobalServices } from 'src/view/hooks/use-services'
import { cardCls, gridCls, sectionCls } from 'src/view/pages/home/gallery-styles'
import { TemplateGallery } from 'src/view/pages/home/template-gallery'
import { invalidateQuery, QUERY_KEY } from 'src/view/query'

export const HomeFilesComp = observer(() => {
  const { fileAPI, authAPI } = useGlobalServices()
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
    queryKey: [QUERY_KEY.listFiles, user?.id],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => fileAPI.listFiles({ cursor: pageParam }),
    getNextPageParam: (page) => page.nextCursor,
    enabled: !!user,
  })
  const files = pages?.pages.flatMap((page) => page.items)

  let emptyMessage = t('sign in to view files')
  if (user) emptyMessage = t('no files')
  if (isFetching) emptyMessage = t('loading files')
  if (isError) emptyMessage = t('files unavailable')

  return (
    <ScrollArea>
      <TemplateGallery />
      <section className={sectionCls()} aria-labelledby='my-files'>
        <h2 id='my-files'>{t('my files')}</h2>
        {user && files?.length ? (
          <div className={gridCls()}>
            {files.map((file) => (
              <FileCard key={file.id} file={file} />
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

const FileCard = observer(({ file }: { file: FileDto }) => {
  const contextMenu = useContextMenu()
  const { fileAction, thumbnailStore } = useGlobalServices()
  const [failedCover, setFailedCover] = useState<string>()
  const remoteId = file.coverAssetId !== failedCover && file.coverAssetId
  const cover = remoteId
    ? `/api/assets/${remoteId}/content`
    : thumbnailStore.previews.get(file.id)
  useEffect(() => {
    if (!remoteId) void thumbnailStore.get(file.id)
  }, [file.id, remoteId, thumbnailStore])

  const showMenu = (event: React.MouseEvent) => {
    contextMenu.context = {}
    contextMenu.menus = [
      [
        {
          name: t('delete'),
          callback: async () => {
            await fileAction.deleteFile(file.id)
            invalidateQuery([QUERY_KEY.listFiles])
          },
        },
      ],
    ]
    contextMenu.open(event)
  }

  return (
    <Link className={cardCls()} to={`/fileId/${file.id}`} onContextMenu={showMenu}>
      <div className={cardCls('cover')}>
        {cover && (
          <img
            draggable={false}
            src={cover}
            alt=''
            onError={() => remoteId && setFailedCover(remoteId)}
          />
        )}
      </div>
      <div className={cardCls('caption')}>
        <Text variant='head' truncate>
          {file.name || t('untitled')}
        </Text>
        <Text tone='muted'>{dayjs(file.editedAt).format('YYYY/MM/DD')}</Text>
      </div>
    </Link>
  )
})
