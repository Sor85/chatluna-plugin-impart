# src 说明

适用范围：`src/`。同时遵守根 `AGENTS.md`；界面见 `client/AGENTS.md`，测试见 `tests/AGENTS.md`。

- 配置只使用 `@chatluna/schema`；命令复用宿主平台桥，消息使用 Satori `h`，禁止另建 Koishi 应用。
- 配置分组顺序为基础设置、游戏设置、排行榜、数值规则、成功率；前三组为高频项保持展开，其余调用 `.collapse()` 默认折叠（宿主 schema-form 按表单记忆展开状态）。新增低频选项放入折叠组，不新建展开组。
- 除 `enableConversationSettings`（「按会话设置」，默认关闭，独占基础设置组）外，全部字段只影响单个群的游戏规则，属于会话级 `RouteSettings`（`src/config.ts`）。新增进程级字段（服务地址、缓存、并发等）放在 `Config` 而非 `RouteSettings`，同一字段只出现在一处。不提供新群默认关闭与仪表盘统计：群开关只走开始/结束银趴指令，新群默认开放。
- 开关关闭时会话级字段显示在插件设置，所有群使用插件配置，不注册路由命名空间、不读取规则；开启时在 `ctx.inject(['routing'])` 中以 `ctx.chatluna.routing.define('impart', { applies: 'live', ui: { tab: 'rules.plugins' } })` 注册到对话设置，插件配置中的同名取值作为 `routeSchema` 默认值。不自动写入规则；关闭后宿主保留规则中的取值，重新开启即恢复。
- 插件 `Config` 的每个会话级组是按开关取分支的 union：`false` 分支显示该组，`true` 分支同一批字段各自 `.hidden()`。分支本身不能 `.hidden()`：宿主表单选分支前丢弃隐藏分支，只剩一个分支时匹配失败会退回显示全部分支。开关标记放在组内同一个 `Schema.object` 里，标题和折叠只声明一次；两分支共用字段名，切换开关不丢失取值。区间上下限校验 `checkRanges` 放在整个 union 上：表单同样丢弃带 `transform`（`.checked()`）的分支。`Config` 根节点保持 `intersect`，根 `transform` 会让宿主退回 YAML 编辑。
- `ImpartSettings.of(session)`（`src/settings.ts`）是会话取值的唯一入口，每条指令读取 `routing.resolve(routing.matchInput(session))`，不在注册时缓存，规则修改即时生效；读 `Resolution.values` 而非 `get`，避免命名空间未注册时抛错。开关关闭或路由服务缺失时只用插件配置；规则取值非法时记录警告并回退插件配置。`Game` 不持有配置，冷却、初值、变化量、成功率与排行范围随每次调用传入。`RuleValueMap` 用模块增强声明，不用类型断言。
- 冷却时长按发起指令的群取值，玩家的上次操作时间仍跨群共享：不同群的冷却时长不同时，以当前群的设置判断是否冷却完成。
- 成功率区间 `rates` 保持 `{ min, max, rate }` 对象数组，数组标记 `impart:rates` 角色，由 `client/rate-table.tsx` 渲染为表格（宿主 schema-form 未实现 `array.role('table')`）；子字段 `label` 即列头，`default` 只作新增行初值，仍保持必填。
- 数据表使用 `impart_` 前缀。长度（打胶）与深度（挖矿）是两个独立的可空整数列，单位百分之一厘米，允许负数，不产生货币；`null` 表示该玩法未初始化，旧玩家升级后深度为空，首次挖矿再初始化。生长系数同样分玩法：`growthFactor` 为长度系数（沿用旧列名，SQLite 驱动改列名会重建表），`depthFactor` 为深度系数，均可空。参与记录 `impart_memberships` 以 `length`、`depth` 布尔列标记玩法。新增字段必须可空或带初值，避免 SQLite 迁移重建表；旧数据由 `Game.migrate` 在启动时幂等转换。
- 群开关、用户初始化、冷却检查与数值变动在真实数据库事务中完成；玩家按平台隔离，同平台长度和冷却跨群共享。首次打胶只初始化长度、首次挖矿只初始化深度，初值在各自配置的上下限之间均匀随机（下限大于上限时配置校验失败），对应系数随该数值一起生成；群榜按玩法统计，只列在本群参与过该玩法的玩家，仅冷却由两种玩法共用。初始化（仅检查被初始化者的冷却）及成功或失败的有效操作均消耗冷却，被拒绝的操作不消耗冷却。
- 群名优先取消息事件，缺失时（如 OneBot）经 `bot.getGuild` 查询并在插件生命周期内缓存一小时；每次指令用取到的群名更新记录，群号回退值不覆盖已有群名。
- 身份只来自当前平台会话，目标用户必须是当前平台有效用户，拒绝全体提及与跨平台标识；不得以传入文本覆盖操作者权限。
- 图片用 Takumi 节点树交给必需服务 `takumi`（`chatluna-plugin-takumi`，声明在 `inject`），字体与并发由服务统一管理；不执行 HTML，不下载用户头像，不提供字体路径配置。渲染失败明确记录并回退文本，不让排行榜指令失效。
- 可选服务不能写进 `inject`：Cordis 4 把 `inject` 的每一项都当作必需（`{ required: false }` 不生效），可选服务只能用 `ctx.inject` 子作用域或 `ctx.get`，宿主 WebUI 的「服务依赖」面板因此看不到它们。takumi 不渲染时字体不加载、占用很小，所以设为必需以便在面板显示。
- WebUI 只注册客户端入口供设置页与对话设置的成功率表格使用（`src/webui.ts`），不注册 state、仪表盘小组件或任何写接口。
- 所有注册绑定当前 fiber；WebUI 可选注入。卸载不删除用户历史，重载不能重置冷却和分群开关。
