// 启动画面注入契约测试：不启动真实 Host，用假的 ctx 调 apply()，
// 检查 webserver/index-inject 上到底 push 了什么。
// 运行：node test/startup-inject.test.mjs
import assert from 'node:assert/strict'

import { apply, ROUTE_PREFIX, STARTUP_TOKEN } from '../index.js'

const pass = []
const fails = []
function t(name, fn) {
  try { fn(); pass.push(name) } catch (e) { fails.push(name + ' :: ' + e.message) }
}

/** 造一个最小 ctx：记下 register 的调用与事件监听。 */
function makeCtx() {
  const listeners = new Map()
  const routes = []
  const disposers = []
  const ctx = {
    webServer: {
      register(spec) {
        routes.push(spec)
        return () => { /* disposer */ }
      },
    },
    on(event, fn) {
      listeners.set(event, fn)
      return () => { listeners.delete(event) }
    },
    effect(fn) {
      const dispose = fn()
      if (typeof dispose === 'function') disposers.push(dispose)
      return dispose
    },
  }
  return { ctx, listeners, routes, disposers }
}

function injectAt(listeners) {
  const table = []
  const fn = listeners.get('webserver/index-inject')
  assert.equal(typeof fn, 'function', '没有注册 webserver/index-inject')
  fn(table)
  return table
}

t('apply() 注册了素材路由与注入钩子', () => {
  const { ctx, listeners, routes } = makeCtx()
  apply(ctx, {})
  assert.equal(routes.length, 1)
  assert.equal(routes[0].kind, 'prefix')
  assert.equal(routes[0].path, ROUTE_PREFIX)
  assert.equal(typeof listeners.get('webserver/index-inject'), 'function')
})

t('默认配置：注入一段 head 里的 inline script', () => {
  const { ctx, listeners } = makeCtx()
  apply(ctx, {})
  const table = injectAt(listeners)
  assert.equal(table.length, 1)
  assert.equal(table[0].kind, 'script')
  assert.equal(table[0].placement, 'head')
  assert.equal(typeof table[0].text, 'string')
})

t('注入的脚本里没有占位符，且配置已就位', () => {
  const { ctx, listeners } = makeCtx()
  apply(ctx, { startupVoice: 'GGO.Sinon', startupVolume: 0.35, startupSfx: 'ALO.AmuSphere' })
  const [row] = injectAt(listeners)
  assert.equal(row.text.includes(STARTUP_TOKEN), false)
  assert.match(row.text, /"voice":"GGO\.Sinon"/u)
  assert.match(row.text, /"sfx":"ALO\.AmuSphere"/u)
  assert.match(row.text, /"sfxDelay":620/u)
  assert.match(row.text, /"volume":0\.35/u)
})

t('sfx 关掉时注入的配置里是 none（动画照播、只是没声）', () => {
  const { ctx, listeners } = makeCtx()
  apply(ctx, { startupSfx: 'none' })
  const [row] = injectAt(listeners)
  assert.match(row.text, /"sfx":"none"/u)
})

t('注入的脚本能被 JS 解析（不会把整页搞崩）', () => {
  const { ctx, listeners } = makeCtx()
  apply(ctx, {})
  const [row] = injectAt(listeners)
  assert.doesNotThrow(() => new Function(row.text))
})

t('startup:false → 一条都不注入', () => {
  const { ctx, listeners } = makeCtx()
  apply(ctx, { startup: false })
  assert.deepEqual(injectAt(listeners), [])
})

t('注入行里没有任何第三方素材（只有代码）', () => {
  const { ctx, listeners } = makeCtx()
  apply(ctx, {})
  const [row] = injectAt(listeners)
  // 只有代码：没有内联的图片/字体、没有 base64、没有把 wav 字节塞进来
  assert.equal(/data:(image|audio|font)\//u.test(row.text), false)
  assert.equal(/base64/u.test(row.text), false)
  assert.equal(/Images\//u.test(row.text), false)
  // 语音是运行时拼路径去 /asset 取，脚本本身保持轻量
  assert.equal(row.text.length < 60000, true)
})

t('effect 拿到的 disposer 能撤销监听', () => {
  const { ctx, listeners, disposers } = makeCtx()
  apply(ctx, {})
  assert.equal(disposers.length >= 2, true)
  for (const dispose of disposers) dispose()
  assert.equal(listeners.has('webserver/index-inject'), false)
})

console.log('PASS ' + pass.length + ' / ' + (pass.length + fails.length))
if (fails.length > 0) {
  console.log('FAILURES:')
  for (const f of fails) console.log('  - ' + f)
  process.exit(1)
}
