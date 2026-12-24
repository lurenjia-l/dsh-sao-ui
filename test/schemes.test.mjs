// 对话外观回归测试（静态解析 client.js，纯 Node）。
//
// v50 删掉 B / D 两套后的不变量：
//   1. CSS 里不再出现 b / d 两套选择器；
//   2. 设置项只有 原生 / 任务HUD / NPC对话框；
//   3. 老配置 b → a、d → 原生（normalizeScheme），未知值 → 原生；
//   4. 选「原生」时移除 html 属性（零残留）。
//
// 运行：node test/schemes.test.mjs
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'

const here = dirname(fileURLToPath(import.meta.url))
const source = readFileSync(resolve(here, '..', 'client.js'), 'utf8')

const pass = []
const fails = []
function t(name, fn) {
  try { fn(); pass.push(name) } catch (e) { fails.push(name + ' :: ' + e.message) }
}

t('SCHEME_VALUES 只有 native / a / c', () => {
  const m = /const SCHEME_VALUES = \[([^\]]*)\]/.exec(source)
  assert.notEqual(m, null, '找不到 SCHEME_VALUES')
  const values = m[1].split(',').map((s) => s.trim().replace(/^'|'$/g, ''))
  assert.deepEqual(values, ['native', 'a', 'c'])
})

t('CSS 里没有 B / D 两套选择器', () => {
  assert.equal(/html\[\$\{SCHEME_ATTR\}="b"\]/u.test(source), false, '还有 B 的选择器')
  assert.equal(/html\[\$\{SCHEME_ATTR\}="d"\]/u.test(source), false, '还有 D 的选择器')
})

t('设置项只有 原生 / 任务HUD / NPC对话框', () => {
  const idx = source.indexOf("h('div', { className: 'sao-set-label' }, '对话方案')")
  assert.notEqual(idx, -1, '找不到对话方案设置行')
  const block = source.slice(idx, idx + 900)
  assert.match(block, /\['native', '原生'\]/u)
  assert.match(block, /\['a', '任务HUD'\]/u)
  assert.match(block, /\['c', 'NPC对话框'\]/u)
  assert.equal(block.includes('A 任务 HUD'), false, '设置里还留着旧的 A 前缀')
  assert.equal(block.includes('C NPC 对话框'), false, '设置里还留着旧的 C 前缀')
  assert.equal(/'B 任务日志'/u.test(block), false, '设置里还留着 B')
  assert.equal(/'D 双栏'/u.test(block), false, '设置里还留着 D')
})

t('老配置迁移：b → a', () => {
  assert.match(source, /if \(next === 'b'\) return 'a'/u)
})

t('未知值 / d → 原生', () => {
  assert.match(source, /return SCHEME_VALUES\.includes\(next\) \? next : 'native'/u)
})

t('选原生时移除属性（零残留）', () => {
  assert.match(source, /if \(next === 'native'\) root\.removeAttribute\(SCHEME_ATTR\)/u)
  assert.match(source, /else root\.setAttribute\(SCHEME_ATTR, next\)/u)
})

console.log('PASS ' + pass.length + ' / ' + (pass.length + fails.length))
if (fails.length > 0) {
  console.log('FAILURES:')
  for (const f of fails) console.log('  - ' + f)
  process.exit(1)
}
