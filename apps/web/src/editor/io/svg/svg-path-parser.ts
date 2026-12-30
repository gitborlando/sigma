import { type IXY } from '@gitborlando/geo'
import type { DocCreator } from 'src/editor/doc/creator'
import { SvgArc } from 'src/editor/io/svg/svg-arc'

type PointFactory = DocCreator['point']
const commandPattern = /^[MLHVCSQTAZ]/i
const numberPattern = /^[+-]?(?:\d*\.\d+|\d+\.?)(?:e[+-]?\d+)?/i

class SvgNumberReader {
  private offset = 0

  constructor(private readonly source: string) {}

  get next() {
    while (/[\t\n\r ,]/.test(this.source[this.offset] ?? '')) this.offset++
    return this.source[this.offset] ?? ''
  }

  command() {
    const next = this.next
    if (!commandPattern.test(next)) return ''
    this.offset++
    return next
  }

  number(flag = false) {
    const next = this.next
    const token = flag
      ? /^[01]/.exec(next)?.[0]
      : numberPattern.exec(this.source.slice(this.offset))?.[0]
    if (!token || !Number.isFinite(Number(token)))
      throw new Error('Invalid SVG number')
    this.offset += token.length
    return Number(token)
  }
}

const origin = { x: 0, y: 0 }

class SvgPathBuilder {
  private readonly points: S.Point[] = []
  private current = origin
  private start = origin
  private cubic?: IXY
  private quadratic?: IXY

  constructor(
    private readonly point: PointFactory,
    private readonly reader: SvgNumberReader,
  ) {}

  parse(): S.Point[] {
    let implicit = ''
    while (this.reader.next) {
      const command = this.reader.command() || implicit
      if (!command) throw new Error('Invalid SVG path command')
      this.step(command)
      implicit =
        ({ M: 'L', m: 'l', Z: '', z: '' } as Record<string, string>)[command] ??
        command
    }
    return this.points
  }

  private step(command: string) {
    const upper = command.toUpperCase()
    const base = upper === command ? origin : this.current
    const xy = () => ({
      x: this.reader.number() + base.x,
      y: this.reader.number() + base.y,
    })
    if (!this.points.length && upper !== 'M')
      throw new Error('SVG path must start with M')

    const cubic = this.cubic
    const quadratic = this.quadratic
    this.cubic = this.quadratic = undefined
    this.draw(upper, base, xy, cubic, quadratic)
  }

  private reflect(center: IXY, control = center) {
    return { x: 2 * center.x - control.x, y: 2 * center.y - control.y }
  }

  private elevate(center: IXY, control: IXY) {
    return {
      x: center.x + (2 / 3) * (control.x - center.x),
      y: center.y + (2 / 3) * (control.y - center.y),
    }
  }

  private draw(
    upper: string,
    base: IXY,
    xy: () => IXY,
    cubic?: IXY,
    quadratic?: IXY,
  ) {
    switch (upper) {
      case 'M':
        this.start = xy()
        this.add(this.start, true)
        break
      case 'L':
        this.add(xy())
        break
      case 'H':
        this.add({ ...this.current, x: this.reader.number() + base.x })
        break
      case 'V':
        this.add({ ...this.current, y: this.reader.number() + base.y })
        break
      case 'C':
        this.addCubic(xy(), xy(), xy(), true)
        break
      case 'S':
        this.addCubic(this.reflect(this.current, cubic), xy(), xy(), true)
        break
      case 'Q':
        this.addQuadratic(xy(), xy())
        break
      case 'T':
        this.addQuadratic(this.reflect(this.current, quadratic), xy())
        break
      case 'A':
        this.addArc(xy)
        break
      case 'Z':
        this.close()
        break
    }
  }

  private add(position: IXY, isStart = false) {
    if (!isStart && this.points.at(-1)?.isEnd) this.add(this.current, true)
    if (isStart) this.start = position
    this.points.push(this.point({ ...position, isStart, symmetric: 'none' }))
    this.current = position
  }

  private addCubic(outgoing: IXY, incoming: IXY, end: IXY, smooth = false) {
    if (this.points.at(-1)?.isEnd) this.add(this.current, true)
    this.points.at(-1)!.out = outgoing
    this.add(end)
    this.points.at(-1)!.in = incoming
    if (smooth) this.cubic = incoming
  }

  private addQuadratic(control: IXY, end: IXY) {
    this.addCubic(
      this.elevate(this.current, control),
      this.elevate(end, control),
      end,
    )
    this.quadratic = control
  }

  private addArc(xy: () => IXY) {
    const rx = this.reader.number()
    const ry = this.reader.number()
    const rotation = this.reader.number()
    const large = this.reader.number(true)
    const sweep = this.reader.number(true)
    const end = xy()
    if (this.current.x === end.x && this.current.y === end.y) return
    if (!rx || !ry) return this.add(end)

    for (const [outgoing, incoming, endpoint] of SvgArc.toCubics(
      this.current,
      end,
      rx,
      ry,
      rotation,
      !!large,
      !!sweep,
    ))
      this.addCubic(outgoing, incoming, endpoint)
  }

  private close() {
    if (this.points.at(-1)?.isEnd) return
    if (this.current.x !== this.start.x || this.current.y !== this.start.y)
      this.add(this.start)
    this.points.at(-1)!.isEnd = true
  }
}

export class SvgPathParser {
  static parseNumbers(source: string): number[] {
    const reader = new SvgNumberReader(source)
    const numbers: number[] = []
    while (reader.next) numbers.push(reader.number())
    return numbers
  }

  static parse(source: string, pointFactory: PointFactory): S.Point[] {
    return new SvgPathBuilder(pointFactory, new SvgNumberReader(source)).parse()
  }
}
