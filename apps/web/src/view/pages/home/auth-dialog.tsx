import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { observer } from 'mobx-react-lite'
import { t } from 'src/shared/i18n'
import { Dialog } from 'src/view/component/control/dialog'
import { BrandMark } from 'src/view/component/primitive/brand-mark'
import { dialogCls } from 'src/view/pages/home/gallery-styles'
import { Btn } from 'src/view/component/primitive/btn'
import { Divider } from 'src/view/component/primitive/divider'
import { G } from 'src/view/component/primitive/grid'
import { Text } from 'src/view/component/primitive/text'
import { useGlobalServices } from 'src/view/hooks/use-services'
import { QUERY_KEY } from 'src/view/query'

type AuthProps = { open: boolean; onOpenChange: (open: boolean) => void }

export const AuthDialog = observer(({ open, onOpenChange }: AuthProps) => {
  const { authAPI } = useGlobalServices()
  const client = useQueryClient()

  const capabilities = useQuery({
    queryKey: ['authCapabilities'],
    queryFn: authAPI.getCapabilities,
    enabled: open,
  })
  const login = useMutation({
    mutationFn: async (provider: 'google' | 'alice' | 'bob') => {
      if (provider === 'google')
        return authAPI.signInWithGoogle(location.pathname + location.search)

      await authAPI.signInDev(provider)
      await client.invalidateQueries({ queryKey: [QUERY_KEY.getUser] })
      await client.invalidateQueries({ queryKey: [QUERY_KEY.listFiles] })
      onOpenChange(false)
    },
  })

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      className={dialogCls()}
      closeLabel={t('close')}
      title={
        <>
          <BrandMark />
          {t('sign in')}
        </>
      }>
      <G vertical gap='var(--space-xl)'>
        {capabilities.isPending && <Text>{t('loading auth')}</Text>}
        {capabilities.data?.googleEnabled && (
          <Btn
            variant='solid'
            size='lg'
            disabled={login.isPending}
            onClick={() => login.mutate('google')}>
            {t('google login')}
          </Btn>
        )}
        {capabilities.data?.googleEnabled === false && (
          <Text tone='secondary' variant='common'>
            {t('local only')}
          </Text>
        )}
        {capabilities.data?.devLoginEnabled && (
          <>
            <Divider />
            <Text tone='secondary'>{t('dev login')}</Text>
            <G horizontal='1fr 1fr' gap='var(--space-md)'>
              {(['alice', 'bob'] as const).map((account) => (
                <Btn
                  key={account}
                  variant='outline'
                  disabled={login.isPending}
                  onClick={() => login.mutate(account)}>
                  {account === 'alice' ? 'Alice' : 'Bob'}
                </Btn>
              ))}
            </G>
          </>
        )}
        {(capabilities.isError || login.isError) && (
          <Text role='alert' tone='danger'>
            {t('login failed')}
          </Text>
        )}
      </G>
    </Dialog>
  )
})
