import { css } from '@emotion/css'
import { Collaborators } from 'src/view/editor/header/collaborators'
import { EditorHeaderHistoryComp } from 'src/view/editor/header/history'
import { EditorHeaderSettingComp } from 'src/view/editor/header/setting'
import { SharePopover } from 'src/view/editor/header/share'
import { classes } from 'src/view/styles/classes'

export const CollabHeader = () => (
  <div className={cls()}>
    <div>
      <Collaborators />
    </div>
    <EditorHeaderHistoryComp />
    <EditorHeaderSettingComp />
    <SharePopover />
  </div>
)

const cls = classes(css`
  @layer local-components {
    display: flex;
    align-items: center;
    gap: var(--space-xs);
    width: 100%;
    & > div:first-child {
      margin-right: auto;
      display: flex;
    }
  }
`)
