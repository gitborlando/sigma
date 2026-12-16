import { Service, inject } from '@gitborlando/di-service'
import { clone } from '@gitborlando/utils'
import equal from 'fast-deep-equal'
import { makeObservable } from 'mobx'
import { NodeAction } from 'src/editor/action/node'
import { Select } from 'src/editor/select'
import { YDoc } from 'src/editor/y-adapter/y-doc'
import { GRAPHS } from 'src/shared/constant'

type DesignEffectKey = 'fills' | 'stroke'
type DesignEffectValue<Key extends DesignEffectKey> = S.Node[Key]

export abstract class DesignEffect<Key extends DesignEffectKey> extends Service {
  @observable.ref protected value: DesignEffectValue<Key> | undefined
  @observable protected isMixed = false

  constructor(
    private readonly property: Key,
    private readonly getInitialValue: () => DesignEffectValue<Key>,
    protected readonly yDoc = inject(YDoc),
    protected readonly nodeAction = inject(NodeAction),
    protected readonly select = inject(Select),
  ) {
    super()
    autoBind(makeObservable(this))
    this.effect(autorun(this.onSetupValue))
  }

  protected onSetupValue() {
    const nodes = this.select.observedSelectedNodes
    this.value = undefined
    this.isMixed = false
    if (nodes.length === 0) return

    const firstValue = nodes[0][this.property]
    if (this.allNodesSame(nodes, firstValue)) {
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

  private allNodesSame(nodes: S.Node[], firstValue: DesignEffectValue<Key>) {
    return nodes.every((node) => equal(node[this.property], firstValue))
  }
}
