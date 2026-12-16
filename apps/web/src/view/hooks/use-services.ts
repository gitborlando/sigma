import { getServicesProxy } from '@gitborlando/di-service'
import { createContext, useContext } from 'react'
import { Editor } from 'src/editor'
import { Global } from 'src/global'

export const GlobalContext = createContext<Global>(null!)
export const EditorContext = createContext<Editor>(null!)

export const useGlobal = () => useContext(GlobalContext)
export const useEditor = () => useContext(EditorContext)

export const useGlobalServices = () => getServicesProxy(useGlobal())
export const useEditorServices = () => getServicesProxy(useEditor())
