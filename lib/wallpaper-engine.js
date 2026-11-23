/**
 * Wallpaper Engine 壁纸库（Host 半，v37）
 *
 * 为什么要单独一个模块：插件原来只会读**一张图片**（config.wallpaperPath 或设置里
 * 填的绝对路径）。而 Wallpaper Engine 的创意工坊目录是一个**库**：每个子目录是一份
 * 壁纸，元信息在 `project.json`，动态壁纸的媒体是 `scene.pkg`（私有格式，没有 WE
 * 的渲染器解不开）或 `*.mp4`（视频类，可以直接播）。
 *
 * 本模块只做三件事：
 *   1. 扫库：把 `project.json` 读成一份**目录清单**（id / 标题 / 类型 / 有没有视频 / 预览图）
 *   2. 白名单取文件：客户端只能传 `id`，路径一律在服务端从扫描结果里查，**不接受客户端传路径**
 *   3. 下发：预览图整块给，视频支持 HTTP Range（206），大文件流式读，不整块进内存
 *
 * 边界：只读、只监听本机回环、不打包任何第三方素材。和素材路由一样不走页面鉴权，
 * 所以**不允许**把本机端口暴露到公网（与 index.js 顶部的说明一致）。
 */
import { createReadStream } from 'node:fs'
import { readFile, readdir, stat } from 'node:fs/promises'
import { createServer } from 'node:http'
import { spawn } from 'node:child_process'
import { extname, join, resolve, sep } from 'node:path'
import { Readable } from 'node:stream'

import { readImageSize, readVideoSize } from './media-size.js'

/** Wallpaper Engine 的 Steam AppID（创意工坊目录名就是它）。 */
export const WE_APP_ID = '431960'

/** 默认候选库根（用户本机就是这一份；换盘时在配置里改 wallpaperEngineDir）。 */
export const DEFAULT_WE_ROOTS = [
  'D:\\SteamLibrary\\steamapps\\workshop\\content\\' + WE_APP_ID,
]

/** 常见 Steam 安装位置：只用来找 `libraryfolders.vdf`，不是库根。 */
const STEAM_INSTALL_CANDIDATES = [
  'C:\\Program Files (x86)\\Steam',
  'C:\\Program Files\\Steam',
  'D:\\Steam',
  'E:\\Steam',
  'D:\\SteamLibrary',
  'E:\\SteamLibrary',
]

/** 网页壁纸要单独起一个回环服务（跨源），能下发的扩展名 → Content-Type。 */
const WEB_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.htm': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.bmp': 'image/bmp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
  '.m4a': 'audio/mp4',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.wasm': 'application/wasm',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.bin': 'application/octet-stream',
}

const IMAGE_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.avif', '.bmp'])
const VIDEO_EXTS = new Set(['.mp4', '.webm', '.m4v'])

const IMAGE_TYPES = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.avif': 'image/avif',
  '.bmp': 'image/bmp',
}

const VIDEO_TYPES = {
  '.mp4': 'video/mp4',
  '.m4v': 'video/mp4',
  '.webm': 'video/webm',
}

/** `project.json` 里能当壁纸的 type（Asset 类是挂件/可视化，不是壁纸）。 */
const WALLPAPER_TYPES = new Set(['video', 'scene', 'web', 'application', 'preset'])

const PREVIEW_NAMES = ['preview.jpg', 'preview.png', 'preview.jpeg', 'preview.gif', 'preview.webp']

/** 扫描缓存有效期（毫秒）。壁纸库变化不频繁，但订阅/取消订阅会动目录，给 8 秒。 */
export const DEFAULT_CACHE_MS = 8000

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

/** 路径必须落在 root 内（防 `..` / 绝对路径 / 符号链接拼接逃逸）。 */
function containedPath(root, segments) {
  const full = resolve(join(root, ...segments))
  const withSep = root.endsWith(sep) ? root : root + sep
  if (full !== root && !full.startsWith(withSep)) return undefined
  return full
}

/** 读 `project.json`：去 BOM、容错解析，读不到返回 null。 */
async function readProject(dir) {
  let raw
  try {
    raw = await readFile(join(dir, 'project.json'), 'utf8')
  } catch {
    return null
  }
  const body = raw.charCodeAt(0) === 0xfeff ? raw.slice(1) : raw
  try {
    const parsed = JSON.parse(body)
    return parsed && typeof parsed === 'object' ? parsed : null
  } catch {
    return null
  }
}

/**
 * Steam 库根的记忆（30 秒）：视频 seek 会打很多次 /we/media，没必要每次都读 vdf。
 * @type {{ at: number, value: string[] }}
 */
let steamRootsMemo = { at: 0, value: [] }

/**
 * 从 Steam 的 `libraryfolders.vdf` 里扒出所有**库根**（如 `D:\SteamLibrary`）。
 * 纯粹是「少让用户手填一次路径」，读不到就空数组。
 * @returns {Promise<string[]>}
 */
export async function steamLibraryRoots() {
  if (Date.now() - steamRootsMemo.at < 30000) return steamRootsMemo.value
  const found = []
  const seen = new Set()
  for (const install of STEAM_INSTALL_CANDIDATES) {
    const manifest = join(install, 'steamapps', 'libraryfolders.vdf')
    if (seen.has(manifest)) continue
    seen.add(manifest)
    let raw
    try {
      raw = await readFile(manifest, 'utf8')
    } catch {
      continue
    }
    for (const match of raw.matchAll(/"path"\s+"([^"]+)"/g)) {
      // VDF 里的 Windows 路径是 `D:\\SteamLibrary` 这种双反斜杠转义
      const library = match[1].replace(/\\\\/g, '\\').replace(/\\"/g, '"').trim()
      if (library === '') continue
      if (!found.includes(library)) found.push(library)
    }
  }
  steamRootsMemo = { at: Date.now(), value: found }
  return found
}

/**
 * 从 Steam 的 `libraryfolders.vdf` 里扒出所有库根，推出创意工坊目录。
 * @returns {Promise<string[]>}
 */
export async function steamWorkshopRoots() {
  return (await steamLibraryRoots()).map(
    (library) => join(library, 'steamapps', 'workshop', 'content', WE_APP_ID),
  )
}

/**
 * Wallpaper Engine 可执行文件候选（`-control openWallpaper` 要用它真渲染）。
 * @returns {Promise<string[]>}
 */
export async function weExecutableCandidates() {
  const list = []
  for (const library of await steamLibraryRoots()) {
    const dir = join(library, 'steamapps', 'common', 'wallpaper_engine')
    list.push(join(dir, 'wallpaper64.exe'), join(dir, 'wallpaper32.exe'))
  }
  list.push(
    'D:\\SteamLibrary\\steamapps\\common\\wallpaper_engine\\wallpaper64.exe',
    'E:\\SteamLibrary\\steamapps\\common\\wallpaper_engine\\wallpaper64.exe',
    'C:\\Program Files (x86)\\Steam\\steamapps\\common\\wallpaper_engine\\wallpaper64.exe',
  )
  return list
}

/**
 * 库根候选顺序：显式请求 → 插件配置 → 默认候选 → Steam 库配置里扒出来的。
 * `steam:false` 关掉最后一档（单测用，避免被本机真实 Steam 库带偏）。
 */
export async function weRootCandidates({ requested, configured, defaults = DEFAULT_WE_ROOTS, steam = true } = {}) {
  const list = []
  const push = (value) => {
    if (typeof value !== 'string') return
    const trimmed = value.trim()
    if (trimmed === '') return
    if (!list.includes(trimmed)) list.push(trimmed)
  }
  push(requested)
  push(configured)
  for (const value of defaults) push(value)
  if (steam) {
    for (const value of await steamWorkshopRoots()) push(value)
  }
  return list
}

/**
 * 把用户给的路径归一成 `…/workshop/content/431960`。
 * 也接受 `…/workshop/content` 或 `…/steamapps` 这种父级写法，方便手填。
 */
function normalizeRoot(dir) {
  let full
  try {
    full = resolve(dir)
  } catch {
    return undefined
  }
  const parts = full.split(/[\\/]+/).filter(Boolean)
  const at = parts.lastIndexOf('content')
  if (at >= 0 && parts[at + 1] !== WE_APP_ID) {
    return join(full, WE_APP_ID)
  }
  return full
}

/** 目录里至少得有一个数字命名的子目录，才算 Wallpaper Engine 库根。 */
async function looksLikeLibrary(dir) {
  try {
    const info = await stat(dir)
    if (!info.isDirectory()) return false
  } catch {
    return false
  }
  try {
    const names = await readdir(dir)
    return names.some((name) => /^\d+$/.test(name))
  } catch {
    return false
  }
}

/**
 * 解析库根。
 * @returns {Promise<{ root: string, source: 'request'|'config'|'auto' } | undefined>}
 */
export async function resolveWeRoot({ requested, configured, defaults, steam = true } = {}) {
  const candidates = []
  if (typeof requested === 'string' && requested.trim() !== '') {
    candidates.push({ dir: requested, source: 'request' })
  }
  if (typeof configured === 'string' && configured.trim() !== '') {
    candidates.push({ dir: configured, source: 'config' })
  }
  for (const value of await weRootCandidates({ configured: '', defaults, steam })) {
    candidates.push({ dir: value, source: 'auto' })
  }
  const tried = new Set()
  for (const candidate of candidates) {
    const root = normalizeRoot(candidate.dir)
    if (root === undefined || tried.has(root)) continue
    tried.add(root)
    if (await looksLikeLibrary(root)) return { root, source: candidate.source }
  }
  return undefined
}

/** 目录里最大的一个视频文件（`file` 字段不指视频时的兜底）。 */
async function largestVideo(dir) {
  let best
  try {
    for (const ent of await readdir(dir, { withFileTypes: true })) {
      if (!ent.isFile()) continue
      if (!VIDEO_EXTS.has(extname(ent.name).toLowerCase())) continue
      const full = join(dir, ent.name)
      let info
      try {
        info = await stat(full)
      } catch {
        continue
      }
      if (best === undefined || info.size > best.size) best = { path: full, size: info.size }
    }
  } catch {
    return undefined
  }
  return best
}

/** 第一张存在的预览图。 */
async function firstPreview(dir) {
  for (const name of PREVIEW_NAMES) {
    const full = join(dir, name)
    try {
      const info = await stat(full)
      if (info.isFile() && info.size > 0) return { path: full, size: info.size }
    } catch {
      // 不存在就试下一个
    }
  }
  return undefined
}

/**
 * 扫一份库。纯函数式（给 root 就只扫它），便于测试注入。
 * @param {string} root
 * @returns {Promise<Array<object>>}
 */
export async function scanWeLibrary(root) {
  let names
  try {
    names = await readdir(root, { withFileTypes: true })
  } catch {
    return []
  }
  const items = []
  for (const ent of names) {
    if (!ent.isDirectory() || !/^\d+$/.test(ent.name)) continue
    const id = ent.name
    const dir = join(root, id)
    const project = await readProject(dir)

    // Asset（可视化 / 光标特效）不是壁纸，不列
    const category = project && typeof project.category === 'string' ? project.category.toLowerCase() : ''
    if (category === 'asset') continue

    const declared = project && typeof project.type === 'string' ? project.type.trim().toLowerCase() : ''
    if (declared !== '' && !WALLPAPER_TYPES.has(declared)) continue

    const fileRel = project && typeof project.file === 'string' ? project.file.trim() : ''
    const fileExt = fileRel === '' ? '' : extname(fileRel).toLowerCase()

    let video
    if (declared === 'video' || VIDEO_EXTS.has(fileExt)) {
      if (VIDEO_EXTS.has(fileExt)) {
        const segments = fileRel.replace(/\\/g, '/').split('/')
        const full = containedPath(dir, segments)
        if (full !== undefined) {
          try {
            const info = await stat(full)
            if (info.isFile() && info.size > 0) video = { path: full, size: info.size }
          } catch {
            // 落到下面的兜底
          }
        }
      }
      if (video === undefined) video = await largestVideo(dir)
    }

    let preview
    const previewRel = project && typeof project.preview === 'string' ? project.preview.trim() : ''
    if (previewRel !== '' && IMAGE_EXTS.has(extname(previewRel).toLowerCase())) {
      const full = containedPath(dir, previewRel.replace(/\\/g, '/').split('/'))
      if (full !== undefined) {
        try {
          const info = await stat(full)
          if (info.isFile() && info.size > 0) preview = { path: full, size: info.size }
        } catch {
          // 落到下面的兜底
        }
      }
    }
    if (preview === undefined) preview = await firstPreview(dir)

    // 既没有预览图也没有视频：列出来也是白点，直接跳过
    if (video === undefined && preview === undefined) continue

    const title = project && typeof project.title === 'string' && project.title.trim() !== ''
      ? project.title.trim()
      : id
    const tags = project && Array.isArray(project.tags)
      ? project.tags.filter((tag) => typeof tag === 'string').slice(0, 6)
      : []

    /* 主媒体文件：`-control openWallpaper -file` 要它（video=mp4 / scene=scene.pkg / web=html） */
    let mainPath = null
    if (video !== undefined) {
      mainPath = video.path
    } else {
      if (fileRel !== '') {
        const declared = containedPath(dir, fileRel.replace(/\\/g, '/').split('/'))
        if (declared !== undefined) {
          try {
            const info = await stat(declared)
            if (info.isFile()) mainPath = declared
          } catch {
            // 落到常见文件名兜底
          }
        }
      }
      if (mainPath === null) {
        for (const name of ['scene.pkg', 'index.html', 'scene.json']) {
          const full = join(dir, name)
          try {
            const info = await stat(full)
            if (info.isFile()) { mainPath = full; break }
          } catch {
            // 试下一个
          }
        }
      }
    }

    /* 网页壁纸：能在 iframe 里真跑（WE 的 Web 类型就是 HTML/JS） */
    const isWeb = declared === 'web'
    let webEntry = null
    if (isWeb) {
      if (fileExt === '.html' || fileExt === '.htm') {
        webEntry = fileRel
      } else {
        for (const name of ['index.html', 'index.htm']) {
          try {
            const info = await stat(join(dir, name))
            if (info.isFile()) { webEntry = name; break }
          } catch {
            // 没有就没有
          }
        }
      }
    }

    /* v38：带上真实像素尺寸。预览图是创意工坊的**方形缩略图**（150² ~ 1200² 都有），
       视频是真正的 1080p~4K —— 不把这件事量出来，用户只能说"看着糊"，说不清糊在哪。 */
    const previewSize = preview === undefined ? undefined : await readImageSize(preview.path)
    const videoSize = video === undefined ? undefined : await readVideoSize(video.path, video.size)

    items.push({
      id,
      title,
      type: declared === '' ? (video === undefined ? 'scene' : 'video') : declared,
      kind: video === undefined ? 'image' : 'video',
      hasVideo: video !== undefined,
      hasPreview: preview !== undefined,
      videoPath: video === undefined ? null : video.path,
      previewPath: preview === undefined ? null : preview.path,
      mainPath,
      webEntry,
      size: video === undefined ? 0 : video.size,
      previewWidth: previewSize === undefined ? null : previewSize.width,
      previewHeight: previewSize === undefined ? null : previewSize.height,
      videoWidth: videoSize === undefined ? null : videoSize.width,
      videoHeight: videoSize === undefined ? null : videoSize.height,
      tags,
    })
  }
  try {
    items.sort((a, b) => a.title.localeCompare(b.title, 'zh-Hans-CN'))
  } catch {
    items.sort((a, b) => (a.title < b.title ? -1 : a.title > b.title ? 1 : 0))
  }
  return items
}

/** 解析 `Range: bytes=a-b`，返回 { start, end } / 'invalid' / null（没带 Range）。 */
export function parseRange(header, size) {  if (typeof header !== 'string' || header.trim() === '') return null
  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim())
  if (match === null) return 'invalid'
  const rawStart = match[1]
  const rawEnd = match[2]
  if (rawStart === '' && rawEnd === '') return 'invalid'
  let start
  let end
  if (rawStart === '') {
    // 后缀范围：bytes=-500 = 最后 500 字节
    const suffix = Number(rawEnd)
    if (!Number.isFinite(suffix) || suffix <= 0) return 'invalid'
    start = Math.max(0, size - suffix)
    end = size - 1
  } else {
    start = Number(rawStart)
    end = rawEnd === '' ? size - 1 : Number(rawEnd)
    if (!Number.isFinite(start) || !Number.isFinite(end)) return 'invalid'
    if (start > end) return 'invalid'
  }
  if (start >= size) return 'invalid'
  if (end >= size) end = size - 1
  return { start, end }
}

/**
 * 组装 WE 的 `openWallpaper` 参数（纯函数，便于单测）。
 *
 * `-playInWindow <名字>` 会让 WE 开一个**独立弹窗**播放，不改动用户桌面上的壁纸；
 * `inWindow:false` 时就是"设为桌面壁纸"。
 * @param {{ file: string, windowName?: string, inWindow?: boolean }} options
 * @returns {string[]}
 */
export function wePlayArgs({ file, windowName = 'SAO 壁纸', inWindow = true }) {
  const args = ['-control', 'openWallpaper', '-file', String(file)]
  if (inWindow) args.push('-playInWindow', String(windowName))
  return args
}

/**
 * 壁纸库 API 工厂。独立成工厂是为了让测试注入 fixture 根目录
 * （传 defaults: [] + steam:false 就能模拟「本机没装 Wallpaper Engine」）。
 *
 * @param {{ configured?: string, defaults?: string[], steam?: boolean, cacheMs?: number, now?: () => number }} options
 */
export function createWallpaperEngineApi(options = {}) {
  const configured = typeof options.configured === 'string' ? options.configured : ''
  const defaults = Array.isArray(options.defaults) ? options.defaults : DEFAULT_WE_ROOTS
  /* Steam 库自动探测可以关掉（单测隔离用）；生产默认开。 */
  const steam = options.steam !== false
  const cacheMs = Number.isFinite(options.cacheMs) ? Math.max(0, options.cacheMs) : DEFAULT_CACHE_MS
  const now = typeof options.now === 'function' ? options.now : Date.now
  /* 网页壁纸用：单独的回环服务（跨源，沙箱里碰不到 DSH 页面） */
  const spawnProcess = typeof options.spawn === 'function' ? options.spawn : spawn
  const weInstall = typeof options.wallpaperEnginePath === 'string' ? options.wallpaperEnginePath : ''
  /* 单测可以整体替换 WE 可执行文件候选（`[]` = 模拟没装 WE） */
  const explicitExecutables = Array.isArray(options.weExecutables) ? options.weExecutables : null

  /** root → { at, items } */
  const cache = new Map()

  /** 网页壁纸服务：{ server, port, starting } */
  const webHost = { server: null, port: 0, starting: null }

  async function catalogOf(root, { fresh } = {}) {
    const hit = cache.get(root)
    if (!fresh && hit !== undefined && now() - hit.at < cacheMs) return hit.items
    const items = await scanWeLibrary(root)
    cache.set(root, { at: now(), items })
    return items
  }

  /** 客户端可见的 URL：预览图 / 视频都走本模块的路由。 */
  function urlsOf(id) {
    return {
      previewUrl: '/sao-ui-assets/we/media?id=' + encodeURIComponent(id) + '&kind=preview',
      videoUrl: '/sao-ui-assets/we/media?id=' + encodeURIComponent(id) + '&kind=video',
    }
  }

  /* ================================================================ *
   * 网页壁纸（v39）
   *
   * WE 的 `Web` 类型就是一份 HTML/JS，本来就是浏览器跑的 —— 所以可以在 iframe 里**真渲染**。
   * 但直接挂在 DSH 同源下不安全（壁纸里的脚本能碰父页面），所以单独起一个只监听
   * 127.0.0.1 的静态文件服务：iframe 因此是**跨源**的，`allow-same-origin` 也碰不到宿主。
   * 只下发已知扩展名、只读、路径必须落在该壁纸目录内，不列目录。
   * ================================================================ */

  function webOrigin() {
    return webHost.port > 0 ? 'http://127.0.0.1:' + webHost.port : null
  }

  async function ensureWebHost() {
    if (webHost.server !== null) return webHost.port
    if (webHost.starting !== null) return webHost.starting
    webHost.starting = new Promise((resolvePort) => {
      const server = createServer((req, res) => {
        handleWebFile(req, res).catch(() => {
          try { res.writeHead(500); res.end() } catch { /* 已经断了 */ }
          try { res.destroy() } catch { /* 已经关了 */ }
        })
      })
      server.on('error', () => {
        webHost.starting = null
        webHost.port = 0
        resolvePort(0)
      })
      server.listen(0, '127.0.0.1', () => {
        const address = server.address()
        webHost.server = server
        webHost.port = address && typeof address === 'object' ? address.port : 0
        webHost.starting = null
        resolvePort(webHost.port)
      })
    })
    return webHost.starting
  }

  function closeWebHost() {
    const server = webHost.server
    if (server !== null) {
      try { server.close() } catch { /* 已经关了 */ }
      /* 浏览器/undici 会把 keep-alive 连接挂着：不掐掉，进程退不出去 */
      try {
        if (typeof server.closeAllConnections === 'function') server.closeAllConnections()
      } catch { /* 老 Node 没有这个方法 */ }
    }
    webHost.server = null
    webHost.port = 0
    webHost.starting = null
  }

  /** 把一段相对路径编码成 URL 路径（逐段编码，保留斜杠）。 */
  function encodeRel(rel) {
    return String(rel).replace(/\\/g, '/').split('/').filter(Boolean).map(encodeURIComponent).join('/')
  }

  async function handleWebFile(req, res) {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { allow: 'GET, HEAD' })
      res.end()
      return
    }
    let url
    try {
      url = new URL(req.url, 'http://127.0.0.1')
    } catch {
      res.writeHead(400); res.end(); return
    }
    /* 路径形状：/w/<id>/<相对路径> */
    const segments = url.pathname.split('/').filter(Boolean)
    if (segments.length < 3 || segments[0] !== 'w') {
      res.writeHead(404); res.end(); return
    }
    const id = segments[1]
    if (!/^\d+$/.test(id)) { res.writeHead(403); res.end(); return }

    let rel
    try {
      rel = segments.slice(2).map((part) => decodeURIComponent(part))
    } catch {
      res.writeHead(400); res.end(); return
    }
    if (rel.some((part) => part === '' || part === '.' || part === '..')) {
      res.writeHead(403); res.end(); return
    }

    const resolvedRoot = await resolveWeRoot({ requested: '', configured, defaults, steam })
    if (resolvedRoot === undefined) { res.writeHead(404); res.end(); return }
    const items = await catalogOf(resolvedRoot.root)
    const item = items.find((entry) => entry.id === id)
    /* 只有真正的网页壁纸才允许经这个端口下发 */
    if (item === undefined || item.webEntry === null) { res.writeHead(403); res.end(); return }

    const full = containedPath(join(resolvedRoot.root, id), rel)
    if (full === undefined) { res.writeHead(403); res.end(); return }
    const type = WEB_TYPES[extname(full).toLowerCase()]
    if (type === undefined) { res.writeHead(403); res.end(); return }

    let info
    try {
      info = await stat(full)
    } catch {
      res.writeHead(404); res.end(); return
    }
    if (!info.isFile() || info.size <= 0) { res.writeHead(404); res.end(); return }

    const headers = {
      'content-type': type,
      'content-length': String(info.size),
      'cache-control': 'private, max-age=60',
      'x-content-type-options': 'nosniff',
    }
    if (req.method === 'HEAD') { res.writeHead(200, headers); res.end(); return }
    /* 小的整块给，大的流式（网页壁纸里可能带 mp4/大图） */
    if (info.size <= 4 * 1024 * 1024) {
      let bytes
      try {
        bytes = await readFile(full)
      } catch {
        res.writeHead(500); res.end(); return
      }
      res.writeHead(200, { ...headers, 'content-length': String(bytes.byteLength) })
      res.end(bytes)
      return
    }
    res.writeHead(200, headers)
    const stream = createReadStream(full)
    stream.on('error', () => { try { res.destroy() } catch { /* 断了 */ } })
    stream.pipe(res)
  }

  /* ================================================================ *
   * 用 Wallpaper Engine 本体真渲染（v39）
   *
   * 浏览器里没有 WE 的渲染器（scene = 私有场景图 + .tex 贴图 + 私有 shader），
   * 所以 scene / application 类只能交给 WE 自己画。用官方 CLI：
   *   wallpaper64.exe -control openWallpaper -file <主文件> [-playInWindow <窗口名>]
   * 带 `-playInWindow` 时开的是一个**独立弹窗**，不会改动你桌面上的壁纸；
   * 去掉它就是把这张设为桌面壁纸。
   * ================================================================ */

  async function resolveWeExecutable() {
    const candidates = []
    if (explicitExecutables !== null) {
      for (const value of explicitExecutables) candidates.push(value)
    } else {
      if (weInstall !== '') {
        if (weInstall.toLowerCase().endsWith('.exe')) candidates.push(weInstall)
        else {
          candidates.push(join(weInstall, 'wallpaper64.exe'), join(weInstall, 'wallpaper32.exe'))
        }
      }
      for (const candidate of await weExecutableCandidates()) candidates.push(candidate)
    }
    for (const candidate of candidates) {
      try {
        const info = await stat(candidate)
        if (info.isFile()) return candidate
      } catch {
        // 试下一个
      }
    }
    return null
  }

  /** GET /we/engine —— 探测 Wallpaper Engine 本体（不启动它，只报告路径）。 */
  async function handleEngine() {
    const exe = await resolveWeExecutable()
    return json({ ok: true, found: exe !== null, exe })
  }

  /** GET /we/play?id=<数字>[&window=名字] —— 用 WE 本体打开这张壁纸。 */
  async function handlePlay(url) {
    const id = url.searchParams.get('id') || ''
    if (!/^\d+$/.test(id)) return json({ ok: false, reason: 'bad-id' }, 400)
    const resolvedRoot = await resolveWeRoot({ requested: '', configured, defaults, steam })
    if (resolvedRoot === undefined) return json({ ok: false, reason: 'no-library' }, 404)
    const items = await catalogOf(resolvedRoot.root)
    const item = items.find((entry) => entry.id === id)
    if (item === undefined) return json({ ok: false, reason: 'not-found' }, 404)
    if (item.mainPath === null) return json({ ok: false, reason: 'no-main-file' }, 404)

    const exe = await resolveWeExecutable()
    if (exe === null) return json({ ok: false, reason: 'no-wallpaper-engine' }, 404)

    const windowName = String(url.searchParams.get('window') || 'SAO 壁纸').slice(0, 60)
    const args = wePlayArgs({ file: item.mainPath, windowName })
    try {
      const child = spawnProcess(exe, args, { detached: true, stdio: 'ignore' })
      if (child && typeof child.unref === 'function') child.unref()
    } catch (error) {
      return json({ ok: false, reason: 'spawn-failed', message: String(error && error.message) }, 500)
    }
    return json({ ok: true, exe, file: item.mainPath, window: windowName, id })
  }

  /**
   * GET /we[?dir=][&fresh=1] → 库清单
   * 每项的 `videoPath` / `previewPath` 是**本机绝对路径**，只用于设置页显示；
   * 真正取文件走 /we/media?id=…（客户端不传路径）。
   */
  async function handleList(url) {
    const requested = url.searchParams.get('dir') || ''
    const resolvedRoot = await resolveWeRoot({ requested, configured, defaults, steam })
    if (resolvedRoot === undefined) {
      return json({
        ok: true,
        found: false,
        root: null,
        source: null,
        items: [],
        counts: { total: 0, video: 0, image: 0 },
        hint: '把 Wallpaper Engine 的 workshop/content/431960 目录填进配置 wallpaperEngineDir',
      })
    }
    const items = await catalogOf(resolvedRoot.root, { fresh: url.searchParams.get('fresh') === '1' })
    /* 库里有网页壁纸才起那个回环服务（跨源 iframe 用） */
    if (items.some((item) => item.webEntry !== null)) await ensureWebHost()
    const origin = webOrigin()
    const publicItems = items.map((item) => ({
      id: item.id,
      title: item.title,
      type: item.type,
      kind: item.kind,
      hasVideo: item.hasVideo,
      hasPreview: item.hasPreview,
      size: item.size,
      tags: item.tags,
      /* v38：真实像素尺寸（读不出来就是 null，界面显示 "—"） */
      previewWidth: item.previewWidth,
      previewHeight: item.previewHeight,
      videoWidth: item.videoWidth,
      videoHeight: item.videoHeight,
      /* v39：网页壁纸的跨源地址（能在 iframe 里真跑） */
      webUrl: item.webEntry !== null && origin !== null
        ? origin + '/w/' + item.id + '/' + encodeRel(item.webEntry)
        : null,
      videoPath: item.videoPath,
      previewPath: item.previewPath,
      ...urlsOf(item.id),
    }))
    return json({
      ok: true,
      found: true,
      root: resolvedRoot.root,
      source: resolvedRoot.source,
      /* v39：网页壁纸的源（客户端据此判断"这一类可以真渲染"） */
      webOrigin: origin,
      items: publicItems,
      counts: {
        total: items.length,
        video: items.filter((item) => item.kind === 'video').length,
        image: items.filter((item) => item.kind !== 'video').length,
        web: items.filter((item) => item.webEntry !== null).length,
      },
    })
  }

  /**
   * GET /we/media?id=<数字>&kind=preview|video
   * 支持 Range（视频必需：浏览器靠它 seek 与循环）。大文件流式读，不整块进内存。
   */
  async function handleMedia(url, request) {
    const id = url.searchParams.get('id') || ''
    const kind = url.searchParams.get('kind') === 'video' ? 'video' : 'preview'
    if (!/^\d+$/.test(id)) return json({ ok: false, reason: 'bad-id' }, 400)

    const requested = url.searchParams.get('dir') || ''
    const resolvedRoot = await resolveWeRoot({ requested, configured, defaults, steam })
    if (resolvedRoot === undefined) return json({ ok: false, reason: 'no-library' }, 404)

    const items = await catalogOf(resolvedRoot.root)
    const item = items.find((entry) => entry.id === id)
    if (item === undefined) return json({ ok: false, reason: 'not-found' }, 404)

    const file = kind === 'video' ? item.videoPath : item.previewPath
    if (file === null || file === undefined) {
      return json({ ok: false, reason: kind === 'video' ? 'no-video' : 'no-preview' }, 404)
    }
    // 二次确认：路径必须仍落在库根内（扫描结果来自磁盘，仍要防被替换）
    const rootWithSep = resolvedRoot.root.endsWith(sep) ? resolvedRoot.root : resolvedRoot.root + sep
    if (!file.startsWith(rootWithSep)) return json({ ok: false, reason: 'escape' }, 403)

    let info
    try {
      info = await stat(file)
    } catch {
      return json({ ok: false, reason: 'not-found' }, 404)
    }
    if (!info.isFile() || info.size <= 0) return json({ ok: false, reason: 'not-a-file' }, 404)

    const ext = extname(file).toLowerCase()
    const type = (kind === 'video' ? VIDEO_TYPES : IMAGE_TYPES)[ext] || 'application/octet-stream'

    const baseHeaders = {
      'content-type': type,
      'accept-ranges': 'bytes',
      'x-content-type-options': 'nosniff',
      // 预览图不常变；视频是用户自己的文件，短缓存即可
      'cache-control': kind === 'video' ? 'private, max-age=600' : 'private, max-age=3600',
    }

    const range = parseRange(request.headers.get('range'), info.size)
    if (range === 'invalid') {
      return new Response(null, {
        status: 416,
        headers: { ...baseHeaders, 'content-range': 'bytes */' + String(info.size) },
      })
    }

    if (range !== null) {
      const length = range.end - range.start + 1
      const headers = {
        ...baseHeaders,
        'content-range': 'bytes ' + range.start + '-' + range.end + '/' + info.size,
        'content-length': String(length),
      }
      if (request.method === 'HEAD') return new Response(null, { status: 206, headers })
      const stream = createReadStream(file, { start: range.start, end: range.end })
      return new Response(Readable.toWeb(stream), { status: 206, headers })
    }

    const headers = { ...baseHeaders, 'content-length': String(info.size) }
    if (request.method === 'HEAD') return new Response(null, { status: 200, headers })
    /* 预览图很小（几百 KB），直接给 Buffer 更省事；视频走流，避免 180MB 进内存。 */
    if (kind === 'preview' && info.size <= 8 * 1024 * 1024) {
      let bytes
      try {
        bytes = await readFile(file)
      } catch {
        return json({ ok: false, reason: 'read-failed' }, 500)
      }
      return new Response(bytes, { status: 200, headers })
    }
    return new Response(Readable.toWeb(createReadStream(file)), { status: 200, headers })
  }

  /**
   * 路由入口。
   *   /we              库清单
   *   /we/media        预览图或视频字节（支持 Range）
   */
  async function handle(url, request) {
    /* 生产路径是 `/sao-ui-assets/we`，单测里可能直接给 `/we`：两种都认。 */
    const path = url.pathname
    const at = path.indexOf('/we')
    const sub = at >= 0 ? path.slice(at) : path
    if (sub !== '/we' && sub !== '/we/media' && !sub.startsWith('/we/')) {
      return text('not-found', 404)
    }
    if (request !== undefined && request.method !== 'GET' && request.method !== 'HEAD') {
      return new Response(null, { status: 405, headers: { allow: 'GET, HEAD' } })
    }
    if (sub === '/we' || sub === '/we/') return handleList(url)
    if (sub === '/we/media') return handleMedia(url, request)
    /* v39：探测 WE 本体 / 用 WE 本体真渲染（scene 类只能这样） */
    if (sub === '/we/engine') return handleEngine()
    if (sub === '/we/play') return handlePlay(url)
    return json({ ok: false, reason: 'unknown-endpoint' }, 404)
  }

  return { handle, handleList, handleMedia, handlePlay, handleEngine, catalogOf, close: closeWebHost }
}
