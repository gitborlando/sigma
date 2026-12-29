import { css } from '@emotion/css'
import { observer } from 'mobx-react-lite'
import { useState } from 'react'
import { Tooltip } from 'src/view/component/control/tooltip'
import { Btn } from 'src/view/component/primitive/btn'
import { useEditorServices } from 'src/view/hooks/use-services'
import { classes, withCssVars } from 'src/view/styles/classes'

const maxAvatars = 4

export const Collaborators = observer(() => {
  const { yAware } = useEditorServices()
  const collaborators = Object.entries(yAware.others)
  if (!collaborators.length) return null

  return (
    <div className={avatarCls('stack')} aria-label='在线协作者'>
      {collaborators.slice(0, maxAvatars).map(([clientId, client]) => (
        <CollaboratorAvatar
          key={clientId}
          clientId={clientId}
          avatar={client.userAvatar}
        />
      ))}
      {collaborators.length > maxAvatars && (
        <span className={avatarCls('badge')}>
          +{collaborators.length - maxAvatars}
        </span>
      )}
    </div>
  )
})

const CollaboratorAvatar = observer(
  ({ clientId, avatar }: { clientId: string; avatar?: string }) => {
    const { yAware, viewportAction } = useEditorServices()
    const [brokenAvatar, setBrokenAvatar] = useState<string>()
    const name = yAware.getClientName(clientId)
    const following = yAware.observingClientId === Number(clientId)
    const label = `${name} · ${following ? '点击取消跟随' : '点击跟随视角'}`
    const initials = name
      .split(/\s+/)
      .slice(0, 2)
      .map((word) => Array.from(word)[0])
      .join('')
      .toUpperCase()

    return (
      <Tooltip content={label}>
        <Btn
          size='sm'
          className={avatarCls('badge')}
          aria-label={label}
          aria-pressed={following}
          style={withCssVars(undefined, {
            '--collaborator-color': yAware.getClientColor(clientId),
          })}
          onClick={() => viewportAction.followClient(clientId)}>
          {avatar && avatar !== brokenAvatar ? (
            <img src={avatar} alt='' onError={() => setBrokenAvatar(avatar)} />
          ) : (
            initials
          )}
        </Btn>
      </Tooltip>
    )
  },
)

const avatarCls = classes(css`
  @layer local-components {
    &-stack {
      display: inline-flex;
      align-items: center;
      padding-inline: var(--space-xs);
    }
    &-badge {
      display: grid;
      place-items: center;
      width: var(--size-sm);
      height: var(--size-sm);
      padding: 0;
      border-radius: 50%;
      border: calc(2 * var(--border-width)) solid
        var(--collaborator-color, var(--border-color));
      background: color-mix(
        in srgb,
        var(--collaborator-color, var(--bg-subtle)) 26%,
        var(--bg-surface)
      );
      color: var(--text-primary);
      font-size: var(--font-size-xs);
      font-weight: var(--font-weight-heading);
      & + & {
        margin-inline-start: calc(-1 * var(--space-xs));
      }
      & img {
        width: 100%;
        height: 100%;
        object-fit: cover;
        border-radius: inherit;
      }
      &[data-size='sm'] {
        padding-inline: 0;
        font-size: var(--font-size-xs);
      }
      &[data-variant='ghost']:hover {
        background: color-mix(
          in srgb,
          var(--collaborator-color) 26%,
          var(--bg-surface)
        );
      }
      &[aria-pressed='true'],
      &:focus-visible {
        z-index: 1;
        outline: calc(2 * var(--border-width)) solid var(--collaborator-color);
        outline-offset: var(--border-width);
      }
    }
  }
`)
