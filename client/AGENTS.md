# client 说明

适用范围：`client/`。同时遵守根 `AGENTS.md`；数据契约见 `src/AGENTS.md`。

- 使用 `@chatluna/ui-kit` 与宿主 schema-form 扩展，不引入另一套控件库、主题或认证。
- 客户端只注册 `impart:rates` 数组渲染器 `RateTable`（`client/index.ts`），插件设置页与对话设置的「银趴」命名空间共用；不注册通用 `array/table`，避免影响其他插件。不提供仪表盘小组件或独立路由页面。
- `RateTable` 复用 ui-kit 表格与按钮，单元格调用 `render(..., { embedded: true })` 保留宿主数字控件和校验，外层 `extensionProps` 保留恢复默认、撤销与 JSON 编辑；只通过 `onChange` 交回宿主保存，保留顺序、未知字段与空数组。结构改动递增行 key 以丢弃数字输入草稿。下限不小于上限时配置校验失败，表格下方提示对应行。图标沿用宿主 Lucide。
- 表格根容器显式使用 `text-sm leading-5`，不覆盖指针、滚动条或模态行为。
