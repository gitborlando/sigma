import { css } from '@emotion/css'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { t } from 'src/shared/i18n'
import { ScrollArea } from 'src/view/component/control/scroll-area'
import { toast } from 'src/view/component/control/toast'
import { useGlobalServices } from 'src/view/hooks/use-services'
import { AuthDialog } from 'src/view/pages/home/auth-dialog'
import { HomeFilesComp } from 'src/view/pages/home/files'
import { HomeHeaderComp } from 'src/view/pages/home/header'
import { TemplateGallery } from 'src/view/pages/home/template-gallery'
import { QUERY_KEY } from 'src/view/query'
import { classes } from 'src/view/styles/classes'

export const HomeComp = () => {
  const { authAPI, fileAction, uploader } = useGlobalServices()
  const client = useQueryClient()
  const navigate = useNavigate()
  const [authOpen, setAuthOpen] = useState(false)
  const session = useQuery({
    queryKey: [QUERY_KEY.getUser],
    queryFn: authAPI.getUser,
  })

  const operation = useMutation({
    mutationFn: async (command: 'new' | 'import' | 'logout') => {
      if (command === 'logout') {
        await authAPI.signOut()
        client.clear()
        return navigate(0)
      }

      if (command === 'import') {
        const [file] = await uploader.open({ accept: '.json,application/json' })
        if (!file) return

        const { mode, id } = await fileAction.importJsonDoc(await file.text())
        return navigate(`/${mode === 'cloud' ? 'fileId' : 'draft'}/${id}`)
      }

      if (!session.data) return navigate(`/draft/${crypto.randomUUID()}`)

      const file = await fileAction.newFile()
      return navigate(`/fileId/${file.id}`)
    },
    onError: (error, command) => {
      if (command !== 'import') return toast.error(t('operation failed'))
      toast.error(error instanceof SyntaxError ? t('invalid json') : error.message)
    },
  })
  const actions = {
    busy: session.isLoading || operation.isPending,
    signIn: () => setAuthOpen(true),
    create: () => operation.mutate('new'),
  }

  return (
    <ScrollArea className={cls()}>
      <HomeHeaderComp
        {...actions}
        userName={session.data?.name}
        importFile={() => operation.mutate('import')}
        signOut={() => operation.mutate('logout')}
      />
      <main className={cls('main')}>
        <TemplateGallery />
        <HomeFilesComp
          {...actions}
          userId={session.data?.id}
          loading={session.isLoading}
          sessionError={session.isError}
        />
      </main>
      {authOpen && <AuthDialog open onOpenChange={setAuthOpen} />}
    </ScrollArea>
  )
}

const cls = classes(css`
  @layer local-components {
    background: color-mix(in srgb, var(--bg-subtle) 55%, var(--bg-surface));
    &-main {
      width: var(--home-width);
      margin-inline: auto;
      padding: 36px 0 48px;
      @media (max-width: 940px) {
        padding-top: 24px;
      }
    }
  }
`)
