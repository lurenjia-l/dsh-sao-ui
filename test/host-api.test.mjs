// Host 素材端点测试（真实文件系统 + 真实 Request/Response）。
// 运行：node test/host-api.test.mjs
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import {
  createAssetApi, ROUTE_PREFIX, AUTO_CANDIDATES,
  startupSettingsOf, startupScriptOf, STARTUP_TOKEN,
} from '../index.js'
import { NEEDED_ASSETS } from '../lib/whitelist.js'

const pass = []
const fails = []
async function t(name, fn) {
  try { await fn(); pass.push(name) } catch (e) { fails.push(name + ' :: ' + e.message) }
}

const BASE = 'http://127.0.0.1:1' + ROUTE_PREFIX

function stateUrl(params) {
  const q = new URLSearchParams(params)
  return new Request(BASE + '/state?' + q.toString())
}
function assetUrl(params, init) {
  const q = new URLSearchParams(params)
  return new Request(BASE + '/asset?' + q.toString(), init)
}
async function bodyJson(res) { return JSON.parse(await res.text()) }

// 造一个假素材根：只需要标志文件 hp-main.png（本版 ROOT_MARKER）
const tmpBases = []
async function makeFakeRoot({ oversized = false } = {}) {
  const base = await mkdtemp(join(tmpdir(), 'sao-ui-test-'))
  tmpBases.push(base)
  const root = join(base, 'com.gpbeta.theme.sao')
  await mkdir(join(root, 'Images', 'etc'), { recursive: true })
  const bytes = oversized ? Buffer.alloc(600 * 1024, 7) : Buffer.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3, 4])
  await writeFile(join(root, 'Images', 'etc', 'hp-main.png'), bytes)
  return root
}

const fakeRoot = await makeFakeRoot()
const oversizeRoot = await makeFakeRoot({ oversized: true })

// ---------- 降级路径（spec §1 / §4 明确要求实测） ----------
await t('无素材目录 → found:false 且不报错', async () => {
  const api = createAssetApi({ autoCandidates: [] })
  const res = await api.handle(stateUrl({ need: 'Images/etc/hp-main.png' }))
  const data = await bodyJson(res)
  assert.equal(data.ok, true)
  assert.equal(data.found, false)
  assert.equal(data.root, null)
  assert.deepEqual(data.available, [])
})

await t('无素材目录 → 取素材返回 404（客户端应走纯 CSS 形态）', async () => {
  const api = createAssetApi({ autoCandidates: [] })
  const res = await api.handle(assetUrl({ p: 'Images/etc/hp-main.png' }))
  assert.equal(res.status, 404)
})

// ---------- 有素材目录 ----------
await t('显式目录 → found:true / source=request / 列出可用素材', async () => {
  const api = createAssetApi({ autoCandidates: [] })
  const res = await api.handle(stateUrl({
    dir: fakeRoot,
    need: 'Images/etc/hp-main.png,Images/etc/clock-bg.png',
  }))
  const data = await bodyJson(res)
  assert.equal(data.found, true)
  assert.equal(data.source, 'request')
  assert.deepEqual(data.available, ['Images/etc/hp-main.png'])
})

await t('config.assetsDir 生效（客户端不传 dir 时）', async () => {
  const api = createAssetApi({ configured: fakeRoot, autoCandidates: [] })
  const res = await api.handle(stateUrl({ need: 'Images/etc/hp-main.png' }))
  const data = await bodyJson(res)
  assert.equal(data.found, true)
  assert.equal(data.source, 'config')
})

await t('返回真实字节 + 正确 content-type', async () => {
  const api = createAssetApi({ autoCandidates: [] })
  const res = await api.handle(assetUrl({ p: 'Images/etc/hp-main.png', dir: fakeRoot }))
  assert.equal(res.status, 200)
  assert.equal(res.headers.get('content-type'), 'image/png')
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff')
  const buf = new Uint8Array(await res.arrayBuffer())
  assert.equal(buf.byteLength, 8)
  assert.equal(buf[0], 0x89)
})

await t('dataurl=1 返回 data URL', async () => {
  const api = createAssetApi({ autoCandidates: [] })
  const res = await api.handle(assetUrl({ p: 'Images/etc/hp-main.png', dir: fakeRoot, dataurl: '1' }))
  const data = await bodyJson(res)
  assert.equal(data.ok, true)
  assert.match(data.dataUrl, /^data:image\/png;base64,/)
})

await t('HEAD 只回头不带体', async () => {
  const api = createAssetApi({ autoCandidates: [] })
  const res = await api.handle(assetUrl({ p: 'Images/etc/hp-main.png', dir: fakeRoot }, { method: 'HEAD' }))
  assert.equal(res.status, 200)
  assert.equal(res.headers.get('content-length'), '8')
  assert.equal((await res.arrayBuffer()).byteLength, 0)
})

// ---------- 本版收窄：旧素材必须被拒 ----------
await t('Images/background/btn.png 已移出白名单 → 403', async () => {
  const api = createAssetApi({ autoCandidates: [] })
  const res = await api.handle(assetUrl({ p: 'Images/background/btn.png', dir: fakeRoot }))
  assert.equal(res.status, 403)
  assert.equal((await bodyJson(res)).reason, 'image-dir-not-allowed')
})

await t('Images/etc/panel.png 已进入白名单（fakeRoot 里没有 → 404，不是 403）', async () => {
  const api = createAssetApi({ autoCandidates: [] })
  const res = await api.handle(assetUrl({ p: 'Images/etc/panel.png', dir: fakeRoot }))
  assert.equal(res.status, 404)
  assert.equal((await bodyJson(res)).reason, 'not-found')
})

// ---------- 安全闸门 ----------
await t('路径穿越被拒（403）', async () => {
  const api = createAssetApi({ autoCandidates: [] })
  const res = await api.handle(assetUrl({ p: '../../etc/passwd', dir: fakeRoot }))
  assert.equal(res.status, 403)
})

await t('盘符绝对路径被拒（403）', async () => {
  const api = createAssetApi({ autoCandidates: [] })
  const res = await api.handle(assetUrl({ p: 'E:\\Windows\\win.ini', dir: fakeRoot }))
  assert.equal(res.status, 403)
})

await t('v34：启动语音放行（fakeRoot 里没有该文件 → 404，不是 403）', async () => {
  const api = createAssetApi({ autoCandidates: [] })
  const res = await api.handle(assetUrl({ p: 'Sounds/LinkStart.SAO.Kirito.wav', dir: fakeRoot }))
  assert.equal(res.status, 404)
  assert.equal((await bodyJson(res)).reason, 'not-found')
})

await t('v35.1：Ready 放行（fakeRoot 里没有 → 404，不是 403）', async () => {
  const api = createAssetApi({ autoCandidates: [] })
  const res = await api.handle(assetUrl({ p: 'Sounds/Ready.SAO.Welcome.wav', dir: fakeRoot }))
  assert.equal(res.status, 404)
  assert.equal((await bodyJson(res)).reason, 'not-found')
})

await t('可执行扩展被拒（403）', async () => {
  const api = createAssetApi({ autoCandidates: [] })
  const res = await api.handle(assetUrl({ p: 'Images/etc/screenshot.exe', dir: fakeRoot }))
  assert.equal(res.status, 403)
})

await t('非 GET/HEAD 被拒（405）', async () => {
  const api = createAssetApi({ autoCandidates: [] })
  const res = await api.handle(assetUrl({ p: 'Images/etc/hp-main.png', dir: fakeRoot }, { method: 'POST' }))
  assert.equal(res.status, 405)
})

await t('未知子路径 404', async () => {
  const api = createAssetApi({ autoCandidates: [] })
  const res = await api.handle(new Request(BASE + '/nope'))
  assert.equal(res.status, 404)
})

await t('单文件超 512KB 被拒（413）', async () => {
  const api = createAssetApi({ autoCandidates: [] })
  const res = await api.handle(assetUrl({ p: 'Images/etc/hp-main.png', dir: oversizeRoot }))
  assert.equal(res.status, 413)
  assert.equal((await bodyJson(res)).reason, 'file-too-large')
})

// ---------- 壁纸端点 ----------
const wallRoot = await mkdtemp(join(tmpdir(), 'sao-ui-wall-'))
tmpBases.push(wallRoot)
const wallPng = join(wallRoot, 'wall.png')
const wallTxt = join(wallRoot, 'wall.txt')
await writeFile(wallPng, Buffer.from([0x89, 0x50, 0x4e, 0x47, 9, 9, 9, 9]))
await writeFile(wallTxt, 'not an image')

function wallUrl(params, init) {
  return new Request(BASE + '/wallpaper?' + new URLSearchParams(params).toString(), init)
}

await t('壁纸 meta：显式 path 命中', async () => {
  const api = createAssetApi({ autoCandidates: [], wallpaperCandidates: [] })
  const data = await bodyJson(await api.handle(wallUrl({ meta: '1', path: wallPng })))
  assert.equal(data.ok, true)
  assert.equal(data.found, true)
  assert.equal(data.type, 'image/png')
  assert.equal(data.url.startsWith(ROUTE_PREFIX + '/wallpaper?path='), true)
})

await t('壁纸字节：content-type / length 正确', async () => {
  const api = createAssetApi({ autoCandidates: [], wallpaperCandidates: [] })
  const res = await api.handle(wallUrl({ path: wallPng }))
  assert.equal(res.status, 200)
  assert.equal(res.headers.get('content-type'), 'image/png')
  assert.equal(res.headers.get('content-length'), '8')
})

await t('壁纸 HEAD：无 body，带长度', async () => {
  const api = createAssetApi({ autoCandidates: [], wallpaperCandidates: [] })
  const res = await api.handle(wallUrl({ path: wallPng }, { method: 'HEAD' }))
  assert.equal(res.status, 200)
  assert.equal(res.headers.get('content-length'), '8')
})

await t('壁纸：非图片扩展名被忽略', async () => {
  const api = createAssetApi({ autoCandidates: [], wallpaperCandidates: [] })
  const data = await bodyJson(await api.handle(wallUrl({ meta: '1', path: wallTxt })))
  assert.equal(data.found, false)
})

await t('壁纸：没有可用文件时 meta 返回 found:false（不是 500）', async () => {
  const api = createAssetApi({ autoCandidates: [], wallpaperCandidates: [join(wallRoot, 'missing.png')] })
  const res = await api.handle(wallUrl({ meta: '1' }))
  assert.equal(res.status, 200)
  assert.equal((await bodyJson(res)).found, false)
})

await t('壁纸：请求路径失效时回落到 config', async () => {
  const api = createAssetApi({
    autoCandidates: [],
    wallpaperCandidates: [],
    wallpaperPath: wallPng,
  })
  const data = await bodyJson(await api.handle(wallUrl({ meta: '1', path: join(wallRoot, 'nope.png') })))
  assert.equal(data.found, true)
  assert.equal(data.path, wallPng)
})

// ---------- SAOUI 字体端点（v31） ----------
// 假 SAO Utils 安装目录：<base>/SAO Utils 2/Packages/com.gpbeta.theme.sao + <base>/SAO Utils 2/Fonts/SAOUI-Regular.otf
async function makeFakeUtils({ font = true, fontBytes = 91052 } = {}) {
  const base = await mkdtemp(join(tmpdir(), 'sao-ui-utils-'))
  tmpBases.push(base)
  const root = join(base, 'SAO Utils 2', 'Packages', 'com.gpbeta.theme.sao')
  await mkdir(join(root, 'Images', 'etc'), { recursive: true })
  await writeFile(join(root, 'Images', 'etc', 'hp-main.png'), Buffer.from([0x89, 0x50, 0x4e, 0x47]))
  if (font) {
    await mkdir(join(base, 'SAO Utils 2', 'Fonts'), { recursive: true })
    await writeFile(join(base, 'SAO Utils 2', 'Fonts', 'SAOUI-Regular.otf'), Buffer.alloc(fontBytes, 9))
  }
  return root
}

function fontUrl(params, init) {
  return new Request(BASE + '/font?' + new URLSearchParams(params).toString(), init)
}

const utilsRoot = await makeFakeUtils()
const utilsNoFont = await makeFakeUtils({ font: false })
const utilsBigFont = await makeFakeUtils({ fontBytes: 600 * 1024 })

await t('字体：从主题包推导 SAO Utils Fonts/SAOUI-Regular.otf', async () => {
  const api = createAssetApi({ autoCandidates: [], fontCandidates: [] })
  const data = await bodyJson(await api.handle(fontUrl({ meta: '1', dir: utilsRoot })))
  assert.equal(data.ok, true)
  assert.equal(data.found, true)
  assert.match(data.path, /SAO Utils 2[\\/]Fonts[\\/]SAOUI-Regular\.otf$/u)
  assert.equal(data.size, 91052)
})

await t('字体字节：content-type=font/otf + nosniff + 可缓存', async () => {
  const api = createAssetApi({ autoCandidates: [], fontCandidates: [] })
  const res = await api.handle(fontUrl({ dir: utilsRoot }))
  assert.equal(res.status, 200)
  assert.equal(res.headers.get('content-type'), 'font/otf')
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff')
  assert.match(res.headers.get('cache-control'), /max-age/u)
})

await t('字体 HEAD：只回头不带体', async () => {
  const api = createAssetApi({ autoCandidates: [], fontCandidates: [] })
  const res = await api.handle(fontUrl({ dir: utilsRoot }, { method: 'HEAD' }))
  assert.equal(res.status, 200)
  assert.equal(res.headers.get('content-length'), '91052')
  assert.equal((await res.arrayBuffer()).byteLength, 0)
})

await t('字体：安装目录里没有字体 → 404 no-font（退回系统字体）', async () => {
  const api = createAssetApi({ autoCandidates: [], fontCandidates: [] })
  const res = await api.handle(fontUrl({ dir: utilsNoFont }))
  assert.equal(res.status, 404)
  assert.equal((await bodyJson(res)).reason, 'no-font')
})

await t('字体：超过 512KB 的字体文件被忽略', async () => {
  const api = createAssetApi({ autoCandidates: [], fontCandidates: [] })
  const data = await bodyJson(await api.handle(fontUrl({ meta: '1', dir: utilsBigFont })))
  assert.equal(data.found, false)
})

await t('字体：config.fontPath 显式指定文件', async () => {
  const api = createAssetApi({
    autoCandidates: [],
    fontCandidates: [],
    fontPath: join(utilsRoot, '..', '..', 'Fonts', 'SAOUI-Regular.otf'),
  })
  const data = await bodyJson(await api.handle(fontUrl({ meta: '1' })))
  assert.equal(data.found, true)
})

await t('字体：state 里带 font.found', async () => {
  const api = createAssetApi({ autoCandidates: [], fontCandidates: [] })
  const data = await bodyJson(await api.handle(stateUrl({ dir: utilsRoot })))
  assert.equal(data.font.found, true)
})

// ---------- 启动画面端点（v34） ----------
async function makeVoiceRoot() {
  const base = await mkdtemp(join(tmpdir(), 'sao-ui-voice-'))
  tmpBases.push(base)
  const root = join(base, 'com.gpbeta.theme.sao')
  await mkdir(join(root, 'Images', 'etc'), { recursive: true })
  await mkdir(join(root, 'Sounds'), { recursive: true })
  await writeFile(join(root, 'Images', 'etc', 'hp-main.png'), Buffer.from([0x89, 0x50, 0x4e, 0x47]))
  await writeFile(join(root, 'Sounds', 'LinkStart.SAO.Kirito.wav'), Buffer.alloc(176510, 1))
  await writeFile(join(root, 'Sounds', 'LinkStart.ALO.Asuna.wav'), Buffer.alloc(194086, 1))
  await writeFile(join(root, 'Sounds', 'Startup.SAO.NerveGear.wav'), Buffer.alloc(688006, 1))
  await writeFile(join(root, 'Sounds', 'Startup.GGO.AmuSphere.wav'), Buffer.alloc(776206, 1))
  await writeFile(join(root, 'Sounds', 'Ready.SAO.Welcome.wav'), Buffer.alloc(352846, 1))
  await writeFile(join(root, 'Sounds', 'Feedback.SAO.Click.wav'), Buffer.alloc(88246, 1))
  return root
}

const voiceRoot = await makeVoiceRoot()

function startupUrl(params) {
  return new Request(BASE + '/startup?' + new URLSearchParams(params).toString())
}

await t('startup meta：列出本机实际存在的 LinkStart 语音（不含 Ready / Feedback）', async () => {
  const api = createAssetApi({ autoCandidates: [] })
  const data = await bodyJson(await api.handle(startupUrl({ dir: voiceRoot })))
  assert.equal(data.ok, true)
  assert.deepEqual(data.voices, ['ALO.Asuna', 'SAO.Kirito'])
  assert.equal(data.startup.enabled, true)
  assert.equal(data.startup.voice, 'SAO.Kirito')
})

await t('startup meta：列出本机实际存在的 Startup 加载音效', async () => {
  const api = createAssetApi({ autoCandidates: [] })
  const data = await bodyJson(await api.handle(startupUrl({ dir: voiceRoot })))
  assert.deepEqual(data.sfx, ['GGO.AmuSphere', 'SAO.NerveGear'])
  assert.equal(data.startup.sfx, 'SAO.NerveGear')
  assert.equal(data.startup.sfxDelay, 620)
})

await t('startup meta：加载音效文件可经 /asset 取到 wav 字节', async () => {
  const api = createAssetApi({ autoCandidates: [] })
  const res = await api.handle(assetUrl({ p: 'Sounds/Startup.SAO.NerveGear.wav', dir: voiceRoot }))
  assert.equal(res.status, 200)
  assert.equal(res.headers.get('content-type'), 'audio/wav')
  assert.equal((await res.arrayBuffer()).byteLength, 688006)
})

await t('startup meta：没有素材目录时 voices 为空但不报错', async () => {
  const api = createAssetApi({ autoCandidates: [] })
  const res = await api.handle(startupUrl({}))
  assert.equal(res.status, 200)
  const data = await bodyJson(res)
  assert.equal(data.ok, true)
  assert.deepEqual(data.voices, [])
  assert.equal(data.root, null)
})

await t('startup meta：voice 文件可经 /asset 取到 wav 字节', async () => {
  const api = createAssetApi({ autoCandidates: [] })
  const res = await api.handle(assetUrl({ p: 'Sounds/LinkStart.SAO.Kirito.wav', dir: voiceRoot }))
  assert.equal(res.status, 200)
  assert.equal(res.headers.get('content-type'), 'audio/wav')
  assert.equal((await res.arrayBuffer()).byteLength, 176510)
})

await t('startupSettingsOf：默认值与夹取', () => {
  const a = startupSettingsOf({})
  assert.equal(a.enabled, true)
  assert.equal(a.voice, 'SAO.Kirito')
  assert.equal(a.sfx, 'SAO.NerveGear')
  assert.equal(a.volume, 0.7)
  assert.equal(a.sfxDelay, 620)
  const b = startupSettingsOf({ startup: false, startupVoice: '  ', startupVolume: 9, startupSfx: 'none', startupSfxDelay: 9999 })
  assert.equal(b.enabled, false)
  assert.equal(b.voice, 'SAO.Kirito')
  assert.equal(b.volume, 1)
  assert.equal(b.sfx, 'none')
  assert.equal(b.sfxDelay, 3000)
})

await t('startupScriptOf：配置被替换进脚本、占位符不再出现', () => {
  const text = startupScriptOf({ enabled: false, voice: 'ALO.Asuna', volume: 0.2, sceneMs: 1, totalMs: 2 })
  assert.equal(text.includes(STARTUP_TOKEN), false)
  assert.match(text, /"voice":"ALO\.Asuna"/u)
  assert.match(text, /"enabled":false/u)
})

// ---------- v36：第二个素材根（程序自带 Sounds） ----------
async function makeFakeApp() {
  const base = await mkdtemp(join(tmpdir(), 'sao-ui-app-'))
  tmpBases.push(base)
  const sounds = join(base, 'SAO Utils 2', 'Sounds')
  await mkdir(sounds, { recursive: true })
  await writeFile(join(sounds, 'FeedbackClick.wav'), Buffer.alloc(52616, 3))
  await writeFile(join(sounds, 'PopupPanel.wav'), Buffer.alloc(165370, 4))
  await writeFile(join(sounds, 'ProgramStart.wav'), Buffer.alloc(729102, 5))
  // 同目录下放一个不该被读到的文件
  await writeFile(join(sounds, 'notes.txt'), 'secret')
  return { base, sounds }
}

const fakeApp = await makeFakeApp()
const fakeAppThemeRoot = join(fakeApp.base, 'SAO Utils 2', 'Packages', 'com.gpbeta.theme.sao')
await mkdir(join(fakeAppThemeRoot, 'Images', 'etc'), { recursive: true })
await writeFile(join(fakeAppThemeRoot, 'Images', 'etc', 'hp-main.png'), Buffer.from([0x89, 0x50]))

function appAssetUrl(params, init) {
  return new Request(BASE + '/asset?' + new URLSearchParams(params).toString(), init)
}

await t('app 根：从主题包根往上两级推导出 Sounds/', async () => {
  const api = createAssetApi({ autoCandidates: [] })
  const res = await api.handle(appAssetUrl({ src: 'app', p: 'Sounds/ProgramStart.wav', dir: fakeAppThemeRoot }))
  assert.equal(res.status, 200)
  assert.equal(res.headers.get('content-type'), 'audio/wav')
  assert.equal((await res.arrayBuffer()).byteLength, 729102)
})

await t('app 根：config.appSoundsDir 显式指定', async () => {
  const api = createAssetApi({ autoCandidates: [], appSoundsDir: fakeApp.sounds })
  const res = await api.handle(appAssetUrl({ src: 'app', p: 'Sounds/PopupPanel.wav' }))
  assert.equal(res.status, 200)
  assert.equal((await res.arrayBuffer()).byteLength, 165370)
})

await t('app 根：不收 txt（403 app-sound-not-allowed）', async () => {
  const api = createAssetApi({ autoCandidates: [], appSoundsDir: fakeApp.sounds })
  const res = await api.handle(appAssetUrl({ src: 'app', p: 'Sounds/notes.txt' }))
  assert.equal(res.status, 403)
})

await t('app 根：拒绝 Images 路径（403 app-only-sounds）', async () => {
  const api = createAssetApi({ autoCandidates: [], appSoundsDir: fakeApp.sounds })
  const res = await api.handle(appAssetUrl({ src: 'app', p: 'Images/etc/hp-main.png' }))
  assert.equal(res.status, 403)
  assert.equal((await bodyJson(res)).reason, 'app-only-sounds')
})

await t('app 根：目录不存在 → 404 no-app-sound-root', async () => {
  const api = createAssetApi({ autoCandidates: [], appSoundsDir: join(fakeApp.base, 'nope') })
  const res = await api.handle(appAssetUrl({ src: 'app', p: 'Sounds/PopupPanel.wav' }))
  assert.equal(res.status, 404)
  assert.equal((await bodyJson(res)).reason, 'no-app-sound-root')
})

await t('theme 根仍然拒 ProgramStart（同一路径、不同根）', async () => {
  const api = createAssetApi({ autoCandidates: [] })
  const res = await api.handle(assetUrl({ p: 'Sounds/ProgramStart.wav', dir: fakeRoot }))
  assert.equal(res.status, 403)
})

{
  const api = createAssetApi({}) // 用真实 AUTO_CANDIDATES
  const res = await api.handle(stateUrl({}))
  const data = await bodyJson(res)
  console.log('INFO 本机自动探测: found=' + data.found + ' source=' + data.source
    + ' available=' + (data.available ? data.available.length : 0) + '/' + NEEDED_ASSETS.length)
  console.log('INFO 候选路径: ' + AUTO_CANDIDATES[0])
  if (data.found) console.log('INFO 实际根目录: ' + data.root)
}

for (const b of tmpBases) await rm(b, { recursive: true, force: true })

console.log('PASS ' + pass.length + ' / ' + (pass.length + fails.length))
if (fails.length > 0) {
  console.log('FAILURES:')
  for (const f of fails) console.log('  - ' + f)
  process.exit(1)
}
