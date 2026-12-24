// v56 回归：收尾操作栏 / 思考用时 —— 按反馈改成无框 + DSH 同款细线；
// 去掉独立的「消息操作栏」开关，按三种对话方案适配；咏唱条去掉重复的「深度求索中」。
// 纯源码断言（视觉与实机验证见 scripts/verify-client-render.mjs 与 REPORT.md）。
// 运行：node test/v56.test.mjs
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

function msgBlock() {
  const start = client.indexOf(' * v55 / v56 / v57 对话收尾：动作栏 + 运行用时')
  const bt = String.fromCharCode(96)
  const end = start >= 0 ? client.indexOf(bt, start) : -1
  if (!(start >= 0 && end > start)) return ''
  let block = client.slice(start, end)
  // v58 是独立的 C 方案对比色规则（会写 button 颜色），不属于 v56 的“不重绘按钮”断言
  const v58 = block.indexOf('/* v58：NPC卡片')
  if (v58 >= 0) block = block.slice(0, v58)
  return block.replace(/\/\*[\s\S]*?\*\//g, '')
}
function runClockText() {
  const m = /function runClockText\(raw\) \{[\s\S]*?\n    \}/u.exec(client)
  assert.ok(m, '找不到 runClockText')
  return new Function('return (' + m[0].trim() + ')')()
}

t('v56：彻底去掉独立的「消息操作栏」设置和 msgbar 属性', () => {
  assert.equal(client.includes('msgbar'), false)
  assert.equal(client.includes('MSGBAR_ATTR'), false)
  assert.equal(client.includes('消息操作栏'), false)
  assert.equal(client.includes('applyMsgbar'), false)
})

t('保留原有两组设置：对话方案（原生 / 任务HUD / NPC对话框）与深度思考显示（咏唱条 / 原生）', () => {
  assert.match(client, /options: \[\['native', '原生'\], \['a', '任务HUD'\], \['c', 'NPC对话框'\]\]/u)
  assert.match(client, /options: \[\['replace', '咏唱条'\], \['native', '原生'\]\]/u)
  assert.match(client, /chant: 'replace'/u)
})

t('动作栏无外框：只有 DSH 同款 0.5px 顶部细线，没有背景 / 切角 / 阴影 / 左描边', () => {
  const m = /html\[data-sao-ui\] \[data-turn-tail\] \[data-clock="end"\]\{([\s\S]*?)\}/u.exec(client)
  assert.ok(m, '找不到动作栏规则')
  const rule = m[1]
  assert.match(rule, /border-top:0\.5px solid var\(--dsw-alias-border-l2\)/u)
  assert.match(rule, /background:none;box-shadow:none/u)
  assert.equal(rule.includes('clip-path'), false)
  assert.equal(rule.includes('border-left'), false)
  assert.equal(rule.includes('border-radius'), false)
  assert.equal(rule.includes('background:var'), false)
})

t('不再重绘原生按钮 / 用量 / 时钟：v56 块中没有 button / aria-label / aria-haspopup / RUNTIME', () => {
  const block = msgBlock()
  assert.ok(block.length > 300, '没找到 v56 样式块')
  assert.equal(block.includes('button'), false)
  assert.equal(block.includes('aria-'), false)
  assert.equal(block.includes('RUNTIME'), false)
  assert.equal(block.includes('sao-msg'), false)
  assert.equal(block.includes('content:"THINK"'), false)
  // 完成用时行直接回宿主原按钮（自带 border-bottom），不再加样式
  assert.equal(client.includes('content:"RUNTIME"'), false)
})

t('A 任务 HUD：收尾行不出现 TURN-TAIL 徽章，保持 64px 正文对齐；turn-process 的 STEP 保留', () => {
  assert.ok(client.includes('html[${SCHEME_ATTR}="a"] [data-chat-flow-kind="turn-tail"]::before{content:none;display:none}'))
  assert.match(client, /\[data-chat-flow-kind="turn-process"\]::before\{\s*\/\*[^]*?\*\/\s*content:"STEP"/u)
})

t('C NPC 对话框：完成用时 / 收尾栏不再套卡片，改为 18px 内缩的细线区', () => {
  const m = /html\[\$\{SCHEME_ATTR\}="c"\] \[data-chat-flow-kind="turn-process"\],\s*html\[\$\{SCHEME_ATTR\}="c"\] \[data-chat-flow-kind="turn-tail"\]\{([^}]*)\}/u.exec(client)
  assert.ok(m, '找不到 C 方案收尾区去卡片规则')
  assert.match(m[1], /margin:0;padding:0 18px;border:0;border-radius:0;background:none;box-shadow:none/u)
})

t('咏唱条保留宿主动态用时；只遮鲸鱼 / 分隔线，读屏状态文本不隐藏', () => {
  assert.equal(/html\[\$\{CHANT_ATTR\}="replace"\] \[data-chat-running\] > span:last-child\{display:none\}/u.test(client), false)
  assert.match(client, /\[data-chat-running\] > span:last-child\{\s*display:inline-flex;align-items:center;flex:0 1 auto/u)
  assert.match(client, /\[data-chat-running\] > span:last-child > span\[aria-hidden="true"\]\{display:none\}/u)
  assert.match(client, /\[data-chat-running\] > span:not\(:first-child\):not\(:last-child\)\{display:none\}/u)
})

t('咏唱条去掉「深度求索中」：隐藏原生文字，用 data-sao-run 渲染用时；原 data-shimmer-text 不动', () => {
  assert.match(client, /\[data-chat-running\] > span:last-child > span:last-child\{\s*display:none\}/u)
  assert.match(client, /\[data-chat-running\] > span:last-child::after\{\s*content:attr\(data-sao-run\)/u)
  assert.match(client, /function runClockText\(raw\)/u)
  assert.match(client, /const clean = runClockText\(raw\)/u)
  assert.match(client, /host\.setAttribute\('data-sao-run', clean\)/u)
  assert.match(client, /el\.removeAttribute\('data-sao-run'\)/u)
  assert.match(client, /attributeFilter: \['data-shimmer-text'\]/u)
  assert.equal(client.includes('[data-chat-running] [data-shimmer-text]::after'), false)
})

t('runClockText：中文只留「用时…」；仅有前缀时为空；其它语言原样返回', () => {
  const clean = runClockText()
  assert.equal(clean('深度求索中，用时 36秒 ···'), '用时 36秒 ···')
  assert.equal(clean('深度求索中，用时 2分13秒 ···'), '用时 2分13秒 ···')
  assert.equal(clean('深度求索中'), '')
  assert.equal(clean('Deep diving for 36s ···'), 'Deep diving for 36s ···')
  assert.equal(clean(''), '')
})

t('咏唱条只由 replace 属性启用：原生模式不覆盖、不隐藏宿主原句', () => {
  assert.match(client, /if \(next === 'native'\) root\.removeAttribute\(CHANT_ATTR\)/u)
  assert.equal(client.includes('html[${CHANT_ATTR}="native"]'), false)
})

console.log('PASS ' + pass.length + ' / ' + (pass.length + fails.length))
if (fails.length > 0) {
  console.log('FAILURES:')
  for (const f of fails) console.log('  - ' + f)
  process.exit(1)
}
