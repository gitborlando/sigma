import { ControlShowcase } from 'src/view/pages/ui-kit/control-showcase'
import { PatternShowcase } from 'src/view/pages/ui-kit/pattern-showcase'
import { PrimitiveShowcase } from 'src/view/pages/ui-kit/primitive-showcase'
import { showcaseCls } from 'src/view/pages/ui-kit/showcase-styles'

export const UiKitPage = () => (
  <main className={showcaseCls()}>
    <h1>UI Kit · development only</h1>
    <PrimitiveShowcase />
    <ControlShowcase />
    <PatternShowcase />
  </main>
)

export default UiKitPage
