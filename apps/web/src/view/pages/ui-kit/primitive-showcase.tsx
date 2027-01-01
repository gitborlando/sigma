import { Sparkles } from 'lucide-react'
import { useState } from 'react'
import { Island } from 'src/view/component/pattern/island'
import { Avatar, AvatarStack } from 'src/view/component/primitive/avatar'
import { BrandMark } from 'src/view/component/primitive/brand-mark'
import { Btn } from 'src/view/component/primitive/btn'
import { ColorSwatch } from 'src/view/component/primitive/color-swatch'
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

const IdentityShowcase = () => {
  const [selected, setSelected] = useState('accent')
  const [active, setActive] = useState(true)
  return (
    <>
      <div className={cls('row')}>
        <BrandMark size='var(--size-lg)' fill='var(--accent)' aria-label='Sigma' />
        <div>
          <Loading size={32} role='status' aria-label='加载中' />
        </div>
        <Divider orientation='vertical' length='var(--size-sm)' />
        <Avatar
          name='Ada Lovelace'
          online
          active={active}
          onClick={() => setActive(!active)}
        />
        <Avatar
          name='林   沐'
          ringColor='var(--positive)'
          src='data:image/png;base64,AA=='
          title='图片加载失败时显示姓名缩写'
        />
        <AvatarStack max={3}>
          {['陈一', 'Grace Hopper', '江宁', 'Maya', 'Noah'].map((name) => (
            <Avatar name={name} key={name} />
          ))}
        </AvatarStack>
      </div>
      <h3>颜色与透明度</h3>
      <div className={cls('row')}>
        {['accent', 'positive', 'danger', 'bg-scrim'].map((name) => (
          <ColorSwatch
            key={name}
            color={`var(--${name})`}
            active={selected === name}
            aria-label={name}
            onClick={() => setSelected(name)}
          />
        ))}
        <ColorSwatch
          gradient='linear-gradient(135deg, var(--brand-cyan), var(--accent))'
          aria-label='渐变'
        />
        <ColorSwatch aria-label='透明' />
        <ColorSwatch color='var(--accent)' disabled interactive aria-label='禁用' />
        <output>--{selected}</output>
      </div>
    </>
  )
}

export const PrimitiveShowcase = () => (
  <section className={cls('section')} id='primitives'>
    <h2>标识与按钮</h2>
    <IdentityShowcase />
    <h3>按钮尺寸与状态</h3>
    <div className={cls('row')}>
      {showcaseSizes.map((size) => (
        <Btn key={size} size={size} variant='solid'>
          {size}
        </Btn>
      ))}
      <Btn variant='soft'>Soft</Btn>
      <Btn variant='outline'>Outline</Btn>
      <Btn variant='danger'>Danger</Btn>
      <Btn active>Active</Btn>
      <Btn disabled>Disabled</Btn>
      <Btn icon={<Lucide icon={Sparkles} />} aria-label='Sparkles' />
    </div>
    <div className={cls('stage')}>
      <Island variant='bar' tone='dark'>
        <Btn tone='dark' size='sm' active>
          选择
        </Btn>
        <Btn tone='dark' size='sm'>
          画笔
        </Btn>
        <Btn tone='dark' size='sm' variant='soft'>
          填充
        </Btn>
        <Btn tone='dark' size='sm' variant='outline'>
          更多
        </Btn>
      </Island>
    </div>
    <h3>文字与快捷键</h3>
    <Grid horizontal gap={8}>
      <Text>Primary</Text>
      <Text tone='body'>Body</Text>
      <Text tone='accent'>Accent</Text>
      <Text tone='positive'>Positive</Text>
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
  </section>
)
