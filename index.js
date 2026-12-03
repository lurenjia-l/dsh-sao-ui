/**
 * dsh-sao-ui — Host 半
 *
 * 职责很窄：把用户本机 SAO Utils 主题目录里的**白名单素材**通过一个 HTTP 前缀路由
 * 暴露给同源的 Web 客户端。所有 UI 都在 client.js。
 *
 * v37 起同一个前缀下还挂了**Wallpaper Engine 壁纸库**（`/we`、`/we/media`）。
 * v48 起 Host 额外起一个只监听回环的**媒体源**：Scene 渲染页、WebWallGL 引擎与整份壁纸
 * 目录（`scene.pkg` 走 Range/206），客户端据此把 Scene 实时渲染出来；视频 / 图片 /
 * 幻灯片仍走应用源。素材仍然一个字节都不打包（见 lib/wallpaper-engine.js）。
 *
 * 之所以用 HTTP 路由而不是包内 RPC：本版本的打包插件没有可用的
 * `harness.handle` / `host.call`（那是动态插件求值器的 builtin），
 * 而 `webServer.register` 是文档化的 Host 侧对外通道。详见 docs/DOM-NOTES.md 与 REPORT.md。
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { mkdir, readFile, readdir, stat, writeFile } from 'node:fs/promises'
import { extname, isAbsolute, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

import {
  classify,
  contentTypeOf,
  checkFileSize,
  checkTotalSize,
  NEEDED_ASSETS,
  ROOT_MARKER,
  STARTUP_SFX_PREFIX,
  STARTUP_VOICE_PREFIX,
  MAX_SOUND_BYTES,
  APP_ROOT_MARKER,
} from './lib/whitelist.js'
import { createWallpaperEngineApi } from './lib/wallpaper-engine.js'
import { readImageSize } from './lib/media-size.js'

export const name = 'dsh-sao-ui'

/** spec §3.2 的自动探测候选（按顺序，存在即用）。 */
export const AUTO_CANDIDATES = [
  'E:\\SteamLibrary\\steamapps\\common\\SAO Utils 2\\Packages\\com.gpbeta.theme.sao',
]

/** 路由前缀。指向客户端可见的素材端点。 */
export const ROUTE_PREFIX = '/sao-ui-assets'

/** 客户端默认会索取的素材清单（与 prototype 用到的贴图/音效对应）。 */
export { NEEDED_ASSETS }

/* ================================================================ *
 * SAO UI 字体（v31）
 *
 * 时钟/血条/窗框标题的「刀剑神域感」有一半来自 SAO Utils 的拉丁字体
 * （SAOUI-Regular.otf）。和贴图一样，字体**不随包分发**，运行时从用户本机
 * 的 SAO Utils 安装目录读取：
 *
 *   <主题包>/../../Fonts/SAOUI-Regular.otf
 *   例：E:\SteamLibrary\steamapps\common\SAO Utils 2\Packages\com.gpbeta.theme.sao
 *       → E:\SteamLibrary\steamapps\common\SAO Utils 2\Fonts\SAOUI-Regular.otf
 *
 * 也接受 config.fontPath（显式文件路径）与插件工作区里的原型字体副本
 * （dev 布局，只在本地存在时生效）。读不到就退回系统字体，界面不受影响。
 * ================================================================ */
export const FONT_FILE = 'SAOUI-Regular.otf'
export const FONT_MAX_BYTES = 512 * 1024
export const FONT_TYPE = 'font/otf'

/**
 * 由主题包根目录推导 SAO Utils 安装目录里的字体路径（可能不存在）。
 * @param {string} themeRoot
 * @returns {string}
 */
function fontBesideThemeRoot(themeRoot) {
  return resolve(themeRoot, '..', '..', 'Fonts', FONT_FILE)
}

/* ================================================================ *
 * Link Start 启动画面（v34）
 *
 * `startup.js` 是一段无依赖的浏览器脚本，由 Host 通过官方的
 * `webserver/index-inject` 钩子注入到 index.html 的 <head>，早于 React 与所有
 * 客户端模块执行 —— 这是唯一能在「首帧之前」盖住页面的位置（客户端插件挂上时
 * 界面已经画出来了，动画只能从头补一帧白，会闪）。
 *
 * 注入的都是本包内的自有代码：第三方素材（语音 wav）仍然走 /asset 白名单
 * 从用户本机的 SAO Utils 主题包读，包里一个字节的音视频都没有。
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

/** 素材目录里实际存在的启动语音（`Sounds/LinkStart.<id>.wav` → id 列表）。 */
export function voicesInSync(root) {
  return soundsInSync(root, STARTUP_VOICE_PREFIX)
}

/** 素材目录里实际存在的启动加载音效（`Sounds/Startup.<id>.wav` → id 列表）。 */
export function sfxInSync(root) {
  return soundsInSync(root, STARTUP_SFX_PREFIX)
}

/** 扫 Sounds/ 下 `<prefix><id>.wav`，返回 id 列表（排序、去重）。 */
function soundsInSync(root, prefix) {
  try {
    const names = readdirSync(join(root, 'Sounds'))
    const escaped = prefix.replace(/\./g, '\\.')
    const pattern = new RegExp('^' + escaped + '([A-Za-z0-9]+(?:\\.[A-Za-z0-9]+)*)\\.wav$', 'i')
    const ids = []
    for (const name of names) {
      const match = pattern.exec(name)
      if (match && !ids.includes(match[1])) ids.push(match[1])
    }
    return ids.sort()
  } catch {
    return []
  }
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
 * 解析顺序：请求参数 path → 插件配置 wallpaperPath → 插件包同级的内置候选
 * （工作区里的测试壁纸 / 原型壁纸，方便开箱即用；没有就纯透明，不报错）。
 * ================================================================ */

/** 壁纸目录/文件相对插件包的位置（dev 工作区布局，找不到就算了）。 */
const PLUGIN_DIR = fileURLToPath(new URL('.', import.meta.url))

/** 本机/开发布局里可能存在的 SAOUI 字体副本（按顺序尝试，找不到就算了）。 */
export const FONT_CANDIDATES = [
  resolve(PLUGIN_DIR, '..', 'prototype', 'assets', 'sao', FONT_FILE),
]

export const WALLPAPER_CANDIDATES = [
  resolve(PLUGIN_DIR, '..', '测试壁纸.png'),
  resolve(PLUGIN_DIR, '..', 'prototype', 'assets', 'wallpaper.png'),
]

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
 * 解析素材根目录。要求目录里真的有标志文件，不能只信路径字符串。
 * @returns {Promise<{ dir: string, source: 'request'|'config'|'auto' } | undefined>}
 */
async function resolveRoot({ dirParam, configured, autoCandidates }) {
  const candidates = []
  if (typeof dirParam === 'string' && dirParam.trim() !== '') {
    candidates.push({ dir: dirParam.trim(), source: 'request' })
  }
  if (typeof configured === 'string' && configured.trim() !== '') {
    candidates.push({ dir: configured.trim(), source: 'config' })
  }
  for (const c of autoCandidates) candidates.push({ dir: c, source: 'auto' })

  for (const candidate of candidates) {
    let dir
    try {
      dir = resolve(candidate.dir)
    } catch {
      continue
    }
    const marker = join(dir, ...ROOT_MARKER.split('/'))
    try {
      const info = await stat(marker)
      if (info.isFile()) return { dir, source: candidate.source }
    } catch {
      // 候选不存在，继续下一个
    }
  }
  return undefined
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
 * 素材端点实现。独立成工厂函数是为了让降级路径可被测试注入
 * （测试里传空 autoCandidates 就能模拟「本机没有素材目录」）。
 * @param {{ configured?: string, autoCandidates?: string[] }} options
 */
export function createAssetApi(options = {}) {
  const configured = typeof options.configured === 'string' ? options.configured : ''
  const autoCandidates = Array.isArray(options.autoCandidates)
    ? options.autoCandidates
    : AUTO_CANDIDATES
  const wallpaperPath = typeof options.wallpaperPath === 'string' ? options.wallpaperPath : ''
  const wallpaperCandidates = Array.isArray(options.wallpaperCandidates)
    ? options.wallpaperCandidates
    : WALLPAPER_CANDIDATES
  const fontPath = typeof options.fontPath === 'string' ? options.fontPath : ''
  const fontCandidates = Array.isArray(options.fontCandidates)
    ? options.fontCandidates
    : FONT_CANDIDATES
  const startup = options.startup && typeof options.startup === 'object'
    ? options.startup
    : DEFAULT_STARTUP
  /** 程序自带 Sounds 根：显式路径（留空则从主题包根往上两级推导）。 */
  const appSoundsDir = typeof options.appSoundsDir === 'string' ? options.appSoundsDir : ''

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

  /** 每个根目录的累计下发字节数，用于 spec §1 的 4MB 总量上限。 */
  const budget = new Map()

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
   * 找 SAOUI 字体文件。候选顺序：config.fontPath（显式文件）→ 从素材根推导
   * SAO Utils 安装目录 → 插件工作区里的原型副本。
   * @param {string[]} roots 主题包根目录候选（可能不存在）
   * @returns {Promise<{ path: string, size: number } | undefined>}
   */
  async function resolveFont(roots) {
    const list = []
    if (fontPath.trim() !== '') list.push(fontPath.trim())
    for (const root of roots) list.push(fontBesideThemeRoot(root))
    for (const candidate of fontCandidates) list.push(candidate)

    for (const candidate of list) {
      let full
      try {
        full = isAbsolute(candidate) ? candidate : resolve(candidate)
      } catch {
        continue
      }
      if (full.includes('\0')) continue
      if (extname(full).toLowerCase() !== '.otf') continue
      let info
      try {
        info = await stat(full)
      } catch {
        continue
      }
      if (!info.isFile()) continue
      if (info.size <= 0 || info.size > FONT_MAX_BYTES) continue
      return { path: full, size: info.size }
    }
    return undefined
  }

  /** 当前参与字体探测的主题包根目录候选。 */
  function rootCandidates(dirParam) {
    const list = []
    if (typeof dirParam === 'string' && dirParam.trim() !== '') list.push(dirParam.trim())
    if (configured.trim() !== '') list.push(configured.trim())
    for (const auto of autoCandidates) list.push(auto)
    return list
  }

  /**
   * 解析第二个素材根：SAO Utils 2 的**安装根**（路径形状仍然是 `Sounds/<名>.wav`，
   * 和主题包那套分类共用一套相对路径规则）。
   *
   * 候选的 `Sounds/` 目录顺序：显式 `dir` → config.appSoundsDir → 从每个主题包根往上两级推导
   * （`…\\Packages\\com.gpbeta.theme.sao` → `…\\SAO Utils 2\\Sounds`）。
   * 必须看到 `FeedbackClick.wav` 才认，光有路径不算；返回的是它的**上一级**。
   * @param {{ dirParam?: string, themeRoots: string[] }} options
   * @returns {Promise<string | undefined>}
   */
  async function resolveAppRoot({ dirParam, themeRoots }) {
    const soundDirs = []
    if (typeof dirParam === 'string' && dirParam.trim() !== '') soundDirs.push(dirParam.trim())
    if (appSoundsDir.trim() !== '') soundDirs.push(appSoundsDir.trim())
    for (const root of themeRoots) {
      try {
        soundDirs.push(resolve(root, '..', '..', 'Sounds'))
      } catch {
        // 路径非法就跳过
      }
    }
    for (const candidate of soundDirs) {
      let sounds
      try {
        sounds = resolve(candidate)
      } catch {
        continue
      }
      try {
        const info = await stat(join(sounds, APP_ROOT_MARKER))
        if (info.isFile()) return resolve(sounds, '..')
      } catch {
        // 这个候选没有标志文件，继续下一个
      }
    }
    return undefined
  }

  /**
   * SAOUI 字体端点。
   *   GET /font?meta=1 → { ok, found, path?, size? }
   *   GET /font         → 字体字节（HEAD 同）
   */
  async function handleFont(url, request) {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return new Response(null, { status: 405, headers: { allow: 'GET, HEAD' } })
    }
    const meta = url.searchParams.get('meta') === '1'
    const found = await resolveFont(rootCandidates(url.searchParams.get('dir') || ''))
    if (found === undefined) {
      if (meta) return json({ ok: true, found: false })
      return json({ ok: false, reason: 'no-font' }, 404)
    }
    const headers = {
      'content-type': FONT_TYPE,
      'content-length': String(found.size),
      'x-content-type-options': 'nosniff',
      // 字体不常变：允许浏览器缓存，避免每次刷新都重读磁盘
      'cache-control': 'private, max-age=3600',
    }
    if (meta) return json({ ok: true, found: true, path: found.path, size: found.size })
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
   * 启动画面元数据。
   *   GET /startup?meta=1[&dir=] → { ok, startup, voices, sfx, root }
   *
   * 客户端设置页靠它列出「本机真的有哪几条启动语音 / 哪几种加载音效」，避免 UI 里出现
   * 一个点了没反应的选项（素材目录没配、或那份主题包里没有 LinkStart.* / Startup.*）。
   */
  async function handleStartup(url) {
    const root = await resolveRoot({
      dirParam: url.searchParams.get('dir') || '',
      configured,
      autoCandidates,
    })
    const voices = root === undefined ? [] : voicesInSync(root.dir)
    const sfx = root === undefined ? [] : sfxInSync(root.dir)
    return json({
      ok: true,
      startup,
      voices,
      sfx,
      root: root === undefined ? null : root.dir,
    })
  }

  async function handleState(url) {
    const dirParam = url.searchParams.get('dir') || ''
    /* 页面每次加载都会先打这里（客户端的 loadAssets）：顺手把累计下发量清零，
       否则「4MB 总量」会跨刷新累加，几轮之后整条素材路由变成 429。 */
    budget.clear()
    const needRaw = url.searchParams.get('need')
    const need = (needRaw === null || needRaw === '' ? NEEDED_ASSETS : needRaw.split(','))
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 80)

    const root = await resolveRoot({ dirParam, configured, autoCandidates })
    if (root === undefined) {
      const missingFont = await resolveFont(rootCandidates(dirParam))
      return json({
        ok: true,
        found: false,
        root: null,
        source: null,
        available: [],
        font: missingFont === undefined ? { found: false } : { found: true, size: missingFont.size },
        limits: limitsOf(),
      })
    }

    const available = []
    for (const rel of need) {
      const cls = classify(rel)
      if (!cls.ok) continue
      const norm = rel.replace(/\\/g, '/').split('/')
      const full = containedPath(root.dir, norm)
      if (full === undefined) continue
      try {
        const info = await stat(full)
        if (!info.isFile()) continue
        if (!checkFileSize(info.size, cls.kind).ok) continue
        available.push(rel)
      } catch {
        // 文件不存在，跳过
      }
    }
    const font = await resolveFont(rootCandidates(dirParam))
    return json({
      ok: true,
      found: true,
      root: root.dir,
      source: root.source,
      available,
      font: font === undefined ? { found: false } : { found: true, size: font.size },
      limits: limitsOf(),
    })
  }

  async function handleAsset(url, request) {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return new Response(null, { status: 405, headers: { allow: 'GET, HEAD' } })
    }
    const rel = url.searchParams.get('p') || ''
    /* v36：两个素材根。src=app → SAO Utils 程序自带的 Sounds/（通用名音效）。 */
    const src = url.searchParams.get('src') === 'app' ? 'app' : 'theme'
    const cls = classify(rel, src)
    if (!cls.ok) return json({ ok: false, reason: cls.reason }, 403)

    const dirParam = url.searchParams.get('dir') || ''
    let rootDir
    if (src === 'app') {
      rootDir = await resolveAppRoot({ dirParam, themeRoots: rootCandidates(dirParam) })
      if (rootDir === undefined) return json({ ok: false, reason: 'no-app-sound-root' }, 404)
    } else {
      const root = await resolveRoot({
        dirParam,
        configured,
        autoCandidates,
      })
      if (root === undefined) return json({ ok: false, reason: 'no-asset-root' }, 404)
      rootDir = root.dir
    }

    const segments = rel.replace(/\\/g, '/').split('/')
    const full = containedPath(rootDir, segments)
    if (full === undefined) return json({ ok: false, reason: 'escape' }, 403)

    let info
    try {
      info = await stat(full)
    } catch {
      return json({ ok: false, reason: 'not-found' }, 404)
    }
    if (!info.isFile()) return json({ ok: false, reason: 'not-a-file' }, 404)

    const sizeCheck = checkFileSize(info.size, cls.kind)
    if (!sizeCheck.ok) return json({ ok: false, reason: sizeCheck.reason }, 413)

    const used = budget.get(rootDir) ?? 0
    const totalCheck = checkTotalSize(used, info.size)
    if (!totalCheck.ok) return json({ ok: false, reason: totalCheck.reason }, 429)

    let bytes
    try {
      bytes = await readFile(full)
    } catch {
      return json({ ok: false, reason: 'read-failed' }, 500)
    }
    budget.set(rootDir, used + bytes.byteLength)

    const type = contentTypeOf(rel)
    if (url.searchParams.get('dataurl') === '1') {
      return json({ ok: true, dataUrl: `data:${type};base64,${bytes.toString('base64')}` })
    }
    if (request.method === 'HEAD') {
      return new Response(null, {
        status: 200,
        headers: { 'content-type': type, 'content-length': String(bytes.byteLength), 'cache-control': 'no-store' },
      })
    }
    return new Response(bytes, {
      status: 200,
      headers: {
        'content-type': type,
        'content-length': String(bytes.byteLength),
        'cache-control': 'no-store',
        'x-content-type-options': 'nosniff',
      },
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
    configured: typeof config.assetsDir === 'string' ? config.assetsDir : '',
    wallpaperPath: typeof config.wallpaperPath === 'string' ? config.wallpaperPath : '',
    /* v37：Wallpaper Engine 创意工坊库根（留空 = 自动探测本机 Steam 库） */
    wallpaperEngineDir: typeof config.wallpaperEngineDir === 'string' ? config.wallpaperEngineDir : '',
    /* v39：Wallpaper Engine 安装目录（留空 = 从 Steam 库推导；`-control openWallpaper` 用） */
    wallpaperEnginePath: typeof config.wallpaperEnginePath === 'string' ? config.wallpaperEnginePath : '',
    /* v48：Scene 实时渲染引擎（留空 = 随包 WebWallGL → 已安装 npm 包） */
    webwallglPath: typeof config.webwallglPath === 'string' ? config.webwallglPath : '',
    fontPath: typeof config.fontPath === 'string' ? config.fontPath : '',
    appSoundsDir: typeof config.appSoundsDir === 'string' ? config.appSoundsDir : '',
    startup,
  })

  /* v39：网页壁纸用的回环静态服务，插件卸载时关掉，不留监听端口。 */
  ctx.effect(() => () => {
    try { api.close() } catch { /* 已经关了 */ }
  })

  ctx.effect(() => webServer.register({
    kind: 'prefix',
    path: ROUTE_PREFIX,
    resource: (request) => api.handle(request),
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
