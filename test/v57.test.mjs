// v57 回归：NPC对话框模式下，把「完成用时 → 输出内容 → 收尾操作栏」拼成同一张卡片；
// 设置里对话方案标签改成 原生 / 任务HUD / NPC对话框。
// 运行：node test/v57.test.mjs
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'

const here = dirname(fileURLToPath(import.meta.url))
const client = readFileSync(resolve(here, '..', 'client.js'), 'utf8')

const pass = []
const fails = []
function t(name, fn) {
  try { fn(); pass.push(name) } catch (e) { fails.push(name + ' :: ' + e.message) }
}

t('v57 对话方案标签', () => {
  const idx = client.indexOf("h('div', { className: 'sao-set-label' }, '对话方案')")
  assert.notEqual(idx, -1)
  const block = client.slice(idx, idx + 700)
  assert.match(block, /options: \[\['native', '原生'\], \['a', '任务HUD'\], \['c', 'NPC对话框'\]\]/u)
  assert.equal(block.includes('A 任务 HUD'), false)
  assert.equal(block.includes('C NPC 对话框'), false)
})

t('syncCgroups 只给同一回合的 seat 标 start / mid / end（不改 DOM / 不移动节点）', () => {
  const m = /function syncCgroups\(\) \{[\s\S]*?\n    \}/u.exec(client)
  assert.ok(m, '找不到 syncCgroups')
  assert.equal(/appendChild|insertBefore|removeChild|replaceWith|innerHTML/.test(m[0]), false)
  const fakeDoc = { querySelectorAll: () => [] }
  const fn = new Function('document', 'return (' + m[0].trim() + ')')(fakeDoc)
  assert.equal(typeof fn, 'function')

  const mk = (attrs = {}) => {
    const map = new Map(Object.entries(attrs))
    const el = {
      attrs: map,
      getAttribute: (k) => (map.has(k) ? map.get(k) : null),
      hasAttribute: (k) => map.has(k),
      setAttribute: (k, v) => map.set(k, String(v)),
      removeAttribute: (k) => map.delete(k),
    }
    return el
  }
  const nodes = {
    stray: mk(),
    process: mk({ 'data-chat-flow-kind': 'turn-process', 'data-chat-turn': '1' }),
    step1: mk({ 'data-chat-flow-kind': 'assistant-step', 'data-chat-turn': '1' }),
    group: mk({ 'data-chat-group-key': 'g1', 'data-chat-turn': '1' }),
    step2: mk({ 'data-chat-flow-kind': 'assistant-step', 'data-chat-turn': '1' }),
    tail: mk({ 'data-chat-flow-kind': 'turn-tail', 'data-chat-turn': '1' }),
    user: mk({ 'data-chat-flow-kind': 'user', 'data-chat-turn': '2' }),
    process2: mk({ 'data-chat-flow-kind': 'turn-process', 'data-chat-turn': '2' }),
    step3: mk({ 'data-chat-flow-kind': 'assistant-step', 'data-chat-turn': '2' }),
    tail2: mk({ 'data-chat-flow-kind': 'turn-tail', 'data-chat-turn': '2' }),
    open: mk({ 'data-chat-flow-kind': 'turn-process', 'data-chat-turn': '3' }),
    runningStep: mk({ 'data-chat-flow-kind': 'assistant-step', 'data-chat-turn': '3' }),
  }
  const children = [nodes.stray, nodes.process, nodes.step1, nodes.group, nodes.step2, nodes.tail, nodes.user, nodes.process2, nodes.step3, nodes.tail2, nodes.open, nodes.runningStep]
  const flow = {
    children,
    querySelectorAll: (sel) => (sel === '[data-sao-cgroup]' ? children.filter((e) => e.hasAttribute('data-sao-cgroup')) : []),
  }
  fakeDoc.querySelectorAll = (sel) => (sel === '[data-slot="conversation.chat.flow"]' ? [flow] : [])
  fn()
  const grp = (el) => el.getAttribute('data-sao-cgroup')
  assert.equal(grp(nodes.stray), null)
  assert.equal(grp(nodes.process), 'start')
  assert.equal(grp(nodes.step1), 'mid')
  assert.equal(grp(nodes.group), 'mid')
  assert.equal(grp(nodes.step2), 'mid')
  assert.equal(grp(nodes.tail), 'end')
  assert.equal(grp(nodes.user), null)
  assert.equal(grp(nodes.process2), 'start')
  assert.equal(grp(nodes.step3), 'mid')
  assert.equal(grp(nodes.tail2), 'end')
  assert.equal(grp(nodes.open), null, '未完成的回合（没有 turn-tail）不合并')
  assert.equal(grp(nodes.runningStep), null)
  fn()
  assert.equal(grp(nodes.process), 'start', '重复同步幂等')
  assert.equal(grp(nodes.tail), 'end')
})

t('C 模式卡片拼接样式：start 顶边+上圆角，mid 无边，end 底边+下圆角，共享同一底色', () => {
  const m = /html\[\$\{SCHEME_ATTR\}="c"\] \[data-sao-cgroup\]\{([\s\S]*?)\}/u.exec(client)
  assert.ok(m, '找不到 [data-sao-cgroup] 基础规则')
  assert.match(m[1], /margin-top:0 !important;margin-bottom:0 !important;padding:12px 18px/u)
  assert.match(m[1], /border:1px solid rgba\(127,208,255,\.22\);border-left:3px solid rgba\(127,208,255,\.65\)/u)
  assert.match(m[1], /border-top:0;border-bottom:0;border-radius:0/u)
  assert.match(m[1], /background:rgba\(18,42,66,\.34\);box-shadow:none/u)
  const start = /html\[\$\{SCHEME_ATTR\}="c"\] \[data-sao-cgroup="start"\]\{([\s\S]*?)\}/u.exec(client)
  assert.ok(start)
  assert.match(start[1], /margin-top:16px !important;margin-bottom:0 !important;padding:10px 18px 0/u)
  assert.match(start[1], /border-top:1px solid rgba\(127,208,255,\.22\);border-radius:10px 10px 0 0/u)
  const mid = /html\[\$\{SCHEME_ATTR\}="c"\] \[data-sao-cgroup="mid"\]\{([\s\S]*?)\}/u.exec(client)
  assert.ok(mid)
  assert.match(mid[1], /margin-top:0 !important;margin-bottom:0 !important;padding:12px 18px/u)
  const end = /html\[\$\{SCHEME_ATTR\}="c"\] \[data-sao-cgroup="end"\]\{([\s\S]*?)\}/u.exec(client)
  assert.ok(end)
  assert.match(end[1], /margin-top:0 !important;margin-bottom:10px !important;padding:0 18px 10px/u)
  assert.match(end[1], /border-bottom:1px solid rgba\(127,208,255,\.22\);border-radius:0 0 10px 10px/u)
  // 新拼接规则必须排在通用 C 卡片规则之后（同特异性靠后者生效）
  assert.ok(client.indexOf('[data-sao-cgroup]{') > client.indexOf('html[${SCHEME_ATTR}="c"] ${SEL.chatSeat}{'), '拼接规则应排在 C 通用卡片之后')
})

t('同步回路：同一个 rAF 里同时同步运行用时与 C 分组；卸载时清掉分组标记', () => {
  assert.match(client, /const sync = \(\) => \{\s*scheduled = false/u)
  assert.match(client, /syncCgroups\(\)/u)
  assert.match(client, /document\.querySelectorAll\('\[data-sao-cgroup\]'\)\.forEach\(\(el\) => el\.removeAttribute\('data-sao-cgroup'\)\)/u)
  assert.match(client, /new MutationObserver\(schedule\)/u)
  assert.match(client, /attributeFilter: \['data-shimmer-text'\]/u)
})

console.log('PASS ' + pass.length + ' / ' + (pass.length + fails.length))
if (fails.length > 0) {
  console.log('FAILURES:')
  for (const f of fails) console.log('  - ' + f)
  process.exit(1)
}
