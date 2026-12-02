import { Schema } from '@chatluna/schema'

export interface RateBand {
  min: number
  max: number
  rate: number
}

/** 只影响单个群的字段：开启「按会话设置」后由对话设置按会话覆盖。 */
export interface RouteSettings {
  cooldownSeconds: number
  imageMode: boolean
  rankingLimit: number
  allChannels: boolean
  initialLengthMin: number
  initialLengthMax: number
  initialDepthMin: number
  initialDepthMax: number
  growth: number
  growthVariance: number
  setback: number
  setbackVariance: number
  rates: RateBand[]
}

export interface Config extends RouteSettings {
  enableConversationSettings: boolean
}

const defaultRouteSettings: RouteSettings = {
  cooldownSeconds: 5,
  imageMode: true,
  rankingLimit: 15,
  allChannels: false,
  initialLengthMin: 0,
  initialLengthMax: 18,
  initialDepthMin: -18,
  initialDepthMax: 0,
  growth: 10,
  growthVariance: 45,
  setback: 12,
  setbackVariance: 45,
  rates: [
    { min: -1e12, max: 0, rate: 100 },
    { min: 0, max: 100, rate: 80 },
    { min: 100, max: 300, rate: 70 },
    { min: 300, max: 500, rate: 60 },
    { min: 500, max: 1000, rate: 50 },
    { min: 1000, max: 2000, rate: 40 },
    { min: 2000, max: 10000, rate: 30 },
    { min: 10000, max: 50000, rate: 20 },
    { min: 50000, max: 100000, rate: 10 },
    { min: 100000, max: 1e12, rate: 0 }
  ]
}

function routeGroups(d: RouteSettings) {
  return [
    Schema.object({
      cooldownSeconds: Schema.number().min(0).max(86400).step(1).default(d.cooldownSeconds).label('操作冷却（秒）').description('打胶与挖矿共用冷却，玩家的上次操作时间跨群共享；帮助他人时双方均需冷却完成。')
    }).description('游戏设置'),
    Schema.object({
      imageMode: Schema.boolean().default(d.imageMode).label('图片排行榜').description('通过 Takumi 渲染服务（chatluna-plugin-takumi）生成 PNG；渲染失败时回退文字。'),
      rankingLimit: Schema.number().min(1).max(50).step(1).default(d.rankingLimit).label('排行榜人数'),
      allChannels: Schema.boolean().default(d.allChannels).label('跨群排行榜').description('开启后展示当前平台全部玩家；关闭时仅展示在本群参与过的玩家，不代表实时群成员名单。')
    }).description('排行榜'),
    Schema.object({
      initialLengthMin: Schema.number().min(-100000).max(100000).default(d.initialLengthMin).label('初始长度下限（厘米）').description('首次打胶时长度在下限与上限之间随机取值。'),
      initialLengthMax: Schema.number().min(-100000).max(100000).default(d.initialLengthMax).label('初始长度上限（厘米）'),
      initialDepthMin: Schema.number().min(-100000).max(100000).default(d.initialDepthMin).label('初始深度下限（厘米）').description('首次挖矿时深度在下限与上限之间随机取值。长度与深度相互独立。'),
      initialDepthMax: Schema.number().min(-100000).max(100000).default(d.initialDepthMax).label('初始深度上限（厘米）'),
      growth: Schema.number().min(0.01).max(100000).default(d.growth).label('成功变化基数（厘米）').description('乘以 1 + 生长系数。打胶成功时长度增加，挖矿成功时深度数值减小；两者都可以为负。'),
      growthVariance: Schema.number().min(0).max(100).default(d.growthVariance).label('成功变化浮动（±%）'),
      setback: Schema.number().min(0.01).max(100000).default(d.setback).label('失败反向变化（厘米）').description('不乘生长系数。打胶失败时长度减少，挖矿失败时深度数值增大。'),
      setbackVariance: Schema.number().min(0).max(100).default(d.setbackVariance).label('失败变化浮动（±%）')
    }).description('数值规则').collapse(),
    Schema.object({
      rates: Schema.array(Schema.object({
        min: Schema.number().min(-1e12).max(1e12).default(0).required().label('下限（含，厘米）'),
        max: Schema.number().min(-1e12).max(1e12).default(100).required().label('上限（不含，厘米）'),
        rate: Schema.number().min(0).max(100).default(50).required().label('成功率（%）')
      })).role('impart:rates').default(d.rates).label('成功率区间').description('依次匹配第一个左闭右开区间，未匹配时为 50%。打胶使用当前长度，挖矿使用当前深度的相反数。')
    }).description('成功率').collapse()
  ] as const
}

/** 区间上下限的跨字段校验；只检查所在组含有的字段。 */
function checkRanges(value: Partial<RouteSettings>) {
  if (value.rates?.some((band) => band.min >= band.max)) throw new Error('成功率区间下限必须小于上限。')
  if (value.initialLengthMin !== undefined && value.initialLengthMin > value.initialLengthMax!) throw new Error('初始长度下限不能大于上限。')
  if (value.initialDepthMin !== undefined && value.initialDepthMin > value.initialDepthMax!) throw new Error('初始深度下限不能大于上限。')
}

/** 对话设置「插件」标签页的会话级 Schema，插件配置中的取值作为未设置时的默认值。 */
export function routeSchema(defaults: RouteSettings): Schema<RouteSettings> {
  const [game, ranking, rules, rates] = routeGroups(defaults)
  return Schema.intersect([game, ranking, rules.checked(checkRanges), rates.checked(checkRanges)])
}

/**
 * 会话级字段在插件配置中的位置：关闭「按会话设置」时作为全局取值显示在插件设置；
 * 开启后隐藏，只作为对话设置未设置时的默认值。两个分支共用同一批字段，切换开关不丢失取值。
 */
const pluginRouteGroups = routeGroups(defaultRouteSettings).map((group): Schema => {
  const fields = Object.entries(group.dict ?? {})
  // The switch tag joins the group's own object, so the group keeps a single heading and its collapse state.
  const shown = Schema.object({ enableConversationSettings: Schema.const(false), ...Object.fromEntries(fields) })
    .description(group.meta.description as string)
  const union: Schema = Schema.union([
    group.meta.collapse ? shown.collapse() : shown,
    // Only the fields hide: the form drops hidden union branches before matching, which would show every branch.
    Schema.object({
      enableConversationSettings: Schema.const(true).required(),
      ...Object.fromEntries(fields.map(([key, field]) => [key, field.hidden()]))
    })
  ])
  // The form also drops transform branches, so the range check wraps the whole union.
  return union.checked(checkRanges)
})

// The plugin settings page only treats object, intersect and union roots as forms.
export const Config: Schema<Config> = Schema.intersect([
  Schema.object({
    enableConversationSettings: Schema.boolean().default(false).label('按会话设置').description('开启后，本页其余设置移至「对话设置 → 插件 → 银趴」，按群覆盖，此处的取值作为未设置时的默认值；关闭时所有群使用此处的设置。')
  }).description('基础设置'),
  ...pluginRouteGroups
])
