import { execFileSync } from 'node:child_process'
import { expect, test } from 'vitest'

test('Node can load the shared TypeScript sources without a loader', () => {
  const script = `
    import { createEmptyDoc, YDocCodec } from '@sigma/doc-core'
    const { yDoc } = YDocCodec.create(createEmptyDoc({ name: 'Server' }))
    try {
      console.log(YDocCodec.readMetaName(yDoc), YDocCodec.inspectYDoc(yDoc).status)
    } finally {
      yDoc.destroy()
    }
  `
  const output = execFileSync(
    process.execPath,
    ['--input-type=module', '-e', script],
    { encoding: 'utf8' },
  )
  expect(output.trim()).toBe('Server healthy')
})
