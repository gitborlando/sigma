import { useState } from 'react'
import { Checkbox } from 'src/view/component/control/checkbox'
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
import { Tooltip } from 'src/view/component/control/tooltip'
import { Btn } from 'src/view/component/primitive/btn'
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
      <h3>Inputs</h3>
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
            onChange={setText}
            onCommit={setCommitted}
            aria-label='Live text'
          />
        </div>
        <div className={cls('field')}>
          <InputNum
            value={number}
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

const SelectionShowcase = () => {
  const [selected, setSelected] = useState('design')
  const [checked, setChecked] = useState(true)
  const [slider, setSlider] = useState(40)
  const [committed, setCommitted] = useState(40)
  return (
    <>
      <h3>Selection & values</h3>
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

const OverlayShowcase = () => {
  const [action, setAction] = useState('None')
  const [open, setOpen] = useState(false)
  return (
    <>
      <h3>Overlays & scrolling</h3>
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
              { name: 'Run action', callback: () => setAction('Run') },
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
          ]}>
          <Btn>Menu</Btn>
        </Menu>
        <Menu
          triggerType='hover'
          menus={[[{ name: 'Hover action', callback: () => setAction('Hover') }]]}>
          <Btn>Hover menu</Btn>
        </Menu>
      </div>
      <output className={cls('output')}>Last action: {action}</output>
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
}

export const ControlShowcase = () => (
  <section className={cls('section')}>
    <h2>Control</h2>
    <InputShowcase />
    <SelectionShowcase />
    <OverlayShowcase />
  </section>
)
