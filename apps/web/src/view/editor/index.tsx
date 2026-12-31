import { type FC, useEffect, useState } from 'react'
import { G } from 'src/view/component/primitive/grid'
import { observer } from 'mobx-react-lite'
import { Navigate, useNavigate, useParams } from 'react-router'
import { t } from 'src/shared/i18n'
import { ErrorBoundary, ErrorPage } from 'src/view/editor/common/error-boundary'
import { Editor } from 'src/editor'
import type { EditorDemo } from 'src/editor/doc/demos'
import { findDesignTemplate } from 'src/editor/doc/templates'
import { CommandPalette } from 'src/view/editor/command-palette'
import { EditorHeaderComp } from 'src/view/editor/header'
import { LeftPanelComp } from 'src/view/editor/left-panel'
import { RightPanelComp } from 'src/view/editor/right-panel'
import { SkeletonLoading } from 'src/view/editor/skeleton-loading'
import { StageComp } from 'src/view/editor/stage/stage'
import { EditorContext, useGlobal } from 'src/view/hooks/use-services'

export const EditorComp: FC<{ demo?: EditorDemo }> = ({ demo }) => {
  const navigate = useNavigate()
  const [retryKey, setRetryKey] = useState(0)
  const { fileId, templateId, draftId } = useParams()
  const retry = () => setRetryKey((key) => key + 1)
  const home = () => navigate('/')
  return (
    <ErrorBoundary
      key={`${fileId}:${templateId}:${draftId}:${demo?.id}:${retryKey}`}
      fallback={<ErrorPage onRetry={retry} onHome={home} />}>
      <EditorWorkspace
        demo={demo}
        fileId={fileId}
        draftId={draftId}
        templateId={templateId}
        retry={retry}
        home={home}
      />
    </ErrorBoundary>
  )
}

type WorkspaceProps = {
  demo?: EditorDemo
  fileId?: string
  draftId?: string
  templateId?: string
  retry: () => void
  home: () => void
}

const EditorWorkspace = observer(
  ({ demo, fileId, templateId, draftId, retry, home }: WorkspaceProps) => {
    const global = useGlobal()
    const template = findDesignTemplate(templateId)
    const [editor, setEditor] = useState<Editor | null>(null)
    const [failed, setFailed] = useState(false)

    useEffect(() => {
      if (!demo && !fileId && !template && !draftId) return

      let disposed = false
      const editor = new Editor(global)
      const open = async () => {
        const session = editor.resolve('session')
        if (template) {
          await session.openLocalDraft(`template:${template.id}`, () =>
            template.create(editor.resolve('docCreator')),
          )
        } else if (draftId) {
          await session.openLocalDraft(`file:${draftId}`, () =>
            editor.resolve('docCreator').doc(),
          )
        } else if (demo) {
          const doc = demo.create(editor.resolve('docCreator'))
          session.openEphemeralDoc(`demo:${demo.id}`, doc)
        } else if (fileId) {
          await session.openCloudFile(fileId)
        }
        if (!disposed) setEditor(editor)
      }
      let timer: number | undefined
      const frame = requestAnimationFrame(() => {
        timer = window.setTimeout(() => {
          void open().catch((error) => {
            if (disposed) return
            console.error('Failed to open editor', error)
            disposed = true
            try {
              editor.dispose()
            } finally {
              setFailed(true)
            }
          })
        }, 0)
      })
      return () => {
        if (disposed) return
        disposed = true
        cancelAnimationFrame(frame)
        clearTimeout(timer)
        editor.dispose()
      }
    }, [demo, fileId, global, template, draftId])

    if (templateId && !template) return <Navigate to='/' replace />
    const session = editor?.resolve('session')
    if (failed || session?.loadState === 'error') {
      return (
        <ErrorPage
          message={session?.loadError || t('file load failed')}
          onRetry={retry}
          onHome={home}
        />
      )
    }
    if (!editor) return <SkeletonLoading />
    return <EditorLayout editor={editor} />
  },
)

const EditorLayout = ({ editor }: { editor: Editor }) => {
  return (
    <EditorContext.Provider value={editor}>
      <G vertical='auto 1fr'>
        <EditorHeaderComp />
        <G horizontal='auto 1fr auto' style={{ minHeight: 0 }}>
          <LeftPanelComp />
          <StageComp />
          <RightPanelComp />
        </G>
      </G>
      <CommandPalette />
    </EditorContext.Provider>
  )
}
