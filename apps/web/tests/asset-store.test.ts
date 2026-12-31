import { ServiceContainer } from '@gitborlando/di-service'
import { IDBFactory } from 'fake-indexeddb'
import { DocCreator } from 'src/editor/doc/creator'
import { GraphicImporter } from 'src/editor/io/graphic-importer'
import { SvgImporter } from 'src/editor/io/svg/svg-importer'
import { Session } from 'src/editor/session'
import { AssetRef, StorageAPI } from 'src/global/api/storage'
import { AssetStore } from 'src/global/resource/asset-store'
import { ImageMgr } from 'src/global/resource/image-mgr'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

const openStore = () => {
  const container = new ServiceContainer({
    assetStore: AssetStore,
    imageMgr: ImageMgr,
  })
  return { container, store: container.resolve('assetStore') }
}

const image = new Blob(['offline content'], { type: 'image/png' })

vi.mock('src/editor/session', () => ({ Session: class {} }))

it.each(['ephemeral', 'draft', 'cloud'] as const)(
  'isolates %s image imports and fill replacements',
  async (mode) => {
    const container = new ServiceContainer(
      {
        importer: GraphicImporter,
        assets: AssetStore,
        creator: DocCreator,
        svg: SvgImporter,
      },
      {
        providers: [
          {
            provide: Session,
            useValue: { mode, sessionId: 'file', canUploadAssets: false },
          },
          { provide: StorageAPI, useValue: {} },
        ],
      },
    )
    const importer = container.resolve('importer')
    const assets = container.resolve('assets')
    const open = vi.spyOn(indexedDB, 'open')
    vi.stubGlobal(
      'Image',
      class {
        naturalWidth = 12
        naturalHeight = 18
        async decode() {}
      },
    )
    const drawImage = vi.fn()
    const canvas = {
      getContext: () => ({ drawImage }),
      toBlob: (done: BlobCallback, type: string) =>
        done(new Blob(['converted'], { type })),
    }
    vi.stubGlobal('document', { createElement: () => canvas })
    const bitmap = new File(['bitmap'], 'input.bmp', { type: 'image/bmp' })
    const [graphic] = await importer.prepareFiles([bitmap], { allowUpload: false })
    const fill = graphic.root.fills[0]
    if (fill.type !== 'image') throw new Error('Expected image fill')
    const replacement = await importer.storeFillImage(
      new File([image], 'input.png', { type: image.type }),
    )
    expect(drawImage).toHaveBeenCalledOnce()
    expect(canvas).toMatchObject({ width: 12, height: 18 })
    const ids = [fill.url, replacement].map((ref) => AssetRef.parse(ref)!)
    for (const id of ids) expect(assets.resolveLocalUrl(id)).toMatch(/^blob:/)
    if (mode === 'ephemeral') expect(open).not.toHaveBeenCalled()
    container.dispose()

    const reopened = openStore()
    const urls = await Promise.all(
      ids.map((id) => reopened.store.hydrateLocalUrl(id)),
    )
    if (mode === 'ephemeral') expect(urls).toEqual([undefined, undefined])
    else {
      const converted = await fetch(urls[0]!)
      expect(converted.headers.get('content-type')).toBe('image/png')
      expect(await converted.text()).toBe('converted')
      expect(await (await fetch(urls[1]!)).text()).toBe('offline content')
    }
    const uploadAsset = vi.fn()
    await reopened.store.flushPending('file', { uploadAsset })
    expect(uploadAsset).toHaveBeenCalledTimes(mode === 'cloud' ? 2 : 0)
    reopened.container.dispose()
  },
)

it.each([
  ['/api/assets/id/upload', 'same-origin'],
  ['https://objects.example.org/upload', 'omit'],
])(
  'uploads to %s with scoped credentials before completing',
  async (uploadUrl, credentials) => {
    const { container, store } = openStore()
    const api = new StorageAPI(store)
    const assetId = crypto.randomUUID()
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(
        Response.json({
          status: 'pending',
          assetId,
          uploadUrl,
          uploadMethod: 'PUT',
          uploadHeaders: { 'Content-Type': image.type },
        }),
      )
      .mockResolvedValueOnce(new Response())
      .mockResolvedValueOnce(Response.json({ status: 'ready', assetId }))
    vi.stubGlobal('location', new URL('https://editor.example.org'))
    vi.stubGlobal('fetch', fetch)
    await api.uploadAsset('file', image, { kind: 'image', assetId })
    expect(fetch.mock.calls.map(([url, init]) => [url, init?.method])).toEqual([
      ['/api/files/file/assets', 'POST'],
      [uploadUrl, 'PUT'],
      [`/api/assets/${assetId}/complete`, 'POST'],
    ])
    expect(fetch.mock.calls[1][1]).toMatchObject({ credentials, body: image })
    container.dispose()
  },
)

it('does not upload a second copy of a ready asset', async () => {
  const { container, store } = openStore()
  const assetId = crypto.randomUUID()
  const fetch = vi
    .fn()
    .mockResolvedValue(Response.json({ status: 'ready', assetId }))
  vi.stubGlobal('fetch', fetch)
  await new StorageAPI(store).uploadAsset('file', image, { kind: 'image', assetId })
  expect(fetch).toHaveBeenCalledOnce()
  container.dispose()
})

beforeEach(() => {
  vi.stubGlobal('indexedDB', new IDBFactory())
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it('restores a committed image offline and releases each cached URL with its container', async () => {
  const revoke = vi.spyOn(URL, 'revokeObjectURL')
  const first = openStore()
  const ref = await first.store.putLocal(image)
  const assetId = AssetRef.parse(ref)!
  const url = first.store.resolveLocalUrl(assetId)
  expect(url).toMatch(/^blob:/)
  first.container.dispose()
  expect(revoke).toHaveBeenCalledWith(url)

  const { container, store } = openStore()
  expect(store.resolveLocalUrl(assetId)).toBeUndefined()
  const [restored, concurrent] = await Promise.all([
    store.hydrateLocalUrl(assetId),
    store.hydrateLocalUrl(assetId),
  ])
  expect(restored).toBe(concurrent)
  expect(await (await fetch(restored!)).text()).toBe('offline content')
  container.dispose()
  expect(revoke).toHaveBeenCalledWith(restored)
  expect(revoke).toHaveBeenCalledTimes(2)
})

it('retries failed uploads, isolates files and remembers successful uploads after reopen', async () => {
  const { container, store } = openStore()
  const assetId = crypto.randomUUID()
  await store.putLocal(image, { assetId, fileId: 'cloud' })
  await store.putLocal(image, { fileId: 'other' })
  const uploadAsset = vi
    .fn()
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValue({})
  const flush = () => store.flushPending('cloud', { uploadAsset })
  await expect(flush()).rejects.toThrow('offline')
  await Promise.all([flush(), flush()])
  expect(uploadAsset).toHaveBeenLastCalledWith('cloud', expect.any(Blob), {
    kind: 'image',
    assetId,
  })
  container.dispose()

  const reopened = openStore()
  await reopened.store.flushPending('cloud', { uploadAsset })
  expect(uploadAsset).toHaveBeenCalledTimes(2)
  reopened.container.dispose()
})

it('retains the draft asset ID and resumes failed promotion under the cloud file', async () => {
  const { container, store } = openStore()
  const assetId = crypto.randomUUID()
  await store.putLocal(image, { assetId, fileId: 'draft' })
  const uploadAsset = vi
    .fn()
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValue({})
  const promote = () =>
    store.promoteAssets([assetId, assetId], 'cloud', { uploadAsset })
  await expect(promote()).rejects.toThrow('offline')
  await store.flushPending('cloud', { uploadAsset })
  await promote()
  expect(uploadAsset).toHaveBeenCalledTimes(2)
  expect(uploadAsset).toHaveBeenLastCalledWith('cloud', expect.any(Blob), {
    kind: 'image',
    assetId,
  })
  container.dispose()
})

it('prefers local image URLs and retries a missing cloud image after a load error', async () => {
  const { container, store } = openStore()
  const sources: string[] = []
  vi.stubGlobal(
    'Image',
    class {
      width = 1
      height = 1
      onload!: () => void
      onerror!: () => void
      set src(url: string) {
        sources.push(url)
        if (sources.length === 2) this.onerror()
        else this.onload()
      }
    },
  )
  const mgr = container.resolve('imageMgr')
  const ref = await store.putLocal(image)
  await mgr.getImageAsync(ref)
  const cloudId = crypto.randomUUID()
  const remote = AssetRef.format(cloudId)
  expect(await mgr.getImageAsync(remote)).toBeUndefined()
  expect(await mgr.getImageAsync(remote)).toBeDefined()
  expect(sources).toEqual([
    store.resolveLocalUrl(AssetRef.parse(ref)!),
    `/api/assets/${cloudId}/content`,
    `/api/assets/${cloudId}/content`,
  ])
  container.dispose()
})
