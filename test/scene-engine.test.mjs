// WebWallGL 引擎定位测试（纯文件系统，不启动任何服务）
// 运行：node test/scene-engine.test.mjs
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import {
  VENDOR_ENGINE,
  enginePathsOf,
  installedEngineCandidates,
  sceneEngineCandidates,
  resolveSceneEngine,
} from '../lib/scene-engine.js'

const pass = []
const fails = []
async function t(name, fn) {
  try { await fn(); pass.push(name) } catch (e) { fails.push(name + ' :: ' + e.message) }
}

const PLUGIN_DIR = fileURLToPath(new URL('..', import.meta.url))
const VENDOR = join(PLUGIN_DIR, VENDOR_ENGINE)

await t('enginePathsOf：直接给 .js 文件 → 原样一个候选', () => {
  assert.deepEqual(enginePathsOf('C:\\x\\webwallgl.global.min.js'), ['C:\\x\\webwallgl.global.min.js'])
})

await t('enginePathsOf：给包目录 → 三种可能位置', () => {
  const list = enginePathsOf('C:\\x\\webwallgl')
  assert.equal(list.length, 3)
  assert.ok(list[0].endsWith('webwallgl.global.min.js'))
  assert.ok(list[1].includes(join('webwallgl', 'webwallgl.global.min.js')))
})

await t('enginePathsOf：空串 / 非字符串 → 空数组（不抛）', () => {
  assert.deepEqual(enginePathsOf(''), [])
  assert.deepEqual(enginePathsOf(null), [])
  assert.deepEqual(enginePathsOf('   '), [])
})

await t('sceneEngineCandidates：显式配置排第一，随包副本在候选里', () => {
  const list = sceneEngineCandidates({ configured: 'C:\\custom\\webwallgl.global.min.js', pluginDir: PLUGIN_DIR })
  assert.equal(list[0], 'C:\\custom\\webwallgl.global.min.js')
  assert.ok(list.includes(VENDOR))
})

await t('resolveSceneEngine：没配置时用随包副本，source=vendor', async () => {
  const found = await resolveSceneEngine({ pluginDir: PLUGIN_DIR, candidates: [VENDOR] })
  assert.ok(found)
  assert.equal(found.path, VENDOR)
  assert.equal(found.source, 'vendor')
})

await t('resolveSceneEngine：配置给包目录 → 解析到里面的引擎文件', async () => {
  const dir = join(PLUGIN_DIR, 'vendor', 'webwallgl')
  const found = await resolveSceneEngine({ pluginDir: PLUGIN_DIR, configured: dir })
  assert.ok(found)
  assert.equal(found.path, VENDOR)
  assert.equal(found.source, 'config')
})

await t('resolveSceneEngine：候选都不存在 → undefined（调用方退回预览图）', async () => {
  const found = await resolveSceneEngine({
    pluginDir: PLUGIN_DIR,
    candidates: [join(PLUGIN_DIR, 'no-such-engine.js')],
  })
  assert.equal(found, undefined)
})

await t('installedEngineCandidates：DSH_PROFILE_DIR 存在时包含它的 node_modules', () => {
  const old = process.env.DSH_PROFILE_DIR
  process.env.DSH_PROFILE_DIR = 'C:\\profile'
  try {
    const list = installedEngineCandidates()
    assert.ok(list.some((p) => p === join('C:\\profile', 'node_modules', 'webwallgl', 'webwallgl.global.min.js')))
  } finally {
    if (old === undefined) delete process.env.DSH_PROFILE_DIR
    else process.env.DSH_PROFILE_DIR = old
  }
})

for (const name of pass) console.log('PASS ' + name)
for (const name of fails) console.log('FAIL ' + name)
console.log('----')
console.log(fails.length === 0 ? 'PASS ' + pass.length + ' / ' + (pass.length + fails.length)
  : 'FAILED ' + fails.length + ' / ' + (pass.length + fails.length))
process.exitCode = fails.length === 0 ? 0 : 1
