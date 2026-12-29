import { type FC, useEffect, useState } from 'react'
import { G } from 'src/view/component/primitive/grid'
import { iife } from '@gitborlando/utils'
import { Navigate, useParams } from 'react-router'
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

const waitNextPaint = () =>
  new Promise<void>((resolve) => {
    requestAnimationFrame(() => setTimeout(resolve, 0))
  })

export const EditorComp: FC<{ demo?: EditorDemo }> = ({ demo }) => {
  const global = useGlobal()
  const { fileId, templateId } = useParams<{ fileId: string; templateId: string }>()
  const template = findDesignTemplate(templateId)
  const [editor, setEditor] = useState<Editor | null>(null)

  useEffect(() => {
    setEditor(null)
    if (!demo && !fileId && !template) return

    let disposed = false
    const editor = new Editor(global)
    iife(async () => {
      await waitNextPaint()
      if (disposed) return

      const session = editor.resolve('session')
      if (template) {
        const doc = template.create(editor.resolve('docCreator'))
        session.openLocalDoc(`template:${template.id}`, doc)
      } else if (demo) {
        const doc = demo.create(editor.resolve('docCreator'))
        session.openLocalDoc(`demo:${demo.id}`, doc)
      } else if (fileId) {
        await session.openCloudFile(fileId)
      }
      if (!disposed) setEditor(editor)
    })
    return () => {
      disposed = true
      editor.dispose()
      setEditor(null)
    }
  }, [demo, fileId, global, template])

  if (templateId && !template) return <Navigate to='/' replace />
  if (!editor) return <SkeletonLoading />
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
