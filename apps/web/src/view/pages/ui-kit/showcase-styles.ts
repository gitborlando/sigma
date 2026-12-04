import { css } from '@emotion/css'
import { classes } from 'src/view/styles/classes'

export const showcaseCls = classes(css`
  @layer local-components {
    & {
      height: 100vh;
      width: 100%;
      overflow: auto;
      padding: var(--space-2xl);
      color: var(--text-primary);
      background: var(--bg-subtle);
    }
    &-section {
      padding: var(--space-xl);
      margin-block: var(--space-xl);
      background: var(--bg-surface);
      border-radius: var(--radius-md);
      box-shadow: var(--shadow-sm);
    }
    &-row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-lg);
      margin-block: var(--space-lg);
    }
    &-stack {
      display: grid;
      gap: var(--space-md);
    }
    &-field {
      width: var(--floating-panel-width);
    }
    &-scroll {
      width: var(--floating-panel-width);
      height: calc(var(--size-lg) * 3);
      border: var(--border-width) solid var(--border-color);
    }
    &-scroll-content {
      width: calc(var(--floating-panel-width) * 2);
    }
    &-output {
      display: block;
      color: var(--text-secondary);
      font-size: var(--font-size-sm);
      margin-block: var(--space-md);
    }
    & h1 {
      font-size: var(--font-size-xl);
    }
    & h2 {
      font-size: var(--font-size-lg);
      margin-bottom: var(--space-lg);
    }
    & h3 {
      font-size: var(--font-size-md);
      margin-top: var(--space-xl);
    }
  }
`)

export const showcaseSizes = ['xs', 'sm', 'md', 'lg'] as const
