import { z } from 'zod'

const storedSettings = z.object({
  autosave: z.boolean().catch(true),
  snapToGrid: z.boolean().catch(false),
  devMode: z.boolean().catch(import.meta.env.DEV),
  showFPS: z.boolean().catch(false),
  fullRender: z.boolean().catch(false),
  showDirtyRect: z.boolean().catch(false),
  ignoreUnVisible: z.boolean().catch(true),
  needSliceRender: z.boolean().catch(true),
  dev: z
    .object({ logUndoRedoInfo: z.boolean() })
    .catch(() => ({ logUndoRedoInfo: false })),
})

export type SettingValues = z.infer<typeof storedSettings>
export const parseSettingValues = (saved?: unknown): SettingValues => {
  const parsed = storedSettings.safeParse(saved)
  return parsed.success ? parsed.data : storedSettings.parse({})
}

export const settingGroups = ['general', 'canvas', 'developer'] as const
type KeysOfType<T> = {
  [K in keyof SettingValues]: SettingValues[K] extends T ? K : never
}[keyof SettingValues]

export type SettingFieldSchema = {
  group: (typeof settingGroups)[number]
  labelKey: string
  descriptionKey?: string
  when?: (values: SettingValues) => boolean
} & (
  | { control: 'switch'; key: KeysOfType<boolean> }
  | { control: 'number'; key: KeysOfType<number> }
  | {
      control: 'segments' | 'select'
      key: 'language' | KeysOfType<string>
      options: { label: string; value: string }[]
    }
)

const engine = {
  group: 'developer',
  control: 'switch',
  when: (values: SettingValues) => values.devMode,
} as const

export const settingSchema: SettingFieldSchema[] = [
  {
    group: 'general',
    key: 'language',
    control: 'segments',
    labelKey: 'language',
    options: [
      { label: 'English', value: 'en' },
      { label: '中文', value: 'zh' },
    ],
  },
  {
    group: 'general',
    key: 'autosave',
    control: 'switch',
    labelKey: 'auto save',
    descriptionKey: 'auto save description',
  },
  {
    group: 'canvas',
    key: 'snapToGrid',
    control: 'switch',
    labelKey: 'snap to grid',
    descriptionKey: 'snap to grid description',
  },
  {
    group: 'developer',
    key: 'devMode',
    control: 'switch',
    labelKey: 'dev mode',
    descriptionKey: 'dev mode description',
  },
  { ...engine, key: 'showFPS', labelKey: 'show FPS' },
  { ...engine, key: 'fullRender', labelKey: 'full render' },
  { ...engine, key: 'showDirtyRect', labelKey: 'show dirty rect' },
  { ...engine, key: 'ignoreUnVisible', labelKey: 'skip render unrecognizable node' },
  {
    ...engine,
    key: 'needSliceRender',
    labelKey: 'slice render optimization when zoom',
  },
]
