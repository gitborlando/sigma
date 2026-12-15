import { iife } from '@gitborlando/utils'
import { Navigate } from 'react-router'
import { Editor } from 'src/editor'
import { DocCreator } from 'src/editor/doc/creator'
import type { EditorDemo } from 'src/editor/doc/demos'
import { findDesignTemplate } from 'src/editor/doc/templates'
import { CommandPalette } from 'src/view/editor/command-palette'
import { EditorHeaderComp } from 'src/view/editor/header'
import { LeftPanelComp } from 'src/view/editor/left-panel'
import { RightPanelComp } from 'src/view/editor/right-panel'
import { StageComp } from 'src/view/editor/stage/stage'
import { EditorContext, useGlobal } from 'src/view/hooks/use-services'

const SkeletonLoading: FC = () => (
  <img
    src={Assets.editor.skeleton}
    alt=''
    style={{ width: '100vw', height: '100vh', display: 'block' }}
  />
)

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
      const session = editor.resolve('session')
      if (template) {
        const doc = template.create(new DocCreator())
        await session.setupFile(`template:${template.id}`, doc, { localOnly: true })
      } else if (demo) {
        const doc = demo.create(new DocCreator())
        await session.setupFile(`demo:${demo.id}`, doc, { localOnly: true })
      } else if (fileId) {
        await session.setupFile(fileId)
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
        <G horizontal='auto 1fr auto'>
          <LeftPanelComp />
          <StageComp />
          <RightPanelComp />
        </G>
      </G>
      <CommandPalette />
    </EditorContext.Provider>
  )
}
