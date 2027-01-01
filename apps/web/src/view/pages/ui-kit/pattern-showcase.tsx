import { useState } from 'react'
import { Menu } from 'src/view/component/control/menu'
import { Popover } from 'src/view/component/control/popover'
import { Select } from 'src/view/component/control/select'
import { FieldRow } from 'src/view/component/pattern/field-row'
import { FloatingPanel } from 'src/view/component/pattern/floating-panel'
import { Island } from 'src/view/component/pattern/island'
import { ListItem } from 'src/view/component/pattern/list-item'
import { PanelSection } from 'src/view/component/pattern/panel-section'
import { Btn } from 'src/view/component/primitive/btn'
import { ColorSwatch } from 'src/view/component/primitive/color-swatch'
import {
  showcaseCls as cls,
  showcaseSizes,
} from 'src/view/pages/ui-kit/showcase-styles'

const layers = ['背景', '图形', '文字']

const IslandShowcase = () => {
  const [layer, setLayer] = useState('图形')
  const [tool, setTool] = useState('选择')
  return (
    <div className={cls('stage')}>
      <Island
        variant='rail'
        header={<strong>图层</strong>}
        footer={`当前图层：${layer}`}>
        <PanelSection title='画板' bordered={false}>
          {layers.map((name) => (
            <ListItem
              key={name}
              label={name}
              checked={name === layer}
              onChecked={() => setLayer(name)}
            />
          ))}
        </PanelSection>
        <PanelSection
          title='填充'
          collapsible
          actions={<ColorSwatch color='var(--accent)' />}>
          <FieldRow label='不透明度' right='100%' />
        </PanelSection>
        <PanelSection title='效果' collapsible defaultOpen={false}>
          <FieldRow label='投影' right='--shadow-popup' />
        </PanelSection>
      </Island>
      <div className={cls('stack')}>
        {(['light', 'dark'] as const).map((tone) => (
          <Island key={tone} variant='bar' tone={tone}>
            {['选择', '画笔', '文字'].map((name) => (
              <Btn
                key={name}
                size='sm'
                tone={tone}
                active={tool === name}
                onClick={() => setTool(name)}>
                {name}
              </Btn>
            ))}
          </Island>
        ))}
      </div>
    </div>
  )
}

const FieldRowShowcase = () => (
  <>
    <h3>字段行与列表项</h3>
    {showcaseSizes.map((size) => (
      <FieldRow
        key={size}
        size={size}
        label={`FieldRow ${size}`}
        right='Right slot'
      />
    ))}
    <FieldRow variant='header' label='Header row'>
      <Btn>Action</Btn>
    </FieldRow>
  </>
)

export const PatternShowcase = () => {
  const [checked, setChecked] = useState(true)
  const [open, setOpen] = useState(false)
  const [message, setMessage] = useState('Ready')
  return (
    <section className={cls('section')} id='patterns'>
      <h2>悬浮岛与面板</h2>
      <IslandShowcase />
      <FieldRowShowcase />
      <ListItem
        label='Checkable list item'
        checked={checked}
        onChecked={setChecked}
        trailing='Trailing slot'
      />
      <ListItem
        label='Disabled item (must not emit)'
        checked={false}
        disabled
        onChecked={() => setMessage('Unexpected disabled callback')}
        onClick={() => setMessage('Unexpected click')}
      />
      <ListItem
        label='No hover styling'
        hoverable={false}
        reserveIconSpace={false}
      />
      <div className={cls('row')}>
        <Btn variant='solid' onClick={() => setOpen(true)}>
          打开浮窗检查 Portal
        </Btn>
      </div>
      <FloatingPanel
        open={open}
        onOpenChange={setOpen}
        title='可拖动浮窗'
        center
        clickAwayClose
        onPositionChange={({ x, y }) =>
          setMessage(`Moving: ${Math.round(x)}, ${Math.round(y)}`)
        }
        onPositionCommit={({ x, y }) =>
          setMessage(`Committed: ${Math.round(x)}, ${Math.round(y)}`)
        }
        headerActions={
          <Menu
            menus={[
              [
                {
                  name: 'Panel menu action',
                  callback: () => setMessage('Panel menu selected'),
                },
              ],
            ]}>
            <Btn size='xs'>Menu</Btn>
          </Menu>
        }>
        <div className={cls('stack')}>
          <p>选择图层、使用菜单或气泡时，浮窗应保持打开。点击外部关闭。</p>
          <Select
            options={layers.map((name) => ({ label: name, value: name }))}
            defaultValue='图形'
            aria-label='浮窗内图层'
            onChange={(name) => setMessage(`已选择：${name}`)}
          />
          <Popover trigger={<Btn variant='soft'>打开气泡</Btn>}>
            <Btn onClick={() => setMessage('已点击气泡')}>点击气泡内容</Btn>
          </Popover>
        </div>
      </FloatingPanel>
      <output className={cls('output')}>
        Checked: {String(checked)} · {message}
      </output>
    </section>
  )
}
