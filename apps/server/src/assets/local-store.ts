import { randomUUID } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { lstat, mkdir, open, rename, unlink } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { Readable } from 'node:stream'
import type { ObjectStorage, UploadTicket } from '#server/assets/storage'
import { HttpError } from '#server/shared/errors'

const localObjectKey =
  /^(assets|thumbnails)\/[\da-f-]+\/[\da-f-]+\.(png|jpg|webp|gif|avif)$/i

export class LocalObjectStorage implements ObjectStorage {
  private readonly root: string

  constructor(path: string) {
    this.root = resolve(path)
  }

  async createUpload(
    assetId: string,
    _objectKey: string,
    mimeType: string,
  ): Promise<UploadTicket> {
    return {
      assetId,
      uploadMethod: 'PUT',
      uploadUrl: `/api/assets/${assetId}/upload`,
      uploadHeaders: { 'Content-Type': mimeType },
    }
  }

  private async inspect(path: string) {
    try {
      return await lstat(path)
    } catch (error) {
      if (error instanceof Error && 'code' in error && error.code === 'ENOENT')
        return null

      throw error
    }
  }

  private async pathFor(objectKey: string, createParents = false) {
    if (!localObjectKey.test(objectKey)) throw new Error('Invalid local object key')

    const [prefix, fileId, filename] = objectKey.split('/')
    let directory = this.root
    if (createParents) await mkdir(directory, { recursive: true })

    for (const segment of [prefix, fileId]) {
      directory = join(directory, segment)
      if (createParents) await mkdir(directory, { recursive: true })

      const entry = await this.inspect(directory)
      if (entry && !entry.isDirectory())
        throw new Error('Invalid local storage directory')
    }

    const path = join(directory, filename)
    const entry = await this.inspect(path)
    if (entry && !entry.isFile()) throw new Error('Invalid local storage file')

    return { path, size: entry?.size ?? null }
  }

  async putLocal(objectKey: string, bytes: Uint8Array) {
    const { path } = await this.pathFor(objectKey, true)
    const stagingPath = `${path}.${randomUUID()}.part`
    const staging = await open(stagingPath, 'wx')

    try {
      await staging.writeFile(bytes).finally(() => staging.close())
      await rename(stagingPath, path)
    } catch (error) {
      await unlink(stagingPath)
      throw error
    }
  }

  async size(objectKey: string) {
    return (await this.pathFor(objectKey)).size
  }

  async read(objectKey: string) {
    const { path, size } = await this.pathFor(objectKey)
    if (size === null)
      throw new HttpError(404, 'ASSET_NOT_FOUND', 'Asset file missing')

    return Readable.toWeb(createReadStream(path))
  }

  async delete(objectKey: string) {
    const { path, size } = await this.pathFor(objectKey)
    if (size !== null) await unlink(path)
  }

  dispose() {}
}
