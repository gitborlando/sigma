import { FileAPI } from '@sigma/api'
import autoBind from 'auto-bind'
import { anonKey, supabase, url } from '../client'
import type { Database } from '../database'
import { decodeByteaHex, encodeByteaHex, MAX_CONTENT_BYTES } from './bytea'

function validateContentSize(content: Uint8Array) {
  if (content.byteLength < 1 || content.byteLength > MAX_CONTENT_BYTES)
    throw new Error('Invalid file content size')
}

export class SupabaseFileAPI extends FileAPI {
  constructor() {
    super()
    autoBind(this)
  }

  async getFile(id: string) {
    const { data, error } = await supabase
      .from('files')
      .select('id, created_at, name, owner')
      .eq('id', id)
      .single()
    if (error) throw error
    return this.transformFile(data)
  }

  async listFiles() {
    const { data, error } = await supabase
      .from('files')
      .select('id, created_at, name, owner')
      .order('created_at', { ascending: false })
      .limit(30)
    if (error) throw error
    return data.map(this.transformFile)
  }

  async createFile(id: string, content: Uint8Array) {
    validateContentSize(content)
    const { data: auth, error: sessionError } = await supabase.auth.getSession()
    if (sessionError) throw sessionError
    if (!auth.session) throw new Error('User not authenticated')

    const { error } = await supabase
      .from('files')
      .insert({
        id,
        owner: auth.session.user.id,
        content: encodeByteaHex(content),
        revision: 1,
      })
    if (error) throw error
  }

  async deleteFile(id: string) {
    const { error } = await supabase
      .from('files')
      .delete()
      .eq('id', id)
      .select('id')
      .single()
    if (error) throw error
  }

  async getContent(id: string) {
    const { data: file, error } = await supabase
      .from('files')
      .select('content, revision')
      .eq('id', id)
      .single()
    if (error) throw error

    const { content, revision } = file
    if (!Number.isSafeInteger(revision) || revision < 1)
      throw new Error('Invalid file revision')
    if (typeof content !== 'string' || content.length <= 2)
      throw new Error('Invalid file content')

    return { content: decodeByteaHex(content), revision }
  }

  async getRevision(id: string) {
    const { data, error } = await supabase
      .from('files')
      .select('revision')
      .eq('id', id)
      .single()
    if (error) throw error
    return data.revision
  }

  async saveContent(
    id: string,
    content: Uint8Array,
    revision: number,
    keepalive = false,
  ) {
    if (keepalive) return this.requestContent(id, 'PUT', content, revision, true)

    validateContentSize(content)
    const { data: savedFiles, error } = await supabase
      .from('files')
      .update({ content: encodeByteaHex(content), revision: revision + 1 })
      .eq('id', id)
      .eq('revision', revision)
      .select('revision')
    if (error) throw error
    return savedFiles.length > 0
  }

  private async requestContent(
    id: string,
    method: 'PUT',
    content: Uint8Array,
    revision: number,
    keepalive: boolean,
  ) {
    const { data: auth, error } = await supabase.auth.getSession()
    if (error) throw error
    if (!auth.session) throw new Error('User not authenticated')

    const params = new URLSearchParams({ id, revision: String(revision) })
    const response = await fetch(`${url}/functions/v1/file-content?${params}`, {
      method,
      headers: {
        Authorization: `Bearer ${auth.session.access_token}`,
        apikey: anonKey!,
        'Content-Type': 'application/octet-stream',
      },
      body: new Blob([new Uint8Array(content)]),
      keepalive,
    })
    if (response.status === 409) return false
    if (!response.ok) throw new Error(`Failed to save file (${response.status})`)
    return true
  }

  private transformFile({
    created_at,
    ...file
  }: Pick<
    Database['public']['Tables']['files']['Row'],
    'id' | 'created_at' | 'name' | 'owner'
  >) {
    return { ...file, createAt: created_at }
  }
}
