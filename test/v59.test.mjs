// v59 回归：重启 DSH 后，已完成回合的收尾操作栏落回 hover 显隐（默认 opacity:0），
// 现在助手收尾栏常显、不再依赖鼠标悬停；用户消息的复制行仍按宿主原样。
// 运行：node test/v59.test.mjs
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'

const here = dirname(fileURLToPath(import.meta.url))
const client = readFileSync(resolve(here, '..', 'client.js'), 'utf8')
const pkg = JSON.parse(readFileSync(resolve(here, '..', 'package.json'), 'utf8'))

const pass = []
const fails = []
function t(name, fn) {
  try { fn(); pass.push(name) } catch (e) { fails.push(name + ' :: ' + e.message) }
}

t('v59 版本 / 包版本', () => {
  assert.equal(pkg.version, '0.1.1')
  assert.match(client, /const CLIENT_VERSION = 'v59'/u)
})

t('助手收尾栏常显：最后一个已完成回合的 opacity:1 !important 压过 DSH 的 hover 隐藏规则', () => {
  assert.ok(client.includes('html[data-sao-ui] [data-turn-tail]:not(:has(~ [data-turn-tail])) [data-clock="end"]{opacity:1 !important}'))
  assert.match(client, /v59：重启后宿主会把已完成回合的 \[data-actions-reveal\] 落回 "hover"/u)
})

t('只让最后一个已完成助手回合常显；历史回合仍可 hover 显示，用户消息行不常显', () => {
  assert.ok(client.includes('html[data-sao-ui] [data-turn-tail]:not(:has(~ [data-turn-tail])) [data-clock="end"]{opacity:1 !important}'))
  assert.equal(client.includes('[data-clock="start"]{opacity:1'), false)
  assert.equal(client.includes('html[data-sao-ui] [data-turn-tail] [data-clock="end"]{opacity:1 !important}'), false)
})

t('不改结构：没有为显隐修改 data-actions-reveal，只靠主题样式覆盖', () => {
  assert.equal(client.includes("setAttribute('data-actions-reveal'"), false)
  assert.equal(client.includes('removeAttribute(\'data-actions-reveal\')'), false)
})

console.log('PASS ' + pass.length + ' / ' + (pass.length + fails.length))
if (fails.length > 0) {
  console.log('FAILURES:')
  for (const f of fails) console.log('  - ' + f)
  process.exit(1)
}
