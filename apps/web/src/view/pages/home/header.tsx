import { css } from '@emotion/css'
import { observer } from 'mobx-react-lite'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { Dialog } from 'src/view/component/control/dialog'
import { Menu } from 'src/view/component/control/menu'
import { Text } from 'src/view/component/primitive/text'
import { Loading } from 'src/view/component/primitive/loading'
import { AuthDialog } from 'src/view/pages/home/auth-dialog'
import { Assets } from 'src/view/assets/assets'
import { G } from 'src/view/component/primitive/grid'
import { classes } from 'src/view/styles/classes'
import { Github, LucideLanguages } from 'lucide-react'
import { Btn } from 'src/view/component/primitive/btn'
import { Lucide } from 'src/view/component/primitive/lucide'
import { Icon } from 'src/view/component/primitive/svg-icon'
import { useGlobalServices } from 'src/view/hooks/use-services'
import { getLanguage, setLanguage, t } from 'src/shared/i18n'
import { QUERY_KEY } from 'src/view/query'

export const HomeHeaderComp = observer(() => {
  const handleLanguageChange = () => {
    setLanguage(getLanguage() === 'zh' ? 'en' : 'zh')
  }

  return (
    <G className={cls()} horizontal='auto 1fr' center gap='var(--space-xl)'>
      <G horizontal fit center gap='var(--space-md)'>
        <Icon src={Assets.favIcon.sigmaLogoText2} className={cls('title-icon')} />
        <a
          href='https://github.com/gitborlando/sigma'
          target='_blank'
          className={cls('title-github')}>
          <Lucide icon={Github} size={20} />
        </a>
        <Btn
          icon={<Lucide icon={LucideLanguages} size={20} />}
          onClick={handleLanguageChange}
        />
      </G>
      <FileControls />
    </G>
  )
})

const FileControls = observer(() => {
  const { fileAction, authAPI, uploader } = useGlobalServices()
  const navigate = useNavigate()
  const client = useQueryClient()
  const [authOpen, setAuthOpen] = useState(false)

  const { data: user, isLoading } = useQuery({
    queryKey: [QUERY_KEY.getUser],
    queryFn: authAPI.getUser,
  })
  const importFile = async () => {
    const [file] = await uploader.open({ accept: '.json,application/json' })
    if (!file) return

    const { mode, id } = await fileAction.importJsonDoc(await file.text())
    return navigate(`/${mode === 'cloud' ? 'fileId' : 'draft'}/${id}`)
  }

  const operation = useMutation({
    mutationFn: async (command: 'new' | 'import' | 'logout') => {
      if (command === 'logout') {
        await authAPI.signOut()
        client.clear()
        navigate(0)
        return
      }

      if (command === 'import') return importFile()
      if (!user) return navigate(`/draft/${crypto.randomUUID()}`)

      const file = await fileAction.newFile()
      return navigate(`/fileId/${file.id}`)
    },
  })
  const busy = operation.isPending || isLoading

  return (
    <G className={cls('right')} horizontal fit center gap='var(--space-xl)'>
      {operation.isPending && <Loading />}
      <Btn disabled={busy} onClick={() => operation.mutate('import')}>
        {t('import json')}
      </Btn>
      <Btn variant='solid' disabled={busy} onClick={() => operation.mutate('new')}>
        {t('new file')}
      </Btn>
      {user ? (
        <Menu
          menus={[
            [{ name: t('sign out'), callback: () => operation.mutate('logout') }],
          ]}>
          <Btn disabled={busy}>
            <Text className={cls('avatar')}>
              {user.name.slice(0, 1).toUpperCase()}
            </Text>
            {user.name}
          </Btn>
        </Menu>
      ) : (
        <Btn onClick={() => setAuthOpen(true)}>{t('sign in')}</Btn>
      )}
      {authOpen && <AuthDialog open onOpenChange={setAuthOpen} />}
      <Dialog
        title={t('operation failed')}
        open={operation.isError}
        onOpenChange={() => operation.reset()}>
        <Text role='alert' tone='danger'>
          {operation.error instanceof SyntaxError
            ? t('invalid json')
            : operation.error?.message}
        </Text>
        <Btn onClick={() => operation.reset()}>{t('close')}</Btn>
      </Dialog>
    </G>
  )
})

const cls = classes(css`
  @layer local-components {
    padding: var(--space-md) var(--space-2xl);
    justify-content: space-between;
    border-bottom: var(--border-width) solid var(--border-color);
    &-title {
      font-weight: var(--font-weight-heading);
      font-size: var(--font-size-xl);
      color: var(--color);
      &-icon {
        width: calc(2 * var(--size-lg));
        height: var(--size-lg);
        color: var(--color);
      }
      &-github {
        width: var(--size-xs);
        height: var(--size-xs);
        display: grid;
        place-content: center;
        color: var(--text-primary);
      }
    }
    &-right {
      justify-self: end;
    }
    &-avatar {
      width: var(--size-xs);
      height: var(--size-xs);
      justify-content: center;
      background: var(--color-bg);
      border-radius: var(--size-xs);
    }
  }
`)
