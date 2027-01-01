import { css } from '@emotion/css'
import { classes } from 'src/view/styles/classes'

export const fieldBoxCls = classes(css`
  @layer local-components {
    & {
      display: inline-flex;
      align-items: center;
      gap: var(--space-sm);
      width: 100%;
      height: var(--size-sm);
      padding: 0 var(--space-md);
      border-radius: var(--radius-md);
      color: var(--text-primary);
      font-size: var(--font-size-control);
      font-weight: var(--font-weight-medium);
      letter-spacing: 0;
      font-variant-numeric: tabular-nums;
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
    }
    &[data-variant='filled']:hover:not(:focus-within) {
      background: var(--bg-hover);
    }
    &[data-variant='filled']:focus-within {
      background: var(--bg-surface);
      box-shadow: var(--focus-ring);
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
      height: 100%;
      border: none;
      outline: none;
      background: transparent;
      font-size: inherit;
      font-weight: inherit;
      color: inherit;
      &::placeholder {
        color: var(--text-muted);
      }
    }
  }
`)
