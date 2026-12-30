export const isMac =
  typeof navigator !== 'undefined' &&
  /Mac|iPhone|iPad|iPod/i.test(`${navigator.platform} ${navigator.userAgent}`)

export const toHotkeyBinding = (shortcut: string) => {
  if (shortcut === 'del') return 'del, backspace'
  if (shortcut.startsWith('ctrl+'))
    return `${shortcut}, ${shortcut.replace(/^ctrl\+/, 'command+')}`
  return shortcut
}

export const formatShortcutKeys = (shortcut: string, mac = isMac) => {
  const labels: Record<string, string> = mac
    ? { ctrl: '⌘', shift: '⇧', alt: '⌥', del: '⌫' }
    : { ctrl: 'Ctrl', shift: 'Shift', alt: 'Alt', del: 'Del' }
  return shortcut.split('+').map((key) => labels[key] ?? key.toUpperCase())
}

export const formatShortcut = (shortcut: string, mac = isMac) =>
  formatShortcutKeys(shortcut, mac).join(mac ? '' : '+')
