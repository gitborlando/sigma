import {
  createContext,
  type PropsWithChildren,
  useContext,
  useEffect,
  useState,
} from 'react'

export const createViewState = <T extends object>(
  name: string,
  create: () => T & { mount?: () => () => void },
) => {
  const Context = createContext<T | null>(null)

  const Provider = ({ children }: PropsWithChildren) => {
    const [state] = useState(create)
    useEffect(() => state.mount?.(), [state])
    return <Context.Provider value={state}>{children}</Context.Provider>
  }

  const useViewState = () => {
    const state = useContext(Context)
    if (!state) throw new Error(`Missing ${name}Provider`)
    return state
  }

  return [Provider, useViewState] as const
}
