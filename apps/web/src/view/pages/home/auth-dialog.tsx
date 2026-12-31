import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { observer } from 'mobx-react-lite'
import { t } from 'src/shared/i18n'
import { Dialog } from 'src/view/component/control/dialog'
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
    <Dialog open={open} onOpenChange={onOpenChange} title={t('sign in')}>
      <G vertical gap='var(--space-xl)'>
        {capabilities.isPending && <Text>{t('loading auth')}</Text>}
        {capabilities.data?.googleEnabled && (
          <Btn
            variant='solid'
            disabled={login.isPending}
            onClick={() => login.mutate('google')}>
            {t('google login')}
          </Btn>
        )}
        {capabilities.data?.googleEnabled === false && (
          <Text>{t('local only')}</Text>
        )}
        {capabilities.data?.devLoginEnabled && (
          <>
            <Divider />
            <Text tone='secondary'>{t('dev login')}</Text>
            <G horizontal gap='var(--space-md)'>
              <Btn disabled={login.isPending} onClick={() => login.mutate('alice')}>
                Alice
              </Btn>
              <Btn disabled={login.isPending} onClick={() => login.mutate('bob')}>
                Bob
              </Btn>
            </G>
          </>
        )}
        {(capabilities.isError || login.isError) && (
          <Text role='alert' tone='danger'>
            {t('login failed')}
          </Text>
        )}
        <Btn onClick={() => onOpenChange(false)}>{t('close')}</Btn>
      </G>
    </Dialog>
  )
})
