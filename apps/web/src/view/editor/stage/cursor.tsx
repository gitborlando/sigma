import { values } from 'mobx'
import { MRect } from 'src/editor/geometry/mrect'
import { COLOR } from 'src/shared/color'
import { useEditorServices } from 'src/view/hooks/use-services'

export const StageCursorsComp: FC<{}> = observer(({}) => {
  const { yAware } = useEditorServices()
  const others = yAware.others
  const cursors = values(others).map((other) => ({
    xy: other.cursor,
    name: other.userName,
  }))
  return (
    <>
      {cursors.map(
        (cursor) =>
          cursor.xy && (
            <CursorComp key={cursor.name} xy={cursor.xy} name={cursor.name} />
          ),
      )}
    </>
  )
})

const CursorComp: FC<{ xy: IXY; name: string }> = observer(({ xy, name }) => {
  const { docCreator, stageViewport } = useEditorServices()
  xy = stageViewport.toStageXY(xy)
  const [color] = useState(() => COLOR.random())
  const node = docCreator.rect({
    ...xy,
    width: 10,
    height: 10,
    radius: 5,
    fills: [docCreator.fillColor(color, 1)],
  })
  const text = docCreator.text({
    ...MRect.identity(60, 12)
      .shift({ x: xy.x + 6, y: xy.y + 16 })
      .plain(),
    content: name,
    style: {
      fontSize: 12,
      fontWeight: 100,
      align: 'center',
      fontFamily: 'Arial',
      fontStyle: 'normal',
      letterSpacing: 0,
      lineHeight: 16,
    },
    fills: [docCreator.fillColor(color, 1)],
  })

  return (
    <>
      <elem node={node} />
      <elem node={text} />
    </>
  )
})
