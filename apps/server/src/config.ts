import { z } from 'zod'

const flag = z
  .enum(['true', 'false'])
  .default('false')
  .transform((text) => text === 'true')
const optionalText = z.preprocess(
  (text) => (text === '' ? undefined : text),
  z.string().trim().min(1).optional(),
)
const httpUrl = z
  .string()
  .url()
  .regex(/^https?:\/\//)

const environment = z
  .object({
    NODE_ENV: z.enum(['production', 'development', 'test']).default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(3000),
    PUBLIC_ORIGIN: httpUrl
      .default('http://localhost:5173')
      .transform((url) => new URL(url).origin),
    DATABASE_URL: z
      .string()
      .url()
      .regex(/^postgres(ql)?:\/\//)
      .default('postgresql://sigma:sigma@localhost:5432/sigma'),
    BETTER_AUTH_SECRET: optionalText,
    ENABLE_DEV_LOGIN: flag,
    WEB_DIST_PATH: optionalText,
    GOOGLE_CLIENT_ID: optionalText,
    GOOGLE_CLIENT_SECRET: optionalText,
    STORAGE_DRIVER: z.enum(['local', 's3']).default('local'),
    LOCAL_STORAGE_PATH: z.string().trim().min(1).default('.data/uploads'),
    S3_REGION: optionalText,
    S3_BUCKET: optionalText,
    S3_ACCESS_KEY_ID: optionalText,
    S3_SECRET_ACCESS_KEY: optionalText,
    S3_ENDPOINT: optionalText.pipe(httpUrl.optional()),
    S3_FORCE_PATH_STYLE: flag,
  })
  .superRefine((env, context) => {
    const reject = (key: string, reason: string) =>
      context.addIssue({ code: 'custom', path: [key], message: `${key} ${reason}` })

    if (env.NODE_ENV === 'production') {
      if (env.ENABLE_DEV_LOGIN)
        reject('ENABLE_DEV_LOGIN', 'is forbidden in production')
      if ((env.BETTER_AUTH_SECRET?.length ?? 0) < 32)
        reject(
          'BETTER_AUTH_SECRET',
          'must contain at least 32 characters in production',
        )
    }

    if (env.STORAGE_DRIVER !== 's3') return

    const required = [
      'S3_REGION',
      'S3_BUCKET',
      'S3_ACCESS_KEY_ID',
      'S3_SECRET_ACCESS_KEY',
    ] as const
    for (const key of required) {
      if (!env[key]) reject(key, 'is required for S3')
    }
  })

export const loadConfig = (env: NodeJS.ProcessEnv = process.env) => {
  const settings = environment.parse(env)

  return {
    nodeEnv: settings.NODE_ENV,
    port: settings.PORT,
    publicOrigin: settings.PUBLIC_ORIGIN,
    databaseUrl: settings.DATABASE_URL,
    betterAuthSecret:
      settings.BETTER_AUTH_SECRET ?? 'sigma-development-only-session-secret',
    enableDevLogin: settings.ENABLE_DEV_LOGIN,
    webDistPath: settings.WEB_DIST_PATH,
    googleClientId: settings.GOOGLE_CLIENT_ID,
    googleClientSecret: settings.GOOGLE_CLIENT_SECRET,
    googleEnabled: Boolean(
      settings.GOOGLE_CLIENT_ID && settings.GOOGLE_CLIENT_SECRET,
    ),
    storageDriver: settings.STORAGE_DRIVER,
    localStoragePath: settings.LOCAL_STORAGE_PATH,
    s3Region: settings.S3_REGION,
    s3Bucket: settings.S3_BUCKET,
    s3AccessKeyId: settings.S3_ACCESS_KEY_ID,
    s3SecretAccessKey: settings.S3_SECRET_ACCESS_KEY,
    s3Endpoint: settings.S3_ENDPOINT,
    s3ForcePathStyle: settings.S3_FORCE_PATH_STYLE,
  }
}

export type Config = ReturnType<typeof loadConfig>
