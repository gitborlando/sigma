import { mergeWith } from 'es-toolkit'

export const mergeOverrideArray = <
  T extends Record<PropertyKey, any>,
  S extends Record<PropertyKey, any>,
>(
  target: T,
  source: S,
) =>
  mergeWith(target, source, (_, sourceValue) => {
    if (Array.isArray(sourceValue)) return sourceValue
  })

type TryResult<T> = readonly [T, undefined] | readonly [undefined, Error]

function runTry<T>(
  fn: () => PromiseLike<T>,
  error?: (e: Error) => void,
  final?: () => void,
): Promise<TryResult<T>>
function runTry<T>(
  fn: () => T,
  error?: (e: Error) => void,
  final?: () => void,
): TryResult<T>
function runTry<T>(
  fn: () => T | PromiseLike<T>,
  error?: (e: Error) => void,
  final?: () => void,
) {
  let isAsync = false
  const onError = (e: unknown): TryResult<T> => {
    const caught = e instanceof Error ? e : new Error(String(e), { cause: e })
    error?.(caught)
    return [undefined, caught]
  }

  try {
    const result = fn()
    if (
      result != null &&
      (typeof result === 'object' || typeof result === 'function') &&
      typeof (result as PromiseLike<T>).then === 'function'
    ) {
      isAsync = true
      return Promise.resolve(result)
        .then((value): TryResult<T> => [value, undefined], onError)
        .finally(() => final?.())
    }
    return [result, undefined] as TryResult<T>
  } catch (e) {
    return onError(e)
  } finally {
    if (!isAsync) final?.()
  }
}

export const Try = Object.assign(runTry, {
  throwError: (error: Error): never => {
    throw error
  },
})

export const foreachEqual = (a: any[], b: any[]) => {
  if (a.length !== b.length) return false
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false
  }
  return true
}

export const memorized = <F extends (deps: any[]) => any>(func: F) => {
  let value: ReturnType<F>
  let lastDeps: any[] | undefined

  return (deps: any[]) => {
    try {
      if (!lastDeps) return (value = func(deps))
      if (!foreachEqual(lastDeps, deps)) return (value = func(deps))
      return value
    } finally {
      lastDeps = deps
    }
  }
}
