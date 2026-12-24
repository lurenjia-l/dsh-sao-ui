// v58 回归：NPC对话框卡片内的收尾操作栏 / 用量 / 时钟 / 完成用时 颜色太淡 → 提高对比。
// 只改颜色，不改边框、背景、尺寸与原生按钮结构。
// 运行：node test/v58.test.mjs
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

function block() {
  const a = client.indexOf('/* v58：NPC卡片是灰蓝半透明底')
  const b = client.indexOf('/* 动作栏：沿用宿主完整原生样式', a)
  return a >= 0 && b > a ? client.slice(a, b) : ''
}

t('C 方案专用的两套高对比色：亮色深海军蓝，暗色冰蓝 + 琥珀强调', () => {
  assert.ok(client.includes('html[${SCHEME_ATTR}="c"]{\n  --sao-c-act-ink:#d6efff;--sao-c-act-hover:#ffe4ac;--sao-c-act-amber:#ffd479}'))
  assert.ok(client.includes('html[${SCHEME_ATTR}="c"] body:not([data-ds-dark-theme]){\n  --sao-c-act-ink:#103d58;--sao-c-act-hover:#7d4600;--sao-c-act-amber:#7d4600}'))
})

t('收尾操作栏：图标按钮 / 用量 / 时钟都改色；时钟用琥珀；hover / focus / 已赞踩 / 朗读中分别有状态色', () => {
  const b = block()
  assert.ok(b.length > 500, '找不到 v58 规则块')
  assert.match(b, /\[data-turn-tail\] \[data-clock="end"\],[\s\S]*?\[data-turn-tail\] \[data-clock="end"\] button,[\s\S]*?\[data-turn-tail\] \[data-clock="end"\] > span:last-child\{\s*color:var\(--sao-c-act-ink\)\}/u)
  assert.match(b, /\[data-turn-tail\] \[data-clock="end"\] > span:last-child > span:last-child\{\s*color:var\(--sao-c-act-amber\)\}/u)
  assert.match(b, /button:not\(:disabled\):hover,[\s\S]*?button\[aria-haspopup="dialog"\]:hover\{\s*color:var\(--sao-c-act-hover\)\}/u)
  assert.match(b, /button:focus-visible\{\s*color:var\(--sao-c-act-hover\)\}/u)
  assert.match(b, /button:is\(\[aria-pressed="true"\],\[data-active\]\),[\s\S]*?button:is\(\[data-read-aloud="loading"\],\[data-read-aloud="playing"\]\)\{\s*color:var\(--sao-c-act-amber\)\}/u)
})

t('完成用时行 & 用户消息复制/时间行也在 C 卡内，一并提高对比', () => {
  const b = block()
  assert.match(b, /\[data-chat-flow-kind="turn-process"\] \[data-turn-process\]\{\s*color:var\(--sao-c-act-ink\)\}/u)
  assert.match(b, /\[data-chat-flow-kind="turn-process"\] \[data-turn-process\]:hover:not\(:disabled\)\{\s*color:var\(--sao-c-act-hover\)\}/u)
  assert.match(b, /\[data-chat-flow-kind="user"\] \[data-clock="start"\],[\s\S]*?\[data-chat-flow-kind="user"\] \[data-clock="start"\] > span:first-child\{\s*color:var\(--sao-c-act-ink\)\}/u)
})

t('只改颜色：v58 块不碰背景 / 边框 / 圆角 / 尺寸，且全部限定在 C 方案下（A / 原生不受影响）', () => {
  const b = block()
  assert.ok(b.length > 500)
  assert.equal(/background\s*:/.test(b), false)
  assert.equal(/border(?:-top|-left|-right|-bottom)?\s*:/.test(b), false)
  assert.equal(/border-radius\s*:/.test(b), false)
  assert.equal(/\b(?:width|height|padding|margin)\s*:/.test(b), false)
  assert.equal(b.includes('html[${SCHEME_ATTR}="c"]'), true)
  assert.equal(b.includes('html[data-sao-ui]'), false)
  assert.equal(b.includes('data-sao-cv="a"'), false)
  assert.equal(b.includes('${SCHEME_ATTR}="c"'), true)
  assert.equal(b.includes('body:not([data-ds-dark-theme])'), true)
})

console.log('PASS ' + pass.length + ' / ' + (pass.length + fails.length))
if (fails.length > 0) {
  console.log('FAILURES:')
  for (const f of fails) console.log('  - ' + f)
  process.exit(1)
}
