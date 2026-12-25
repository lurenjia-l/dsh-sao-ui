/**
 * dsh-sao-ui — Host 半
 *
 * 职责很窄：把插件包内的**贴图、音频与字体**通过一个 HTTP 前缀路由暴露给同源的 Web 客户端。
 * 所有 UI 都在 client.js。
 *
 * v52 起贴图（12 张，`assets/images/`）、音频（35 个，`assets/audio/`）与 SAOUI 字体
 * （`assets/fonts/`）全部随插件打包，经 `/asset?src=bundled` 与 `/font` 从包内下发，
 * 不再读本机 SAO Utils 目录；文件缺失时客户端退回纯 CSS / 静音 / 系统字体。
 *
 * v37 起同一个前缀下还挂了**Wallpaper Engine 壁纸库**（`/we`、`/we/media`）。
 * v48 起 Host 额外起一个只监听回环的**媒体源**：Scene 渲染页、WebWallGL 引擎与整份壁纸
 * 目录（`scene.pkg` 走 Range/206），客户端据此把 Scene 实时渲染出来；视频 / 图片 /
 * 幻灯片仍走应用源。壁纸仍然一个字节都不打包（见 lib/wallpaper-engine.js）。
 *
 * 之所以用 HTTP 路由而不是包内 RPC：本版本的打包插件没有可用的
 * `harness.handle` / `host.call`（那是动态插件求值器的 builtin），
 * 而 `webServer.register` 是文档化的 Host 侧对外通道。详见 docs/DOM-NOTES.md 与 REPORT.md。
 */
import { readFileSync, statSync } from 'node:fs'
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises'
import { extname, isAbsolute, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

import {
  classify,
  contentTypeOf,
  checkFileSize,
  NEEDED_ASSETS,
  MAX_SOUND_BYTES,
} from './lib/whitelist.js'
import {
  AUDIO_DIR,
  AUDIO_FILES,
  audioFileNameOf,
  bundledSfx,
  bundledVoices,
} from './lib/audio-manifest.js'
import {
  IMAGE_DIR,
  IMAGE_FILES,
  imageRelOf,
} from './lib/image-manifest.js'
import { createWallpaperEngineApi } from './lib/wallpaper-engine.js'
import { readImageSize } from './lib/media-size.js'

export const name = 'dsh-sao-ui'

/** 插件根目录（dev 工作区 / 已安装包都指向 index.js 所在目录）。 */
const PLUGIN_DIR = fileURLToPath(new URL('.', import.meta.url))

/** 路由前缀。指向客户端可见的素材端点。 */
export const ROUTE_PREFIX = '/sao-ui-assets'

/* ================================================================ *
 * 余额查询（v49.3）
 *
 * 照「小鲸鱼」挂件那套：Host 主动去要余额，前端定时轮询 + 点击强制刷新。
 *   ① 优先用 DSH 凭据里的 DEEPSEEK_API_KEY 打 https://api.deepseek.com/user/balance；
 *   ② 没有 key（或 key 路失败）时退回 DSH 账号服务 `deepseekAccount.getBalance()`，
 *      只登录账号、没配 key 的用户也能看到余额；
 *   ③ 结果缓存 25s，避免前端轮询把平台接口打爆；force（?refresh=1）穿透缓存。
 * 两条路都失败时**不缓存错误**，下一次请求立刻重试。
 * ================================================================ */
const BALANCE_URL = 'https://api.deepseek.com/user/balance'
const BALANCE_TTL_MS = 25 * 1000
const BALANCE_TIMEOUT_MS = 8000

/** 客户端默认会索取的素材清单（与 prototype 用到的贴图/音效对应）。 */
export { NEEDED_ASSETS }

/* ================================================================ *
 * SAO UI 字体（v31，v52 起随包）
 *
 * 时钟/血条/窗框标题的「刀剑神域感」有一半来自 SAO Utils 的拉丁字体
 * （SAOUI-Regular.otf）。v52 起字体也复制进插件包：
 *
 *   <插件根>/assets/fonts/SAOUI-Regular.otf
 *
 * 不再读取用户本机的 SAO Utils 安装目录；文件缺失时客户端退回系统字体。
 * ================================================================ */
export const FONT_FILE = 'SAOUI-Regular.otf'
export const FONT_MAX_BYTES = 512 * 1024
export const FONT_TYPE = 'font/otf'
export const FONT_DIR = 'assets/fonts'
const FONT_PATH = resolve(PLUGIN_DIR, ...FONT_DIR.split('/'), FONT_FILE)

/* ================================================================ *
 * Link Start 启动画面（v34）
 *
 * `startup.js` 是一段无依赖的浏览器脚本，由 Host 通过官方的
 * `webserver/index-inject` 钩子注入到 index.html 的 <head>，早于 React 与所有
 * 客户端模块执行 —— 这是唯一能在「首帧之前」盖住页面的位置（客户端插件挂上时
 * 界面已经画出来了，动画只能从头补一帧白，会闪）。
 *
 * 注入的都是本包内的自有代码；启动语音 / 下潜音效（v50 起）也随包放在
 * `assets/audio/Sounds/`，经 `/asset?src=bundled` 读取，不再依赖本机素材目录。
 * ================================================================ */

export const STARTUP_FILE = fileURLToPath(new URL('./startup.js', import.meta.url))
export const STARTUP_TOKEN = '"__SAO_STARTUP_CONFIG_JSON__"'

export const DEFAULT_STARTUP = {
  enabled: true,
  voice: 'SAO.Kirito',
  sfx: 'SAO.NerveGear',
  volume: 0.7,
  sfxDelay: 620,
  sceneMs: 4400,
  totalMs: 4700,
}

/**
 * 合并插件配置里的启动项。
 * @param {Record<string, unknown>} config 插件配置（cordis.patch.yml 的 config）
 */
export function startupSettingsOf(config = {}) {
  const enabled = typeof config.startup === 'boolean' ? config.startup : DEFAULT_STARTUP.enabled
  const voice = typeof config.startupVoice === 'string' && config.startupVoice.trim() !== ''
    ? config.startupVoice.trim()
    : DEFAULT_STARTUP.voice
  const sfx = typeof config.startupSfx === 'string' && config.startupSfx.trim() !== ''
    ? config.startupSfx.trim()
    : DEFAULT_STARTUP.sfx
  const rawVolume = typeof config.startupVolume === 'number' ? config.startupVolume : DEFAULT_STARTUP.volume
  const volume = Number.isFinite(rawVolume) ? Math.max(0, Math.min(1, rawVolume)) : DEFAULT_STARTUP.volume
  const rawDelay = typeof config.startupSfxDelay === 'number' ? config.startupSfxDelay : DEFAULT_STARTUP.sfxDelay
  const sfxDelay = Number.isFinite(rawDelay) ? Math.max(0, Math.min(3000, rawDelay)) : DEFAULT_STARTUP.sfxDelay
  return { enabled, voice, sfx, volume, sfxDelay, sceneMs: DEFAULT_STARTUP.sceneMs, totalMs: DEFAULT_STARTUP.totalMs }
}

/** startup.js 的正文缓存：只在文件 mtime 变化时重读（原地改脚本后刷新即生效）。 */
let cachedStartup = { mtimeMs: 0, text: '' }

/**
 * 取 startup.js 正文并把配置嵌进去。
 * @param {ReturnType<typeof startupSettingsOf>} settings
 * @returns {string}
 */
export function startupScriptOf(settings) {
  const info = statSync(STARTUP_FILE)
  if (cachedStartup.text === '' || info.mtimeMs !== cachedStartup.mtimeMs) {
    cachedStartup = { mtimeMs: info.mtimeMs, text: readFileSync(STARTUP_FILE, 'utf8') }
  }
  const json = JSON.stringify(settings)
  // 用函数替换，避免 JSON 里的 `$&` 之类被当成替换模式
  return cachedStartup.text.replace(STARTUP_TOKEN, () => json)
}

/* ================================================================ *
 * 壁纸
 *
 * 浏览器页面是 http://127.0.0.1 提供的，读不到 file:// 本地图片，所以壁纸也必须
 * 走 Host 路由。与 SAO 素材不同，壁纸是**用户自己的文件**，不打包、不分发。
 *
 * 安全边界（这条路由和素材路由一样不走 401 鉴权，只监听本机回环）：
 *   - 只接受图片扩展名（png/jpg/jpeg/webp/gif/avif/bmp）
 *   - 单文件 ≤ 32MB
 *   - 只读文件，不做任何写操作
 * 解析顺序：请求参数 path → 插件配置 wallpaperPath → 候选列表（v49 起为空）。
 * 没有就纯透明，不报错。
 * ================================================================ */

/** 随包音频根：`<插件根>/assets/audio`。 */
const AUDIO_ROOT = resolve(PLUGIN_DIR, ...AUDIO_DIR.split('/'))

/** 随包贴图根：`<插件根>/assets/images`。 */
const IMAGE_ROOT = resolve(PLUGIN_DIR, ...IMAGE_DIR.split('/'))

/**
 * 随包素材的磁盘路径。只接受两份清单里的相对路径，
 * 并且再过一次 containedPath，防止任何拼接逃逸。
 * @param {string} rel
 * @returns {string | undefined}
 */
function bundledAssetPath(rel) {
  const image = imageRelOf(rel)
  if (image !== undefined) return containedPath(IMAGE_ROOT, image.split('/'))
  const audio = audioFileNameOf(rel)
  if (audio !== undefined) return containedPath(AUDIO_ROOT, ['Sounds', audio])
  return undefined
}

/**
 * 本地壁纸的自动候选（v49 起**故意为空**）。
 *
 * 旧版会兜底到插件包同级的「测试壁纸.png」/ 原型壁纸，结果用户在设置页看到一张
 * 自己从没选过的图被当成"已加载"。现在本地壁纸只认两条来源：
 *   1. 插件配置 `wallpaperPath`
 *   2. 设置页「本地壁纸」里用户手填的绝对路径
 * 都没有就是没有（纯 SAO 覆盖层 + 宿主底色），不再替用户做决定。
 */
export const WALLPAPER_CANDIDATES = []

export const WALLPAPER_MAX_BYTES = 32 * 1024 * 1024

const WALLPAPER_TYPES = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.avif': 'image/avif',
  '.bmp': 'image/bmp',
}

/**
 * 找一张可用的壁纸。
 * @param {{ requested?: string, configured?: string, candidates?: string[] }} options
 * @returns {Promise<{ path: string, size: number, type: string } | undefined>}
 */
async function resolveWallpaper({ requested, configured, candidates }) {
  const list = []
  for (const value of [requested, configured]) {
    if (typeof value === 'string' && value.trim() !== '') list.push(value.trim())
  }
  for (const value of candidates ?? []) list.push(value)

  for (const candidate of list) {
    let full
    try {
      full = isAbsolute(candidate) ? candidate : resolve(candidate)
    } catch {
      continue
    }
    if (full.includes('\0')) continue
    const ext = extname(full).toLowerCase()
    if (!(ext in WALLPAPER_TYPES)) continue
    let info
    try {
      info = await stat(full)
    } catch {
      continue
    }
    if (!info.isFile()) continue
    if (info.size <= 0 || info.size > WALLPAPER_MAX_BYTES) continue
    return { path: full, size: info.size, type: WALLPAPER_TYPES[ext] }
  }
  return undefined
}

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
    },
  })
}

function text(body, status) {
  return new Response(body, {
    status,
    headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' },
  })
}

/**
 * 把白名单相对路径拼成绝对路径，并再次确认落在根目录内（防符号链接/拼接逃逸）。
 * @returns {string | undefined}
 */
function containedPath(root, segments) {
  const full = resolve(join(root, ...segments))
  const withSep = root.endsWith(sep) ? root : root + sep
  if (full !== root && !full.startsWith(withSep)) return undefined
  return full
}

function limitsOf() {
  return {
    maxFileBytes: 512 * 1024,
    maxSoundBytes: MAX_SOUND_BYTES,
    maxTotalBytes: 4 * 1024 * 1024,
  }
}

/**
 * 素材端点实现。独立成工厂函数是为了让字体/壁纸路径可被测试注入。
 * @param {{ fontFile?: string }} options
 */
export function createAssetApi(options = {}) {
  const wallpaperPath = typeof options.wallpaperPath === 'string' ? options.wallpaperPath : ''
  const wallpaperCandidates = Array.isArray(options.wallpaperCandidates)
    ? options.wallpaperCandidates
    : WALLPAPER_CANDIDATES
  /* 字体默认读包内文件；测试可传一个不存在的路径模拟「字体缺失」。 */
  const fontFile = typeof options.fontFile === 'string' && options.fontFile.trim() !== ''
    ? resolve(options.fontFile.trim())
    : FONT_PATH
  const startup = options.startup && typeof options.startup === 'object'
    ? options.startup
    : DEFAULT_STARTUP
  /* v49.3：余额查询要用的宿主服务（apply 里注入；测试可传假对象）。 */
  const services = typeof options.services === 'function' ? options.services : () => ({})
  /* v49.3：可注入的 fetch（单测不联网）。 */
  const fetchImpl = typeof options.fetch === 'function' ? options.fetch : globalThis.fetch
  /** v49.3：余额缓存（每个 api 实例一份，单测互不影响）。 */
  let balanceCache = { at: 0, body: null }

  /**
   * Wallpaper Engine 壁纸库（v37）。
   * 与「一张图片」的 /wallpaper 路由并存：那边读单个文件，这边是一个可浏览的库
   * （动态壁纸的 mp4 能播，scene 类只能拿 preview.jpg 当静帧）。
   * 测试可以注入 `options.wallpaperEngine` 直接换掉整条实现。
   */
  const weApi = options.wallpaperEngine && typeof options.wallpaperEngine.handle === 'function'
    ? options.wallpaperEngine
    : createWallpaperEngineApi({
      configured: typeof options.wallpaperEngineDir === 'string' ? options.wallpaperEngineDir : '',
      defaults: Array.isArray(options.wallpaperEngineRoots) ? options.wallpaperEngineRoots : undefined,
      /* v39：WE 安装目录（-control openWallpaper 用它真渲染 scene） */
      wallpaperEnginePath: typeof options.wallpaperEnginePath === 'string' ? options.wallpaperEnginePath : '',
      /* v48：Scene 实时渲染引擎（WebWallGL）。留空 = 随包副本 → 已安装 npm 包 */
      webwallglPath: typeof options.webwallglPath === 'string' ? options.webwallglPath : '',
      ...(typeof options.spawn === 'function' ? { spawn: options.spawn } : {}),
    })

  /**
   * 壁纸端点。
   *   GET /wallpaper?meta=1[&path=]  → { ok, found, path?, url?, size?, type? }
   *   GET /wallpaper[?path=]         → 图片字节（HEAD 同）
   */
  async function handleWallpaper(url, request) {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return new Response(null, { status: 405, headers: { allow: 'GET, HEAD' } })
    }
    const wanted = url.searchParams.get('path') || ''
    const meta = url.searchParams.get('meta') === '1'
    const found = await resolveWallpaper({
      requested: wanted,
      configured: wallpaperPath,
      candidates: wallpaperCandidates,
    })
    if (found === undefined) {
      if (meta) return json({ ok: true, found: false })
      return json({ ok: false, reason: 'no-wallpaper' }, 404)
    }
    const assetUrl = ROUTE_PREFIX + '/wallpaper?path=' + encodeURIComponent(found.path)
    if (meta) {
      /* v38：顺带给出真实像素尺寸，客户端据此决定铺满还是"完整+模糊底"。 */
      const size = await readImageSize(found.path)
      return json({
        ok: true,
        found: true,
        path: found.path,
        size: found.size,
        type: found.type,
        width: size === undefined ? null : size.width,
        height: size === undefined ? null : size.height,
        url: assetUrl,
      })
    }
    let bytes
    try {
      bytes = await readFile(found.path)
    } catch {
      return json({ ok: false, reason: 'read-failed' }, 500)
    }
    const headers = {
      'content-type': found.type,
      'content-length': String(bytes.byteLength),
      'x-content-type-options': 'nosniff',
      // 壁纸通常几 MB：允许浏览器自己缓存，避免每次刷新都重读磁盘。
      'cache-control': 'private, max-age=300',
    }
    if (request.method === 'HEAD') return new Response(null, { status: 200, headers })
    return new Response(bytes, { status: 200, headers })
  }

  /**
   * 包内 SAOUI 字体信息；文件缺失或超过上限时返回 undefined。
   * @returns {Promise<{ path: string, size: number } | undefined>}
   */
  async function fontInfo() {
    try {
      const info = await stat(fontFile)
      if (!info.isFile() || info.size <= 0 || info.size > FONT_MAX_BYTES) return undefined
      return { path: fontFile, size: info.size }
    } catch {
      return undefined
    }
  }

  /**
   * SAOUI 字体端点（v52 起从插件包内读）。
   *   GET /font?meta=1 → { ok, found, size?, bundled }
   *   GET /font         → 字体字节（HEAD 同）
   */
  async function handleFont(url, request) {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return new Response(null, { status: 405, headers: { allow: 'GET, HEAD' } })
    }
    const meta = url.searchParams.get('meta') === '1'
    const found = await fontInfo()
    if (found === undefined) {
      if (meta) return json({ ok: true, found: false, bundled: true })
      return json({ ok: false, reason: 'no-font' }, 404)
    }
    const headers = {
      'content-type': FONT_TYPE,
      'content-length': String(found.size),
      'x-content-type-options': 'nosniff',
      'cache-control': 'private, max-age=86400',
    }
    if (meta) return json({ ok: true, found: true, size: found.size, bundled: true })
    let bytes
    try {
      bytes = await readFile(found.path)
    } catch {
      return json({ ok: false, reason: 'read-failed' }, 500)
    }
    if (request.method === 'HEAD') return new Response(null, { status: 200, headers })
    return new Response(bytes, { status: 200, headers })
  }

  /**
   * 客户端诊断落盘：POST /sao-ui-assets/debug（同源、只在回环上监听）。
   * 写 <工作区>/.debug/client-dump.json —— 排查「右栏能不能拖 / 页签能不能弹出」时
   * 让页面自己把 DOM 事实送过来，不用用户开控制台。
   */
  async function handleDebug(request) {
    if (request.method !== 'POST') return json({ ok: false, reason: 'method' }, 405)
    let body = ''
    try {
      body = await request.text()
    } catch {
      return json({ ok: false, reason: 'body' }, 400)
    }
    if (body.length > 400000) return json({ ok: false, reason: 'too-large' }, 413)
    let payload = null
    try {
      payload = JSON.parse(body)
    } catch {
      payload = { raw: body.slice(0, 20000) }
    }
    const dir = resolve(PLUGIN_DIR, '..', '.debug')
    const file = join(dir, 'client-dump.json')
    try {
      await mkdir(dir, { recursive: true })
      await writeFile(file, JSON.stringify({ at: new Date().toISOString(), payload }, null, 2), 'utf8')
    } catch (error) {
      return json({ ok: false, reason: 'write-failed', message: String(error && error.message) }, 500)
    }
    return json({ ok: true, file })
  }

  /**
   * 启动画面元数据（v51：语音 / 音效随包，列表直接来自 lib/audio-manifest.js）。
   *   GET /startup?meta=1 → { ok, startup, voices, sfx, audio, images }
   *
   * 客户端设置页靠它列出可选的启动语音 / 加载音效。只要插件装上了，
   * 9 条语音和 4 种下潜音就都在包里。
   */
  async function handleStartup(url) {
    /*
     * v54：桌面版 0.3 的自定义协议页面不经过 WebServer 的 index 渲染，
     * 首屏的 `webserver/index-inject` 又只在 Host 启动早期采集一次 —— 插件
     * 监听挂上时可能已经错过采集，页面里就没有 window.__saoStartup。
     *
     * 因此额外提供完整脚本的端点，由客户端在启动早期自己加载；脚本正文与
     * <head> 注入用的完全同一份（startupScriptOf），配置也在此时现写。
     *   GET /startup?script=1 → JavaScript 文本
     */
    if (url && url.searchParams.get('script') === '1') {
      try {
        return new Response(startupScriptOf(startup), {
          status: 200,
          headers: {
            'content-type': 'text/javascript; charset=utf-8',
            'cache-control': 'no-store',
            'x-content-type-options': 'nosniff',
          },
        })
      } catch (error) {
        return json({ ok: false, reason: 'startup-script-unavailable', message: String(error && error.message) }, 500)
      }
    }
    return json({
      ok: true,
      startup,
      voices: bundledVoices(),
      sfx: bundledSfx(),
      root: null,
      audio: { bundled: true, dir: AUDIO_DIR, count: AUDIO_FILES.length },
      images: { bundled: true, dir: IMAGE_DIR, count: IMAGE_FILES.length },
    })
  }

  async function handleState(url) {
    const needRaw = url.searchParams.get('need')
    const need = (
      needRaw === null || needRaw === ''
        ? [...NEEDED_ASSETS, ...AUDIO_FILES]
        : needRaw.split(',')
    )
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 120)

    /* v51：贴图与音频都只认包内文件，素材目录只用来给字体找路径。 */
    const available = []
    for (const rel of need) {
      const cls = classify(rel, 'bundled')
      if (!cls.ok) continue
      const full = bundledAssetPath(rel)
      if (full === undefined) continue
      try {
        const info = await stat(full)
        if (!info.isFile()) continue
        if (!checkFileSize(info.size, cls.kind).ok) continue
        available.push(rel)
      } catch {
        // 已打包但文件缺失：跳过（测试会逐一核对清单与磁盘）
      }
    }

    const font = await fontInfo()
    return json({
      ok: true,
      found: true,
      root: null,
      source: 'bundled',
      available,
      images: { bundled: true, dir: IMAGE_DIR, count: IMAGE_FILES.length },
      audio: { bundled: true, dir: AUDIO_DIR, count: AUDIO_FILES.length },
      font: font === undefined ? { found: false } : { found: true, size: font.size },
      limits: limitsOf(),
    })
  }

  async function handleAsset(url, request) {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return new Response(null, { status: 405, headers: { allow: 'GET, HEAD' } })
    }
    const rel = url.searchParams.get('p') || ''
    /* v51：素材全部随包，`src` 只为兼容旧客户端；贴图与音频走同一份清单。 */
    const cls = classify(rel, 'bundled')
    if (!cls.ok) return json({ ok: false, reason: cls.reason }, 403)

    const full = bundledAssetPath(rel)
    if (full === undefined) return json({ ok: false, reason: 'bundled-asset-not-allowed' }, 403)

    let info
    try {
      info = await stat(full)
    } catch {
      return json({ ok: false, reason: 'not-found' }, 404)
    }
    if (!info.isFile()) return json({ ok: false, reason: 'not-a-file' }, 404)

    const sizeCheck = checkFileSize(info.size, cls.kind)
    if (!sizeCheck.ok) return json({ ok: false, reason: sizeCheck.reason }, 413)

    let bytes
    try {
      bytes = await readFile(full)
    } catch {
      return json({ ok: false, reason: 'read-failed' }, 500)
    }

    const type = contentTypeOf(rel)
    /* 包内素材文件名固定、随版本变化：允许浏览器缓存一天，避免反复读盘。 */
    const cacheControl = 'private, max-age=86400'
    if (url.searchParams.get('dataurl') === '1') {
      return json({ ok: true, dataUrl: `data:${type};base64,${bytes.toString('base64')}` })
    }
    if (request.method === 'HEAD') {
      return new Response(null, {
        status: 200,
        headers: { 'content-type': type, 'content-length': String(bytes.byteLength), 'cache-control': cacheControl },
      })
    }
    return new Response(bytes, {
      status: 200,
      headers: {
        'content-type': type,
        'content-length': String(bytes.byteLength),
        'cache-control': cacheControl,
        'x-content-type-options': 'nosniff',
      },
    })
  }

  /* ---------------- v49.3：余额（Host 主动拉，API key 优先 / 账号兜底） ---------------- */

  function balanceNumber(value) {
    const n = Number(value)
    return Number.isFinite(n) ? Math.round(n * 1e8) / 1e8 : null
  }

  /** 官方 /user/balance 可能返回多个币种钱包：优先「CNY 且有余额」，再任意有余额，最后第一个。 */
  function pickBalanceInfo(infos) {
    if (!Array.isArray(infos) || infos.length === 0) return null
    const amount = (x) => (x && x.total_balance !== undefined ? Number(x.total_balance) : NaN)
    return infos.find((x) => x && x.currency === 'CNY' && amount(x) > 0)
      || infos.find((x) => amount(x) > 0)
      || infos.find((x) => x && x.currency === 'CNY')
      || infos[0]
  }

  function shortReason(error) {
    return String((error && error.message) || error || '未知错误').slice(0, 160)
  }

  /** 路 ①：DSH 凭据里的 DEEPSEEK_API_KEY → 官方余额接口。 */
  async function keyBalance(credentials) {
    if (!credentials || typeof credentials.resolve !== 'function') {
      return { ok: false, reason: '未配置 DEEPSEEK_API_KEY' }
    }
    let cred
    try {
      cred = await credentials.resolve('DEEPSEEK_API_KEY')
    } catch (error) {
      return { ok: false, reason: '读取凭据失败：' + shortReason(error) }
    }
    const key = cred && typeof cred.value === 'string' ? cred.value : ''
    if (key === '') return { ok: false, reason: '未配置 DEEPSEEK_API_KEY' }
    if (typeof fetchImpl !== 'function') return { ok: false, reason: '当前 Node 没有 fetch' }

    let response
    try {
      response = await fetchImpl(BALANCE_URL, {
        headers: { authorization: 'Bearer ' + key },
        signal: AbortSignal.timeout(BALANCE_TIMEOUT_MS),
      })
    } catch (error) {
      return { ok: false, reason: '余额接口请求失败：' + shortReason(error) }
    }
    if (!response || response.ok !== true) {
      return { ok: false, reason: '余额接口 HTTP ' + String(response && response.status) }
    }
    let data
    try {
      data = await response.json()
    } catch {
      return { ok: false, reason: '余额接口返回不是合法 JSON' }
    }
    const info = pickBalanceInfo(data && data.balance_infos)
    if (!info) return { ok: false, reason: '余额接口返回结构异常' }
    const total = balanceNumber(info.total_balance)
    if (total === null) return { ok: false, reason: '余额接口缺少 total_balance' }
    return {
      ok: true,
      source: 'apikey',
      currency: String(info.currency || 'CNY').toUpperCase(),
      total,
      recharge: balanceNumber(info.topped_up_balance),
      bonus: balanceNumber(info.granted_balance),
      at: new Date().toISOString(),
    }
  }

  /** 路 ②：DSH 账号登录态（只登录、没配 key 的用户）。 */
  async function accountBalance(account) {
    if (!account || typeof account.getBalance !== 'function') {
      return { ok: false, reason: '当前 DSH 没有账号服务' }
    }
    let result
    try {
      result = await account.getBalance({
        version: String(process.env.DSH_CLIENT_VERSION || process.env.DSH_VERSION || '') || 'unknown',
        locale: String(process.env.DSH_LOCALE || '') || 'zh_CN',
        timezoneOffsetSeconds: -new Date().getTimezoneOffset() * 60,
      })
    } catch (error) {
      return { ok: false, reason: '账号余额接口调用失败：' + shortReason(error) }
    }
    if (!result) return { ok: false, reason: '未登录 DeepSeek 账号' }
    if (result.status !== 'ready') {
      return { ok: false, reason: '账号余额未就绪（' + String(result.status || 'unknown') + '）' }
    }
    const walletsOf = (list) => (Array.isArray(list) ? list : []).filter((w) => w && balanceNumber(w.balance) !== null)
    const normal = walletsOf(result.value)
    const bonusWallets = walletsOf(result.bonusWallets)
    const all = normal.concat(bonusWallets)
    if (all.length === 0) return { ok: false, reason: '账号没有余额钱包' }

    const currencyOf = (w) => String((w && w.currency) || 'CNY').toUpperCase()
    const nonZero = all.filter((w) => Number(w.balance) > 0)
    const pick = nonZero.find((w) => currencyOf(w) === 'CNY') || nonZero[0]
      || all.find((w) => currencyOf(w) === 'CNY') || all[0]
    const currency = currencyOf(pick)
    const sumOf = (list) => {
      const same = list.filter((w) => currencyOf(w) === currency)
      return same.length === 0 ? null : balanceNumber(same.reduce((acc, w) => acc + Number(w.balance), 0))
    }
    const recharge = sumOf(normal)
    const bonus = sumOf(bonusWallets)
    const total = balanceNumber((recharge || 0) + (bonus || 0))
    return { ok: true, source: 'account', currency, total, recharge, bonus, at: new Date().toISOString() }
  }

  async function handleBalance(url) {
    const force = url.searchParams.get('refresh') === '1'
    if (!force && balanceCache.body !== null && Date.now() - balanceCache.at < BALANCE_TTL_MS) {
      return json({ ...balanceCache.body, cached: true })
    }
    const { credentials, account } = services() || {}
    const keyResult = await keyBalance(credentials)
    if (keyResult.ok) {
      balanceCache = { at: Date.now(), body: keyResult }
      return json(keyResult)
    }
    const accountResult = await accountBalance(account)
    if (accountResult.ok) {
      balanceCache = { at: Date.now(), body: accountResult }
      return json(accountResult)
    }
    /* 两条路都失败：不缓存错误，下一次请求立刻重试。 */
    return json({
      ok: false,
      code: 'BOTH_FAILED',
      reason: 'API key 路：' + keyResult.reason + '；账号路：' + accountResult.reason,
      at: new Date().toISOString(),
    })
  }

  /** 前缀路由的入口：按子路径分发。 */
  async function handle(request) {
    let url
    try {
      url = new URL(request.url)
    } catch {
      return text('bad-request', 400)
    }
    const sub = url.pathname.slice(ROUTE_PREFIX.length)
    try {
      if (sub === '/debug') return await handleDebug(request)
      if (sub === '/startup') return await handleStartup(url)
      if (sub === '/state') return await handleState(url)
      if (sub === '/asset') return await handleAsset(url, request)
      if (sub === '/font') return await handleFont(url, request)
      if (sub === '/balance') return await handleBalance(url)
      if (sub === '/wallpaper') return await handleWallpaper(url, request)
      /* v37：Wallpaper Engine 壁纸库（清单 + 预览图/视频字节，视频支持 Range） */
      if (sub === '/we' || sub.startsWith('/we/')) return await weApi.handle(url, request)
      return json({ ok: false, reason: 'unknown-endpoint' }, 404)
    } catch (error) {
      return json({ ok: false, reason: 'internal-error', message: String(error && error.message) }, 500)
    }
  }

  return {
    handle,
    handleState,
    handleAsset,
    handleWallpaper,
    handleFont,
    handleDebug,
    wallpaperEngine: weApi,
    /** 关掉可能已经起来的网页壁纸服务（插件卸载 / 单测收尾用）。 */
    close() {
      try {
        if (weApi && typeof weApi.close === 'function') weApi.close()
      } catch { /* 已经关了 */ }
    },
  }
}

/* webServer 是硬依赖：声明 inject 让 Cordis 等它就绪后再激活，
   否则冷启动时若插件先于 webServer 激活，apply 会静默什么都不做。 */
export const inject = ['webServer']

export function apply(ctx, config = {}) {
  const webServer = ctx.webServer
  const startup = startupSettingsOf(config)
  const api = createAssetApi({
    wallpaperPath: typeof config.wallpaperPath === 'string' ? config.wallpaperPath : '',
    /* v37：Wallpaper Engine 创意工坊库根（留空 = 自动探测本机 Steam 库） */
    wallpaperEngineDir: typeof config.wallpaperEngineDir === 'string' ? config.wallpaperEngineDir : '',
    /* v39：Wallpaper Engine 安装目录（留空 = 从 Steam 库推导；`-control openWallpaper` 用） */
    wallpaperEnginePath: typeof config.wallpaperEnginePath === 'string' ? config.wallpaperEnginePath : '',
    /* v48：Scene 实时渲染引擎（留空 = 随包 WebWallGL → 已安装 npm 包） */
    webwallglPath: typeof config.webwallglPath === 'string' ? config.webwallglPath : '',
    startup,
    /* v49.3：余额查询用到的两个宿主服务。都用可选读法——老宿主 / 未登录时
       没有这两个服务，不能因为它们缺失就让整个插件不 activate。 */
    services: () => {
      const out = {}
      try { out.credentials = ctx.get('credentials') } catch { /* 没有凭据服务 */ }
      try { out.account = ctx.get('deepseekAccount') } catch { /* 没有账号服务 */ }
      return out
    },
  })

  /* v39：网页壁纸用的回环静态服务，插件卸载时关掉，不留监听端口。 */
  ctx.effect(() => () => {
    try { api.close() } catch { /* 已经关了 */ }
  })

  /* v0.1.2：接入 DSH 0.2.3+ 的 WebRoute 准入。auth:'required' 会由宿主在路由匹配阶段
     校验 Host/Origin 与登录凭据（未准入的请求到不了 resource）；未声明引擎范围的旧宿主
     会忽略 auth，所以 package.json 的 engines.dsh 限定 >=0.2.3，双保险。 */
  ctx.effect(() => webServer.register({
    kind: 'prefix',
    path: ROUTE_PREFIX,
    auth: 'required',
    resource: (request, peer) => {
      if (!peer) return new Response('Forbidden', { status: 403, headers: { 'cache-control': 'no-store' } })
      return api.handle(request)
    },
  }))

  /* 首帧之前把启动画面注入 <head>。关掉启动时什么都不注入，页面照常打开。 */
  ctx.effect(() => ctx.on('webserver/index-inject', (table) => {
    if (!startup.enabled) return
    let text
    try {
      text = startupScriptOf(startup)
    } catch {
      return // 脚本文件读不到就安静跳过：启动画面不是必需功能
    }
    table.unshift({ kind: 'script', placement: 'head', text })
  }))
}
