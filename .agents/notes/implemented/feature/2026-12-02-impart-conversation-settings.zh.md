# Agent Note: 按会话设置游戏规则，移除新群默认关闭与仪表盘统计

Status: implemented

## Problem

用户要求与 chatluna-plugin-meme-generator 一致，提供默认关闭的「按会话设置」开关，使游戏规则可在对话设置中按群覆盖；同时删除「新群默认开放」选项和整个仪表盘统计小组件。

## Decision

- 除 `enableConversationSettings` 外的全部字段（冷却、排行榜、数值规则、成功率区间）归为会话级 `RouteSettings`；插件不再有进程级字段。
- 开关关闭时插件设置显示这些字段并对所有群生效，不注册路由命名空间；开启时注册 `impart` 命名空间到「对话设置 → 插件」，插件设置中的取值作为默认值。`ImpartSettings.of(session)` 每条指令读取一次，`Game` 不再持有配置。
- 冷却时长按当前群取值，上次操作时间仍按玩家跨群共享。
- 新群固定为开放，群开关只走开始/结束银趴指令。
- 删除 `impart.stats` state、仪表盘小组件、语言资源与对应测试；客户端只保留成功率表格。已保存配置中的 `defaultEnabled`、`dashboard` 键保留但不再读取，不影响启动。

## Alternatives considered

- 只把排行榜组做成会话级：用户明确要求其他选项都可按会话设置。
- 仅删除仪表盘开关、保留小组件常驻：用户选择整个删除。

## Consequences

不同群可设置不同的数值规则与成功率，跨群共享的长度和深度会受所在群规则影响；冷却时长不同的群之间，玩家在冷却较短的群可以更早操作。WebUI 仪表盘不再显示银趴统计。
