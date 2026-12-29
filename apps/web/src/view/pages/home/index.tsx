import { G } from 'src/view/component/primitive/grid'
import { HomeFilesComp } from 'src/view/pages/home/files'
import { HomeHeaderComp } from 'src/view/pages/home/header'

export const HomeComp = () => (
  <G vertical='auto 1fr'>
    <HomeHeaderComp />
    <HomeFilesComp />
  </G>
)
