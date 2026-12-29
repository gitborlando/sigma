import { css } from '@emotion/css'
import { useEffect, useMemo, useState } from 'react'
import { classes } from 'src/view/styles/classes'
import { Sparkles } from 'lucide-react'
import { Btn } from 'src/view/component/primitive/btn'
import { EditorPanel } from 'src/view/editor/common/editor-panel'
import { Lucide } from 'src/view/component/primitive/lucide'
import { useEditorServices } from 'src/view/hooks/use-services'
import { AiConnectionForm } from 'src/view/editor/ai/connection-form'
import { AiPromptForm } from 'src/view/editor/ai/prompt-form'

export const AiPanel = () => {
  const { aiController } = useEditorServices()
  const [show, setShow] = useState(false)
  const panelPosition = useMemo(
    () => ({ x: Math.max(0, window.innerWidth - 416), y: 24 }),
    [],
  )
  useEffect(() => aiController.attach(), [aiController])
  const close = (value: boolean) => {
    setShow(value)
    if (!value) aiController.stop()
  }
  return (
    <>
      <Btn
        size='md'
        variant='ghost'
        aria-label='AI'
        icon={<Lucide icon={Sparkles} size={20} />}
        onClick={() => close(!show)}
      />
      <EditorPanel
        id='ai'
        show={show}
        width={400}
        xy={panelPosition}
        title='AI'
        onShow={close}>
        <div className={cls()}>
          <AiConnectionForm />
          <AiPromptForm />
        </div>
      </EditorPanel>
    </>
  )
}

const cls = classes(css`
  @layer local-components {
    padding: 12px;
    display: flex;
    flex-direction: column;
    gap: 10px;
    max-height: calc(100vh - 100px);
    overflow-y: auto;
    & label {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    & input,
    & textarea {
      width: 100%;
      padding: 7px;
      border: 1px solid var(--border-color);
      border-radius: 4px;
      background: transparent;
      color: inherit;
    }
  }
`)
