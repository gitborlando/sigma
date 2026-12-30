import autoBind from 'auto-bind'
import { Service } from '@gitborlando/di-service'

export type FileAcceptType = 'image/*' | (string & {})

type OpenFileOptions = { accept: FileAcceptType; multiple?: boolean }

type ReadAsMap = { Text: string; DataURL: string; ArrayBuffer: ArrayBuffer }

export class Uploader extends Service {
  private inputRef!: HTMLInputElement
  private cancelOpen?: () => void
  private readonly downloads = new Map<string, ReturnType<typeof setTimeout>>()

  files: File[] = []

  constructor() {
    super()
    autoBind(this)
    this.effect(() => {
      this.cancelOpen?.()
      for (const [url, timer] of this.downloads) {
        clearTimeout(timer)
        URL.revokeObjectURL(url)
      }
      this.downloads.clear()
    })
  }

  setInputRef(input: HTMLInputElement) {
    if (this.inputRef) return
    this.inputRef = input
  }

  open({ accept, multiple }: OpenFileOptions) {
    this.cancelOpen?.()
    const input = this.inputRef
    input.value = ''
    input.accept = accept
    input.multiple = !!multiple

    return new Promise<File[]>((resolve) => {
      const controller = new AbortController()
      const { signal } = controller
      let focusTimer: ReturnType<typeof setTimeout> | undefined
      const cleanup = () => {
        controller.abort()
        clearTimeout(focusTimer)
        this.cancelOpen = undefined
      }
      const finish = (files: File[]) => {
        cleanup()
        this.files = files
        resolve(files)
      }
      const cancel = () => finish([])
      this.cancelOpen = cancel
      input.addEventListener('change', () => finish(Array.from(input.files || [])), {
        signal,
      })
      input.addEventListener('cancel', cancel, { signal })
      window.addEventListener(
        'focus',
        () => {
          focusTimer = setTimeout(cancel, 300)
        },
        { signal, once: true },
      )

      try {
        input.click()
      } catch (error) {
        cleanup()
        throw error
      }
    })
  }

  readAs<T extends keyof ReadAsMap>(file: File, as: T): Promise<ReadAsMap[T]> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = (e) => resolve(e.target?.result as ReadAsMap[T])
      reader.onerror = (e) => reject(e.target?.error)
      if (as === 'Text') reader.readAsText(file)
      else if (as === 'DataURL') reader.readAsDataURL(file)
      else if (as === 'ArrayBuffer') reader.readAsArrayBuffer(file)
    })
  }

  download(name: string, file: File): void {
    const a = document.createElement('a')
    const url = URL.createObjectURL(file)
    const timer = setTimeout(() => {
      this.downloads.delete(url)
      URL.revokeObjectURL(url)
    }, 1000)
    this.downloads.set(url, timer)
    a.href = url
    a.download = name
    a.click()
  }
}
