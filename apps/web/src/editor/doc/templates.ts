import type { DocCreator } from 'src/editor/doc/creator'
import {
  TemplateBuilder,
  type TemplateBoardBuilder,
} from 'src/editor/doc/template-layout'

const landingDashboard = ({ rect, text }: TemplateBoardBuilder) => {
  rect('Analytics gradient', [540, 129, 374, 377], ['#4530ba', '#746cf6'], 28, true)
  text('WORKSPACE  /  OVERVIEW', [572, 164, 315, 24], 13, '#eeeaff', 700)
  text('24.8k', [572, 205, 300, 75], 64, '#fff', 800)
  text('Weekly activity   +18.4%', [575, 286, 300, 36], 18, '#eeeaff')
  ;[34, 53, 48, 68, 63, 93, 114, 104].forEach((height, index) => {
    rect(
      'Activity bar',
      [573 + 39 * index, 462 - height, 25, height],
      ['#fff', '#aaa0ff'],
      7,
    )
  })
}

const landingHero = (creator: DocCreator) => {
  const layout = new TemplateBuilder(creator, 'Orbit · SaaS Landing', '#e8ecfa')
  const board = layout.board('Landing page', [0, 0, 960, 570], '#f8f9fe')
  const { rect, text } = board
  const ink = '#141c42'
  rect('Brand mark', [48, 28, 27, 27], ['#7759f3', '#4b8fff'], 8)
  text('orbit.', [85, 28, 118, 29], 23, ink, 800)
  text(
    'Product         Solutions         Pricing',
    [466, 35, 280, 22],
    15,
    '#545e85',
    600,
  )
  text('Sign in  ↗', [822, 35, 100, 24], 15, ink, 700)
  rect('Announcement', [48, 138, 171, 31], '#eae6ff', 15)
  text('✦  NOW IN PUBLIC BETA', [60, 146, 160, 18], 12, '#5540b7', 700)
  text('Work in a\nclearer orbit.', [48, 190, 475, 150], 65, ink, 800)
  text(
    'One calm workspace for your team,\nyour goals, and everything in motion.',
    [50, 355, 460, 64],
    21,
    '#545e85',
  )
  rect('Primary action', [48, 451, 169, 52], '#563ad6', 13)
  text('Start building  ↗', [66, 468, 150, 23], 17, '#fff', 700)
  landingDashboard(board)
  return layout.doc
}

const mobileRows = (
  { rect, text }: TemplateBoardBuilder,
  top: number,
  count: number,
) => {
  const transactions = [
    ['Studio North', '+$840.00'],
    ['Market Lane', '−$42.50'],
    ['Metro Pass', '−$16.00'],
  ]
  transactions.slice(0, count).forEach(([name, amount], index) => {
    const y = top + index * 65
    rect(name, [22, y, 268, 57], '#fff', 14)
    rect('Merchant icon', [32, y + 11, 35, 35], '#e1eee5', 10)
    text(name[0], [43, y + 20, 21, 22], 15, '#255d4b', 800)
    text(name, [76, y + 20, 114, 23], 14, '#152f29', 700)
    text(amount, [193, y + 20, 90, 23], 14, '#326151', 700)
  })
}

const mobileApp = (creator: DocCreator) => {
  const layout = new TemplateBuilder(creator, 'Mint · Mobile Banking', '#dbe8df')
  const home = layout.board('Wallet · Home', [0, 0, 312, 568], '#f5f9f5', 28)
  const activity = layout.board(
    'Wallet · Activity',
    [345, 0, 312, 568],
    '#f5f9f5',
    28,
  )
  const ink = '#152f29'
  home.text('09:41                         ●●●', [24, 20, 268, 18], 13, ink, 700)
  home.text('Good morning, Mia', [24, 57, 264, 41], 24, ink, 800)
  home.rect('Balance card', [22, 112, 268, 161], ['#12463a', '#208162'], 22, true)
  home.text('TOTAL BALANCE', [41, 137, 209, 25], 13, '#d2f5e3', 700)
  home.text('$12,480.50', [41, 172, 228, 51], 34, '#fff', 800)
  home.text('↑  8.2% this month', [41, 229, 225, 25], 15, '#bbf8ca')
  ;['↑  Send', '+  Add', '↔  Swap'].forEach((name, index) => {
    home.rect(name, [22 + 90 * index, 295, 84, 49], '#ddf0e3', 14)
    home.text(name, [31 + 90 * index, 311, 74, 24], 15, ink, 700)
  })
  home.text('Recent activity', [24, 371, 260, 32], 23, ink, 800)
  mobileRows(home, 412, 2)

  activity.text('09:41                         ●●●', [24, 20, 268, 18], 13, ink, 700)
  activity.text('Activity', [24, 57, 264, 45], 35, ink, 800)
  activity.rect('Spending card', [22, 119, 268, 135], '#d8f0e1', 22)
  activity.text('SPENT IN MAY', [41, 141, 215, 24], 13, '#326151', 700)
  activity.text('$2,184.20', [41, 174, 232, 55], 42, ink, 800)
  activity.text('Transactions', [24, 282, 260, 36], 24, ink, 800)
  mobileRows(activity, 330, 3)
  return layout.doc
}

const designSpecimens = ({ rect, text }: TemplateBoardBuilder) => {
  text('01  /  TYPE SCALE', [42, 348, 410, 20], 14, '#a74730', 800)
  text('Display Aa', [42, 384, 390, 66], 48, '#2b241e', 800)
  text('Heading / Semibold', [42, 457, 390, 36], 24, '#2b241e', 600)
  text('Body / A warm, expressive system.', [42, 503, 390, 26], 17, '#67554b')
  text('02  /  BUTTONS', [490, 348, 370, 20], 14, '#a74730', 800)
  const styles = [
    ['Primary', '#2b241e', '#fff'],
    ['Secondary', '#f9be59', '#2b241e'],
    ['Disabled', '#f0e9dc', '#685a52'],
  ]
  styles.forEach(([label, fill, ink], index) => {
    const y = 382 + index * 52
    rect(label, [490, y, 164, 42], fill, 10)
    text(label, [507, y + 11, 145, 27], 16, ink, 700)
  })
}

const designSystem = (creator: DocCreator) => {
  const layout = new TemplateBuilder(creator, 'Forma · Brand System', '#f5e9d6')
  const board = layout.board('Brand foundations', [0, 0, 910, 566], '#fffaf1')
  const { rect, text } = board
  text('FORMA  /  DESIGN SYSTEM', [42, 36, 450, 26], 16, '#a74730', 800)
  text('Brand foundations.', [40, 66, 810, 84], 62, '#2b241e', 800)
  const swatches = [
    ['Ink', '#2b241e'],
    ['Clay', '#b44b31'],
    ['Honey', '#f9be59'],
    ['Oat', '#f0deb9'],
  ]
  swatches.forEach(([name, color], index) => {
    const x = 42 + index * 211
    rect(name, [x, 166, 193, 108], color, 12)
    text(`${name}   ${color.toUpperCase()}`, [x, 285, 193, 25], 16, '#2b241e', 600)
  })
  designSpecimens(board)
  return layout.doc
}

const promoPoster = (creator: DocCreator) => {
  const layout = new TemplateBuilder(creator, 'Afterlight · Event Poster', '#161632')
  const { rect, text, circle } = layout.board(
    'Afterlight Live',
    [0, 0, 686, 576],
    ['#101128', '#252356'],
  )
  circle('Outer orbit', [310, 61, 423, 423], ['#79ffe2', '#4a4fe4'], 0.88, 0.8)
  circle('Inner orbit', [392, 143, 260, 260], ['#34cfd6', '#ec86ff'], 0.82, 0.9)
  circle('Satellite', [568, 117, 44, 44], '#adffe9')
  rect('Event tag', [45, 47, 194, 33], '#afefda', 16)
  text('LIVE  /  VOL. 07', [61, 55, 161, 24], 15, '#162741', 800)
  text('AFTER\nLIGHT.', [40, 166, 554, 244], 105, '#fbfaff', 900)
  text('Design beyond the visible.', [49, 418, 497, 46], 29, '#b8f4e9', 600)
  rect('Footer rule', [48, 488, 589, 2], '#8986ae')
  text('14 NOV  /  19:30', [48, 508, 242, 31], 17, '#fff', 800)
  text('STUDIO 08   ↗', [497, 508, 154, 31], 17, '#fff', 800)
  return layout.doc
}

export const designTemplates = [
  {
    id: 'landing-hero',
    title: 'SaaS 官网首屏',
    description: '品牌导航 · 行动按钮 · 数据面板',
    create: landingHero,
  },
  {
    id: 'mobile-app',
    title: '移动端金融 App',
    description: '双屏原型 · 资产总览 · 交易明细',
    create: mobileApp,
  },
  {
    id: 'design-system',
    title: '品牌设计系统',
    description: '品牌色板 · 字阶 · 按钮状态',
    create: designSystem,
  },
  {
    id: 'promo-poster',
    title: '活动宣传海报',
    description: '深色渐变 · 几何圆环 · 活动排版',
    create: promoPoster,
  },
]

export const findDesignTemplate = (id?: string) =>
  designTemplates.find((template) => template.id === id)
