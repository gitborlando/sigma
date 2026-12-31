export type UploadTicket = {
  assetId: string
  uploadUrl: string
  uploadMethod: 'PUT'
  uploadHeaders: Record<string, string>
}

export interface ObjectStorage {
  createUpload(
    assetId: string,
    objectKey: string,
    mimeType: string,
    size: number,
  ): Promise<UploadTicket>
  putLocal?(objectKey: string, bytes: Uint8Array): Promise<void>
  size(objectKey: string): Promise<number | null>
  read(objectKey: string): Promise<ReadableStream<Uint8Array>>
  delete(objectKey: string): Promise<void>
  dispose(): void
}

export const deleteStoredObjects = async (
  store: ObjectStorage,
  objectKeys: string[],
) => {
  const outcomes = await Promise.allSettled(
    objectKeys.map(async (objectKey) => store.delete(objectKey)),
  )

  for (const [index, outcome] of outcomes.entries()) {
    if (outcome.status === 'fulfilled') continue

    console.warn('Failed to delete stored object', objectKeys[index], outcome.reason)
  }
}
