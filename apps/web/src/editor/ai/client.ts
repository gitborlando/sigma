import { t } from 'src/shared/i18n'
import { htmlSystemPrompt, stripHtmlFence } from 'src/editor/ai/html-prompt'
import { systemPrompt } from 'src/editor/ai/prompt'
import {
  aiConfigSchema,
  type AiConfig,
  type AiPageSnapshot,
} from 'src/editor/ai/schema'

// Read complete operation objects while the enclosing JSON object is still arriving.
class OperationReader {
  operations: unknown[] = []
  private prefix = ''
  private object = ''
  private started = false
  private ended = false
  private depth = 0
  private inString = false
  private escaped = false

  read(chunk: string) {
    if (this.ended) return this.operations
    if (!this.started) {
      this.prefix += chunk
      const start = /"operations"\s*:\s*\[/.exec(this.prefix)
      if (!start) return this.operations
      chunk = this.prefix.slice(start.index + start[0].length)
      this.prefix = ''
      this.started = true
    }
    for (const ch of chunk) {
      if (this.depth > 0 || ch === '{') this.object += ch
      if (this.inString) {
        if (this.escaped) this.escaped = false
        else if (ch === '\\') this.escaped = true
        else if (ch === '"') this.inString = false
        continue
      }
      if (ch === '"') {
        this.inString = true
        continue
      }
      if (ch === '{') {
        this.depth++
      } else if (ch === '}') {
        if (--this.depth === 0 && this.object) {
          try {
            this.operations.push(JSON.parse(this.object))
          } catch {
            /* skip malformed operation */
          }
          this.object = ''
        }
      } else if (ch === ']' && this.depth === 0) {
        this.ended = true
        break
      }
    }
    return this.operations
  }
}

type ChatChunk = {
  choices?: { delta?: { content?: string }; message?: { content?: string } }[]
}

const readCompletion = async (
  body: ReadableStream<Uint8Array>,
  onDelta: (delta: string) => void,
  onActivity?: () => void,
) => {
  const reader = body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  const processLine = (line: string) => {
    if (!line.startsWith('data:')) return false
    const payload = line.slice(5).trim()
    if (payload === '[DONE]') return true
    let chunk: ChatChunk
    try {
      chunk = JSON.parse(payload)
    } catch {
      return false
    }
    onActivity?.()
    const delta = chunk?.choices?.[0]?.delta?.content
    if (typeof delta === 'string') onDelta(delta)
    return false
  }

  try {
    while (true) {
      const { value, done } = await reader.read()
      buffer += decoder.decode(value, { stream: !done })
      const lines = buffer.split(/\r?\n/)
      buffer = lines.pop() || ''
      if (lines.some(processLine)) {
        void reader.cancel().catch(() => {})
        return
      }
      if (done) {
        if (buffer) processLine(buffer)
        return
      }
    }
  } catch {
    throw new Error(t('Network request failed or timed out'))
  } finally {
    reader.releaseLock()
  }
}

const requestCompletion = async (
  config: AiConfig,
  prompt: string,
  system: string,
  userMessage: string,
  signal: AbortSignal,
  onDelta: (delta: string) => void,
  onActivity?: () => void,
) => {
  const parsed = aiConfigSchema.safeParse(config)
  if (!parsed.success || !config.model.trim() || !config.apiKey.trim())
    throw new Error(t('Configure the endpoint, model and API key'))
  const promptLength = prompt.replace(/\s/g, '').length
  if (!promptLength || promptLength > 4000)
    throw new Error(t('Enter a request of at most 4000 characters'))
  return fetchCompletion(
    parsed.data,
    system,
    userMessage,
    signal,
    onDelta,
    onActivity,
  )
}

const fetchCompletion = async (
  config: AiConfig,
  system: string,
  userMessage: string,
  signal: AbortSignal,
  onDelta: (delta: string) => void,
  onActivity?: () => void,
) => {
  let response: Response
  try {
    response = await fetch(`${config.baseURL}/chat/completions`, {
      method: 'POST',
      signal,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.apiKey}`,
      },
      body: JSON.stringify({
        model: config.model.trim(),
        temperature: 0.2,
        stream: true,
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: userMessage },
        ],
      }),
    })
  } catch {
    throw new Error(t('Network request failed or timed out'))
  }
  if (!response.ok)
    throw new Error(
      `${t('Network request failed or timed out')} (${response.status})`,
    )
  let content = ''
  if (
    response.body &&
    response.headers.get('content-type')?.includes('text/event-stream')
  ) {
    await readCompletion(
      response.body,
      (delta) => {
        content += delta
        onDelta(delta)
      },
      onActivity,
    )
    return { content, streamed: true }
  }
  try {
    const completion: ChatChunk = await response.json()
    return {
      content: completion.choices?.[0]?.message?.content || '',
      streamed: false,
    }
  } catch {
    throw new Error(t('The response is not valid JSON'))
  }
}

export const requestAiHtml = async (
  config: AiConfig,
  prompt: string,
  signal: AbortSignal,
  onProgress?: (html: string) => void,
  onActivity?: () => void,
) => {
  let html = ''
  const { content, streamed } = await requestCompletion(
    config,
    prompt,
    htmlSystemPrompt,
    `用户需求：\n${prompt}`,
    signal,
    (delta) => {
      html += delta
      onProgress?.(stripHtmlFence(html))
    },
    onActivity,
  )
  const stripped = stripHtmlFence(content)
  if (!streamed) onProgress?.(stripped)
  return stripped
}

export const requestAiEdit = async (
  config: AiConfig,
  prompt: string,
  snapshot: AiPageSnapshot,
  signal: AbortSignal,
  onProgress?: (operations: unknown[]) => void,
  onActivity?: () => void,
) => {
  const operationsReader = new OperationReader()
  const { content, streamed } = await requestCompletion(
    config,
    prompt,
    systemPrompt,
    `当前页面摘要：\n${JSON.stringify(snapshot)}\n用户需求：\n${prompt}`,
    signal,
    (delta) => {
      const previousLength = operationsReader.operations.length
      const operations = operationsReader.read(delta)
      if (operations.length !== previousLength) onProgress?.(operations)
    },
    onActivity,
  )
  let result: any
  try {
    result = JSON.parse(
      content
        .trim()
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/\s*```$/, ''),
    )
  } catch {
    throw new Error(t('The response is not valid JSON'))
  }
  let operations: unknown[] = []
  if (Array.isArray(result)) operations = result
  else if (Array.isArray(result?.operations)) operations = result.operations
  if (!streamed && onProgress) {
    const step = Math.max(1, Math.ceil(operations.length / 60))
    for (let i = step; i < operations.length + step; i += step) {
      if (signal.aborted) throw new Error(t('Network request failed or timed out'))
      onProgress(operations.slice(0, i))
      await new Promise((resolve) => setTimeout(resolve, 50))
    }
  } else onProgress?.(operations)
  return result
}
