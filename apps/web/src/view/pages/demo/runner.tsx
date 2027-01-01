import { css } from '@emotion/css'
import { useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router'
import { getEditorDemo } from 'src/editor/doc/demos'
import { Btn } from 'src/view/component/primitive/btn'
import { Grid } from 'src/view/component/primitive/grid'
import { Text } from 'src/view/component/primitive/text'
import { EditorComp } from 'src/view/editor'
import { classes } from 'src/view/styles/classes'

export default function DemoRunner() {
  const { demoId } = useParams()
  const demo = getEditorDemo(demoId)
  const navigate = useNavigate()
  const [revision, setRevision] = useState(0)
  if (!demo) return <Navigate to='/demo' replace />

  return (
    <>
      <EditorComp key={revision} demo={demo} />
      <Grid horizontal center fit gap='var(--space-sm)' className={cls()}>
        <Text tone='secondary'>内存演示</Text>
        <Btn size='sm' onClick={() => navigate('/demo')}>
          返回列表
        </Btn>
        <Btn
          size='sm'
          variant='outline'
          onClick={() => setRevision((value) => value + 1)}>
          重置 Demo
        </Btn>
      </Grid>
    </>
  )
}

const cls = classes(css`
  @layer local-components {
    position: fixed;
    z-index: 1;
    inset-block-end: var(--space-xl);
    inset-inline-start: 50%;
    translate: -50% 0;
    padding: var(--space-sm) var(--space-lg);
    background: var(--bg-surface);
    border: var(--border-width) solid var(--border-subtle);
    border-radius: var(--radius-md);
    box-shadow: var(--shadow-popup);
  }
`)
