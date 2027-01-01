import { css } from '@emotion/css'
import { useQuery } from '@tanstack/react-query'
import { Github, Languages, Plus } from 'lucide-react'
import { observer } from 'mobx-react-lite'
import { getLanguage, setLanguage, t } from 'src/shared/i18n'
import { Menu } from 'src/view/component/control/menu'
import { Avatar } from 'src/view/component/primitive/avatar'
import { BrandMark } from 'src/view/component/primitive/brand-mark'
import { Btn } from 'src/view/component/primitive/btn'
import { Lucide } from 'src/view/component/primitive/lucide'
import { useGlobalServices } from 'src/view/hooks/use-services'
import { classes } from 'src/view/styles/classes'

type HeaderProps = {
  userName?: string
  busy: boolean
  create: () => void
  importFile: () => void
  signIn: () => void
  signOut: () => void
}

export const HomeHeaderComp = observer(
  ({ userName, busy, create, importFile, signIn, signOut }: HeaderProps) => {
    const { authAPI } = useGlobalServices()
    const capabilities = useQuery({
      queryKey: ['authCapabilities'],
      queryFn: authAPI.getCapabilities,
      enabled: userName !== undefined,
    })
    const accountMenu = [{ name: t('sign out'), callback: signOut }]
    if (capabilities.data?.devLoginEnabled)
      accountMenu.unshift({ name: t('switch account'), callback: signIn })

    return (
      <header className={cls()}>
        <div className={cls('bar')}>
          <div className={cls('brand')}>
            <BrandMark size={35} /> Sigma
          </div>
          <a
            href='https://github.com/gitborlando/sigma'
            target='_blank'
            rel='noreferrer'
            aria-label='Sigma GitHub'
            className={cls('github')}>
            <Lucide icon={Github} />
          </a>
          <Btn
            size='md'
            aria-label={t('switch language')}
            title={t('switch language')}
            icon={<Lucide icon={Languages} />}
            onClick={() => setLanguage(getLanguage().startsWith('zh') ? 'en' : 'zh')}
          />
          <Btn variant='outline' disabled={busy} onClick={importFile}>
            {t('import json')}
          </Btn>
          <Btn
            variant='solid'
            icon={<Lucide icon={Plus} />}
            disabled={busy}
            onClick={create}>
            {t('new file')}
          </Btn>
          {userName !== undefined ? (
            <Menu menus={[accountMenu]}>
              <Avatar
                interactive
                size='md'
                name={userName}
                title={userName}
                disabled={busy}
              />
            </Menu>
          ) : (
            <Btn onClick={signIn}>{t('sign in')}</Btn>
          )}
        </div>
      </header>
    )
  },
)

const cls = classes(css`
  @layer local-components {
    position: sticky;
    top: 0;
    z-index: var(--z-island);
    background: color-mix(in srgb, var(--bg-surface) 93%, transparent);
    backdrop-filter: blur(var(--space-2xl));
    border-bottom: var(--border-width) solid var(--border-subtle);
    &-bar,
    &-brand {
      display: flex;
      align-items: center;
    }
    &-bar {
      width: var(--home-width);
      min-height: var(--home-header-height);
      margin-inline: auto;
      padding-block: 0;
      gap: 12px;
      @media (width < 700px) {
        flex-wrap: wrap;
        padding-block: var(--space-md);
      }
      & > button[data-variant]:not([data-icon-only]) {
        height: var(--toolbar-button);
        border-radius: 10px;
        font-size: var(--font-size-md);
        font-weight: 550;
        padding-inline: 12px;
        white-space: nowrap;
      }
      & > button[data-variant='solid']:not([data-icon-only]) {
        height: var(--home-control-height);
        padding-inline: 17px;
        border-radius: var(--radius-control-sm);
        font-weight: 600;
        gap: var(--space-md);
      }
    }
    &-brand {
      margin-right: var(--space-md);
      gap: 5px;
      font-size: 25px;
      font-weight: 750;
      letter-spacing: -1.5px;
    }
    &-github,
    &-bar > button[data-icon-only] {
      width: var(--toolbar-button);
      height: var(--toolbar-button);
      padding: 0;
      border-radius: 10px;
    }
    &-github {
      display: grid;
      place-items: center;
      margin-left: auto;
      color: inherit;
      &:hover {
        background: var(--bg-hover);
      }
    }
  }
`)
