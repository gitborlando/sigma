import { expect, it } from 'vitest'
import { loadConfig } from '#server/config'
import { S3ObjectStorage } from '#server/assets/s3-store'

it('presigns a size-bound, retryable PUT for a path-style S3 endpoint offline', async () => {
  const storage = new S3ObjectStorage(
    loadConfig({
      STORAGE_DRIVER: 's3',
      S3_REGION: 'us-east-1',
      S3_BUCKET: 'uploads',
      S3_ACCESS_KEY_ID: 'test',
      S3_SECRET_ACCESS_KEY: 'test-secret',
      S3_ENDPOINT: 'https://storage.invalid',
      S3_FORCE_PATH_STYLE: 'true',
    }),
  )
  try {
    const ticket = await storage.createUpload(
      'image',
      'assets/file/image.png',
      'image/png',
      1024,
    )
    expect(ticket.uploadMethod).toBe('PUT')
    expect(ticket.uploadHeaders).toEqual({ 'Content-Type': 'image/png' })
    const url = new URL(ticket.uploadUrl)
    expect(url.origin + url.pathname).toBe(
      'https://storage.invalid/uploads/assets/file/image.png',
    )
    expect(url.searchParams.get('X-Amz-Signature')).toMatch(/^[a-f0-9]{64}$/)
    const signed = url.searchParams.get('X-Amz-SignedHeaders')?.split(';')
    expect(signed).toEqual(
      expect.arrayContaining(['content-length', 'content-type', 'host']),
    )
    expect(signed).not.toContain('if-none-match')
    expect(url.searchParams.has('x-amz-checksum-crc32')).toBe(false)
  } finally {
    storage.dispose()
  }
})
