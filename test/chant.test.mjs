// 深度思考咏唱条回归测试（静态解析 client.js，纯 Node）。
//
// v53 的不变量：
//   1. 只两挡：咏唱条（replace，默认，替换宿主「深度求索中，用时 …」行）与 原生（native）；
//   2. 咏唱条保留流动效果：THINK 徽章 + 横贯紫色流光（@keyframes saoChant，2s 线性循环）；
//   3. 选「原生」/ 卸载时摘掉 html 属性（零残留）；老值（overlay 等）回落到 replace；
//   4. v55 起 replace 保留宿主的动态用时文案，只藏鲸鱼图标与分隔线；
//      THINK 徽章 + 用时文字 + 紫色流光同排显示。
//
// 运行：node test/chant.test.mjs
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

t('默认是 replace（咏唱条：THINK 徽章 + 宿主用时 + 紫色流光）', () => {
  assert.match(source, /chant: 'replace'/u, 'DEFAULT_PREFS 里没有 chant: replace')
})

t('只剩两挡：replace / native', () => {
  const m = /const CHANT_FORMS = \[([^\]]*)\]/.exec(source)
  assert.notEqual(m, null, '找不到 CHANT_FORMS')
  const values = m[1].split(',').map((s) => s.trim().replace(/^'|'$/g, ''))
  assert.deepEqual(values, ['replace', 'native'])
  assert.equal(values.includes('overlay'), false, 'overlay 中间挡应该删掉')
})

t('html 属性开关叫 data-sao-chant', () => {
  assert.match(source, /const CHANT_ATTR = 'data-sao-chant'/u)
})

t('认不出的值 / 没设过 / 老值 → replace', () => {
  assert.match(source, /return CHANT_FORMS\.includes\(next\) \? next : 'replace'/u)
})

t('选「原生」时移除 html 属性（零残留）', () => {
  assert.match(source, /if \(next === 'native'\) root\.removeAttribute\(CHANT_ATTR\)/u)
  assert.match(source, /else root\.setAttribute\(CHANT_ATTR, next\)/u)
})

t('v55 replace 保留宿主动态用时：不再隐藏最后一个 span，只藏鲸鱼图标与分隔线', () => {
  assert.equal(/html\[\$\{CHANT_ATTR\}="replace"\] \[data-chat-running\] > span:last-child\{display:none\}/u.test(source), false)
  assert.match(source, /html\[\$\{CHANT_ATTR\}="replace"\] \[data-chat-running\] > span:not\(:first-child\):not\(:last-child\)\{display:none\}/u)
  assert.match(source, /html\[\$\{CHANT_ATTR\}="replace"\] \[data-chat-running\] > span:last-child > span\[aria-hidden="true"\]\{display:none\}/u)
  assert.match(source, /html\[\$\{CHANT_ATTR\}="replace"\] \[data-chat-running\] > span:last-child\{\s*display:inline-flex/u)
  assert.match(source, /--dsw-alias-label-shimmer:#e9dcff/u)
})

t('replace 模式画 THINK 徽章 + 流动的紫色流光', () => {
  assert.match(source, /html\[\$\{CHANT_ATTR\}="replace"\] \[data-chat-running\]::before\{\s*content:"THINK"/u)
  assert.match(source, /html\[\$\{CHANT_ATTR\}="replace"\] \[data-chat-running\]::after\{\s*content:"";flex:1/u)
})

t('流光动画仍是 saoChant（2s 线性无限循环）', () => {
  assert.match(source, /@keyframes saoChant\{0%\{background-position:-40% 0\}100%\{background-position:140% 0\}\}/u)
  assert.match(source, /animation:saoChant 2s linear infinite/u)
})

t('减少动效时流光停走（不再闪）', () => {
  assert.match(source, /prefers-reduced-motion:reduce\)\{\s*html\[\$\{CHANT_ATTR\}\] \[data-chat-running\]::after\{animation:none\}/u)
})

t('设置页「深度思考显示」只有 咏唱条 / 原生 两挡', () => {
  const idx = source.indexOf("h('div', { className: 'sao-set-label' }, '深度思考显示'")
  assert.notEqual(idx, -1, '找不到深度思考显示设置行')
  const block = source.slice(idx, idx + 500)
  assert.match(block, /options: \[\['replace', '咏唱条'\], \['native', '原生'\]\]/u)
  assert.equal(block.includes("'overlay'"), false, '设置里还留着「原生 + 流光」')
  assert.match(block, /store\.set\(\{ chant: v \}\)/u)
})

t('挂载时套用、改设置即时套用、卸载时摘掉', () => {
  assert.match(source, /applyChant\(store\.prefs\.chant\)/u)
  assert.match(source, /applyChant\(prefs\.chant\)/u)
  assert.match(source, /applyChant\('native'\)/u)
})

t('CSS 里不再有 overlay 模式的残留规则', () => {
  assert.equal(/html\[\$\{CHANT_ATTR\}="overlay"\]/u.test(source), false, 'CSS 还留着 overlay 规则')
})

t('THINK 只出现在咏唱条（A 方案思考过程行叫 STEP）', () => {
  const thinkHits = source.match(/content:"THINK"/gu) || []
  assert.equal(thinkHits.length, 1, 'content:"THINK" 出现 ' + thinkHits.length + ' 次（应只给咏唱条）')
  assert.match(source, /\[data-chat-flow-kind="turn-process"\]::before\{\s*\/\*[^]*?\*\/\s*content:"STEP"/u)
})

console.log('PASS ' + pass.length + ' / ' + (pass.length + fails.length))
if (fails.length > 0) {
  console.log('FAILURES:')
  for (const f of fails) console.log('  - ' + f)
  process.exit(1)
}
