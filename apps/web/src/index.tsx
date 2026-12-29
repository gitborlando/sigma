import { limitConsoleMaxError } from '@gitborlando/utils/browser'
import { createAPIProviders } from '@sigma/api'
import { supabaseServices } from '@sigma/supabase'
import { configure } from 'mobx'
import { createRoot } from 'react-dom/client'
import { Global } from 'src/global'
import { App } from 'src/view/app'
import { GlobalContext } from 'src/view/hooks/use-services'

limitConsoleMaxError({ enable: import.meta.env.DEV })
configure({ enforceActions: 'never' })

const global = new Global(createAPIProviders(supabaseServices))

createRoot(document.getElementById('root')!).render(
  <GlobalContext.Provider value={global}>
    <App />
  </GlobalContext.Provider>,
)
