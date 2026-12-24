// 设置项与 HP 危险态回归测试（静态解析 client.js，纯 Node）。
//
// v52 的不变量：
//   1. 「HP 危险态」不再是一个开关，而是由剩余上下文（--sao-danger 0..1）连续驱动；
//   2. 「壁纸虚化」设置已删，不再有 --sao-wall-blur / backdrop-filter 依赖；
//   3. 设置页不再有「诊断」「素材目录」「HP 危险态」「壁纸虚化」四行。
//
// 运行：node test/settings.test.mjs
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

t('HP 危险态由剩余上下文连续驱动', () => {
  assert.match(source, /function dangerLevelOf\(hpValue\) \{/u)
  assert.match(source, /const t = Math\.max\(0, Math\.min\(1, \(0\.5 - hpValue\) \/ 0\.5\)\)/u)
  assert.match(source, /const dangerLevel = prefs\.danger === 'off' \? 0 : dangerLevelOf\(hpValue\)/u)
  assert.match(source, /'--sao-danger': dangerLevel\.toFixed\(3\)/u)
})

t('危险态 CSS 读取 --sao-danger（底板 + 红光都渐显）', () => {
  assert.match(source, /inset 0 0 0 1000px rgba\(170,22,32,var\(--sao-danger,0\)\)/u)
  assert.match(source, /transition:box-shadow \.45s linear/u)
  assert.match(source, /\.sao-ui \.sao-danger-vignette\{[^}]*opacity:var\(--sao-danger,0\)/su)
  assert.match(source, /\.sao-ui \.sao-danger-vignette::before\{[^}]*animation:saoDangerPulse/su)
  assert.match(source, /50%\{opacity:\.55\}/u)
})

t('HP 危险态保留一个总开关（自动 / 关）', () => {
  assert.match(source, /'HP 危险态'/u)
  assert.match(source, /options: \[\['auto', '自动'\], \['off', '关'\]\]/u)
  assert.match(source, /prefs\.danger === 'off' \? 'off' : 'auto'/u)
  assert.match(source, /danger: 'auto'/u)
})

t('壁纸虚化设置与变量已删除', () => {
  assert.equal(source.includes("'壁纸虚化'"), false)
  assert.equal(source.includes('--sao-wall-blur'), false)
  assert.equal(/prefs\.blur\b/u.test(source), false)
})

t('设置页不再有诊断 / 素材目录', () => {
  assert.equal(source.includes("'抓一份右栏/浮窗诊断'"), false)
  assert.equal(source.includes("'素材目录'"), false)
})

t('血条仍按真实 contextPressure 计算剩余值', () => {
  assert.match(source, /const hpValue = hasPressure \? Math\.max\(0, Math\.min\(1, 1 - pressure\.percent \/ 100\)\) : DEMO\.hpFill/u)
})

console.log('PASS ' + pass.length + ' / ' + (pass.length + fails.length))
if (fails.length > 0) {
  console.log('FAILURES:')
  for (const f of fails) console.log('  - ' + f)
  process.exit(1)
}
