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
