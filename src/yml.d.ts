// src/types.ts 增强 @chatluna/ui-client/client 时会编译其入口，入口导入 locales/*.yml；主构建与客户端、测试共用这份声明
declare module '*.yml' {
  const messages: Record<string, string>
  export default messages
}
