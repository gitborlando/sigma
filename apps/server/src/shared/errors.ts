import type { ContentfulStatusCode } from 'hono/utils/http-status'
import type { ZodError } from 'zod'

export class HttpError extends Error {
  readonly status: ContentfulStatusCode
  readonly code: string
  readonly details?: unknown

  constructor(
    status: ContentfulStatusCode,
    code: string,
    message: string,
    details?: unknown,
  ) {
    super(message)
    this.status = status
    this.code = code
    this.details = details
  }
}

type ValidationResult = { success: true } | { success: false; error: ZodError }

export const validateRequest = (result: ValidationResult) => {
  if (!result.success) {
    throw new HttpError(400, 'INVALID_REQUEST', 'Invalid request', {
      issues: result.error.issues,
    })
  }
}
