# src 说明

适用范围：`src/`。同时遵守根 `AGENTS.md`；界面见 `client/AGENTS.md`，测试见 `tests/AGENTS.md`。

- 配置只使用 `@chatluna/schema`；命令复用宿主平台桥，消息使用 Satori `h`，禁止另建 Koishi 应用。
- 配置分组顺序为基础设置、排行榜、数值规则、成功率、WebUI；前两组为高频项保持展开，其余调用 `.collapse()` 默认折叠（宿主 schema-form 按表单记忆展开状态）。新增低频选项放入折叠组，不新建展开组。
- 成功率区间 `rates` 保持 `{ min, max, rate }` 对象数组，数组标记 `impart:rates` 角色，由 `client/rate-table.tsx` 渲染为表格（宿主 schema-form 未实现 `array.role('table')`）；子字段 `label` 即列头，`default` 只作新增行初值，仍保持必填。
- 数据表使用 `impart_` 前缀。长度（打胶）与深度（挖矿）是两个独立的可空整数列，单位百分之一厘米，允许负数，不产生货币；`null` 表示该玩法未初始化，旧玩家升级后深度为空，首次挖矿再初始化。生长系数同样分玩法：`growthFactor` 为长度系数（沿用旧列名，SQLite 驱动改列名会重建表），`depthFactor` 为深度系数，均可空。参与记录 `impart_memberships` 以 `length`、`depth` 布尔列标记玩法。新增字段必须可空或带初值，避免 SQLite 迁移重建表；旧数据由 `Game.migrate` 在启动时幂等转换。
- 群开关、用户初始化、冷却检查与数值变动在真实数据库事务中完成；玩家按平台隔离，同平台长度和冷却跨群共享。首次打胶只初始化长度、首次挖矿只初始化深度，初值在各自配置的上下限之间均匀随机（下限大于上限时拒绝启动），对应系数随该数值一起生成；群榜与仪表盘按玩法统计，只列在本群参与过该玩法的玩家，仅冷却由两种玩法共用。初始化（仅检查被初始化者的冷却）及成功或失败的有效操作均消耗冷却，被拒绝的操作不消耗冷却。
- 群名优先取消息事件，缺失时（如 OneBot）经 `bot.getGuild` 查询并在插件生命周期内缓存一小时；每次指令用取到的群名更新记录，群号回退值不覆盖已有群名。
- 身份只来自当前平台会话，目标用户必须是当前平台有效用户，拒绝全体提及与跨平台标识；不得以传入文本覆盖操作者权限。
- 图片用 Takumi 节点树交给必需服务 `takumi`（`chatluna-plugin-takumi`，声明在 `inject`），字体与并发由服务统一管理；不执行 HTML，不下载用户头像，不提供字体路径配置。渲染失败明确记录并回退文本，不让排行榜指令失效。
- 可选服务不能写进 `inject`：Cordis 4 把 `inject` 的每一项都当作必需（`{ required: false }` 不生效），可选服务只能用 `ctx.inject` 子作用域或 `ctx.get`，宿主 WebUI 的「服务依赖」面板因此看不到它们。takumi 不渲染时字体不加载、占用很小，所以设为必需以便在面板显示。
- WebUI 客户端入口始终注册（设置页表格需要），只读 `impart.stats` state 仅在 `Config.dashboard` 开启时注册（`src/webui.ts`）；不提供群开关、删除、重开、货币或直接改长度接口。
- 所有注册绑定当前 fiber；WebUI 可选注入。卸载不删除用户历史，重载不能重置冷却和分群开关。
- `*.yml` 模块声明放在 `src/yml.d.ts`：`src/types.ts` 增强 `@chatluna/ui-client/client` 会把其入口（导入 `locales/*.yml`）带进主构建；客户端与测试 tsconfig 显式包含同一份声明，不在 `client/` 另放。
