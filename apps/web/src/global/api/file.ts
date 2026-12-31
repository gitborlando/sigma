import { Service } from '@gitborlando/di-service'
import type { InferRequestType, InferResponseType } from 'hono/client'
import { api } from 'src/global/api/client'

const files = api.files
const byId = files[':id']
type ListQuery = InferRequestType<typeof files.$get>['query']
type CreateFile = InferRequestType<typeof files.$post>['json']
type FilePatch = InferRequestType<typeof byId.$patch>['json']
export type FileDto = InferResponseType<typeof byId.$get>['file']
export type FileRole = InferResponseType<typeof byId.$get>['role']

export class FileAPI extends Service {
  private readonly epochs = new Map<string, number>()

  knownEpoch(id: string) {
    return this.epochs.get(id) ?? 1
  }

  async listFiles(query: ListQuery = {}) {
    const page = await (await files.$get({ query })).json()
    for (const file of page.items) this.epochs.set(file.id, file.docEpoch)

    return page
  }

  async getFile(id: string) {
    const response = await byId.$get({ param: { id } })
    const { file, role } = await response.json()

    this.epochs.set(id, file.docEpoch)
    return { ...file, role }
  }

  async createFile(json: CreateFile = {}) {
    const response = await files.$post({ json })
    const { file } = await response.json()

    this.epochs.set(file.id, file.docEpoch)
    return file
  }

  async updateFile(id: string, json: FilePatch) {
    const response = await byId.$patch({ param: { id }, json })
    const { file } = await response.json()

    this.epochs.set(id, file.docEpoch)
    return file
  }

  async deleteFile(id: string) {
    return (await byId.$delete({ param: { id } })).json()
  }

  async restoreFile(id: string) {
    const response = await byId.restore.$post({ param: { id } })
    const { file } = await response.json()

    this.epochs.set(id, file.docEpoch)
    return file
  }

  async permanentDeleteFile(id: string) {
    const response = await byId.permanent.$delete({ param: { id } })
    this.epochs.delete(id)
    return response.json()
  }
}
