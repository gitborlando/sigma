import { Copy, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Checkbox } from 'src/view/component/control/checkbox'
import { Dialog } from 'src/view/component/control/dialog'
import { EditableText } from 'src/view/component/control/editable-text'
import { Input } from 'src/view/component/control/input'
import { InputNum } from 'src/view/component/control/input-num'
import { Menu } from 'src/view/component/control/menu'
import { Popover } from 'src/view/component/control/popover'
import { ScrollArea } from 'src/view/component/control/scroll-area'
import { Segments } from 'src/view/component/control/segments'
import { Select } from 'src/view/component/control/select'
import { Slider } from 'src/view/component/control/slider'
import { Switch } from 'src/view/component/control/switch'
import { Tabs } from 'src/view/component/control/tabs'
import { toast } from 'src/view/component/control/toast'
import { Tooltip } from 'src/view/component/control/tooltip'
import { Btn } from 'src/view/component/primitive/btn'
import { Lucide } from 'src/view/component/primitive/lucide'
import {
  showcaseCls as cls,
  showcaseSizes,
} from 'src/view/pages/ui-kit/showcase-styles'

const options = [
  { label: 'Design', value: 'design' },
  { label: 'Code', value: 'code' },
  { label: 'Disabled', value: 'disabled', disabled: true },
]

const InputShowcase = () => {
  const [text, setText] = useState('Draft')
  const [committed, setCommitted] = useState('Draft')
  const [number, setNumber] = useState(25)
  const [name, setName] = useState('Double-click to rename')
  const [editing, setEditing] = useState(false)
  return (
    <>
      <h3>输入框 · 聚焦时检查前后缀与单位</h3>
      <div className={cls('row')}>
        {showcaseSizes.map((size) => (
          <div key={size} className={cls('field')}>
            <Input size={size} placeholder={size} aria-label={`Input ${size}`} />
          </div>
        ))}
      </div>
      <div className={cls('row')}>
        <div className={cls('field')}>
          <Input
            value={text}
            prefix='Aa'
            suffix='名称'
            onChange={setText}
            onCommit={setCommitted}
            aria-label='Live text'
          />
        </div>
        <div className={cls('field')}>
          <InputNum
            value={number}
            prefix='W'
            suffix='px'
            onChange={(value) => setNumber(typeof value === 'number' ? value : 0)}
            onCommit={(value) => setCommitted(`Number: ${String(value)}`)}
            controls
            aria-label='Number'
          />
        </div>
        <div className={cls('field')}>
          <Input disabled value='Disabled' />
        </div>
        <div className={cls('field')}>
          <Input variant='plain' placeholder='Plain input' />
        </div>
      </div>
      <output className={cls('output')}>
        Live: {text} · Committed: {committed}
      </output>
      <EditableText
        editing={editing}
        value={name}
        onDoubleClick={() => setEditing(true)}
        onCancel={() => setEditing(false)}
        onCommit={(value) => {
          setName(value)
          setEditing(false)
        }}
      />
    </>
  )
}

const DisabledSelection = () => (
  <div className={cls('row')}>
    <Switch disabled defaultChecked label='Disabled switch' />
    <Checkbox checked='indeterminate' label='Indeterminate' />
    <Checkbox disabled defaultChecked label='Disabled checked' />
    <div className={cls('field')}>
      <Select options={options} disabled placeholder='Disabled select' />
    </div>
    <div className={cls('field')}>
      <Slider disabled value={50} aria-label='Disabled slider' />
    </div>
  </div>
)

const SelectionShowcase = () => {
  const [selected, setSelected] = useState('design')
  const [checked, setChecked] = useState(true)
  const [slider, setSlider] = useState(40)
  const [committed, setCommitted] = useState(40)
  return (
    <>
      <h3>选择、切换与数值</h3>
      {showcaseSizes.map((size) => (
        <div key={size} className={cls('row')}>
          <div className={cls('field')}>
            <Select
              size={size}
              options={options}
              value={selected}
              onChange={setSelected}
              aria-label={`Select ${size}`}
            />
          </div>
          <Switch
            size={size}
            checked={checked}
            onChange={setChecked}
            label={`Switch ${size}`}
          />
          <Checkbox
            size={size}
            checked={checked}
            onChange={setChecked}
            label={`Checkbox ${size}`}
          />
          <div className={cls('field')}>
            <Slider
              size={size}
              value={slider}
              onChange={setSlider}
              onCommit={setCommitted}
              aria-label={`Slider ${size}`}
            />
          </div>
        </div>
      ))}
      <DisabledSelection />
      <Segments
        options={options}
        value={selected}
        onChange={setSelected}
        fullWidth
      />
      <div className={cls('row')}>
        <Segments
          options={options}
          variant='outline'
          value={selected}
          onChange={setSelected}
        />
      </div>
      <Tabs
        items={options.map((option) => ({
          ...option,
          content: `${option.label} content`,
        }))}
        value={selected}
        onChange={setSelected}
      />
      <output className={cls('output')}>
        Selection: {selected} · Checked: {String(checked)} · Slider live: {slider} /
        committed: {committed}
      </output>
    </>
  )
}

const FeedbackShowcase = () => {
  const [open, setOpen] = useState(false)
  const [presses, setPresses] = useState(0)
  return (
    <>
      <div className={cls('row')}>
        <Btn variant='outline' onClick={() => setOpen(true)}>
          打开对话框
        </Btn>
        <Btn variant='soft' onClick={() => toast.info('正在准备预览')}>
          提示消息
        </Btn>
        <Btn onClick={() => toast.success('已保存更改')}>成功消息</Btn>
        <Btn onClick={() => toast.error('导出失败')}>错误消息</Btn>
      </div>
      <Dialog
        title='检查关闭行为'
        open={open}
        onOpenChange={setOpen}
        closeLabel='关闭对话框'>
        <p>点击右上角 ×、遮罩或按 Esc 关闭。</p>
      </Dialog>
      <div className={cls('row')}>
        <div className={cls('field')}>
          <Select options={options} defaultValue='design' aria-label='遮罩测试' />
        </div>
        <Btn variant='outline' onMouseDown={() => setPresses((count) => count + 1)}>
          下层按下次数：{presses}
        </Btn>
        <span className={cls('output')}>
          展开下拉或点击菜单后，首次按下计数按钮应只关闭浮层。
        </span>
      </div>
    </>
  )
}

const OverlayShowcase = () => {
  const [action, setAction] = useState('None')
  const [open, setOpen] = useState(false)
  return (
    <>
      <h2 id='overlays'>菜单与反馈</h2>
      <div className={cls('row')}>
        <Tooltip content='Save document' shortcut={['Ctrl', 'S']}>
          <Btn>Tooltip</Btn>
        </Tooltip>
        <Tooltip content='Not shown' disabled>
          <Btn>Disabled tooltip</Btn>
        </Tooltip>
        <Popover trigger={<Btn>Popover</Btn>} open={open} onOpenChange={setOpen}>
          <p>Popover with focus management.</p>
          <Btn onClick={() => setOpen(false)}>Close popover</Btn>
        </Popover>
        <Menu
          menus={[
            [
              {
                name: '复制',
                icon: <Lucide icon={Copy} />,
                callback: () => setAction('复制'),
              },
              {
                name: 'Submenu',
                callback: () => {},
                children: [
                  [{ name: 'Nested action', callback: () => setAction('Nested') }],
                ],
              },
              {
                name: 'Disabled action',
                when: () => false,
                callback: () => setAction('Unexpected'),
              },
            ],
            [
              {
                name: '删除',
                danger: true,
                icon: <Lucide icon={Trash2} />,
                callback: () => setAction('删除'),
              },
            ],
          ]}>
          <Btn>Menu</Btn>
        </Menu>
        <Menu
          triggerType='hover'
          menus={[[{ name: 'Hover action', callback: () => setAction('Hover') }]]}>
          <Btn>Hover menu</Btn>
        </Menu>
        <Menu
          triggerType='context'
          menus={[[{ name: '右键操作', callback: () => setAction('右键操作') }]]}>
          <Btn>右键菜单</Btn>
        </Menu>
      </div>
      <output className={cls('output')}>Last action: {action}</output>
      <FeedbackShowcase />
    </>
  )
}

const ScrollShowcase = () => (
  <>
    <h3>悬浮滚动条 · 纵向 / 横向 / 双向</h3>
    <div className={cls('row')}>
      {(['vertical', 'horizontal', 'both'] as const).map((orientation) => (
        <div key={orientation} className={cls('scroll')}>
          <ScrollArea orientation={orientation}>
            <div
              className={
                orientation === 'vertical' ? undefined : cls('scroll-content')
              }>
              {Array.from({ length: 12 }, (_, index) => (
                <p key={index}>
                  {orientation} scroll · Row {index + 1}
                </p>
              ))}
            </div>
          </ScrollArea>
        </div>
      ))}
    </div>
  </>
)

export const ControlShowcase = () => (
  <section className={cls('section')} id='fields'>
    <h2>输入与选择</h2>
    <InputShowcase />
    <SelectionShowcase />
    <OverlayShowcase />
    <ScrollShowcase />
  </section>
)
