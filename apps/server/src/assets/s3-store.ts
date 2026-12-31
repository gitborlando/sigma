import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
  S3ServiceException,
} from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'
import type { ObjectStorage, UploadTicket } from '#server/assets/storage'
import type { Config } from '#server/config'

export class S3ObjectStorage implements ObjectStorage {
  private readonly client: S3Client
  private readonly bucket: string

  constructor(config: Config) {
    const { s3Region, s3Bucket, s3AccessKeyId, s3SecretAccessKey } = config
    if (!s3Region || !s3Bucket || !s3AccessKeyId || !s3SecretAccessKey)
      throw new Error('Incomplete S3 configuration')

    this.bucket = s3Bucket
    this.client = new S3Client({
      region: s3Region,
      endpoint: config.s3Endpoint,
      forcePathStyle: config.s3ForcePathStyle,
      credentials: {
        accessKeyId: s3AccessKeyId,
        secretAccessKey: s3SecretAccessKey,
      },
      requestChecksumCalculation: 'WHEN_REQUIRED',
    })
  }

  async createUpload(
    assetId: string,
    objectKey: string,
    mimeType: string,
    size: number,
  ): Promise<UploadTicket> {
    const command = new PutObjectCommand({
      Bucket: this.bucket,
      Key: objectKey,
      ContentType: mimeType,
      ContentLength: size,
    })
    const uploadUrl = await getSignedUrl(this.client, command, {
      expiresIn: 900,
      signableHeaders: new Set(['content-type', 'content-length']),
    })

    return {
      assetId,
      uploadUrl,
      uploadMethod: 'PUT',
      uploadHeaders: { 'Content-Type': mimeType },
    }
  }

  async size(objectKey: string) {
    try {
      const head = await this.client.send(
        new HeadObjectCommand({ Bucket: this.bucket, Key: objectKey }),
      )
      return head.ContentLength ?? null
    } catch (error) {
      if (
        error instanceof S3ServiceException &&
        error.$metadata.httpStatusCode === 404
      )
        return null

      throw error
    }
  }

  async read(objectKey: string) {
    const { Body } = await this.client.send(
      new GetObjectCommand({ Bucket: this.bucket, Key: objectKey }),
    )
    if (!Body) throw new Error('Missing S3 object body')

    return Body.transformToWebStream()
  }

  async delete(objectKey: string) {
    await this.client.send(
      new DeleteObjectCommand({ Bucket: this.bucket, Key: objectKey }),
    )
  }

  dispose() {
    this.client.destroy()
  }
}
