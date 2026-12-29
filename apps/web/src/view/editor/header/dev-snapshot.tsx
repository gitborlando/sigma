import { css, cx } from '@emotion/css'
import { observer } from 'mobx-react-lite'
import { type FC, useCallback, useEffect, useRef, useState } from 'react'
import { classes } from 'src/view/styles/classes'
import { Circle, Play, Square } from 'lucide-react'
import { reaction, runInAction } from 'mobx'
import { useParams, useSearchParams } from 'react-router'
import { type IMatrix, Matrix } from 'src/editor/geometry'
import type { SelectState } from 'src/editor/select'
import { Btn } from 'src/view/component/primitive/btn'
import { Lucide } from 'src/view/component/primitive/lucide'
import { useEditorServices } from 'src/view/hooks/use-services'

type DevSnapshot = {
  doc: S.Doc
  select?: SelectState
  sceneMatrix: IMatrix
  savedAt: number
}

const STORAGE_KEY_PREFIX = 'sigma:dev-snapshot'

export const EditorHeaderDevSnapshotComp: FC<{}> = observer(({}) => {
  const { yDoc, undo, select, stageViewport } = useEditorServices()
  const { fileId } = useParams<{ fileId: string }>()
  const [searchParams] = useSearchParams()
  const applyRecord = searchParams.get('applyRecord') === 'true'
  const storageKey = getStorageKey(fileId)
  const appliedRecordKeyRef = useRef<string>()
  const [recording, setRecording] = useState(false)
  const [appliedRecord, setAppliedRecord] = useState(false)
  const [hasSnapshot, setHasSnapshot] = useState(() => hasStoredSnapshot(storageKey))

  useEffect(() => {
    setRecording(false)
    setAppliedRecord(false)
    setHasSnapshot(hasStoredSnapshot(storageKey))
  }, [storageKey])

  const saveSnapshot = useCallback(() => {
    if (!storageKey) return

    const snapshot: DevSnapshot = {
      doc: yDoc.doc,
      select: select.getSnapshot(),
      sceneMatrix: Matrix.plain(stageViewport.sceneMatrix),
      savedAt: Date.now(),
    }
    try {
      localStorage.setItem(storageKey, JSON.stringify(snapshot))
      setHasSnapshot(true)
    } catch (error) {
      console.warn('Save dev snapshot failed', error)
    }
  }, [select, stageViewport, storageKey, yDoc])

  const restoreSnapshot = useCallback(() => {
    const snapshot = readSnapshot(storageKey)
    if (!snapshot) return false

    const selection = snapshot.select ?? select.getSnapshot()
    const restored = runInAction(() => {
      let replaced = false
      undo.untrack(() => {
        replaced = yDoc.plain.setState(snapshot.doc)
      })
      if (!replaced) return false

      select.restoreSnapshot(selection)
      undo.setup()
      return true
    })
    if (restored && snapshot.sceneMatrix) {
      stageViewport.sceneMatrix = Matrix.of(snapshot.sceneMatrix)
    }
    return restored
  }, [select, stageViewport, storageKey, undo, yDoc])

  useEffect(() => {
    if (!applyRecord || !storageKey) return
    if (appliedRecordKeyRef.current === storageKey) return

    appliedRecordKeyRef.current = storageKey
    if (restoreSnapshot()) setAppliedRecord(true)
  }, [applyRecord, restoreSnapshot, storageKey])

  const deleteSnapshot = useCallback(() => {
    if (!storageKey) return

    localStorage.removeItem(storageKey)
    setHasSnapshot(false)
    setRecording(false)
    setAppliedRecord(false)
  }, [storageKey])

  const startRecording = useCallback(() => {
    saveSnapshot()
    setAppliedRecord(false)
    setRecording(true)
  }, [saveSnapshot])

  const stopRecording = useCallback(() => {
    saveSnapshot()
    setRecording(false)
  }, [saveSnapshot])

  useEffect(() => {
    if (!recording) return

    let timer: number | undefined
    const scheduleSave = () => {
      window.clearTimeout(timer)
      timer = window.setTimeout(saveSnapshot, 300)
    }
    const unregister = yDoc.register(scheduleSave)
    const disposeSelectionReaction = reaction(
      () => [select.selection, select.selectPageId],
      scheduleSave,
    )
    const disposeSceneMatrixReaction = reaction(
      () => stageViewport.sceneMatrix,
      scheduleSave,
    )

    return () => {
      window.clearTimeout(timer)
      saveSnapshot()
      unregister()
      disposeSelectionReaction()
      disposeSceneMatrixReaction()
    }
  }, [recording, saveSnapshot, select, stageViewport, yDoc])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!e.altKey || !e.shiftKey) return

      const key = e.key.toLowerCase()
      if (key === 'r') {
        e.preventDefault()
        recording ? stopRecording() : startRecording()
      }
      if (key === 'p') {
        e.preventDefault()
        if (!appliedRecord && restoreSnapshot()) setAppliedRecord(true)
      }
      if (key === 'd') {
        e.preventDefault()
        deleteSnapshot()
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [
    appliedRecord,
    deleteSnapshot,
    recording,
    restoreSnapshot,
    startRecording,
    stopRecording,
  ])

  if (!import.meta.env.DEV) return null

  const icon = appliedRecord ? Square : recording || !hasSnapshot ? Circle : Play
  const active = recording
  const title = getButtonTitle(recording, hasSnapshot, appliedRecord)

  return (
    <Btn
      size='md'
      active={active}
      className={cx(recording && cls('recording'), appliedRecord && cls('applied'))}
      title={title}
      icon={<Lucide icon={icon} size={18} />}
      onContextMenu={(e) => {
        e.preventDefault()
        deleteSnapshot()
      }}
      onClick={(e) => {
        if (appliedRecord) return
        if (recording) return stopRecording()
        if (e.altKey) return startRecording()
        if (hasSnapshot && restoreSnapshot()) return setAppliedRecord(true)
        startRecording()
      }}
    />
  )
})

function getStorageKey(fileId?: string) {
  if (!fileId) return ''
  return `${STORAGE_KEY_PREFIX}:${fileId}`
}

function hasStoredSnapshot(storageKey: string) {
  return Boolean(storageKey && localStorage.getItem(storageKey))
}

function readSnapshot(storageKey: string) {
  if (!storageKey) return

  const text = localStorage.getItem(storageKey)
  if (!text) return

  try {
    return JSON.parse(text) as DevSnapshot
  } catch {
    localStorage.removeItem(storageKey)
  }
}

function getButtonTitle(
  recording: boolean,
  hasSnapshot: boolean,
  appliedRecord: boolean,
) {
  if (appliedRecord) return '已应用调试快照，右键删除'
  if (recording) return '停止录制调试快照 Alt+Shift+R'
  if (hasSnapshot) return '恢复调试快照 Alt+Shift+P，Alt+点击重新录制，右键删除'
  return '开始录制调试快照 Alt+Shift+R'
}

const cls = classes(css`
  @layer local-components {
    &-applied {
      opacity: 0.4;
      cursor: not-allowed;
    }
    &-recording {
      color: white !important;
      background-color: #e5484d !important;
    }
  }
`)
