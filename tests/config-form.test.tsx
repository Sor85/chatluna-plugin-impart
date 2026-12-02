// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { SchemaForm } from '@chatluna/ui-schema-form/client'
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest'
import { Config } from '../src/config'

vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
vi.stubGlobal('ResizeObserver', class {
  observe() {}
  unobserve() {}
  disconnect() {}
})
afterAll(() => vi.unstubAllGlobals())

let root: Root | undefined
let container: HTMLDivElement

afterEach(async () => {
  await act(async () => root?.unmount())
  root = undefined
  container?.remove()
})

/** The plugin settings page as the host renders it: the whole `Config` in one SchemaForm. */
async function mount(value: Record<string, unknown>) {
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  await act(async () => root?.render(<SchemaForm schema={Config} value={value} initial={value} onChange={() => {}} />))
  return container.textContent ?? ''
}

const conversation = ['游戏设置', '操作冷却（秒）', '排行榜', '图片排行榜', '数值规则', '成功率']

describe('插件设置表单', () => {
  it('按会话设置关闭时显示会话级分组，每组只有一个标题', async () => {
    const text = await mount({})
    for (const title of ['基础设置', '按会话设置', ...conversation]) expect(text).toContain(title)
    for (const title of ['游戏设置', '数值规则']) expect(text.split(title)).toHaveLength(2)
    for (const removed of ['新群默认开放', '仪表盘统计', 'WebUI']) expect(text).not.toContain(removed)
  })

  it('按会话设置开启时只显示开关', async () => {
    const text = await mount({ enableConversationSettings: true })
    for (const title of ['基础设置', '按会话设置']) expect(text).toContain(title)
    for (const title of conversation) expect(text).not.toContain(title)
  })
})
