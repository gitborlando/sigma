import { css } from '@emotion/css'
import { classes } from 'src/view/styles/classes'

export const sectionCls = classes(css`
  @layer local-components {
    & + & {
      margin-top: var(--size-sm);
      padding-top: var(--size-sm);
      border-top: var(--border-width) solid var(--border-subtle);
    }
    &-filters {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: var(--space-xl);
      margin-bottom: 20px;
    }
    &-filters &-search[data-variant='filled'] {
      width: clamp(170px, 21vw, 292px);
      height: var(--home-control-height);
      padding: 0 12px;
      gap: var(--space-md);
      border-radius: var(--radius-control-sm);
      background: var(--bg-surface);
      border: var(--border-width) solid var(--border-subtle);
      box-shadow: 0 1px 3px #27295506;
      &:focus-within {
        border-color: var(--accent);
        box-shadow: var(--focus-ring);
      }
    }
    & h2 {
      margin: 0 0 20px;
      color: var(--text-primary);
      font-size: var(--font-size-section);
      font-weight: var(--font-weight-title);
      letter-spacing: -0.7px;
      &:has(+ p:not([role='alert'])) {
        margin-bottom: var(--space-sm);
      }
    }
    & > p {
      margin: 0 0 20px;
      color: var(--text-secondary);
    }
  }
`)

export const gridCls = classes(css`
  @layer local-components {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: var(--space-2xl);
    @media (max-width: 1160px) {
      gap: 16px;
    }
    @media (max-width: 940px) {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
    @media (max-width: 520px) {
      grid-template-columns: 1fr;
    }
  }
`)

export const cardCls = classes(css`
  @layer local-components {
    display: block;
    min-width: 0;
    position: relative;
    border-radius: var(--radius-lg);
    box-shadow: 0 0 0 var(--border-width) var(--border-subtle);
    background: var(--bg-surface);
    color: inherit;
    text-decoration: none;
    overflow: hidden;
    transition: box-shadow 150ms ease;
    &:hover,
    &:focus-within {
      outline: none;
      box-shadow: 0 0 0 calc(var(--border-width) + var(--divider-width))
        var(--accent);
    }
    &-template-caption {
      display: flex;
      align-items: center;
      gap: 9px;
      padding: 15px 16px;
      line-height: 20px;
      & > div {
        display: grid;
        gap: var(--space-xs);
        overflow-wrap: anywhere;
      }
      & strong {
        font-size: var(--font-size-xl);
        font-weight: 700;
        letter-spacing: -0.4px;
        color: var(--text-primary);
      }
      & span {
        font-size: var(--font-size-control);
        font-weight: 450;
      }
    }
    &-arrow {
      margin-left: auto;
      flex: none;
      color: var(--text-muted);
    }
    &:hover &-arrow,
    &:focus-within &-arrow,
    &-icon {
      color: var(--accent);
    }
    &-link {
      display: block;
      color: inherit;
      text-decoration: none;
      outline: none;
    }
    &-cover,
    &-file-cover {
      position: relative;
      aspect-ratio: 1.78;
      background: var(--bg-hover);
      & img {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        object-fit: contain;
      }
    }
    &-file-cover {
      aspect-ratio: 1.9;
    }
    &-caption {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: 3px;
      padding: 13px 48px 14px 15px;
      & strong {
        font-size: var(--font-size-lg);
        font-weight: 600;
      }
      & time {
        margin-left: 24px;
        font-weight: 430;
        font-size: var(--font-size-sm);
        color: var(--text-secondary);
        font-variant-numeric: tabular-nums;
      }
    }
    & &-more {
      position: absolute;
      right: 12px;
      bottom: 20px;
      width: 30px;
      height: 30px;
      border-radius: 9px;
    }
    &-visibility {
      position: absolute;
      top: var(--space-md);
      right: var(--space-md);
      padding: var(--space-xs) var(--space-md);
      background: var(--bg-surface);
      border-radius: var(--size-lg);
      box-shadow: var(--shadow-sm);
    }
    @media (prefers-reduced-motion: reduce) {
      transition: none;
    }
  }
`)

export const dialogCls = classes(css`
  @layer local-components {
    &[role='dialog'] {
      width: var(--home-dialog-width);
      padding: var(--space-2xl);
      gap: var(--space-2xl);
      grid-template-columns: minmax(0, 1fr);
      overflow-wrap: anywhere;
      & [data-part='title'] {
        display: flex;
        align-items: center;
        gap: var(--space-md);
        font-size: var(--font-size-xl);
        font-weight: var(--font-weight-heading);
      }
    }
  }
`)
