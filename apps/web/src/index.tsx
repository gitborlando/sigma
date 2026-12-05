import { limitConsoleMaxError } from '@gitborlando/utils/browser'
import { setupAPIImplements } from '@sigma/api'
import { supabaseServices } from '@sigma/supabase'
import { configure } from 'mobx'
import { createRoot } from 'react-dom/client'
import 'reflect-metadata'
import { Global } from 'src/global'
import { App } from 'src/view/app'
import { GlobalContext } from 'src/view/hooks/use-services'

limitConsoleMaxError({ enable: isDEV })
configure({ enforceActions: 'never' })

const global = Global.getInstance()
setupAPIImplements(global.container, supabaseServices)

createRoot(document.getElementById('root')!).render(
  <GlobalContext.Provider value={global}>
    <App />
  </GlobalContext.Provider>,
)
