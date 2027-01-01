import 'src/view/app.css'

import 'src/shared/i18n'
import { observer } from 'mobx-react-lite'
import { AppToaster } from 'src/view/component/control/toast'
import { G } from 'src/view/component/primitive/grid'

import { preventDefault } from '@gitborlando/utils/browser'
import { QueryClientProvider } from '@tanstack/react-query'
import { RouterProvider } from 'react-router'
import { ErrorBoundary } from 'src/view/editor/common/error-boundary'
import { UploaderComp } from 'src/view/editor/common/uploader'
import { ContextMenuComp, ContextMenuProvider } from 'src/view/features/context-menu'
import router from 'src/view/router'
import { queryClient } from 'src/view/query'

export const App = observer(() => {
  return (
    <G onContextMenuCapture={preventDefault()}>
      <AppToaster />
      <QueryClientProvider client={queryClient}>
        <ContextMenuProvider>
          <ErrorBoundary>
            <RouterProvider router={router} />
            <ContextMenuComp />
            <UploaderComp />
          </ErrorBoundary>
        </ContextMenuProvider>
      </QueryClientProvider>
    </G>
  )
})
