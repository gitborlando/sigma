import { useState } from 'react'
import { Menu } from 'src/view/component/control/menu'
import { FieldRow } from 'src/view/component/pattern/field-row'
import { FloatingPanel } from 'src/view/component/pattern/floating-panel'
import { ListItem } from 'src/view/component/pattern/list-item'
import { Btn } from 'src/view/component/primitive/btn'
import {
  showcaseCls as cls,
  showcaseSizes,
} from 'src/view/pages/ui-kit/showcase-styles'

export const PatternShowcase = () => {
  const [checked, setChecked] = useState(true)
  const [open, setOpen] = useState(false)
  const [message, setMessage] = useState('Ready')
  return (
    <section className={cls('section')}>
      <h2>Pattern</h2>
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
        <Btn onClick={() => setOpen(true)}>Open floating panel</Btn>
      </div>
      <FloatingPanel
        open={open}
        onOpenChange={setOpen}
        title='Draggable UI panel'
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
        <div className={cls('section')}>
          Drag the title bar. Menu stays above the panel; click outside to close.
        </div>
      </FloatingPanel>
      <output className={cls('output')}>
        Checked: {String(checked)} · {message}
      </output>
    </section>
  )
}
