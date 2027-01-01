import { css } from '@emotion/css'
import { classes } from 'src/view/styles/classes'

export const desktopQuery = '(min-width: 960px)'

export const shell = classes(css`
  @layer local-components {
    position: relative;
    width: 100%;
    height: 100%;
    overflow: hidden;
    background: var(--bg-canvas);
    --shell-side: var(--island-gap);
    &[data-panels='true'] {
      --shell-side: calc(var(--island-width) + var(--island-gap) + var(--space-xl));
    }
    & > [data-variant] {
      position: absolute;
      z-index: var(--z-island);
    }
    & > [data-variant='rail'] {
      inset-block: var(--island-gap);
      overflow: hidden;
      & > div:last-child {
        min-width: 0;
        overflow: hidden;
      }
    }
    &-left {
      left: var(--island-gap);
    }
    &-right {
      right: var(--island-gap);
    }
    &-tools {
      bottom: var(--island-gap);
      left: 50%;
      transform: translateX(-50%);
      height: var(--toolbar-height);
      && {
        width: max-content;
        max-width: calc(100% - 2 * var(--shell-side));
      }
      & > div {
        min-width: 0;
        overflow-x: auto;
        scrollbar-width: none;
      }
      & > div > * {
        flex: none;
      }
      @media (960px <= width < 1010px), (width < 440px) {
        --toolbar-button: var(--size-sm);
      }
      @media (width < 380px) {
        --toolbar-button: var(--size-xs);
        --toolbar-gap: var(--border-width);
      }
      && {
        border-radius: var(--toolbar-radius);
      }
      &&[data-variant] > div {
        gap: var(--toolbar-gap);
        padding: var(--toolbar-padding);
      }
      & button[data-icon-only][data-size],
      & i {
        width: var(--toolbar-button);
        height: var(--toolbar-button);
        border-radius: var(--space-lg);
      }
      & button[data-icon-only] {
        font-size: inherit;
      }
      & button[data-icon-only][aria-haspopup='menu'] {
        width: var(--toolbar-arrow);
        color: var(--text-secondary);
        border-radius: var(--radius-sm);
      }
    }
    &-zoom {
      bottom: var(--space-2xl);
      right: var(--shell-side);
      && {
        height: var(--size-md);
        border-radius: var(--zoom-radius);
      }
      &&[data-variant] > div {
        padding: 3px;
        gap: var(--toolbar-gap);
      }
      & button[data-size] {
        height: 28px;
        border: 0;
      }
    }
    &[data-panels='true'] &-zoom {
      @media (960px <= width < 1310px) {
        bottom: calc(2 * var(--island-gap) + var(--toolbar-height));
      }
    }
    @media (width < 720px) {
      &-zoom {
        bottom: calc(2 * var(--island-gap) + var(--toolbar-height));
      }
    }
    @media (width < 960px) {
      &[data-panels='true'] {
        --shell-side: var(--island-gap);
      }
      & > [data-variant='rail'] {
        bottom: calc(3 * var(--island-gap) + var(--toolbar-height) + var(--size-md));
      }
    }
    @media (width < 600px) {
      & > [data-variant='rail'] {
        left: var(--island-gap);
        width: calc(100% - 2 * var(--island-gap));
        height: calc(
          (100% - var(--toolbar-height) - 5 * var(--island-gap) - var(--size-md)) / 2
        );
      }
      & > &-right[data-variant] {
        top: calc(
          (100% - var(--toolbar-height) - var(--island-gap) - var(--size-md)) / 2
        );
      }
    }
  }
`)
