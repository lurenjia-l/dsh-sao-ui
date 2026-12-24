// Host 素材端点测试（真实文件系统 + 真实 Request/Response）。
// 运行：node test/host-api.test.mjs
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import {
  createAssetApi, ROUTE_PREFIX,
  startupSettingsOf, startupScriptOf, STARTUP_TOKEN,
} from '../index.js'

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

const tmpBases = []

// ---------- v51：素材全部随包 ----------
await t('state：不依赖素材目录，found:true / source=bundled', async () => {
  const api = createAssetApi({ autoCandidates: [] })
  const res = await api.handle(stateUrl({ need: 'Images/etc/hp-main.png,Images/etc/clock-bg.png' }))
  const data = await bodyJson(res)
  assert.equal(data.ok, true)
  assert.equal(data.found, true)
  assert.equal(data.root, null)
  assert.equal(data.source, 'bundled')
  assert.deepEqual(data.available, ['Images/etc/hp-main.png', 'Images/etc/clock-bg.png'])
  assert.equal(data.images.count, 12)
})

await t('state：默认清单 = 12 贴图 + 35 音频（47 个全部可用）', async () => {
  const api = createAssetApi({ autoCandidates: [] })
  const data = await bodyJson(await api.handle(stateUrl({})))
  assert.equal(data.available.length, 47)
  assert.equal(data.available.filter((rel) => rel.startsWith('Images/')).length, 12)
  assert.equal(data.available.filter((rel) => rel.startsWith('Sounds/')).length, 35)
  assert.equal(data.audio.count, 35)
  assert.equal(data.images.count, 12)
})

await t('state：字体缺失时退回系统字体（素材照常）', async () => {
  const api = createAssetApi({ fontFile: join(tmpdir(), 'sao-ui-no-such-font.otf') })
  const data = await bodyJson(await api.handle(stateUrl({ need: 'Images/etc/hp-main.png' })))
  assert.equal(data.found, true)
  assert.deepEqual(data.available, ['Images/etc/hp-main.png'])
  assert.equal(data.font.found, false)
})

await t('贴图：返回真实字节 + 正确 content-type', async () => {
  const api = createAssetApi({ autoCandidates: [] })
  const res = await api.handle(assetUrl({ p: 'Images/etc/hp-main.png', src: 'bundled' }))
  assert.equal(res.status, 200)
  assert.equal(res.headers.get('content-type'), 'image/png')
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff')
  assert.match(res.headers.get('cache-control'), /max-age/u)
  const buf = new Uint8Array(await res.arrayBuffer())
  assert.equal(buf.byteLength, 6462)
  assert.equal(buf[0], 0x89)
})

await t('dataurl=1 返回 data URL', async () => {
  const api = createAssetApi({ autoCandidates: [] })
  const res = await api.handle(assetUrl({ p: 'Images/etc/hp-main.png', src: 'bundled', dataurl: '1' }))
  const data = await bodyJson(res)
  assert.equal(data.ok, true)
  assert.match(data.dataUrl, /^data:image\/png;base64,/)
})

await t('贴图 HEAD：只回头 + 长度正确', async () => {
  const api = createAssetApi({ autoCandidates: [] })
  const res = await api.handle(assetUrl({ p: 'Images/etc/hp-main.png', src: 'bundled' }, { method: 'HEAD' }))
  assert.equal(res.status, 200)
  assert.equal(res.headers.get('content-length'), '6462')
  assert.equal((await res.arrayBuffer()).byteLength, 0)
})

// ---------- 清单外 / 旧路径必须被拒 ----------
await t('清单外贴图 → 403 bundled-image-not-allowed', async () => {
  const api = createAssetApi({ autoCandidates: [] })
  const res = await api.handle(assetUrl({ p: 'Images/etc/hp-main-ex.png', src: 'bundled' }))
  assert.equal(res.status, 403)
  assert.equal((await bodyJson(res)).reason, 'bundled-image-not-allowed')
})

await t('Images/background/btn.png 已移出白名单 → 403', async () => {
  const api = createAssetApi({ autoCandidates: [] })
  const res = await api.handle(assetUrl({ p: 'Images/background/btn.png', src: 'bundled' }))
  assert.equal(res.status, 403)
  assert.equal((await bodyJson(res)).reason, 'image-dir-not-allowed')
})

await t('src 参数被忽略（旧客户端的 src=theme 也读包内）', async () => {
  const api = createAssetApi({ autoCandidates: [] })
  const res = await api.handle(assetUrl({ p: 'Images/etc/hp-main.png', src: 'theme' }))
  assert.equal(res.status, 200)
  assert.equal((await res.arrayBuffer()).byteLength, 6462)
})

// ---------- 安全闸门 ----------
await t('路径穿越被拒（403）', async () => {
  const api = createAssetApi({ autoCandidates: [] })
  const res = await api.handle(assetUrl({ p: '../../etc/passwd', src: 'bundled' }))
  assert.equal(res.status, 403)
})

await t('盘符绝对路径被拒（403）', async () => {
  const api = createAssetApi({ autoCandidates: [] })
  const res = await api.handle(assetUrl({ p: 'E:\\Windows\\win.ini', src: 'bundled' }))
  assert.equal(res.status, 403)
})

await t('可执行扩展被拒（403）', async () => {
  const api = createAssetApi({ autoCandidates: [] })
  const res = await api.handle(assetUrl({ p: 'Images/etc/screenshot.exe', src: 'bundled' }))
  assert.equal(res.status, 403)
})

await t('非 GET/HEAD 被拒（405）', async () => {
  const api = createAssetApi({ autoCandidates: [] })
  const res = await api.handle(assetUrl({ p: 'Images/etc/hp-main.png', src: 'bundled' }, { method: 'POST' }))
  assert.equal(res.status, 405)
})

await t('未知子路径 404', async () => {
  const api = createAssetApi({ autoCandidates: [] })
  const res = await api.handle(new Request(BASE + '/nope'))
  assert.equal(res.status, 404)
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

// ---------- SAOUI 字体端点（v31 → v52：字体随包） ----------
function fontUrl(params, init) {
  return new Request(BASE + '/font?' + new URLSearchParams(params).toString(), init)
}

await t('字体：从插件包内读 SAOUI-Regular.otf', async () => {
  const api = createAssetApi({})
  const data = await bodyJson(await api.handle(fontUrl({ meta: '1' })))
  assert.equal(data.ok, true)
  assert.equal(data.found, true)
  assert.equal(data.bundled, true)
  assert.equal(data.size, 91052)
})

await t('字体字节：content-type=font/otf + nosniff + 可缓存', async () => {
  const api = createAssetApi({})
  const res = await api.handle(fontUrl({}))
  assert.equal(res.status, 200)
  assert.equal(res.headers.get('content-type'), 'font/otf')
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff')
  assert.match(res.headers.get('cache-control'), /max-age/u)
  assert.equal((await res.arrayBuffer()).byteLength, 91052)
})

await t('字体 HEAD：只回头不带体', async () => {
  const api = createAssetApi({})
  const res = await api.handle(fontUrl({}, { method: 'HEAD' }))
  assert.equal(res.status, 200)
  assert.equal(res.headers.get('content-length'), '91052')
  assert.equal((await res.arrayBuffer()).byteLength, 0)
})

await t('字体：文件缺失 → 404 no-font（退回系统字体）', async () => {
  const api = createAssetApi({ fontFile: join(tmpdir(), 'sao-ui-no-such-font.otf') })
  const res = await api.handle(fontUrl({}))
  assert.equal(res.status, 404)
  assert.equal((await bodyJson(res)).reason, 'no-font')
})

await t('字体：超过 512KB 的字体文件被忽略', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'sao-ui-bigfont-'))
  tmpBases.push(dir)
  const big = join(dir, 'big.otf')
  await writeFile(big, Buffer.alloc(600 * 1024, 9))
  const api = createAssetApi({ fontFile: big })
  const data = await bodyJson(await api.handle(fontUrl({ meta: '1' })))
  assert.equal(data.found, false)
})

await t('字体：state 里带 font.found', async () => {
  const ok = await bodyJson(await createAssetApi({}).handle(stateUrl({})))
  assert.equal(ok.font.found, true)
  const missing = await bodyJson(await createAssetApi({
    fontFile: join(tmpdir(), 'sao-ui-no-such-font.otf'),
  }).handle(stateUrl({})))
  assert.equal(missing.font.found, false)
})

// ---------- 启动画面端点（v34 → v50：语音/音效随包） ----------
function startupUrl(params) {
  return new Request(BASE + '/startup?' + new URLSearchParams(params).toString())
}

await t('startup meta：语音/音效列表来自随包清单，不依赖素材目录', async () => {
  const api = createAssetApi({ autoCandidates: [] })
  const data = await bodyJson(await api.handle(startupUrl({})))
  assert.equal(data.ok, true)
  assert.equal(data.voices.length, 9)
  assert.equal(data.voices.includes('SAO.Kirito'), true)
  assert.deepEqual(data.sfx, ['ALO.AmuSphere', 'ALO.NerveGear', 'GGO.AmuSphere', 'SAO.NerveGear'])
  assert.equal(data.startup.enabled, true)
  assert.equal(data.startup.voice, 'SAO.Kirito')
  assert.equal(data.startup.sfx, 'SAO.NerveGear')
  assert.equal(data.startup.sfxDelay, 620)
  assert.equal(data.root, null)
  assert.equal(data.audio.bundled, true)
  assert.equal(data.audio.count, 35)
  assert.equal(data.audio.dir, 'assets/audio')
  assert.equal(data.images.count, 12)
  assert.equal(data.images.dir, 'assets/images')
})

await t('startup meta：给 dir 也不改变列表（root 恒为 null）', async () => {
  const api = createAssetApi({ autoCandidates: [] })
  const data = await bodyJson(await api.handle(startupUrl({ dir: 'E:\\nope' })))
  assert.equal(data.root, null)
  assert.equal(data.voices.length, 9)
  assert.equal(data.sfx.length, 4)
})

await t('v54 startup?script=1：返回完整的启动脚本，供桌面版客户端兜底加载', async () => {
  const api = createAssetApi({ autoCandidates: [] })
  const res = await api.handle(startupUrl({ script: '1' }))
  assert.equal(res.status, 200)
  assert.match(res.headers.get('content-type') || '', /^text\/javascript/u)
  assert.equal(res.headers.get('cache-control'), 'no-store')
  const text = await res.text()
  assert.equal(text.includes(STARTUP_TOKEN), false)
  assert.match(text, /"enabled":true/u)
  assert.match(text, /api\.startAuto\s*=\s*function/u)
  assert.doesNotThrow(() => new Function(text))
})

await t('v54 startup?script=1：startup:false 也返回脚本（供预览），但配置里 enabled=false', async () => {
  const api = createAssetApi({ autoCandidates: [], startup: { ...startupSettingsOf({ startup: false }) } })
  const res = await api.handle(startupUrl({ script: '1' }))
  assert.equal(res.status, 200)
  const text = await res.text()
  assert.match(text, /"enabled":false/u)
})

await t('启动语音：/asset?src=bundled 取到真实 wav 字节 + 可缓存', async () => {
  const api = createAssetApi({ autoCandidates: [] })
  const res = await api.handle(assetUrl({ src: 'bundled', p: 'Sounds/LinkStart.SAO.Kirito.wav' }))
  assert.equal(res.status, 200)
  assert.equal(res.headers.get('content-type'), 'audio/wav')
  assert.match(res.headers.get('cache-control'), /max-age/u)
  assert.equal((await res.arrayBuffer()).byteLength, 176510)
})

await t('下潜音效：/asset?src=bundled 取到真实字节（688006）', async () => {
  const api = createAssetApi({ autoCandidates: [] })
  const res = await api.handle(assetUrl({ src: 'bundled', p: 'Sounds/Startup.SAO.NerveGear.wav' }))
  assert.equal(res.status, 200)
  assert.equal(res.headers.get('content-type'), 'audio/wav')
  assert.equal((await res.arrayBuffer()).byteLength, 688006)
})

await t('程序音效：PopupPanel / ProgramStart 也在包里', async () => {
  const api = createAssetApi({ autoCandidates: [] })
  const popup = await api.handle(assetUrl({ src: 'bundled', p: 'Sounds/PopupPanel.wav' }))
  const start = await api.handle(assetUrl({ src: 'bundled', p: 'Sounds/ProgramStart.wav' }))
  assert.equal(popup.status, 200)
  assert.equal(start.status, 200)
  assert.equal((await popup.arrayBuffer()).byteLength, 169040)
  assert.equal((await start.arrayBuffer()).byteLength, 729102)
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

// ---------- v50：包内音频源 + 外部音频根已移除 ----------
function bundledUrl(params, init) {
  return new Request(BASE + '/asset?' + new URLSearchParams(params).toString(), init)
}

await t('bundled：清单外文件 403（不是 404）', async () => {
  const api = createAssetApi({ autoCandidates: [] })
  const res = await api.handle(bundledUrl({ src: 'bundled', p: 'Sounds/Random.wav' }))
  assert.equal(res.status, 403)
  assert.equal((await bodyJson(res)).reason, 'bundled-sound-not-allowed')
})

await t('bundled：贴图与音频都收（同一份清单）', async () => {
  const api = createAssetApi({ autoCandidates: [] })
  const img = await api.handle(bundledUrl({ src: 'bundled', p: 'Images/etc/hp-main.png' }))
  const sound = await api.handle(bundledUrl({ src: 'bundled', p: 'Sounds/PopupPanel.wav' }))
  assert.equal(img.status, 200)
  assert.equal(sound.status, 200)
})

await t('bundled：HEAD 只回头，长度正确', async () => {
  const api = createAssetApi({ autoCandidates: [] })
  const res = await api.handle(bundledUrl({ src: 'bundled', p: 'Sounds/Ready.ALO.Welcome.wav' }, { method: 'HEAD' }))
  assert.equal(res.status, 200)
  assert.equal(res.headers.get('content-length'), '987942')
  assert.equal((await res.arrayBuffer()).byteLength, 0)
})

await t('src=app 已移除，但旧客户端仍能取到随包文件（按 bundled 处理）', async () => {
  const api = createAssetApi({ autoCandidates: [] })
  const res = await api.handle(bundledUrl({ src: 'app', p: 'Sounds/ProgramStart.wav' }))
  assert.equal(res.status, 200)
  assert.equal((await res.arrayBuffer()).byteLength, 729102)
})

await t('state：没有主题包时贴图与音频都可用', async () => {
  const api = createAssetApi({ autoCandidates: [] })
  const res = await api.handle(stateUrl({
    need: 'Images/etc/hp-main.png,Sounds/PopupPanel.wav,Sounds/ProgramStart.wav',
  }))
  const data = await bodyJson(res)
  assert.equal(data.found, true)
  assert.equal(data.root, null)
  assert.deepEqual(data.available, [
    'Images/etc/hp-main.png', 'Sounds/PopupPanel.wav', 'Sounds/ProgramStart.wav',
  ])
})

await t('state：不传 need 时默认清单 = 12 贴图 + 35 音频', async () => {
  const api = createAssetApi({ autoCandidates: [] })
  const data = await bodyJson(await api.handle(stateUrl({})))
  assert.equal(data.available.length, 47)
  assert.equal(data.available.filter((rel) => rel.startsWith('Images/')).length, 12)
  assert.equal(data.available.filter((rel) => rel.startsWith('Sounds/')).length, 35)
})

await t('state：dir 参数不影响随包素材', async () => {
  const api = createAssetApi({ autoCandidates: [] })
  const data = await bodyJson(await api.handle(stateUrl({
    dir: 'E:\\nope',
    need: 'Images/etc/hp-main.png,Sounds/PopupPanel.wav',
  })))
  assert.deepEqual(data.available, ['Images/etc/hp-main.png', 'Sounds/PopupPanel.wav'])
})

/* ---------------- v49.3：余额端点 ---------------- */
function balanceUrl(query = '') {
  return new Request(BASE + '/balance' + query)
}

await t('余额：没有 key、没有账号服务 → ok:false 且写清两条路的原因', async () => {
  const api = createAssetApi({ autoCandidates: [] })
  const res = await api.handle(balanceUrl())
  const data = await bodyJson(res)
  assert.equal(data.ok, false)
  assert.equal(data.code, 'BOTH_FAILED')
  assert.ok(data.reason.includes('未配置 DEEPSEEK_API_KEY'))
  assert.ok(data.reason.includes('没有账号服务'))
})

await t('余额：账号路（只登录账号）→ total = 充值 + 赠金', async () => {
  const api = createAssetApi({
    autoCandidates: [],
    services: () => ({
      account: {
        getBalance: async () => ({
          status: 'ready',
          value: [{ currency: 'CNY', balance: '12.345' }],
          bonusWallets: [{ currency: 'CNY', balance: '1' }],
        }),
      },
    }),
  })
  const data = await bodyJson(await api.handle(balanceUrl()))
  assert.equal(data.ok, true)
  assert.equal(data.source, 'account')
  assert.equal(data.currency, 'CNY')
  assert.equal(data.total, 13.345)
  assert.equal(data.recharge, 12.345)
  assert.equal(data.bonus, 1)
})

await t('余额：API key 优先；25s 缓存命中，refresh=1 穿透', async () => {
  let calls = 0
  const api = createAssetApi({
    autoCandidates: [],
    services: () => ({
      credentials: { resolve: async () => ({ value: 'sk-test' }) },
      account: { getBalance: async () => { throw new Error('不该走到账号路') } },
    }),
    fetch: async (url) => {
      calls++
      assert.equal(url, 'https://api.deepseek.com/user/balance')
      return new Response(JSON.stringify({
        balance_infos: [{ currency: 'CNY', total_balance: '7.5', granted_balance: '0', topped_up_balance: '7.5' }],
      }), { status: 200, headers: { 'content-type': 'application/json' } })
    },
  })
  const first = await bodyJson(await api.handle(balanceUrl()))
  assert.equal(first.ok, true)
  assert.equal(first.source, 'apikey')
  assert.equal(first.total, 7.5)
  assert.equal(calls, 1)

  const cached = await bodyJson(await api.handle(balanceUrl()))
  assert.equal(cached.ok, true)
  assert.equal(cached.cached, true)
  assert.equal(calls, 1)

  await bodyJson(await api.handle(balanceUrl('?refresh=1')))
  assert.equal(calls, 2)
})

await t('余额：key 路失败时退回账号路（两条路互不干扰）', async () => {
  const api = createAssetApi({
    autoCandidates: [],
    services: () => ({
      credentials: { resolve: async () => ({ value: 'sk-broken' }) },
      account: {
        getBalance: async () => ({
          status: 'ready',
          value: [{ currency: 'CNY', balance: '3' }],
          bonusWallets: [],
        }),
      },
    }),
    fetch: async () => new Response('nope', { status: 401 }),
  })
  const data = await bodyJson(await api.handle(balanceUrl()))
  assert.equal(data.ok, true)
  assert.equal(data.source, 'account')
  assert.equal(data.total, 3)
})

await t('余额：错误不缓存（下一次请求立即重试）', async () => {
  let calls = 0
  const api = createAssetApi({
    autoCandidates: [],
    services: () => ({
      credentials: { resolve: async () => ({ value: 'sk-x' }) },
    }),
    fetch: async () => { calls++; return new Response('down', { status: 503 }) },
  })
  const first = await bodyJson(await api.handle(balanceUrl()))
  assert.equal(first.ok, false)
  const second = await bodyJson(await api.handle(balanceUrl()))
  assert.equal(second.ok, false)
  assert.equal(calls, 2)
})

{
  const api = createAssetApi({}) // 用真实 AUTO_CANDIDATES
  const res = await api.handle(stateUrl({}))
  const data = await bodyJson(res)
  console.log('INFO 随包素材: available=' + (data.available ? data.available.length : 0)
    + '（12 贴图 + 35 音频）')
  console.log('INFO 字体: found=' + data.font.found + '（随包 SAOUI）')
}

for (const b of tmpBases) await rm(b, { recursive: true, force: true })

console.log('PASS ' + pass.length + ' / ' + (pass.length + fails.length))
if (fails.length > 0) {
  console.log('FAILURES:')
  for (const f of fails) console.log('  - ' + f)
  process.exit(1)
}
