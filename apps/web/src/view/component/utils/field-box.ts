import { css } from '@emotion/css'
import { classes } from 'src/view/styles/classes'

export const fieldBoxCls = classes(css`
  @layer local-components {
    & {
      display: inline-flex;
      align-items: center;
      gap: var(--space-md);
      width: 100%;
      height: var(--size-sm);
      padding: 0 var(--space-md);
      border-radius: var(--radius-md);
      color: var(--text-primary);
    }

    &[data-size='xs'] {
      height: var(--size-xs);
    }
    &[data-size='sm'] {
      height: var(--size-sm);
    }
    &[data-size='md'] {
      height: var(--size-md);
    }
    &[data-size='lg'] {
      height: var(--size-lg);
    }

    &[data-variant='filled'] {
      background: var(--bg-subtle);
      &:focus-within {
        background: var(--bg-surface);
        outline: var(--border-width) solid var(--color);
      }
    }

    &[data-disabled='true'] {
      opacity: 0.4;
      cursor: not-allowed;
      pointer-events: none;
    }

    &-prefix,
    &-addon {
      display: inline-flex;
      align-items: center;
      flex-shrink: 0;
    }
    &-prefix {
      justify-content: center;
    }
    &-addon {
      font-size: var(--font-size-sm);
      color: var(--text-muted);
    }
    &-input {
      flex: 1;
      width: 100%;
      min-width: 0;
      border: none;
      outline: none;
      background: transparent;
      font-size: var(--font-size-sm);
      color: inherit;
      &::placeholder {
        color: var(--text-secondary);
      }
    }
  }
`)
