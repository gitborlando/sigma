import { css } from '@emotion/css'
import { observer } from 'mobx-react-lite'
import { Component, type ReactNode } from 'react'
import { t } from 'src/shared/i18n'
import { Btn } from 'src/view/component/primitive/btn'
import { G } from 'src/view/component/primitive/grid'
import { Text } from 'src/view/component/primitive/text'
import { classes } from 'src/view/styles/classes'

type BoundaryProps = { children: ReactNode; fallback?: ReactNode }

export class ErrorBoundary extends Component<BoundaryProps> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    if (!this.state.failed) return this.props.children
    return this.props.fallback ?? <ErrorPage />
  }
}

type ErrorPageProps = { message?: string; onRetry?: () => void; onHome?: () => void }

export const ErrorPage = observer(
  ({
    message = t('something went wrong'),
    onRetry = () => window.location.reload(),
    onHome = () => window.location.assign('/'),
  }: ErrorPageProps) => (
    <G center className={cls()}>
      <G fit center vertical gap='var(--space-xl)' className={cls('card')}>
        <Text role='alert' variant='common'>
          {message}
        </Text>
        <G fit horizontal gap='var(--space-md)'>
          <Btn variant='outline' onClick={onHome}>
            {t('return home')}
          </Btn>
          <Btn variant='solid' onClick={onRetry}>
            {t('retry')}
          </Btn>
        </G>
      </G>
    </G>
  ),
)

const cls = classes(css`
  @layer local-components {
    background: var(--bg-subtle);
    padding: var(--space-lg);
    &-card {
      max-width: 100%;
      padding: var(--space-2xl);
      background: var(--bg-surface);
      box-shadow: var(--shadow-sm);
      border-radius: var(--radius-md);
    }
  }
`)
