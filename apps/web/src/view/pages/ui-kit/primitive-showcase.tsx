import { Sparkles } from 'lucide-react'
import { Btn } from 'src/view/component/primitive/btn'
import { Divider } from 'src/view/component/primitive/divider'
import { Grid } from 'src/view/component/primitive/grid'
import { Kbd } from 'src/view/component/primitive/kbd'
import { Loading } from 'src/view/component/primitive/loading'
import { Lucide } from 'src/view/component/primitive/lucide'
import { Text } from 'src/view/component/primitive/text'
import {
  showcaseCls as cls,
  showcaseSizes,
} from 'src/view/pages/ui-kit/showcase-styles'

export const PrimitiveShowcase = () => (
  <section className={cls('section')}>
    <h2>Primitive</h2>
    <div className={cls('row')}>
      {showcaseSizes.map((size) => (
        <Btn key={size} size={size} variant='solid'>
          {size}
        </Btn>
      ))}
      <Btn variant='outline'>Outline</Btn>
      <Btn variant='danger'>Danger</Btn>
      <Btn active>Active</Btn>
      <Btn disabled>Disabled</Btn>
      <Btn icon={<Lucide icon={Sparkles} />} aria-label='Sparkles' />
    </div>
    <Grid horizontal gap={8}>
      <Text>Primary</Text>
      <Text tone='secondary'>Secondary</Text>
      <Text tone='muted'>Muted</Text>
      <Text tone='danger'>Danger</Text>
    </Grid>
    <Divider />
    <div className={cls('row')}>
      {showcaseSizes.map((size) => (
        <Kbd key={size} size={size} keys={['Ctrl', 'K']} />
      ))}
    </div>
    <div className={cls('field')}>
      <Loading size={24} aria-label='Loading' />
    </div>
  </section>
)
