import { css } from '@emotion/css'
import { observer } from 'mobx-react-lite'
import { Assets } from 'src/view/assets/assets'
import { G } from 'src/view/component/primitive/grid'
import { classes } from 'src/view/styles/classes'
import { AuthSchema } from '@sigma/api'
import { useQuery } from '@tanstack/react-query'
import { Github, LucideLanguages } from 'lucide-react'
import { type FC, Fragment, useState } from 'react'
import { Btn } from 'src/view/component/primitive/btn'
import { Lucide } from 'src/view/component/primitive/lucide'
import { Menu, MenuItem } from 'src/view/component/control/menu'
import { Icon } from 'src/view/component/primitive/svg-icon'
import { useGlobalServices } from 'src/view/hooks/use-services'
import { getLanguage, setLanguage, t } from 'src/shared/i18n'
import { invalidateAuthState } from 'src/view/pages/home'
import { LoginDialogComp } from 'src/view/pages/home/login-dialog'
import { invalidateQuery, QUERY_KEY } from 'src/view/query'

export const HomeHeaderComp: FC<{}> = observer(({}) => {
  const [loginDialogOpened, setLoginDialogOpened] = useState(false)
  const { authAPI, fileAction } = useGlobalServices()

  const { data: user } = useQuery({
    queryKey: [QUERY_KEY.getUser],
    queryFn: authAPI.getUser,
  })

  const handleLanguageChange = () => {
    setLanguage(getLanguage() === 'zh' ? 'en' : 'zh')
  }

  return (
    <G className={cls()} horizontal='auto 1fr' center gap={16}>
      <G horizontal center gap={8}>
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
      <G className={cls('right')} horizontal center gap={16}>
        <G horizontal center gap={8}>
          <Btn
            variant='solid'
            onClick={async () => {
              await fileAction.newFile(false)
              invalidateQuery([QUERY_KEY.listFiles])
            }}>
            {t('new file')}
          </Btn>
        </G>
        <AuthComp user={user} onOpenLogin={() => setLoginDialogOpened(true)} />
      </G>
      <LoginDialogComp
        open={loginDialogOpened}
        onOpenChange={setLoginDialogOpened}
      />
    </G>
  )
})

type AuthProps = { user: AuthSchema['user'] | Nil; onOpenLogin: () => void }

const AuthComp: FC<AuthProps> = observer(({ user, onOpenLogin }) => {
  const { authAPI } = useGlobalServices()

  let menus: MenuItem[][] = [
    [
      {
        name: '退出登陆',
        callback: async () => {
          await authAPI.signOut()
          invalidateAuthState()
        },
      },
    ],
  ]

  return (
    <Fragment>
      {!user && (
        <Btn variant='outline' onClick={onOpenLogin}>
          {t('login')}
        </Btn>
      )}
      {user ? (
        <Menu menus={menus}>
          <img src={user?.avatar} className={cls('avatar')} />
        </Menu>
      ) : (
        <img src={Assets.home.login.guest} className={cls('avatar')} />
      )}
    </Fragment>
  )
})

const cls = classes(css`
  @layer local-components {
    height: 48px;
    padding: 0 20px;
    justify-content: space-between;
    border-bottom: var(--border-width) solid var(--border-color);
    &-title {
      font-weight: 600;
      font-size: 18px;
      color: var(--color);
      &-icon {
        width: 80px;
        height: 40px;
        color: var(--color);
      }
      &-github {
        width: 24px;
        height: 24px;
        display: grid;
        place-content: center;
        color: black;
      }
    }
    &-right {
      justify-content: flex-end;
    }
    &-avatar {
      width: 32px;
      height: 32px;
      border-radius: 50%;
      cursor: pointer;
    }
  }
`)
