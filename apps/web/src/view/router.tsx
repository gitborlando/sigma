import { lazy, Suspense } from 'react'
import { createBrowserRouter, Navigate } from 'react-router'
import { EditorComp } from 'src/view/editor'
import { HomeComp } from 'src/view/pages/home'

const UiKitPage = import.meta.env.DEV
  ? lazy(() => import('src/view/pages/ui-kit'))
  : null

const router = createBrowserRouter([
  ...(UiKitPage
    ? [
        {
          path: '/ui-kit',
          element: (
            <Suspense fallback={null}>
              <UiKitPage />
            </Suspense>
          ),
        },
      ]
    : []),
  { path: '/', element: <HomeComp /> },
  { path: '/fileId/:fileId', element: <EditorComp /> },
  { path: '*', element: <Navigate to='/' /> },
])

export default router
