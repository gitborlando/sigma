import { css } from '@emotion/css'
import { classes } from 'src/view/styles/classes'

export const showcaseCls = classes(css`
  @layer local-components {
    & {
      display: grid;
      grid-template-columns: 220px minmax(0, 1fr);
      height: 100vh;
      width: 100%;
      overflow: auto;
      color: var(--text-primary);
      background: #fafbfd;
      scroll-padding-top: 32px;
    }
    &-nav {
      display: flex;
      flex-direction: column;
      gap: var(--space-xs);
      position: sticky;
      top: 0;
      height: 100vh;
      overflow: auto;
      padding: 27px 16px 20px;
      background: var(--bg-surface);
      border-right: var(--border-width) solid var(--border-subtle);
      & > div {
        font-size: var(--font-size-xs);
        color: var(--text-secondary);
        margin: 20px 12px 6px;
      }
      & a {
        display: flex;
        flex: none;
        align-items: center;
        height: var(--row-height);
        padding: 0 12px;
        border-radius: var(--radius-md);
        color: var(--text-body);
        text-decoration: none;
        &:first-child {
          height: auto;
          gap: var(--space-sm);
          margin-bottom: 13px;
          padding: 0 9px;
          font-size: 17px;
          font-weight: 690;
          letter-spacing: -0.6px;
          color: var(--text-primary);
          & svg {
            margin-right: 2px;
          }
          & span {
            color: var(--text-secondary);
            font-weight: 460;
          }
        }
        &:hover,
        &:focus-visible {
          background: var(--accent-soft);
          color: var(--accent-strong);
        }
        &:focus-visible {
          outline: none;
          box-shadow: var(--focus-ring);
        }
      }
    }
    &-main {
      width: min(960px, 100% - 100px);
      margin: 0 auto;
      padding: 48px 0 110px;
      & header strong {
        display: block;
        color: var(--accent-strong);
        font-size: 10.5px;
        font-weight: 680;
        letter-spacing: 1.65px;
      }
      & > section + section {
        margin-top: 42px;
      }
    }
    &-palette,
    &-ruler {
      display: grid;
      grid-template-columns: repeat(6, minmax(0, 1fr));
      gap: 20px 12px;
    }
    &-ruler + &-ruler {
      margin-top: 20px;
    }
    &-sample {
      display: grid;
      align-content: start;
      gap: 3px;
      overflow-wrap: anywhere;
      & code,
      & small {
        color: var(--text-secondary);
        font: var(--font-weight-medium) 11.5px/1.5 var(--font-sans);
        letter-spacing: 0.1px;
      }
    }
    &-chip {
      height: 62px;
      border-radius: 10px;
      margin-bottom: var(--space-sm);
      box-shadow: var(--shadow-sm);
      &[data-dock='true'] {
        background: var(--bg-dock);
      }
      & span {
        display: block;
        height: 100%;
        border-radius: inherit;
      }
    }
    &-measure {
      height: var(--size-lg);
      width: var(--measure);
      background: var(--accent);
      &[data-scale='radius'] {
        width: var(--island-head-height);
        background: var(--accent-soft);
        border: var(--border-width) solid var(--accent);
        border-radius: var(--measure);
      }
    }
    @media (max-width: 1040px) {
      & {
        grid-template-columns: 185px minmax(0, 1fr);
      }
      &-main {
        width: calc(100% - 56px);
      }
      &-palette,
      &-ruler {
        grid-template-columns: repeat(4, minmax(0, 1fr));
      }
    }
    @media (max-width: 820px) {
      & {
        display: block;
        scroll-padding-top: 80px;
      }
      &-nav {
        z-index: var(--z-island);
        height: auto;
        flex-direction: row;
        white-space: nowrap;
        padding: 9px;
        border-right: 0;
        border-bottom: var(--border-width) solid var(--border-subtle);
      }
      &-nav > div {
        display: none;
      }
      &-nav a:first-child {
        margin-bottom: 0;
      }
      &-main {
        width: calc(100% - 32px);
        padding-top: 30px;
      }
    }
    @media (max-width: 600px) {
      &-palette,
      &-ruler {
        grid-template-columns: repeat(3, minmax(0, 1fr));
      }
    }
    &-section {
      padding: 20px var(--space-2xl);
      background: var(--bg-surface);
      border-radius: var(--radius-island);
      box-shadow: var(--shadow-island);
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
      padding: var(--space-xl);
    }
    &-stage {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: var(--island-gap);
      padding: var(--space-2xl);
      border-radius: var(--radius-lg);
      background: var(--bg-canvas);
      margin-block: var(--space-xl);
    }
    &-field {
      max-width: 100%;
      width: var(--floating-panel-width);
    }
    &-scroll {
      width: var(--floating-panel-width);
      height: calc(var(--size-lg) * 3);
      border: var(--border-width) solid var(--border-subtle);
      border-radius: var(--radius-md);
      padding: var(--space-sm);
      max-width: 100%;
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
      font-size: 28px;
      font-weight: 660;
      letter-spacing: -1px;
      margin: 6px 0 22px;
    }
    & h2 {
      font-size: 18px;
      font-weight: 635;
      letter-spacing: -0.45px;
      margin: 0 0 16px;
    }
    & h3 {
      font-size: var(--font-size-md);
      font-weight: var(--font-weight-heading);
      margin: 20px 0 13px;
    }
  }
`)

export const showcaseSizes = ['xs', 'sm', 'md', 'lg'] as const
