// 启动画面「预览」行为的单元测试（纯 Node，假 DOM / 假 WebGL / 假 Audio）。
//
// 要证明的一件事：在设置里换完语音/音效后，点「播放一次」应该**立刻**按新值播，
// 而不是继续用页面加载时的那份快照（旧版就是只有刷新/重启才生效）。
//
// 运行：node test/startup-preview.test.mjs
import assert from 'node:assert/strict'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { dirname, resolve } from 'node:path'

const here = dirname(fileURLToPath(import.meta.url))
const startupPath = resolve(here, '..', 'startup.js')
const STORE_KEY = 'dsh-sao-ui.startup.v1'

const pass = []
const fails = []
async function t(name, fn) {
  try { await fn(); pass.push(name) } catch (e) { fails.push(name + ' :: ' + e.message) }
}

/* ---------------- 假 DOM ---------------- */

function fakeStyle() {
  return {
    cssText: '',
    setProperty() {},
    removeProperty() {},
  }
}

function fakeElement(tag) {
  const el = {
    tagName: String(tag || '').toUpperCase(),
    style: fakeStyle(),
    textContent: '',
    children: [],
    attributes: new Map(),
    clientWidth: 1280,
    clientHeight: 720,
    setAttribute(name, value) { el.attributes.set(String(name), String(value)) },
    getAttribute(name) { return el.attributes.has(name) ? el.attributes.get(name) : null },
    removeAttribute(name) { el.attributes.delete(name) },
    hasAttribute(name) { return el.attributes.has(name) },
    appendChild(child) { el.children.push(child); return child },
    remove() {},
    addEventListener() {},
    removeEventListener() {},
  }
  return el
}

/** 让 createScene() 走得下去的最小 WebGL 桩：大部分方法空转，少数返回固定值。 */
function fakeGl() {
  const fixed = {
    getShaderParameter: () => true,
    getProgramParameter: () => true,
    getShaderInfoLog: () => '',
    getProgramInfoLog: () => '',
    getAttribLocation: () => 0,
    getUniformLocation: () => ({}),
    isContextLost: () => false,
    /* 这几个必须返回真值：createScene 里有 `if (!streak || !bg) return null` */
    createShader: () => ({ kind: 'shader' }),
    createProgram: () => ({ kind: 'program' }),
    createBuffer: () => ({ kind: 'buffer' }),
  }
  return new Proxy(fixed, {
    get(target, key) {
      if (key in target) return target[key]
      // 其余一切都是「返回 0/空 的函数」
      return () => 0
    },
  })
}

function makeCanvas() {
  const canvas = fakeElement('canvas')
  canvas.width = 0
  canvas.height = 0
  canvas.getContext = (kind) => (String(kind).includes('webgl') ? fakeGl() : null)
  return canvas
}

function installFakeBrowser() {
  const audios = []
  const root = fakeElement('html')
  const body = fakeElement('body')
  const doc = {
    documentElement: root,
    body,
    createElement(tag) { return String(tag).toLowerCase() === 'canvas' ? makeCanvas() : fakeElement(tag) },
    addEventListener() {},
    removeEventListener() {},
  }

  const store = new Map()
  const window = {
    innerWidth: 1280,
    innerHeight: 720,
    devicePixelRatio: 1,
    localStorage: {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => { store.set(k, String(v)) },
      removeItem: (k) => { store.delete(k) },
    },
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
    addEventListener() {},
    removeEventListener() {},
    dispatchEvent() {},
    requestAnimationFrame: () => 1,
    cancelAnimationFrame() {},
    setTimeout: (fn, ms) => setTimeout(fn, ms),
    clearTimeout: (id) => clearTimeout(id),
    setInterval: (fn, ms) => setInterval(fn, ms),
    clearInterval: (id) => clearInterval(id),
    CustomEvent: class CustomEvent { constructor(type) { this.type = type } },
    Audio: function FakeAudio(src) {
      const el = {
        src: String(src),
        volume: 1,
        paused: true,
        play() { el.paused = false; return Promise.resolve() },
        pause() { el.paused = true },
        addEventListener() {},
      }
      audios.push(el)
      return el
    },
  }

  globalThis.window = window
  globalThis.document = doc
  globalThis.performance = globalThis.performance || { now: () => Date.now() }
  globalThis.Audio = window.Audio
  return { window, doc, root, body, audios, store }
}

/** 加载一份干净的 startup.js（query 串换掉，绕开 ESM 缓存）。 */
async function loadStartup() {
  const url = pathToFileURL(startupPath).href + '?t=' + Date.now() + Math.random()
  await import(url)
  return globalThis.window.__saoStartup
}

function setPrefs(store, prefs) {
  store.set(STORE_KEY, JSON.stringify(prefs))
}

/* ---------------- 用例 ---------------- */

const env = installFakeBrowser()
env.window.__saoStartupNoAuto = true
setPrefs(env.store, { enabled: true, voice: 'ALO.Leafa', sfx: 'GGO.AmuSphere', volume: 0.5 })
const api = await loadStartup()

await t('加载后不自动播（NoAuto），但 API 齐全', () => {
  assert.equal(typeof api.play, 'function')
  assert.equal(typeof api.still, 'function')
  assert.equal(env.audios.length, 0, '不应该有音频被创建')
})

await t('「播放一次」立刻用改过的新语音/音效（而不是页面加载时的快照）', async () => {
  /* 用户在设置里换成另一套 */
  setPrefs(env.store, { enabled: true, voice: 'SAO.Asuna', sfx: 'ALO.NerveGear', volume: 0.9 })
  api.play()
  /* 语音是同步起的；音效晚 620ms */
  await new Promise((r) => setTimeout(r, 80))
  assert.equal(api.config.voice, 'SAO.Asuna')
  assert.equal(api.config.sfx, 'ALO.NerveGear')
  assert.equal(api.config.volume, 0.9)

  await new Promise((r) => setTimeout(r, 800))
  const srcs = env.audios.map((a) => a.src)
  assert.equal(srcs.some((s) => s.includes('LinkStart.SAO.Asuna.wav')), true, '语音 URL：' + srcs.join(' | '))
  assert.equal(srcs.some((s) => s.includes('Startup.ALO.NerveGear.wav')), true, '音效 URL：' + srcs.join(' | '))
  assert.equal(srcs.some((s) => s.includes('ALO.Leafa')), false, '不该再出现旧语音')
  assert.equal(env.audios.every((a) => a.volume === 0.9 || a.volume < 0.9), true)
})

await t('音效设为 none 时只播语音', async () => {
  const before = env.audios.length
  setPrefs(env.store, { enabled: true, voice: 'SAO.Kirito', sfx: 'none', volume: 0.6 })
  api.play()
  await new Promise((r) => setTimeout(r, 900))
  const fresh = env.audios.slice(before).map((a) => a.src)
  assert.equal(fresh.some((s) => s.includes('LinkStart.SAO.Kirito.wav')), true)
  assert.equal(fresh.some((s) => s.includes('/Startup.')), false, '不该有音效：' + fresh.join(' | '))
})

await t('开关关掉后手动预览仍然播（force），但不会在加载时自动播', async () => {
  const before = env.audios.length
  setPrefs(env.store, { enabled: false, voice: 'SAO.Kirito', sfx: 'none', volume: 0.4 })
  api.play()
  await new Promise((r) => setTimeout(r, 120))
  assert.equal(env.audios.length > before, true, '预览应该出声')
})

console.log('PASS ' + pass.length + ' / ' + (pass.length + fails.length))
if (fails.length > 0) {
  console.log('FAILURES:')
  for (const f of fails) console.log('  - ' + f)
  process.exit(1)
}
process.exit(0)
