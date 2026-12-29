import autoBind from 'auto-bind'
import { Service, inject } from '@gitborlando/di-service'
import { clone } from '@gitborlando/utils'
import equal from 'fast-deep-equal'
import { autorun, makeObservable, observable } from 'mobx'
import { Select } from 'src/editor/select'
import { YDoc } from 'src/editor/y-adapter/y-doc'
import { GRAPHS } from 'src/shared/constant'

type DesignEffectKey = 'fills' | 'stroke'
type DesignEffectValue<Key extends DesignEffectKey> = S.Node[Key]

export abstract class DesignEffect<Key extends DesignEffectKey> extends Service {
  @observable.ref protected value: DesignEffectValue<Key> | undefined

  constructor(
    private readonly property: Key,
    private readonly getInitialValue: () => DesignEffectValue<Key>,
    protected readonly yDoc = inject(YDoc),
    protected readonly select = inject(Select),
  ) {
    super()
    autoBind(makeObservable(this))
    this.effect(autorun(this.onSetupValue))
  }

  protected onSetupValue() {
    const ids = this.select.selectIds
    this.value = undefined
    if (!ids.length) return

    const values = ids.map((id) => this.yDoc.observedGraphField(id, this.property))
    const firstValue = values[0]
    if (values.every((value) => equal(value, firstValue))) {
      this.value = clone(firstValue)
    }
  }

  protected updateValue(
    setter: (value: DesignEffectValue<Key>) => DesignEffectValue<Key> | void,
  ) {
    const lastValue = this.value ?? this.getInitialValue()
    const draft = clone(lastValue)
    const nextValue = setter(draft) ?? draft
    if (this.value !== undefined && equal(lastValue, nextValue)) return

    this.yDoc.transact(() => {
      this.select.getSelectedNodes().forEach((node) => {
        const path =
          this.property === 'fills'
            ? ([GRAPHS, node.id, 'fills'] as const)
            : ([GRAPHS, node.id, 'stroke'] as const)
        this.yDoc.set(path, nextValue)
      })
    })
  }
}
