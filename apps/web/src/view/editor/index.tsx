import { iife } from '@gitborlando/utils'
import { Editor } from 'src/editor'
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

export const EditorComp: FC = () => {
  const global = useGlobal()
  const { fileId } = useParams<{ fileId: string }>()
  const [editor, setEditor] = useState<Editor | null>(null)

  useEffect(() => {
    setEditor(null)
    if (!fileId) return

    let disposed = false
    const editor = new Editor(global)
    iife(async () => {
      await editor.resolve('session').setupFile(fileId)
      if (!disposed) setEditor(editor)
    })
    return () => {
      disposed = true
      editor.dispose()
      setEditor(null)
    }
  }, [fileId, global])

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
    </EditorContext.Provider>
  )
}
