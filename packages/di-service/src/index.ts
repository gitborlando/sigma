import {
  Container,
  inject,
  type ConstructorProvider,
  type InjectionToken,
  type Provider,
} from '@needle-di/core'

export * from '@needle-di/core'

type AbstractServiceClass = abstract new (...args: any[]) => object

export type ServiceMap = Record<
  string,
  ConstructorProvider<object> | AbstractServiceClass | InjectionToken<unknown>
>

type TokenValue<Token> = Token extends InjectionToken<infer Value> ? Value : never

type ServiceInstance<Token> = Token extends AbstractServiceClass
  ? InstanceType<Token>
  : TokenValue<Token>

export type ServiceInstances<Map extends ServiceMap> = {
  [Key in keyof Map]: ServiceInstance<Map[Key]>
}

const serviceContainers = new WeakMap<Container, Service>()
const servicesProxies = new WeakMap<object, object>()

export abstract class Service {
  private readonly cleanupCallbacks = new Set<() => void>()

  constructor() {
    if (this instanceof ServiceContainer) return

    const container = inject(Container, { optional: true })
    if (container) serviceContainers.get(container)?.effect(() => this.dispose())
  }

  protected effect(...cleanupCallbacks: (() => void)[]) {
    for (const cleanup of cleanupCallbacks) this.cleanupCallbacks.add(cleanup)
  }

  dispose() {
    const pendingCleanup = [...this.cleanupCallbacks].reverse()
    this.cleanupCallbacks.clear()

    const errors: unknown[] = []
    for (const cleanup of pendingCleanup) {
      try {
        cleanup()
      } catch (error) {
        errors.push(error)
      }
    }
    if (errors.length) throw new AggregateError(errors, '服务清理失败')
  }
}

export class ServiceContainer<Map extends ServiceMap = ServiceMap> extends Service {
  readonly container: Container

  constructor(
    private readonly serviceMap: Map,
    options?: {
      parent?: Pick<ServiceContainer, 'container'>
      providers?: readonly Provider<unknown>[]
    },
  ) {
    super()
    this.container = options?.parent?.container.createChild() ?? new Container()
    const providers = options?.providers ?? []
    const providedTokens = new Set(
      providers.map((provider) =>
        typeof provider === 'function' ? provider : provider.provide,
      ),
    )
    for (const service of Object.values(serviceMap)) {
      if (typeof service !== 'function' || providedTokens.has(service)) continue
      this.container.bind(service as ConstructorProvider<object>)
    }
    for (const provider of providers) this.container.bind(provider)

    serviceContainers.set(this.container, this)
  }

  override dispose() {
    serviceContainers.delete(this.container)
    try {
      super.dispose()
    } finally {
      this.container.unbindAll()
    }
  }

  hasService(serviceKey: string): serviceKey is Extract<keyof Map, string> {
    return Object.hasOwn(this.serviceMap, serviceKey)
  }

  resolve<Key extends keyof Map>(serviceKey: Key): ServiceInstances<Map>[Key] {
    if (!serviceContainers.has(this.container)) throw new Error('服务容器已关闭')

    const token = this.serviceMap[serviceKey]
    return this.container.get<unknown>(token) as ServiceInstances<Map>[Key]
  }
}

export function getServicesProxy<Map extends ServiceMap>(
  container: ServiceContainer<Map>,
): ServiceInstances<Map> {
  const cachedProxy = servicesProxies.get(container)
  if (cachedProxy) return cachedProxy as ServiceInstances<Map>

  const servicesProxy = new Proxy({} as ServiceInstances<Map>, {
    get(_target, serviceKey) {
      if (typeof serviceKey !== 'string' || !container.hasService(serviceKey)) return
      return container.resolve(serviceKey)
    },
  })
  servicesProxies.set(container, servicesProxy)
  return servicesProxy
}
