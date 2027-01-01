import { css } from '@emotion/css'
import { classes } from 'src/view/styles/classes'

export type SquareSize = 'xs' | 'sm' | 'md' | 'lg'

export const square = classes(css`
  @layer local-components {
    display: inline-grid;
    place-items: center;
    position: relative;
    flex: none;
    width: var(--edge);
    height: var(--edge);
    border: none;
    padding: 0;
    &[data-size='xs'] {
      --edge: var(--size-xs);
    }
    &[data-size='sm'] {
      --edge: var(--size-sm);
    }
    &[data-size='md'] {
      --edge: var(--size-md);
    }
    &[data-size='lg'] {
      --edge: var(--size-lg);
    }
    &[data-interactive='true']:not(:disabled) {
      cursor: pointer;
    }
    &[data-active='true'],
    &:focus-visible {
      outline: none;
      box-shadow: var(--focus-ring);
    }
    &[aria-disabled='true'] {
      opacity: 0.4;
    }
  }
`)
