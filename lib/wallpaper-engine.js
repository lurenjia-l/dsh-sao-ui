/**
 * Wallpaper Engine 壁纸库（Host 半，v48）
 *
 * 浏览器读不到 file://，也**画不了** Wallpaper Engine 的私有场景，所以壁纸一律由
 * 本模块从用户本机的工坊目录读出来、经本机回环路由下发。一次只做四件事：
 *
 *   1. 扫库：把 `project.json` 读成目录清单（video / web / scene / image）
 *      - scene：解析真正的主容器（工坊常声明 scene.json 却只发 scene.pkg）
 *      - image：读 WE 的图片项目（preset：单图 / 目录幻灯片 + 切换间隔）
 *   2. 媒体源（独立回环端口）：Scene 渲染页、WebWallGL 引擎、以及整份壁纸目录
 *      （scene.pkg 可达数百 MB —— 必须 Range + 流式，不能整块进内存）
 *   3. 下发：预览图、视频、图片、幻灯片图都支持 Range（206）；客户端只传 id，
 *      路径一律在服务端从扫描结果里查，不接受客户端传绝对路径
 *   4. 交给 WE 本体：`-control openWallpaper`（scene / application 的终极兜底）
 *
 * 边界：只读、只监听本机回环、**不打包任何壁纸素材**（壁纸是使用者自己的本机内容）。scene 的渲染引擎是 MIT 的
 * WebWallGL（`vendor/webwallgl`），找不到时安静退回作者预览图。
 */
import { createReadStream } from 'node:fs'
import { readFile, readdir, realpath, stat } from 'node:fs/promises'
import { createServer } from 'node:http'
import { spawn } from 'node:child_process'
import { extname, join, resolve, sep } from 'node:path'
import { Readable } from 'node:stream'
import { fileURLToPath } from 'node:url'

import { readImageSize, readVideoSize } from './media-size.js'
import { resolveSceneEngine } from './scene-engine.js'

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

/** 插件根（scene 渲染页与随包引擎都按它定位）。 */
const PLUGIN_DIR = fileURLToPath(new URL('..', import.meta.url))

/** 回环媒体源能下发的扩展名 → Content-Type（scene 渲染页与壁纸目录共用）。 */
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
  '.flac': 'audio/flac',
  '.mp4': 'video/mp4',
  '.m4v': 'video/mp4',
  '.webm': 'video/webm',
  '.ogv': 'video/ogg',
  '.wasm': 'application/wasm',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.bin': 'application/octet-stream',
  '.pkg': 'application/octet-stream',
  '.tex': 'application/octet-stream',
}

const IMAGE_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.avif', '.bmp'])
const VIDEO_EXTS = new Set(['.mp4', '.webm', '.m4v', '.mov', '.mkv', '.ogv'])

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
  '.mov': 'video/quicktime',
  '.mkv': 'video/x-matroska',
  '.ogv': 'video/ogg',
}

/** WE 的图片/幻灯片项目：`imageswitchtimes` 是 1–5 档，不是秒。 */
export const SLIDE_SWITCH_MS = {
  1: 60000,
  2: 300000,
  3: 600000,
  4: 1800000,
  5: 3600000,
}

const SLIDE_DEFAULT_MS = 30000
const SLIDE_MIN_MS = 5000
const SLIDE_MAX_ITEMS = 2000
const SLIDE_MAX_DEPTH = 3

/** `project.json` 里能当壁纸的 type（Asset 类是挂件/可视化，不是壁纸）。 */
const WALLPAPER_TYPES = new Set(['video', 'scene', 'web', 'application', 'image', 'preset', 'picture'])

const PREVIEW_NAMES = ['preview.jpg', 'preview.png', 'preview.jpeg', 'preview.gif', 'preview.webp', 'Preview.jpg']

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

/** 路径必须落在 root 内（防 `..` / 绝对路径 / 拼接逃逸）。 */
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

/** 目录里至少得有一个子目录（带 project.json 或数字命名），才算 Wallpaper Engine 库根。 */
async function looksLikeLibrary(dir) {
  try {
    const info = await stat(dir)
    if (!info.isDirectory()) return false
  } catch {
    return false
  }
  try {
    const names = await readdir(dir, { withFileTypes: true })
    for (const ent of names) {
      if (!ent.isDirectory()) continue
      if (/^\d+$/.test(ent.name)) return true
      try {
        const info = await stat(join(dir, ent.name, 'project.json'))
        if (info.isFile()) return true
      } catch {
        // 这个子目录没有 project.json，继续看下一个
      }
    }
    return false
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
      if (best === undefined || info.size > best.size) best = { path: full, size: info.size, name: ent.name }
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
      if (info.isFile() && info.size > 0) return { path: full, size: info.size, name }
    } catch {
      // 不存在就试下一个
    }
  }
  return undefined
}

/** 扩展名（小写，含点）。 */
function extOf(name) {
  return extname(String(name)).toLowerCase()
}

/**
 * 解析 Scene 的**真实**主容器。
 * 工坊项目常出现「project.json 声明 scene.json，但目录里只有 scene.pkg」（以及反过来），
 * 所以按 声明值 → scene.pkg → scene.json → 目录里唯一的 .pkg 逐级兜底。
 * @param {string} dir
 * @param {unknown} declared project.json 的 file 字段
 * @returns {Promise<{ rel: string, path: string, size: number } | undefined>}
 */
async function resolveSceneEntry(dir, declared) {
  const rels = []
  const push = (value) => {
    if (typeof value !== 'string') return
    const rel = value.replace(/\\/g, '/').trim()
    if (rel === '' || rel.length > 400 || rel.includes('\0')) return
    if (rel.startsWith('/') || /^[a-zA-Z]:/.test(rel)) return
    if (rel.split('/').some((part) => part === '' || part === '.' || part === '..')) return
    if (!rels.includes(rel)) rels.push(rel)
  }
  if (typeof declared === 'string' && /\.(pkg|json)$/i.test(declared)) push(declared)
  push('scene.pkg')
  push('scene.json')

  for (const rel of rels) {
    const full = containedPath(dir, rel.split('/'))
    if (full === undefined) continue
    try {
      const info = await stat(full)
      if (info.isFile() && info.size > 0) return { rel, path: full, size: info.size }
    } catch {
      // 试下一个
    }
  }
  /* 最后：目录里恰好只有一个 .pkg 时认它（松散工程有时用自定义名）。 */
  try {
    const names = (await readdir(dir)).filter((name) => extOf(name) === '.pkg')
    if (names.length === 1) {
      const full = join(dir, names[0])
      const info = await stat(full)
      if (info.isFile() && info.size > 0) return { rel: names[0], path: full, size: info.size }
    }
  } catch {
    // 读不到目录：没有 scene
  }
  return undefined
}

/** 自然序：`1.jpg < 2.jpg < 10.jpg`。 */
function naturalCompare(a, b) {
  const ax = String(a).match(/(\d+|\D+)/g) || []
  const bx = String(b).match(/(\d+|\D+)/g) || []
  for (let i = 0; i < Math.min(ax.length, bx.length); i += 1) {
    const an = ax[i]
    const bn = bx[i]
    if (an === bn) continue
    const aNum = /^\d+$/.test(an)
    const bNum = /^\d+$/.test(bn)
    if (aNum && bNum) {
      const diff = Number(an) - Number(bn)
      if (diff !== 0) return diff
    } else {
      return an < bn ? -1 : an > bn ? 1 : 0
    }
  }
  return ax.length - bx.length
}

/**
 * 递归列一个图片目录（相对路径，正斜杠）。
 * @param {string} dir 壁纸根目录
 * @param {string} relDir 项目内相对目录（空 = 根）
 * @param {number} depth
 * @returns {Promise<string[]>}
 */
async function listImages(dir, relDir = '', depth = 0) {
  const out = []
  if (depth > SLIDE_MAX_DEPTH) return out
  let entries
  try {
    entries = await readdir(join(dir, ...relDir.split('/').filter(Boolean)), { withFileTypes: true })
  } catch {
    return out
  }
  const files = []
  const dirs = []
  for (const ent of entries) {
    if (ent.name.startsWith('.')) continue
    if (ent.isDirectory()) dirs.push(ent.name)
    else if (ent.isFile() && IMAGE_EXTS.has(extOf(ent.name)) && !/^preview\./i.test(ent.name)) files.push(ent.name)
  }
  files.sort(naturalCompare)
  dirs.sort(naturalCompare)
  for (const name of files) {
    out.push(relDir === '' ? name : relDir + '/' + name)
    if (out.length >= SLIDE_MAX_ITEMS) return out
  }
  for (const name of dirs) {
    const nested = await listImages(dir, relDir === '' ? name : relDir + '/' + name, depth + 1)
    for (const rel of nested) {
      out.push(rel)
      if (out.length >= SLIDE_MAX_ITEMS) return out
    }
  }
  return out
}

/**
 * WE 图片/幻灯片项目的图片集与切换间隔。
 * @param {string} dir
 * @param {Record<string, unknown> | null} project
 * @returns {Promise<{ slides: string[], intervalMs: number | null, single: boolean }>}
 */
async function pictureInfoOf(dir, project) {
  const preset = project && typeof project.preset === 'object' && project.preset !== null ? project.preset : null
  const slides = []
  let intervalMs = null
  let single = true

  if (preset !== null) {
    const mode = Number(preset.wallpapermode)
    single = !(mode === 2)
    const custom = typeof preset.customdirectory === 'string' ? preset.customdirectory.trim() : ''
    if (custom !== '' && !custom.includes('..') && !custom.startsWith('/') && !/^[a-zA-Z]:/.test(custom)) {
      const listed = await listImages(dir, custom.replace(/\\/g, '/').replace(/^\/+|\/+$/g, ''))
      for (const rel of listed) slides.push(rel)
    }
    const image = typeof preset.image === 'string' ? preset.image.trim() : ''
    if (slides.length === 0 && image !== '' && !image.includes('..')) {
      const full = containedPath(dir, image.replace(/\\/g, '/').split('/'))
      if (full !== undefined) {
        try {
          const info = await stat(full)
          if (info.isFile() && IMAGE_EXTS.has(extOf(full))) slides.push(image.replace(/\\/g, '/'))
        } catch {
          // 单图丢了：退回全目录扫
        }
      }
    }
    const switchTimes = Number(preset.imageswitchtimes)
    if (Number.isFinite(switchTimes) && SLIDE_SWITCH_MS[switchTimes] !== undefined) {
      intervalMs = SLIDE_SWITCH_MS[switchTimes]
    }
  }

  /* 没 preset（或 preset 没给出图）时，把项目根目录里的图当图片集 —— 但排除
     `preview.*`，它是封面而不是画面。 */
  if (slides.length === 0) {
    const declared = project && typeof project.file === 'string' ? project.file.replace(/\\/g, '/').trim() : ''
    if (declared !== '' && IMAGE_EXTS.has(extOf(declared))) {
      const full = containedPath(dir, declared.split('/'))
      if (full !== undefined) {
        try {
          const info = await stat(full)
          if (info.isFile() && info.size > 0) slides.push(declared)
        } catch {
          // 声明丢了：退到扫目录
        }
      }
    }
    if (slides.length === 0) {
      const listed = await listImages(dir, '')
      for (const rel of listed) slides.push(rel)
    }
  }

  if (slides.length > 1) single = false
  return { slides, intervalMs, single }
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
    if (!ent.isDirectory()) continue
    const id = ent.name
    if (id.startsWith('.')) continue
    const dir = join(root, id)
    const project = await readProject(dir)

    // Asset（可视化 / 光标特效）不是壁纸，不列
    const category = project && typeof project.category === 'string' ? project.category.toLowerCase() : ''
    if (category === 'asset') continue

    const declaredRaw = project && typeof project.type === 'string' ? project.type.trim().toLowerCase() : ''
    const declared = WALLPAPER_TYPES.has(declaredRaw) ? declaredRaw : ''
    if (declaredRaw !== '' && declared === '' && project && typeof project.file === 'string') {
      /* 认不出的 type（新版 WE 可能加值）：既不是 Asset 就按文件推断，不整条丢弃。 */
    }

    const fileRel = project && typeof project.file === 'string' ? project.file.trim() : ''
    const fileExt = fileRel === '' ? '' : extOf(fileRel)

    /* --- 视频 --- */
    let video
    if (declared === 'video' || VIDEO_EXTS.has(fileExt)) {
      if (VIDEO_EXTS.has(fileExt)) {
        const full = containedPath(dir, fileRel.replace(/\\/g, '/').split('/'))
        if (full !== undefined) {
          try {
            const info = await stat(full)
            if (info.isFile() && info.size > 0) video = { path: full, size: info.size, name: fileRel }
          } catch {
            // 落到下面的兜底
          }
        }
      }
      if (video === undefined) video = await largestVideo(dir)
    }

    /* --- 网页 --- */
    let webEntry = null
    if (declared === 'web' || fileExt === '.html' || fileExt === '.htm') {
      if (fileExt === '.html' || fileExt === '.htm') {
        webEntry = fileRel.replace(/\\/g, '/')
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

    /* --- 场景（真正的容器）--- */
    let sceneEntry
    if (declared === 'scene' || declared === '' || declared === 'application') {
      sceneEntry = await resolveSceneEntry(dir, fileRel)
    }

    /* --- 图片 / 幻灯片 --- */
    let picture
    if (declared === 'image' || declared === 'preset' || declared === 'picture' || IMAGE_EXTS.has(fileExt)) {
      picture = await pictureInfoOf(dir, project)
    } else if (declared === '' && sceneEntry === undefined && video === undefined && webEntry === null) {
      picture = await pictureInfoOf(dir, project)
    }

    /* --- 预览图 --- */
    let preview
    const previewRel = project && typeof project.preview === 'string' ? project.preview.trim() : ''
    if (previewRel !== '' && IMAGE_EXTS.has(extOf(previewRel))) {
      const full = containedPath(dir, previewRel.replace(/\\/g, '/').split('/'))
      if (full !== undefined) {
        try {
          const info = await stat(full)
          if (info.isFile() && info.size > 0) preview = { path: full, size: info.size, name: previewRel }
        } catch {
          // 落到下面的兜底
        }
      }
    }
    if (preview === undefined) preview = await firstPreview(dir)
    if (preview === undefined && picture && picture.slides.length > 0) {
      const first = picture.slides[0]
      const full = containedPath(dir, first.split('/'))
      if (full !== undefined) {
        try {
          const info = await stat(full)
          if (info.isFile() && info.size > 0) preview = { path: full, size: info.size, name: first }
        } catch {
          // 没有封面也照样列（上屏用 slides[0]）
        }
      }
    }

    /* --- 归类 --- */
    let kind
    if (video !== undefined) kind = 'video'
    else if (webEntry !== null) kind = 'web'
    else if (sceneEntry !== undefined) kind = 'scene'
    else if (picture && picture.slides.length > 0) kind = 'image'
    else if (preview !== undefined) kind = 'image'
    else continue // 没图没视频没场景：列出来也是白点

    const type = declared !== ''
      ? (declared === 'preset' || declared === 'picture' ? 'image' : declared)
      : kind

    /* 主媒体文件：`-control openWallpaper -file` 要它 */
    let mainPath = null
    if (video !== undefined) mainPath = video.path
    else if (sceneEntry !== undefined) mainPath = sceneEntry.path
    else if (webEntry !== null) mainPath = join(dir, ...webEntry.split('/'))
    else if (picture && picture.slides.length > 0) mainPath = join(dir, ...picture.slides[0].split('/'))
    if (mainPath !== null) {
      try {
        const info = await stat(mainPath)
        if (!info.isFile()) mainPath = null
      } catch {
        mainPath = null
      }
    }

    const title = project && typeof project.title === 'string' && project.title.trim() !== ''
      ? project.title.trim()
      : id
    const tags = project && Array.isArray(project.tags)
      ? project.tags.filter((tag) => typeof tag === 'string').slice(0, 6)
      : []

    const previewSize = preview === undefined ? undefined : await readImageSize(preview.path)
    const videoSize = video === undefined ? undefined : await readVideoSize(video.path, video.size)

    items.push({
      id,
      dir,
      title,
      type,
      kind,
      hasVideo: video !== undefined,
      hasPreview: preview !== undefined,
      videoPath: video === undefined ? null : video.path,
      previewPath: preview === undefined ? null : preview.path,
      previewRel: preview === undefined ? null : (preview.name || null),
      mainPath,
      webEntry,
      sceneEntry: sceneEntry === undefined ? null : sceneEntry.rel,
      sceneBytes: sceneEntry === undefined ? 0 : sceneEntry.size,
      slides: picture ? picture.slides : [],
      slideIntervalMs: picture ? picture.intervalMs : null,
      imageEntry: picture && picture.slides.length > 0 ? picture.slides[0] : null,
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

/** 壁纸 id 的安全形状：目录名，不含路径分隔符 / 穿越段。 */
function isSafeId(id) {
  if (typeof id !== 'string') return false
  const value = id.trim()
  if (value === '' || value.length > 160) return false
  if (value.includes('/') || value.includes('\\') || value.includes('\0')) return false
  if (value.includes('..')) return false
  return true
}

/** 解析 `Range: bytes=a-b`，返回 { start, end } / 'invalid' / null（没带 Range）。 */
export function parseRange(header, size) {
  if (typeof header !== 'string' || header.trim() === '') return null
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

/** 把一段相对路径编码成 URL 路径（逐段编码，保留斜杠）。 */
function encodeRel(rel) {
  return String(rel).replace(/\\/g, '/').split('/').filter(Boolean).map(encodeURIComponent).join('/')
}

/**
 * 壁纸库 API 工厂。独立成工厂是为了让测试注入 fixture 根目录
 * （传 defaults: [] + steam:false 就能模拟「本机没装 Wallpaper Engine」）。
 *
 * @param {{
 *   configured?: string,
 *   defaults?: string[],
 *   steam?: boolean,
 *   cacheMs?: number,
 *   now?: () => number,
 *   spawn?: Function,
 *   wallpaperEnginePath?: string,
 *   weExecutables?: string[],
 *   webwallglPath?: string,
 *   sceneEngineCandidates?: string[],
 * }} options
 */
export function createWallpaperEngineApi(options = {}) {
  const configured = typeof options.configured === 'string' ? options.configured : ''
  const defaults = Array.isArray(options.defaults) ? options.defaults : DEFAULT_WE_ROOTS
  /* Steam 库自动探测可以关掉（单测隔离用）；生产默认开。 */
  const steam = options.steam !== false
  const cacheMs = Number.isFinite(options.cacheMs) ? Math.max(0, options.cacheMs) : DEFAULT_CACHE_MS
  const now = typeof options.now === 'function' ? options.now : Date.now
  /* 网页 / 场景壁纸共用：单独的回环服务（跨源，沙箱里碰不到 DSH 页面） */
  const spawnProcess = typeof options.spawn === 'function' ? options.spawn : spawn
  const weInstall = typeof options.wallpaperEnginePath === 'string' ? options.wallpaperEnginePath : ''
  /* 单测可以整体替换 WE 可执行文件候选（`[]` = 模拟没装 WE） */
  const explicitExecutables = Array.isArray(options.weExecutables) ? options.weExecutables : null
  /* Scene 渲染引擎：配置 → 环境 → 随包 → 已安装；单测可指定 candidates */
  const webwallglPath = typeof options.webwallglPath === 'string' ? options.webwallglPath : ''
  const engineCandidates = Array.isArray(options.sceneEngineCandidates) ? options.sceneEngineCandidates : null

  /** root → { at, items } */
  const cache = new Map()

  /**
   * 库根解析的短缓存（30 秒）。
   * 为什么必须缓存：视频 seek 会连着打几十次 `/we/media`，而 `resolveWeRoot` 要逐个子目录
   * stat `project.json`（本机 99 个目录）—— 不缓存的话每次 Range 请求都白付一遍扫描成本。
   */
  const rootCache = new Map()
  async function rootOf(requested = '') {
    const key = String(requested || '')
    const hit = rootCache.get(key)
    if (hit !== undefined && now() - hit.at < 30000) return hit.value
    const value = await resolveWeRoot({ requested: key, configured, defaults, steam })
    rootCache.set(key, { at: now(), value })
    return value
  }

  /** 回环媒体服务：{ server, port, starting, engine } */
  const mediaHost = { server: null, port: 0, starting: null, engine: undefined }

  async function catalogOf(root, { fresh } = {}) {
    const hit = cache.get(root)
    if (!fresh && hit !== undefined && now() - hit.at < cacheMs) return hit.items
    const items = await scanWeLibrary(root)
    cache.set(root, { at: now(), items })
    return items
  }

  /** 客户端可见的 URL：预览图 / 视频 / 图片都走本模块的路由。 */
  function urlsOf(id) {
    return {
      previewUrl: '/sao-ui-assets/we/media?id=' + encodeURIComponent(id) + '&kind=preview',
      videoUrl: '/sao-ui-assets/we/media?id=' + encodeURIComponent(id) + '&kind=video',
      imageUrl: '/sao-ui-assets/we/media?id=' + encodeURIComponent(id) + '&kind=image',
    }
  }

  /* ================================================================ *
   * 回环媒体源
   *
   * 为什么不用应用源：① Scene 渲染页是跨源 iframe，需要一个它自己同源的目录；
   * ② `scene.pkg` 实测 100–336MB，经插件路由挤不过首帧预算，还会撞上桌面端的
   *    请求头栅栏。所以单独起一个只监听 127.0.0.1 的静态服务：
   *      /scene/…     插件自带的渲染页
   *      /engine/…    随包的 WebWallGL 引擎
   *      /wall/<id>/… 该壁纸目录里的任意白名单文件（scene.pkg / project.json / 贴图）
   *      /w/<id>/…    旧的网页壁纸路径（保留，避免老客户端失效）
   * 只读、只下发白名单扩展名、路径必须落在该壁纸目录内、不列目录。
   * ================================================================ */

  function origin() {
    return mediaHost.port > 0 ? 'http://127.0.0.1:' + mediaHost.port : null
  }

  async function ensureMediaHost() {
    if (mediaHost.server !== null) return mediaHost.port
    if (mediaHost.starting !== null) return mediaHost.starting
    mediaHost.starting = new Promise((resolvePort) => {
      const server = createServer((req, res) => {
        handleOrigin(req, res).catch(() => {
          try { res.writeHead(500); res.end() } catch { /* 已经断了 */ }
          try { res.destroy() } catch { /* 已经关了 */ }
        })
      })
      server.on('error', () => {
        mediaHost.starting = null
        mediaHost.port = 0
        resolvePort(0)
      })
      server.listen(0, '127.0.0.1', () => {
        const address = server.address()
        mediaHost.server = server
        mediaHost.port = address && typeof address === 'object' ? address.port : 0
        mediaHost.starting = null
        resolvePort(mediaHost.port)
      })
    })
    return mediaHost.starting
  }

  function closeMediaHost() {
    const server = mediaHost.server
    if (server !== null) {
      try { server.close() } catch { /* 已经关了 */ }
      /* 浏览器/undici 会把 keep-alive 连接挂着：不掐掉，进程退不出去 */
      try {
        if (typeof server.closeAllConnections === 'function') server.closeAllConnections()
      } catch { /* 老 Node 没有这个方法 */ }
    }
    mediaHost.server = null
    mediaHost.port = 0
    mediaHost.starting = null
    mediaHost.engine = undefined
  }

  /** 解码 URL 路径段（失败返回 null）。 */
  function decodeSegments(url) {
    const raw = url.pathname.split('/').filter(Boolean)
    const out = []
    for (const part of raw) {
      let value
      try {
        value = decodeURIComponent(part)
      } catch {
        return null
      }
      if (value === '' || value === '.' || value === '..') return null
      out.push(value)
    }
    return out
  }

  /** 把文件写到响应上：Range / ETag / HEAD / 流式，一次只有这一份实现。 */
  async function serveFile(req, res, full, { adminCache = false } = {}) {
    let info
    try {
      info = await stat(full)
    } catch {
      res.writeHead(404); res.end(); return
    }
    if (!info.isFile() || info.size <= 0) { res.writeHead(404); res.end(); return }

    const type = WEB_TYPES[extOf(full)] || 'application/octet-stream'
    const etag = 'W/"' + info.size.toString(16) + '-' + Math.round(info.mtimeMs).toString(16) + '"'
    const baseHeaders = {
      'content-type': type,
      'accept-ranges': 'bytes',
      'x-content-type-options': 'nosniff',
      'cache-control': adminCache ? 'private, max-age=60' : 'private, max-age=0, must-revalidate',
      etag,
      'last-modified': new Date(info.mtimeMs).toUTCString(),
    }

    const inm = req.headers['if-none-match']
    if (!req.headers.range && typeof inm === 'string' && inm.split(',').map((v) => v.trim()).includes(etag)) {
      res.writeHead(304, { etag, 'cache-control': baseHeaders['cache-control'] })
      res.end()
      return
    }

    const range = parseRange(req.headers.range, info.size)
    if (range === 'invalid') {
      res.writeHead(416, {
        'content-type': type,
        'accept-ranges': 'bytes',
        'content-range': 'bytes */' + String(info.size),
      })
      res.end()
      return
    }

    if (range !== null) {
      const length = range.end - range.start + 1
      const headers = {
        ...baseHeaders,
        'content-range': 'bytes ' + range.start + '-' + range.end + '/' + info.size,
        'content-length': String(length),
      }
      if (req.method === 'HEAD') { res.writeHead(206, headers); res.end(); return }
      res.writeHead(206, headers)
      const stream = createReadStream(full, { start: range.start, end: range.end })
      stream.on('error', () => { try { res.destroy() } catch { /* 断了 */ } })
      stream.pipe(res)
      return
    }

    const headers = { ...baseHeaders, 'content-length': String(info.size) }
    if (req.method === 'HEAD') { res.writeHead(200, headers); res.end(); return }
    res.writeHead(200, headers)
    const stream = createReadStream(full)
    stream.on('error', () => { try { res.destroy() } catch { /* 断了 */ } })
    stream.pipe(res)
  }

  /** 真实路径必须仍落在 root 内（解析符号链接 / junction，防绕开围栏）。 */
  async function realContained(root, full) {
    try {
      const [realRoot, realFull] = await Promise.all([realpath(root), realpath(full)])
      const withSep = realRoot.endsWith(sep) ? realRoot : realRoot + sep
      if (realFull !== realRoot && !realFull.startsWith(withSep)) return undefined
      return realFull
    } catch {
      return undefined
    }
  }

  async function handleOrigin(req, res) {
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
    const segments = decodeSegments(url)
    if (segments === null || segments.length === 0) { res.writeHead(404); res.end(); return }
    const head = segments[0]

    /* 渲染页（插件自带） */
    if (head === 'scene') {
      const name = segments[1] === undefined || segments[1] === '' ? 'index.html' : segments[1]
      if (segments.length > 2) { res.writeHead(404); res.end(); return }
      const allowed = new Set(['index.html', 'renderer.js'])
      if (!allowed.has(name)) { res.writeHead(404); res.end(); return }
      await serveFile(req, res, join(PLUGIN_DIR, 'lib', 'scene-page', name), { adminCache: true })
      return
    }

    /* 引擎（随包 / 已安装） */
    if (head === 'engine' && segments.length === 2 && segments[1] === 'webwallgl.global.min.js') {
      if (mediaHost.engine === undefined) {
        mediaHost.engine = await resolveSceneEngine({
          configured: webwallglPath,
          ...(engineCandidates === null ? {} : { candidates: engineCandidates }),
        }) || null
      }
      if (mediaHost.engine === null) { res.writeHead(404, { 'cache-control': 'no-store' }); res.end(); return }
      await serveFile(req, res, mediaHost.engine.path, { adminCache: true })
      return
    }

    /* 壁纸目录：/wall/<id>/<rel>（全部类型）与 /w/<id>/<rel>（旧网页路径） */
    if ((head === 'wall' || head === 'w') && segments.length >= 3) {
      const id = segments[1]
      const rel = segments.slice(2)
      const resolvedRoot = await rootOf('')
      if (resolvedRoot === undefined) { res.writeHead(404); res.end(); return }
      const items = await catalogOf(resolvedRoot.root)
      const item = items.find((entry) => entry.id === id)
      if (item === undefined) { res.writeHead(404); res.end(); return }
      /* 旧的 /w/ 只服务网页壁纸（保持 v39 的安全边界）；/wall/ 才服务整份目录 */
      if (head === 'w' && item.webEntry === null) { res.writeHead(403); res.end(); return }

      const full = containedPath(join(resolvedRoot.root, item.id), rel)
      if (full === undefined) { res.writeHead(403); res.end(); return }
      if (WEB_TYPES[extOf(full)] === undefined) { res.writeHead(403); res.end(); return }
      const real = await realContained(join(resolvedRoot.root, item.id), full)
      if (real === undefined) { res.writeHead(403); res.end(); return }
      await serveFile(req, res, real)
      return
    }

    res.writeHead(404); res.end()
  }

  /* ================================================================ *
   * 用 Wallpaper Engine 本体真渲染（v39）
   *
   * 浏览器里没有 WE 的渲染器（scene = 私有场景图 + .tex 贴图 + 私有 shader），
   * WebWallGL 能近似渲染，但遇到它不支持的 shader/效果时，最终兜底是让 WE 自己画：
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

  /** GET /we/engine —— 探测 WE 本体与 Scene 渲染引擎（不启动任何东西）。 */
  async function handleEngine() {
    const exe = await resolveWeExecutable()
    const engine = await resolveSceneEngine({
      configured: webwallglPath,
      ...(engineCandidates === null ? {} : { candidates: engineCandidates }),
    })
    return json({
      ok: true,
      found: exe !== null,
      exe,
      sceneEngine: engine === undefined
        ? { found: false, path: null, source: null }
        : { found: true, path: engine.path, source: engine.source },
    })
  }

  /** GET /we/play?id=<数字>[&window=名字] —— 用 WE 本体打开这张壁纸。 */
  async function handlePlay(url) {
    const id = url.searchParams.get('id') || ''
    if (!isSafeId(id)) return json({ ok: false, reason: 'bad-id' }, 400)
    const resolvedRoot = await rootOf('')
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
    const resolvedRoot = await rootOf(requested)
    if (resolvedRoot === undefined) {
      return json({
        ok: true,
        found: false,
        root: null,
        source: null,
        items: [],
        counts: { total: 0, video: 0, image: 0, web: 0, scene: 0, picture: 0 },
        hint: '把 Wallpaper Engine 的 workshop/content/431960 目录填进配置 wallpaperEngineDir',
      })
    }
    const items = await catalogOf(resolvedRoot.root, { fresh: url.searchParams.get('fresh') === '1' })

    /* 有 Scene / Web 壁纸才起回环服务（Scene 渲染页与整包文件都走它）。 */
    const needsOrigin = items.some((item) => item.sceneEntry !== null || item.webEntry !== null)
    if (needsOrigin) await ensureMediaHost()
    const webOrigin = origin()
    const engine = mediaHost.engine === undefined
      ? await resolveSceneEngine({
        configured: webwallglPath,
        ...(engineCandidates === null ? {} : { candidates: engineCandidates }),
      })
      : mediaHost.engine
    const engineFound = engine !== undefined && engine !== null

    const publicItems = items.map((item) => {
      const slides = item.slides.map((rel) => ({
        rel,
        url: '/sao-ui-assets/we/media?id=' + encodeURIComponent(item.id)
          + '&kind=slide&p=' + encodeURIComponent(rel),
      }))
      let sceneUrl = null
      if (item.sceneEntry !== null && webOrigin !== null && engineFound) {
        sceneUrl = webOrigin + '/scene/index.html?'
          + new URLSearchParams({ id: item.id, fit: 'cover', fps: '30', muted: '1', autoq: '1' }).toString()
      }
      return {
        id: item.id,
        title: item.title,
        type: item.type,
        kind: item.kind,
        hasVideo: item.hasVideo,
        hasPreview: item.hasPreview,
        size: item.size,
        tags: item.tags,
        previewWidth: item.previewWidth,
        previewHeight: item.previewHeight,
        videoWidth: item.videoWidth,
        videoHeight: item.videoHeight,
        /* Scene：渲染页地址（引擎缺失时为 null，客户端退回预览图） */
        sceneUrl,
        sceneEntry: item.sceneEntry,
        sceneBytes: item.sceneBytes,
        /* 图片 / 幻灯片 */
        slides,
        slideIntervalMs: item.slideIntervalMs,
        /* 网页壁纸的跨源地址（能在 iframe 里真跑） */
        webUrl: item.webEntry !== null && webOrigin !== null
          ? webOrigin + '/w/' + encodeURIComponent(item.id) + '/' + encodeRel(item.webEntry)
          : null,
        videoPath: item.videoPath,
        previewPath: item.previewPath,
        ...urlsOf(item.id),
      }
    })

    return json({
      ok: true,
      found: true,
      root: resolvedRoot.root,
      source: resolvedRoot.source,
      /* 回环媒体源（web / scene 共用） */
      webOrigin,
      sceneEngine: engineFound
        ? { found: true, source: engine.source }
        : { found: false, source: null },
      items: publicItems,
      counts: {
        total: items.length,
        video: items.filter((item) => item.kind === 'video').length,
        image: items.filter((item) => item.kind === 'image').length,
        web: items.filter((item) => item.webEntry !== null).length,
        scene: items.filter((item) => item.sceneEntry !== null).length,
        picture: items.filter((item) => item.slides.length > 1).length,
      },
    })
  }

  /**
   * GET /we/media?id=<id>&kind=preview|video|image|slide[&p=]
   * 支持 Range（视频必需：浏览器靠它 seek 与循环）。大文件流式读，不整块进内存。
   */
  async function handleMedia(url, request) {
    const id = url.searchParams.get('id') || ''
    const rawKind = url.searchParams.get('kind') || 'preview'
    const kind = rawKind === 'video' || rawKind === 'image' || rawKind === 'slide' ? rawKind : 'preview'
    if (!isSafeId(id)) return json({ ok: false, reason: 'bad-id' }, 400)

    const requested = url.searchParams.get('dir') || ''
    const resolvedRoot = await rootOf(requested)
    if (resolvedRoot === undefined) return json({ ok: false, reason: 'no-library' }, 404)

    const items = await catalogOf(resolvedRoot.root)
    const item = items.find((entry) => entry.id === id)
    if (item === undefined) return json({ ok: false, reason: 'not-found' }, 404)

    let file
    if (kind === 'video') file = item.videoPath
    else if (kind === 'image') {
      file = item.imageEntry === null ? null : join(item.dir, ...item.imageEntry.split('/'))
    } else if (kind === 'slide') {
      const rel = url.searchParams.get('p') || ''
      /* 只认扫描结果里的图：客户端传的 p 必须命中白名单 */
      file = item.slides.includes(rel) ? join(item.dir, ...rel.split('/')) : null
      if (file === null) return json({ ok: false, reason: 'no-slide' }, 404)
    } else {
      file = item.previewPath
    }

    if (file === null || file === undefined) {
      return json({ ok: false, reason: kind === 'video' ? 'no-video' : kind === 'image' ? 'no-image' : 'no-preview' }, 404)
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

    const ext = extOf(file)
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
    if ((kind === 'preview' || kind === 'image' || kind === 'slide') && info.size <= 8 * 1024 * 1024) {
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
   *   /we/media        预览图 / 视频 / 图片 / 幻灯片字节（支持 Range）
   *   /we/engine       WE 本体与 Scene 引擎探测
   *   /we/play         用 WE 本体播放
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
    if (sub === '/we/engine') return handleEngine()
    if (sub === '/we/play') return handlePlay(url)
    return json({ ok: false, reason: 'unknown-endpoint' }, 404)
  }

  return {
    handle,
    handleList,
    handleMedia,
    handlePlay,
    handleEngine,
    catalogOf,
    ensureMediaHost,
    origin,
    handleOrigin,
    close: closeMediaHost,
  }
}
