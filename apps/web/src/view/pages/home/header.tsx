import { css } from '@emotion/css'
import { observer } from 'mobx-react-lite'
import { useQuery } from '@tanstack/react-query'
import { Assets } from 'src/view/assets/assets'
import { G } from 'src/view/component/primitive/grid'
import { classes } from 'src/view/styles/classes'
import { Github, LucideLanguages } from 'lucide-react'
import { Btn } from 'src/view/component/primitive/btn'
import { Lucide } from 'src/view/component/primitive/lucide'
import { Icon } from 'src/view/component/primitive/svg-icon'
import { useGlobalServices } from 'src/view/hooks/use-services'
import { getLanguage, setLanguage, t } from 'src/shared/i18n'
import { invalidateQuery, QUERY_KEY } from 'src/view/query'

export const HomeHeaderComp = observer(() => {
  const { fileAction, authAPI } = useGlobalServices()
  const { data: user } = useQuery({
    queryKey: [QUERY_KEY.getUser],
    queryFn: authAPI.getUser,
  })

  const handleLanguageChange = () => {
    setLanguage(getLanguage() === 'zh' ? 'en' : 'zh')
  }

  return (
    <G className={cls()} horizontal='auto 1fr' center gap={16}>
      <G horizontal fit center gap={8}>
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
      <G className={cls('right')} horizontal fit center gap={16}>
        <Btn
          variant='solid'
          disabled={!user}
          onClick={async () => {
            await fileAction.newFile(false)
            invalidateQuery([QUERY_KEY.listFiles])
          }}>
          {t('new file')}
        </Btn>
      </G>
    </G>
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
      justify-self: end;
    }
  }
`)
