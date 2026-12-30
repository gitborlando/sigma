export const isEditableElement = (element: Element | null) =>
  (element instanceof HTMLElement && element.isContentEditable) ||
  !!element?.closest(
    'input, textarea, select, [contenteditable]:not([contenteditable="false"])',
  )
