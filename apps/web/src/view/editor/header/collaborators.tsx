import { observer } from 'mobx-react-lite'
import { t } from 'src/shared/i18n'
import { Tooltip } from 'src/view/component/control/tooltip'
import { Avatar, AvatarStack } from 'src/view/component/primitive/avatar'
import { useEditorServices } from 'src/view/hooks/use-services'

export const Collaborators = observer(() => {
  const { yAware, viewportAction } = useEditorServices()
  const collaborators = Object.entries(yAware.others)
  if (!collaborators.length) return null

  return (
    <AvatarStack max={4} size='xs' aria-label={t('online collaborators')}>
      {collaborators.map(([clientId, client]) => {
        const name = yAware.getClientName(clientId)
        const following = yAware.observingClientId === Number(clientId)
        const label = `${name} · ${following ? t('stop following') : t('follow view')}`
        return (
          <Tooltip key={clientId} content={label}>
            <Avatar
              size='xs'
              name={name}
              src={client.userAvatar}
              active={following}
              aria-label={label}
              aria-pressed={following}
              ringColor={yAware.getClientColor(clientId)}
              onClick={() => viewportAction.followClient(clientId)}
            />
          </Tooltip>
        )
      })}
    </AvatarStack>
  )
})
