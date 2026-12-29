import { type IXY, XY } from '@gitborlando/geo'
import autoBind from 'auto-bind'
import { t } from 'src/shared/i18n'
import { Service, inject } from '@gitborlando/di-service'
import { Disposer } from '@gitborlando/toolkit/disposer'
import { listen } from '@gitborlando/utils/browser'
import { AuthAPI, type AuthSchema } from '@sigma/api'
import { throttle } from 'es-toolkit'
import {
  comparer,
  computed,
  makeObservable,
  observable,
  reaction,
  runInAction,
  toJS,
} from 'mobx'
import { Matrix } from 'src/editor/geometry'
import { Select } from 'src/editor/select'
import { StageViewport } from 'src/editor/stage/viewport'
import { YDoc } from 'src/editor/y-adapter/y-doc'
import { COLOR } from 'src/shared/color'
import { Awareness } from 'y-protocols/awareness.js'

type Client = {
  userId: string
  userName: string
  userAvatar?: string
  selection: Record<string, boolean>
  selectPageId: string
  cursor: IXY
  color: string
  sceneMatrix: Matrix
}

type Clients = { [clientId: string]: Client }

export class YAware extends Service {
  clientId?: number
  awareness?: Awareness

  client: Client = this.createClient()
  others: Clients = {}
  observingClientId?: number
  private readonly awarenessScope = new Disposer()

  get observingClient() {
    const others = this.others
    if (this.observingClientId === undefined) return
    return others[this.observingClientId]
  }

  getClientColor(clientId: string | number) {
    return this.others[clientId]?.color || `hsl(${Number(clientId) % 360} 70% 50%)`
  }

  getClientName(clientId: string | number) {
    return this.others[clientId]?.userName?.trim() || t('guest')
  }

  followClient(clientId: number | string) {
    const id = Number(clientId)
    if (this.observingClientId === id) {
      runInAction(() => (this.observingClientId = undefined))
      this.stageViewport.cancelAnimation()
      return
    }
    if (!this.others[id]) return

    runInAction(() => (this.observingClientId = id))
  }

  constructor(
    private readonly select = inject(Select),
    private readonly authAPI = inject(AuthAPI),
    private readonly stageViewport = inject(StageViewport),
    private readonly yDoc = inject(YDoc),
  ) {
    super()
    makeObservable(this, {
      client: observable,
      others: observable,
      observingClientId: observable,
      observingClient: computed,
    })
    autoBind(this)
    this.effect(
      reaction(this.getObservedView, this.applyObservedView, {
        equals: comparer.structural,
      }),
    )
  }

  private getObservedView() {
    const client = this.observingClient
    if (client?.sceneMatrix) {
      return {
        pageId: client.selectPageId,
        matrix: Matrix.plain(client.sceneMatrix),
      }
    }
  }

  private applyObservedView(view: ReturnType<YAware['getObservedView']>) {
    if (!view?.pageId || this.yDoc.doc.graphs[view.pageId]?.type !== 'page') return
    const { a, b, c, d, tx, ty } = view.matrix
    if (a <= 0 || ![a, b, c, d, tx, ty].every(Number.isFinite)) return

    if (view.pageId !== this.select.selectPageId) this.select.selectPage(view.pageId)
    this.stageViewport.animateTo(Matrix.of(view.matrix))
  }

  init(option: { clientId: number; awareness?: Awareness }) {
    this.destroyAware()
    this.clientId = option.clientId
    this.awareness = option.awareness
    if (!option.awareness) return

    runInAction(() => {
      this.client = this.createClient()
      this.client.sceneMatrix = this.stageViewport.sceneMatrix
      this.syncSelectState()
    })
    this.loadUser(option.awareness)

    this.awarenessScope.register(
      reaction(
        () => ({
          selection: this.select.selection,
          selectPageId: this.select.selectPageId,
        }),
        () => runInAction(this.syncSelectState),
      ),
      reaction(
        () => this.stageViewport.sceneMatrix,
        (sceneMatrix) => {
          if (this.observingClientId === undefined)
            runInAction(() => (this.client.sceneMatrix = sceneMatrix))
        },
      ),
      this.onMouseMove(),
      this.syncSelf(),
      this.syncOthers(),
    )
  }

  private loadUser(awareness: Awareness) {
    const setUser = (user: AuthSchema['user'] | null) => {
      if (!user || this.awareness !== awareness) return
      runInAction(() => {
        this.client.userId = user.id
        this.client.userName = user.name
        this.client.userAvatar = user.avatar
      })
    }

    try {
      setUser(this.authAPI.getExistedUser())
    } catch {
      void this.authAPI
        .getUser()
        .then(setUser)
        .catch(() => {})
    }
  }

  destroyAware(fromDestroy = false) {
    if (!fromDestroy) this.awareness?.setLocalState(null)
    this.clientId = undefined
    this.awareness = undefined
    runInAction(() => {
      this.others = {}
      this.observingClientId = undefined
    })
    this.awarenessScope.dispose()
  }

  dispose() {
    this.destroyAware()
    super.dispose()
  }

  private createClient(): Client {
    return {
      selection: {},
      selectPageId: '',
      cursor: XY.$(0, 0),
      color: COLOR.random(),
      sceneMatrix: Matrix.identity(),
      userId: '',
      userName: '',
      userAvatar: '',
    }
  }

  private syncSelectState = () => {
    this.client.selection = this.select.selection
    this.client.selectPageId = this.select.selectPageId
  }

  private syncSelf = () => {
    const awareness = this.awareness
    if (!awareness) return () => {}

    awareness.setLocalState(toJS(this.client))

    const clientKeys = Object.keys(this.client) as (keyof Client)[]
    const commonKeys = clientKeys.filter(
      (key) => key !== 'selection' && key !== 'selectPageId',
    )
    const disposer = new Disposer()

    commonKeys.map((key) => {
      disposer.register(
        reaction(
          () => this.client[key],
          (value) => awareness.setLocalStateField(key, toJS(value)),
        ),
      )
    })
    disposer.register(
      this.select.afterSelect.hook(() => {
        awareness.setLocalStateField('selection', toJS(this.select.selection))
        awareness.setLocalStateField('selectPageId', toJS(this.select.selectPageId))
      }),
    )

    return disposer.dispose
  }

  private syncOthers = () => {
    const awareness = this.awareness
    if (!awareness) return () => {}

    const onUpdate = () => {
      const others = [...awareness.getStates()].filter(
        ([clientId]) => clientId !== this.clientId,
      )
      runInAction(() => {
        this.others = Object.fromEntries(others) as Clients
        if (this.observingClientId !== undefined && !this.observingClient)
          this.observingClientId = undefined
      })
    }
    const onDestroy = () => this.destroyAware(true)
    onUpdate()
    awareness.on('change', onUpdate)
    awareness.on('destroy', onDestroy)
    return () => {
      awareness.off('change', onUpdate)
      awareness.off('destroy', onDestroy)
    }
  }

  private onMouseMove = () => {
    const updateCursor = throttle((e: MouseEvent) => {
      const cursor = this.stageViewport.toSceneXY(XY.client(e))
      runInAction(() => (this.client.cursor = cursor))
    }, 33)
    return Disposer.combine(listen('mousemove', updateCursor), updateCursor.cancel)
  }
}
