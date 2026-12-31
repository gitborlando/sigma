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
  async listFiles(query: ListQuery = {}) {
    return (await files.$get({ query })).json()
  }

  async getFile(id: string) {
    const response = await byId.$get({ param: { id } })
    const { file, role } = await response.json()
    return { ...file, role }
  }

  async createFile(json: CreateFile = {}) {
    const response = await files.$post({ json })
    return (await response.json()).file
  }

  async updateFile(id: string, json: FilePatch) {
    const response = await byId.$patch({ param: { id }, json })
    return (await response.json()).file
  }

  async deleteFile(id: string) {
    return (await byId.$delete({ param: { id } })).json()
  }

  async restoreFile(id: string) {
    const response = await byId.restore.$post({ param: { id } })
    return (await response.json()).file
  }

  async permanentDeleteFile(id: string) {
    return (await byId.permanent.$delete({ param: { id } })).json()
  }
}
