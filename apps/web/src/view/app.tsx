import { observer } from 'mobx-react-lite'
import { useEffect, useMemo } from 'react'
import { G } from 'src/view/component/primitive/grid'
import 'src/view/app.css'
import 'src/shared/i18n'

import { preventDefault } from '@gitborlando/utils/browser'
import { QueryClientContext } from '@tanstack/react-query'
import { RouterProvider } from 'react-router'
import { UploaderComp } from 'src/view/editor/common/uploader'
import { ContextMenuComp, ContextMenuContext } from 'src/view/features/context-menu'
import { ContextMenuState } from 'src/view/features/context-menu/state'
import router from 'src/view/router'
import { queryClient } from 'src/view/query'

export const App = observer(() => {
  const contextMenu = useMemo(() => new ContextMenuState(), [])

  useEffect(() => {
    return () => {
      contextMenu.dispose()
    }
  }, [])

  return (
    <G onContextMenuCapture={preventDefault()}>
      <QueryClientContext.Provider value={queryClient}>
        <ContextMenuContext.Provider value={contextMenu}>
          <RouterProvider router={router} />
          <ContextMenuComp />
          <UploaderComp />
        </ContextMenuContext.Provider>
      </QueryClientContext.Provider>
    </G>
  )
})
