import type {
  ConstructorProvider,
  Provider,
  ServiceInstances,
} from '@gitborlando/di-service'
import { AuthAPI } from '#api/auth'
import { FileAPI } from '#api/file'
import { RealtimeAPI } from '#api/realtime'
import { StorageAPI } from '#api/storage'

export * from '#api/auth'
export * from '#api/file'
export * from '#api/realtime'
export * from '#api/storage'

export const apiServices = {
  authAPI: AuthAPI,
  storageAPI: StorageAPI,
  fileAPI: FileAPI,
  realtimeAPI: RealtimeAPI,
}

export type APIServices = ServiceInstances<typeof apiServices>
export type APIServiceId = keyof APIServices

export type APIImplements = {
  [K in APIServiceId]: ConstructorProvider<APIServices[K]>
}

export function createAPIProviders(
  implementsMap: APIImplements,
): Provider<unknown>[] {
  return (Object.keys(apiServices) as APIServiceId[]).map((key) => ({
    provide: apiServices[key],
    useClass: implementsMap[key],
  }))
}
