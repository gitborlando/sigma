import 'fake-indexeddb/auto'
import { expect, it, vi } from 'vitest'
import { DocCreator } from 'src/editor/doc/creator'
import { DocIndex } from 'src/editor/doc/doc-index'
import { YDoc } from 'src/editor/y-adapter/y-doc'
import { FileAction } from 'src/global/file'
import { AuthAPI } from 'src/global/api/auth'
import { FileAPI } from 'src/global/api/file'
import { StorageAPI } from 'src/global/api/storage'
import { AssetStore } from 'src/global/resource/asset-store'
import { ThumbnailStore } from 'src/global/resource/thumbnail-store'

const setup = () => {
  const auth = new AuthAPI()
  const api = new FileAPI()
  const assets = new AssetStore()
  const storage = new StorageAPI(assets)
  const thumbnails = new ThumbnailStore()
  const action = new FileAction(api, auth, thumbnails, assets, storage)
  const creator = new DocCreator()
  const doc = creator.doc()
  const id = crypto.randomUUID()
  const create = vi
    .spyOn(api, 'createFile')
    .mockResolvedValue({
      id,
      ownerId: 'alice',
      name: 'Example',
      visibility: 'private',
      coverAssetId: null,
      coverSeq: 0,
      docEpoch: 1,
      createdAt: '',
      editedAt: '',
      deletedAt: null,
    })
  const login = () =>
    vi
      .spyOn(auth, 'getCachedUser')
      .mockReturnValue({
        id: 'alice',
        name: 'Alice',
        avatar: null,
        email: 'alice@example.com',
      })
  return {
    api,
    action,
    assets,
    storage,
    thumbnails,
    creator,
    doc,
    id,
    create,
    login,
  }
}

it('retains the last known epoch only in the current FileAPI', async ({
  onTestFinished,
}) => {
  const api = new FileAPI()
  vi.stubGlobal(
    'fetch',
    vi.fn(async () =>
      Response.json({ file: { id: 'file', docEpoch: 7 }, role: 'owner' }),
    ),
  )
  onTestFinished(() => {
    vi.unstubAllGlobals()
  })

  await api.getFile('file')
  expect(api.knownEpoch('file')).toBe(7)
  expect(new FileAPI().knownEpoch('file')).toBe(1)
})

it('imports guest JSON into a draft readable by the editor', async () => {
  const { action, doc, create } = setup()
  const imported = await action.importJsonDoc(JSON.stringify(doc))
  expect(imported.mode).toBe('draft')
  expect(create).not.toHaveBeenCalled()
  const draft = new YDoc(new DocIndex())
  await draft.open(`draft:file:${imported.id}`)
  expect(draft.doc).toEqual(doc)
  draft.dispose()
})

it('rejects invalid JSON, schema and broken references before cloud creation', async () => {
  const { action, doc, create, login, id } = setup()
  login()
  for (const invalid of ['{', '{}', JSON.stringify({ ...doc, graphs: {} })]) {
    await expect(action.importJsonDoc(invalid)).rejects.toThrow()
  }
  expect(create).not.toHaveBeenCalled()
  expect(await action.importJsonDoc(JSON.stringify(doc))).toEqual({
    mode: 'cloud',
    id,
  })
  expect(create).toHaveBeenCalledWith({ json: doc })
})

it('promotes unique image assets from fills and strokes only', async () => {
  const { assets, action, storage, creator, doc, id, create } = setup()
  const promote = vi.spyOn(assets, 'promoteAssets').mockResolvedValue(undefined)
  const fill = crypto.randomUUID()
  const stroke = crypto.randomUUID()
  const rect = creator.rect({
    fills: [creator.fillImage(`asset:${fill}`), creator.fillImage('asset:bad')],
    stroke: creator.stroke({
      fills: [
        creator.fillImage(`asset:${stroke}`),
        creator.fillImage(`asset:${fill}`),
        creator.fillImage('https://example.com/image'),
      ],
    }),
  })
  doc.graphs[rect.id] = rect
  expect((await action.promoteDraftToCloud(doc, id)).id).toBe(id)
  expect(create).toHaveBeenCalledWith({ id, json: doc })
  expect(promote).toHaveBeenCalledWith(new Set([fill, stroke]), id, storage)
})

it('keeps local caches for restoration and clears them after permanent deletion', async () => {
  const { api, action, login, thumbnails, doc, id } = setup()
  login()
  const remove = vi.spyOn(api, 'deleteFile').mockResolvedValue({ ok: true })
  const purge = vi.spyOn(api, 'permanentDeleteFile').mockResolvedValue({ ok: true })
  const key = `cloud:alice:${id}:v4`
  const cloud = new YDoc(new DocIndex())
  await cloud.open(key, { seed: doc })
  cloud.dispose()
  await thumbnails.set(id, 'preview')
  await action.deleteFile(id)
  expect(remove).toHaveBeenCalledWith(id)
  expect(await thumbnails.get(id)).toBe('preview')
  expect(await indexedDB.databases()).toContainEqual(
    expect.objectContaining({ name: key }),
  )
  await action.permanentDeleteFile(id, 4)
  expect(purge).toHaveBeenCalledWith(id)
  expect(await thumbnails.get(id)).toBeUndefined()
  expect(await indexedDB.databases()).not.toContainEqual(
    expect.objectContaining({ name: key }),
  )
  thumbnails.dispose()
})
