import { G } from 'src/view/component/primitive/grid'
import { HomeFilesComp } from 'src/view/pages/home/files'
import { HomeHeaderComp } from 'src/view/pages/home/header'
import { invalidateQuery, QUERY_KEY } from 'src/view/query'

export const HomeComp = () => (
  <G vertical='auto 1fr'>
    <HomeHeaderComp />
    <HomeFilesComp />
  </G>
)

export function invalidateAuthState() {
  invalidateQuery([QUERY_KEY.getUser])
  invalidateQuery([QUERY_KEY.listFiles])
}
