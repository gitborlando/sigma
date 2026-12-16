export const isStageOverlayEvent = (event: Event) =>
  event
    .composedPath()
    .some(
      (element) =>
        element instanceof Element && element.hasAttribute('data-stage-overlay'),
    )
