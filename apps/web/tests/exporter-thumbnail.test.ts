import { IDBFactory } from 'fake-indexeddb'
import { DocCreator } from 'src/editor/doc/creator'
import { DocExporter } from 'src/editor/io/exporter'
import { Elem } from 'src/editor/render/elem/elem'
import { AssetRef, StorageAPI } from 'src/global/api/storage'
import { AssetStore } from 'src/global/resource/asset-store'
import { ThumbnailStore } from 'src/global/resource/thumbnail-store'
import { afterEach, expect, it, vi } from 'vitest'

vi.mock('src/shared/i18n', () => ({ t: (key: string) => key }))
vi.mock('src/editor/render/elem/drawer', () => ({ ElemDrawer: class {} }))
vi.mock('src/editor/render/tree', () => ({ RenderTree: class {} }))
vi.mock('src/global/resource/image-mgr', () => ({ ImageMgr: class {} }))

afterEach(() => {
  vi.unstubAllGlobals()
})

const setup = (webpSupported = true) => {
  const context = {
    fillRect: vi.fn(),
    setTransform: vi.fn(),
    save: vi.fn(),
    restore: vi.fn(),
    transform: vi.fn(),
  }
  const sizes: number[] = []
  const toBlob = vi.fn((resolve: BlobCallback, type: string) => {
    const fallback = type === 'image/webp' && !webpSupported
    resolve(new Blob(['preview'], { type: fallback ? 'image/png' : type }))
  })
  const createElement = vi.fn(
    () =>
      new Proxy(
        { getContext: () => context, toBlob },
        {
          set(canvas, key, size) {
            sizes.push(size)
            return Reflect.set(canvas, key, size)
          },
        },
      ),
  )
  vi.stubGlobal('document', { createElement })
  vi.stubGlobal('Path2D', class {})

  const root = new Elem({ collectDirty: vi.fn() }, 'root')
  root.node = new DocCreator().rect({ id: root.id })
  const draw = vi.fn()
  const assets = new AssetStore()
  const storage = new StorageAPI(assets)
  const uploadAsset = vi
    .spyOn(storage, 'uploadAsset')
    .mockResolvedValue({ status: 'ready', assetId: crypto.randomUUID() })
  const store = new ThumbnailStore()
  const exporter = new DocExporter(
    ...([
      {},
      { selectIds: ['other'], getSelectedPage: () => ({ background: '#fff' }) },
      { sceneElems: [root] },
      {
        draw,
        measurePaintRect: () => ({
          minX: -100000,
          minY: 20000,
          maxX: 500000,
          maxY: 220000,
        }),
      },
      { getImageAsync: vi.fn() },
      storage,
      { readAs: (file: File) => `data:${file.type};base64,cHJldmlldw==` },
      store,
      assets,
    ] as unknown as ConstructorParameters<typeof DocExporter>),
  )
  return {
    exporter,
    assets,
    root,
    createElement,
    sizes,
    context,
    draw,
    store,
    uploadAsset,
    toBlob,
  }
}

it('draws the whole page directly into one centered 600×360 thumbnail', async () => {
  const { exporter, createElement, sizes, context, draw, store, uploadAsset } =
    setup()
  await exporter.saveThumbnail('file', 19)

  expect(createElement).toHaveBeenCalledTimes(1)
  expect(sizes).toEqual([600, 360])
  expect(context.fillRect).toHaveBeenCalledWith(0, 0, 600, 360)
  expect(context.setTransform).toHaveBeenCalledWith(0.001, 0, 0, 0.001, 100, 60)
  expect(draw).toHaveBeenCalledTimes(1)
  expect(await store.get('file')).toMatch(/^data:image\/webp;/)
  expect(uploadAsset).toHaveBeenCalledWith('file', expect.any(Blob), {
    kind: 'thumbnail',
    coverSeq: 19,
  })
  expect(uploadAsset.mock.calls[0][1].type).toBe('image/webp')
})

it('hydrates a stored image after refresh before drawing an offline thumbnail', async ({
  onTestFinished,
}) => {
  vi.stubGlobal('indexedDB', new IDBFactory())
  const first = new AssetStore()
  const ref = await first.putLocal(new Blob(['offline'], { type: 'image/png' }))
  first.dispose()

  const { exporter, root, assets, draw, store } = setup()
  onTestFinished(() => {
    assets.dispose()
    store.dispose()
  })
  const id = AssetRef.parse(ref)!
  expect(assets.resolveLocalUrl(id)).toBeUndefined()
  root.node.fills = [new DocCreator().fillImage(ref)]
  await exporter.saveThumbnail('file', 3)
  expect(assets.resolveLocalUrl(id)).toMatch(/^blob:/)
  expect(draw.mock.calls[0][0].node.fills[0].url).toMatch(/^data:image\/png;/)
  expect(await store.get('file')).toMatch(/^data:image\/webp;/)
})

it('uses JPEG locally and remotely when the browser encodes PNG instead of WebP', async () => {
  const { exporter, store, uploadAsset, toBlob } = setup(false)
  await exporter.saveThumbnail('file', 7)

  expect(toBlob).toHaveBeenCalledTimes(2)
  expect(await store.get('file')).toMatch(/^data:image\/jpeg;/)
  expect(uploadAsset.mock.calls[0][1].type).toBe('image/jpeg')
})
