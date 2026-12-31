import { css } from '@emotion/css'
import { classes } from 'src/view/styles/classes'

export const sectionCls = classes(css`
  @layer local-components {
    padding: var(--space-2xl);
    &-filters {
      margin-bottom: var(--space-xl);
    }
    & h2 {
      margin: 0 0 var(--space-md);
      color: var(--text-primary);
      font-size: var(--font-size-section);
      font-weight: var(--font-weight-heading);
    }
    & > p {
      margin: 0 0 var(--space-xl);
      color: var(--text-secondary);
    }
  }
`)

export const gridCls = classes(css`
  @layer local-components {
    display: grid;
    grid-template-columns: repeat(
      auto-fill,
      minmax(min(100%, var(--gallery-card-width)), 1fr)
    );
    gap: var(--space-xl);
  }
`)

export const cardCls = classes(css`
  @layer local-components {
    display: block;
    min-width: 0;
    border: var(--border-width) solid var(--border-color);
    border-radius: var(--radius-md);
    background: var(--bg-surface);
    text-decoration: none;
    overflow: hidden;
    transition:
      transform 160ms ease,
      box-shadow 160ms ease;
    &:hover,
    &:focus-visible {
      transform: translateY(calc(-1 * var(--space-xs)));
      box-shadow: var(--shadow-md);
    }
    &-cover {
      position: relative;
      aspect-ratio: 5 / 3;
      background: var(--bg-subtle);
      background-image: radial-gradient(
        var(--border-color) var(--border-width),
        transparent var(--border-width)
      );
      background-size: var(--space-xl) var(--space-xl);
      & img {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        object-fit: contain;
      }
    }
    &-caption {
      display: grid;
      gap: var(--space-sm);
      padding: var(--space-xl);
    }
    &-visibility {
      position: absolute;
      top: var(--space-md);
      right: var(--space-md);
      padding: var(--space-xs) var(--space-md);
      background: var(--bg-surface);
      border-radius: var(--radius-sm);
    }
  }
`)
