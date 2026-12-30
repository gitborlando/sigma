import { css, cx } from '@emotion/css'
import {
  forwardRef,
  useLayoutEffect,
  useRef,
  type ComponentPropsWithoutRef,
  type MouseEvent,
} from 'react'
import { Input } from 'src/view/component/control/input'
import { mergeRefs } from 'src/view/component/utils/merge-refs'
import { classes } from 'src/view/styles/classes'

type EditableTextProps = Omit<ComponentPropsWithoutRef<'div'>, 'onDoubleClick'> & {
  editing: boolean
  value: string
  onCommit: (value: string) => void
  onCancel?: () => void
  onDoubleClick?: (event: MouseEvent<HTMLDivElement>) => void
}

export const EditableText = forwardRef<HTMLInputElement, EditableTextProps>(
  (
    { editing, value, onCommit, onCancel, onDoubleClick, className, ...rest },
    ref,
  ) => {
    const inputRef = useRef<HTMLInputElement>(null)
    const cancelled = useRef(false)

    useLayoutEffect(() => {
      if (!editing) return
      cancelled.current = false
      inputRef.current?.focus()
    }, [editing])

    return (
      <div {...rest} className={cx(cls(), className)}>
        {editing ? (
          <Input
            ref={mergeRefs(ref, inputRef)}
            className='input'
            variant='plain'
            value={value}
            validate={(text) => !!text.trim()}
            onKeyDown={(event) => {
              if (event.key === 'Escape') cancelled.current = true
            }}
            onBlur={(event) => {
              const text = event.currentTarget.value
              if (cancelled.current || !text.trim()) {
                onCancel?.()
                return
              }
              onCommit(text)
            }}
          />
        ) : (
          <div className='div' onDoubleClick={onDoubleClick}>
            {value}
          </div>
        )}
      </div>
    )
  },
)

const cls = classes(css`
  @layer local-components {
    & {
      display: flex;
      align-items: center;
      min-width: 0;
    }
    & .input,
    & .div {
      flex: 1;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      padding-inline: var(--space-xs);
    }
  }
`)
