// 工作区会话排序：与 DSH 原生工作区默认排序一致（orderBy 'updated' → orderByRecency）。
// 原生源码：dsh-client-ui-workspace src/client/tree.ts orderByRecency：
//   b.updatedAt - a.updatedAt，tie-break a.id < b.id；空白当前会话固定第一（pinCurrentBlank）。
// 运行：node test/session-order.test.mjs
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'

const here = dirname(fileURLToPath(import.meta.url))
const source = readFileSync(resolve(here, '..', 'client.js'), 'utf8')

const start = source.indexOf('function cascadeModel(')
assert.notEqual(start, -1, '找不到 cascadeModel')
const end = source.indexOf('\n    }\n', start)
assert.notEqual(end, -1, '找不到 cascadeModel 结尾')
const cascadeModel = new Function(source.slice(start, end) + '\n    }\n; return cascadeModel')()

const pass = []
const fails = []
function t(name, fn) {
  try { fn(); pass.push(name) } catch (e) { fails.push(name + ' :: ' + e.message) }
}

const ws = { items: [{ workspaceId: 'w1', title: 'Workspace', sessionIds: ['old', 'running', 'mid', 'fresh'] }], archivedSessionIds: [] }
const sessions = {
  byId: {
    old: { id: 'old', title: 'old', updatedAt: 100, running: false, blank: false },
    running: { id: 'running', title: 'running', updatedAt: 900, running: true, blank: false },
    mid: { id: 'mid', title: 'mid', updatedAt: 500, running: false, blank: false },
    fresh: { id: 'fresh', title: 'fresh', updatedAt: 800, running: false, blank: false },
  },
}

t('工作区会话按 updatedAt 降序（最近更新/正在活动的最前），不再按 sessionIds 原顺序', () => {
  const model = cascadeModel(ws, sessions)
  assert.deepEqual(model.workspaces[0].sessions.map(s => s.id), ['running', 'fresh', 'mid', 'old'])
})

t('正在运行的会话在最新活动时间下排第一，但仍保留 running 标记', () => {
  const model = cascadeModel(ws, sessions)
  assert.equal(model.workspaces[0].sessions[0].id, 'running')
  assert.equal(model.workspaces[0].sessions[0].running, true)
})

t('时间相同按 id 升序决胜（与 DSH orderByRecency 的 a.id < b.id ? -1 : 1 一致）', () => {
  const tie = { items: [{ workspaceId: 'w1', sessionIds: ['zzz', 'aaa'] }], archivedSessionIds: [] }
  const byId = {
    zzz: { id: 'zzz', title: 'z', updatedAt: 50, blank: false },
    aaa: { id: 'aaa', title: 'a', updatedAt: 50, blank: false },
  }
  const model = cascadeModel(tie, { byId })
  assert.deepEqual(model.workspaces[0].sessions.map(s => s.id), ['aaa', 'zzz'])
})

t('当前空白会话固定排第一（pinCurrentBlank），其余仍按最近更新', () => {
  const byId = {
    ...sessions.byId,
    blank: { id: 'blank', title: '新会话', updatedAt: 1, running: false, blank: true, retainedBy: { mainView: 1 } },
  }
  const snap = { items: [{ workspaceId: 'w1', sessionIds: ['old', 'blank', 'running'] }], archivedSessionIds: [] }
  const model = cascadeModel(snap, { byId })
  assert.deepEqual(model.workspaces[0].sessions.map(s => s.id), ['blank', 'running', 'old'])
})

t('cascadeModel 源码明确注释与 DSH orderByRecency / pinCurrentBlank 对齐', () => {
  assert.match(source, /与 DSH 原生工作区默认排序一致/u)
  assert.match(source, /orderByRecency/u)
  assert.match(source, /pinCurrentBlank/u)
})

console.log('PASS ' + pass.length + ' / ' + (pass.length + fails.length))
if (fails.length > 0) {
  console.log('FAILURES:')
  for (const f of fails) console.log('  - ' + f)
  process.exit(1)
}
