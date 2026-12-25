// v0.1.2：素材/壁纸前缀路由接入 DSH 0.2.3+ 的 WebRoute 路由准入。
// 运行：node test/admission.test.mjs
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { apply, ROUTE_PREFIX } from '../index.js'

const pass = []
const fails = []
async function t(name, fn) {
  try { await fn(); pass.push(name) } catch (e) { fails.push(name + ' :: ' + e.message) }
}

function makeCtx() {
  const routes = []
  const ctx = {
    webServer: { register(spec) { routes.push(spec); return () => {} } },
    on() { return () => {} },
    effect(fn) { return fn() },
  }
  return { ctx, routes }
}

await t('素材前缀路由显式声明 auth: required（DSH 0.2.3+ 准入）', () => {
  const { ctx, routes } = makeCtx()
  apply(ctx, { startup: false })
  assert.equal(routes.length, 1)
  assert.equal(routes[0].kind, 'prefix')
  assert.equal(routes[0].path, ROUTE_PREFIX)
  assert.equal(routes[0].auth, 'required')
  assert.equal(typeof routes[0].resource, 'function')
})

await t('未准入（没有 peer）→ 403 fail-closed，不进入素材处理', async () => {
  const { ctx, routes } = makeCtx()
  apply(ctx, { startup: false })
  const res = await routes[0].resource(new Request('http://127.0.0.1:1' + ROUTE_PREFIX + '/state'))
  assert.equal(res.status, 403)
  assert.equal(res.headers.get('cache-control'), 'no-store')
})

await t('已准入（有 peer）→ 正常返回 state', async () => {
  const { ctx, routes } = makeCtx()
  apply(ctx, { startup: false })
  const res = await routes[0].resource(new Request('http://127.0.0.1:1' + ROUTE_PREFIX + '/state'), { id: 'peer-1' })
  assert.equal(res.status, 200)
  const data = await res.json()
  assert.equal(data.ok, true)
})

await t('package.json engines.dsh 限定 >=0.2.3（旧宿主会忽略 auth）', () => {
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
  assert.equal(pkg.engines?.dsh, '>=0.2.3')
  assert.equal(pkg.engines?.node, '>=20')
})

await t('界面可见文案不再带内部版本号：RIGHTBAR / 设置副标题 / 关于卡去掉了 · v59', () => {
  const client = readFileSync(new URL('../client.js', import.meta.url), 'utf8')
  assert.equal(client.includes("+ ' · ' + CLIENT_VERSION"), false)
  assert.equal(client.includes("aboutRow('皮肤版本', CLIENT_VERSION)"), false)
  assert.match(client, /const rightTitle = prefs\.naming === 'game' \? '情报面板' : 'RIGHTBAR'/u)
  // 诊断快照仍保留标记（只用于自检，不在界面上显示）
  assert.match(client, /version: CLIENT_VERSION/u)
})

await t('默认主题是亮色（新用户无 localStorage 时 theme: light）', () => {
  const client = readFileSync(new URL('../client.js', import.meta.url), 'utf8')
  assert.match(client, /theme: 'light',\s+\/\/ dark\|light（默认亮色）/u)
  assert.equal(/theme: 'dark',\s+\/\/ dark\|light/.test(client), false)
})

console.log('PASS ' + pass.length + ' / ' + (pass.length + fails.length))
if (fails.length > 0) {
  console.log('FAILURES:')
  for (const f of fails) console.log('  - ' + f)
  process.exit(1)
}
