# client 说明

适用范围：`client/`。同时遵守根 `AGENTS.md`；数据契约见 `src/AGENTS.md`。

- 使用 `@chatluna/ui-kit` 与宿主 state/action/locale，不引入另一套控件库、主题或认证。
- 只通过宿主 `ctx.slots.widget()` 注册仪表盘小组件 `impart.stats`，不注册独立路由页面，也不使用已废弃的 `dashboard.card` 插槽。看板负责外框、标题、图标与尺寸菜单，组件只按 `size` 画内容：`sm` 仅总数，`md` 每群一行两种玩法的第一名，`lg` 单列完整榜单，`xl` 按容器宽度分 2～3 列；超出格子高度时内容区滚动。客户端始终加载，小组件订阅 `impart.stats`：服务端注册该 state 时挂载、注销后收到 `null` 时卸载（`client/index.ts`），由 `Config.dashboard` 间接控制。
- 设置页只注册 `impart:rates` 数组渲染器 `RateTable`，不注册通用 `array/table`，避免影响其他插件。复用 ui-kit 表格与按钮，单元格调用 `render(..., { embedded: true })` 保留宿主数字控件和校验，外层 `extensionProps` 保留恢复默认、撤销与 JSON 编辑；只通过 `onChange` 交回宿主保存，保留顺序、未知字段与空数组。结构改动递增行 key 以丢弃数字输入草稿。下限不小于上限会使插件启动失败，表格下方提示对应行。图标沿用宿主 Lucide。
- 小组件根容器显式使用 `text-sm leading-6`、表格根容器使用 `text-sm leading-5`，不覆盖指针、滚动条或模态行为。小组件滚动区使用 ui-kit `ScrollArea`（自绘滚动条），不直接开原生 `overflow-y-auto`。
- 两种玩法各有固定图标与图表色（长度 `RulerIcon`/`chart-1`，深度 `PickaxeIcon`/`chart-2`，见 `client/dashboard.tsx` 的 `MODES`），总数、表头、榜单标题共用；前三名奖牌底色只作装饰，名次数字始终显示。
- 每个群分别列出长度与深度榜单及各自参与人数，某一玩法无记录时显示空态。排行数据直接显示有符号厘米值，不以颜色代替符号或榜单标签。
- 中文、英文文案分别存放 `locales/zh.yml`、`locales/en.yml`，使用宿主 locale API 注册。
- 小组件只读展示统计，不提供群开关或配置；群开关只走聊天指令，配置由宿主插件 SchemaForm 管理。
