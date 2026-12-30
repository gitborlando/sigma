import { observer } from 'mobx-react-lite'
import { useEffect } from 'react'
import { t } from 'src/shared/i18n'
import type { FileSchema } from '@sigma/api'
import { useQuery } from '@tanstack/react-query'
import dayjs from 'dayjs'
import { Link } from 'react-router'
import { ScrollArea } from 'src/view/component/control/scroll-area'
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
    data: files,
    isError,
    isFetching,
  } = useQuery({
    queryKey: [QUERY_KEY.listFiles],
    queryFn: () => fileAPI.listFiles(),
    enabled: !!user,
  })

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
          </div>
        ) : (
          <Text tone='muted'>{emptyMessage}</Text>
        )}
      </section>
    </ScrollArea>
  )
})

const FileCard = observer(({ file }: { file: FileSchema['file'] }) => {
  const contextMenu = useContextMenu()
  const { fileAction, thumbnailStore } = useGlobalServices()
  const cover = thumbnailStore.previews.get(file.id)
  useEffect(() => {
    void thumbnailStore.get(file.id)
  }, [file.id, thumbnailStore])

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
        {cover && <img draggable={false} src={cover} alt='' />}
      </div>
      <div className={cardCls('caption')}>
        <Text variant='head' truncate>
          {file.name || t('untitled')}
        </Text>
        <Text tone='muted'>{dayjs(file.createAt).format('YYYY/MM/DD')}</Text>
      </div>
    </Link>
  )
})
