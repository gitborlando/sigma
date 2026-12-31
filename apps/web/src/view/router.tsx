import { Suspense, lazy } from 'react'
import { createBrowserRouter, Navigate } from 'react-router'
import { EditorComp } from 'src/view/editor'
import { ErrorPage } from 'src/view/editor/common/error-boundary'
import { HomeComp } from 'src/view/pages/home'

const UiKitPage = import.meta.env.DEV
  ? lazy(() => import('src/view/pages/ui-kit'))
  : null

const DemoPage = import.meta.env.DEV
  ? lazy(() => import('src/view/pages/demo'))
  : null
const DemoRunner = import.meta.env.DEV
  ? lazy(() => import('src/view/pages/demo/runner'))
  : null

const routes = [
  ...(DemoPage && DemoRunner
    ? [
        {
          path: '/demo',
          element: (
            <Suspense fallback={null}>
              <DemoPage />
            </Suspense>
          ),
        },
        {
          path: '/demo/:demoId',
          element: (
            <Suspense fallback={null}>
              <DemoRunner />
            </Suspense>
          ),
        },
      ]
    : []),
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
  { path: '/draft/:draftId', element: <EditorComp /> },
  { path: '/fileId/:fileId', element: <EditorComp /> },
  { path: '/template/:templateId', element: <EditorComp /> },
  { path: '*', element: <Navigate to='/' /> },
]

const router = createBrowserRouter([
  { errorElement: <ErrorPage />, children: routes },
])

export default router
