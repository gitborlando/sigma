import { css } from '@emotion/css'
import { useNavigate } from 'react-router'
import { EDITOR_DEMOS } from 'src/editor/doc/demos'
import { Btn } from 'src/view/component/primitive/btn'
import { Grid } from 'src/view/component/primitive/grid'
import { Text } from 'src/view/component/primitive/text'
import { classes } from 'src/view/styles/classes'

export default function DemoPage() {
  const navigate = useNavigate()
  return (
    <main className={cls()}>
      <h1>
        <Text variant='head'>编辑器 Demo</Text>
      </h1>
      <Grid vertical gap='var(--space-xl)' className={cls('list')}>
        {EDITOR_DEMOS.map((demo) => (
          <Grid key={demo.id} vertical gap='var(--space-lg)' className={cls('card')}>
            <Text variant='head'>{demo.title}</Text>
            <Text variant='common' tone='secondary'>
              {demo.description}
            </Text>
            <Btn variant='outline' onClick={() => navigate(`/demo/${demo.id}`)}>
              打开 {demo.title}
            </Btn>
          </Grid>
        ))}
      </Grid>
    </main>
  )
}

const cls = classes(css`
  @layer local-components {
    height: 100%;
    overflow: auto;
    padding: var(--space-2xl);
    background: var(--bg-surface);
    & h1 {
      margin: 0 0 var(--space-xl);
    }
    & h1 .text {
      font-size: var(--font-size-xl);
    }
    &-list {
      height: auto;
      align-content: start;
    }
    &-card {
      height: auto;
      justify-items: start;
      border: var(--border-width) solid var(--border-subtle);
      border-radius: var(--radius-md);
      padding: var(--space-xl);
    }
  }
`)
