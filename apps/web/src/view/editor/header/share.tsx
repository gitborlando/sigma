import { css } from '@emotion/css'
import { useMutation, useQuery } from '@tanstack/react-query'
import { observer } from 'mobx-react-lite'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import { t } from 'src/shared/i18n'
import { Dialog } from 'src/view/component/control/dialog'
import { Popover } from 'src/view/component/control/popover'
import { Select } from 'src/view/component/control/select'
import { Btn } from 'src/view/component/primitive/btn'
import { G } from 'src/view/component/primitive/grid'
import { Text } from 'src/view/component/primitive/text'
import { useEditorServices, useGlobalServices } from 'src/view/hooks/use-services'
import { AuthDialog } from 'src/view/pages/home/auth-dialog'
import { QUERY_KEY } from 'src/view/query'
import { classes } from 'src/view/styles/classes'

export const SharePopover = observer(() => {
  const { session, ySync } = useEditorServices()
  const update = useMutation({ mutationFn: ySync.updateVisibility })
  const copy = useMutation({
    mutationFn: () => navigator.clipboard.writeText(location.href),
  })
  const { isSuccess, reset, submittedAt } = copy

  useEffect(() => {
    if (!isSuccess) return

    const timer = setTimeout(reset, 1800)
    return () => clearTimeout(timer)
  }, [isSuccess, reset, submittedAt])

  if (session.mode !== 'cloud' || ySync.role !== 'owner') return null

  const options = (['private', 'link_view', 'link_edit'] as const).map((value) => ({
    value,
    label: t(value),
  }))
  return (
    <Popover trigger={<Btn variant='solid'>{t('share')}</Btn>}>
      <G vertical gap='var(--space-lg)' className={panel()}>
        <Text variant='head'>{t('link access')}</Text>
        <Select
          portalled={false}
          options={options}
          value={ySync.visibility}
          disabled={update.isPending}
          onChange={(value) => {
            const option = options.find((permission) => permission.value === value)
            if (option) update.mutate(option.value)
          }}
        />
        <Btn variant='outline' onClick={() => copy.mutate()}>
          {isSuccess ? t('copied') : t('copy link')}
        </Btn>
        {(copy.isError || update.isError) && (
          <Text role='alert' tone='danger'>
            {t('operation failed')}
          </Text>
        )}
      </G>
    </Popover>
  )
})

export const SaveDraft = observer(() => {
  const { session } = useEditorServices()
  const { authAPI } = useGlobalServices()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)

  const { data: user, isLoading } = useQuery({
    queryKey: [QUERY_KEY.getUser],
    queryFn: authAPI.getUser,
  })
  const save = useMutation({
    mutationFn: session.promoteDraftToCloud,
    onSuccess: ({ id, changed }) => {
      if (!changed) return navigate(`/fileId/${id}`)
    },
  })

  return (
    <>
      <Btn
        size='sm'
        variant='solid'
        disabled={save.isPending || isLoading || session.loadState !== 'ready'}
        onClick={() => (user ? save.mutate() : setOpen(true))}>
        {t('save cloud')}
      </Btn>
      {open && <AuthDialog open onOpenChange={setOpen} />}
      <Dialog
        open={save.isError || !!save.data?.changed}
        title={save.isError ? t('operation failed') : t('cloud copy created')}
        onOpenChange={() => save.reset()}>
        <Text>{save.isError ? t('cloud save failed') : t('draft changed')}</Text>
        {save.data?.changed && (
          <Btn onClick={() => navigate(`/fileId/${save.data.id}`)}>
            {t('open cloud copy')}
          </Btn>
        )}
        <Btn onClick={() => save.reset()}>{t('close')}</Btn>
      </Dialog>
    </>
  )
})

const panel = classes(css`
  @layer local-components {
    width: var(--floating-panel-width);
    padding: var(--space-lg);
  }
`)
