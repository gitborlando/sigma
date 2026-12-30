import { useEditorServices } from 'src/view/hooks/use-services'

export const useSelectIds = () => {
  const { select } = useEditorServices()
  return select.selectIds
}

export const useSelection = () => {
  const { select } = useEditorServices()
  return select.selection
}

export const useAllSelection = () => {
  const { select, yAware } = useEditorServices()
  return {
    ...select.selection,
    ...Object.values(yAware.others).reduce(
      (acc, client) => ({ ...acc, ...client.selection }),
      {},
    ),
  }
}

export const useSelectPageId = () => {
  const { select } = useEditorServices()
  return select.selectPageId
}
