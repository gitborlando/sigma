import { CollabAPI } from 'src/global/api/collab'
import { expect, it, vi } from 'vitest'
import * as Y from 'yjs'

const provider = vi.hoisted(() => ({
  synced: false,
  hasUnsyncedChanges: true,
  onSynced: () => {},
  destroy: vi.fn(),
}))

vi.mock('@hocuspocus/provider', () => ({
  HocuspocusProvider: class {
    constructor(options: { onSynced: () => void }) {
      provider.onSynced = options.onSynced
      return provider
    }
  },
}))

it('opens the editor as soon as the initial sync arrives despite pending updates', ({
  onTestFinished,
}) => {
  vi.stubGlobal('location', new URL('https://example.org'))
  const document = new Y.Doc()
  const onSynced = vi.fn()
  const connection = new CollabAPI().connect({
    fileId: 'file',
    document,
    readOnly: false,
    onSynced,
    onClose: vi.fn(),
    onReadOnly: vi.fn(),
    onStateless: vi.fn(),
  })
  onTestFinished(() => {
    connection.destroy()
    document.destroy()
    vi.unstubAllGlobals()
  })

  provider.onSynced()
  expect(onSynced).not.toHaveBeenCalled()
  provider.synced = true
  provider.onSynced()
  expect(onSynced).toHaveBeenCalledOnce()
})
