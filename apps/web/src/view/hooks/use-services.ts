import { getServicesProxy } from '@gitborlando/di-service'
import { createContext, useContext } from 'react'
import type { Editor, EditorServices } from 'src/editor'
import { Global } from 'src/global'

type ViewYDoc = Pick<
  EditorServices['yDoc'],
  | 'doc'
  | 'readOnly'
  | 'readOnlyReason'
  | 'saveBlocked'
  | 'integrityReport'
  | 'observedMeta'
  | 'observedGraph'
  | 'observedGraphField'
  | 'observedGraphs'
  | 'onUpdate'
>
type ViewUndo = Pick<
  EditorServices['undo'],
  'stack' | 'next' | 'canUndo' | 'canRedo' | 'hasActiveGesture'
>
type ViewEditorServices = Omit<EditorServices, 'docMutator' | 'yDoc' | 'undo'> & {
  yDoc: ViewYDoc
  undo: ViewUndo
}

export const GlobalContext = createContext<Global>(null!)
export const EditorContext = createContext<Editor>(null!)

export const useGlobal = () => useContext(GlobalContext)
const useEditor = () => useContext(EditorContext)

export const useGlobalServices = () => getServicesProxy(useGlobal())
export const useEditorServices = (): ViewEditorServices =>
  getServicesProxy(useEditor())
