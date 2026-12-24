/**
 * 随包素材白名单（v51）
 *
 * v51 起**贴图与音频全部随包**，不再从用户本机读取任何素材：
 *   - 贴图：`assets/images/Images/etc/*.png`（12 张，见 lib/image-manifest.js）
 *   - 音频：`assets/audio/Sounds/*.wav`（35 个，见 lib/audio-manifest.js）
 *
 * 白名单是**静态清单**而不是扫目录：打包漏文件时测试会直接红，而不是安静地少一张图。
 * 只有清单内的路径会通过 classify(rel, 'bundled')；外部素材根已经移除，
 * 传 `src='theme'` 一律返回 `external-assets-removed`。
 *
 * 纯函数、无依赖，便于单独跑测试（test/whitelist.test.mjs）。
 */
import { AUDIO_FILES, isBundledAudio } from './audio-manifest.js'
import { IMAGE_FILES, isBundledImage } from './image-manifest.js'

export const MAX_FILE_BYTES = 512 * 1024
/**
 * 音频单文件上限。图片 512KB 够用，但内置的下潜音效
 * （`Startup.ALO.AmuSphere.wav` 776KB、`Ready.ALO.Welcome.wav` 988KB）本来就更大，
 * 所以音频单独给一个更宽的上限。
 */
export const MAX_SOUND_BYTES = 2 * 1024 * 1024
export const MAX_TOTAL_BYTES = 4 * 1024 * 1024
export const MAX_PATH_LENGTH = 300

/** Images/etc 下允许的文件名（血条一族 + 时钟底板 + 角色状态浮板）。 */
const ETC_FILE_ALLOW = /^(hp-[a-z0-9-]+|clock-bg|info|panel)\.(png|webp|jpg|jpeg)$/i

const SOUND_EXT = 'wav'
const SOUNDS_TOP = 'Sounds'

function extOf(name) {
  const i = name.lastIndexOf('.')
  return i <= 0 ? '' : name.slice(i + 1).toLowerCase()
}

/**
 * 归一化并切分相对路径。
 * @returns {{ ok: true, segments: string[] } | { ok: false, reason: string }}
 */
export function normalizeRelative(raw) {
  if (typeof raw !== 'string') return { ok: false, reason: 'not-a-string' }
  const trimmed = raw.trim()
  if (trimmed.length === 0) return { ok: false, reason: 'empty' }
  if (trimmed.length > MAX_PATH_LENGTH) return { ok: false, reason: 'too-long' }
  if (trimmed.includes('\0')) return { ok: false, reason: 'nul-byte' }

  const unified = trimmed.replace(/\\/g, '/')
  if (unified.startsWith('/')) return { ok: false, reason: 'absolute-path' }
  if (/^[a-zA-Z]:/.test(unified)) return { ok: false, reason: 'drive-letter' }
  if (unified.includes('//')) return { ok: false, reason: 'empty-segment' }

  const segments = unified.split('/')
  for (const seg of segments) {
    if (seg === '') return { ok: false, reason: 'empty-segment' }
    if (seg === '.' || seg === '..') return { ok: false, reason: 'traversal' }
    if (seg.startsWith('.')) return { ok: false, reason: 'hidden-segment' }
    if (seg.includes(':')) return { ok: false, reason: 'colon-segment' }
  }
  return { ok: true, segments }
}

/**
 * 判定一个相对路径是否在随包素材清单里。
 * @param {string} raw
 * @param {'bundled'|'theme'} [src] v51 只支持 bundled；theme 已移除
 * @returns {{ ok: true, kind: 'image'|'sound' } | { ok: false, reason: string }}
 */
export function classify(raw, src = 'bundled') {
  if (src !== 'bundled') return { ok: false, reason: 'external-assets-removed' }

  const norm = normalizeRelative(raw)
  if (!norm.ok) return norm
  const segs = norm.segments

  if (segs.length < 2) return { ok: false, reason: 'too-shallow' }
  const [top] = segs

  if (top === 'Images') {
    if (segs.length !== 3) return { ok: false, reason: 'image-path-shape' }
    if (segs[1] !== 'etc') return { ok: false, reason: 'image-dir-not-allowed' }
    const file = segs[2]
    if (!ETC_FILE_ALLOW.test(file)) return { ok: false, reason: 'image-file-not-allowed' }
    if (!isBundledImage(raw)) return { ok: false, reason: 'bundled-image-not-allowed' }
    return { ok: true, kind: 'image' }
  }

  if (top === SOUNDS_TOP) {
    if (segs.length !== 2) return { ok: false, reason: 'sound-must-be-flat' }
    const file = segs[1]
    if (extOf(file) !== SOUND_EXT) return { ok: false, reason: 'sound-ext-not-allowed' }
    if (!isBundledAudio(raw)) return { ok: false, reason: 'bundled-sound-not-allowed' }
    return { ok: true, kind: 'sound' }
  }

  return { ok: false, reason: 'bundled-asset-not-allowed' }
}

/** Content-Type。 */
export function contentTypeOf(relPath) {
  const norm = normalizeRelative(relPath)
  if (!norm.ok) return 'application/octet-stream'
  const ext = extOf(norm.segments[norm.segments.length - 1])
  switch (ext) {
    case 'png': return 'image/png'
    case 'jpg':
    case 'jpeg': return 'image/jpeg'
    case 'webp': return 'image/webp'
    case 'wav': return 'audio/wav'
    default: return 'application/octet-stream'
  }
}

/**
 * 单文件大小闸门。图片与音频的上限不同：音频（尤其启动音效）本来就更大。
 * @param {number} bytes
 * @param {'image'|'sound'} [kind]
 */
export function checkFileSize(bytes, kind) {
  if (!Number.isFinite(bytes) || bytes < 0) return { ok: false, reason: 'bad-size' }
  const limit = kind === 'sound' ? MAX_SOUND_BYTES : MAX_FILE_BYTES
  if (bytes > limit) return { ok: false, reason: 'file-too-large' }
  return { ok: true }
}

/** 累计大小闸门（v51 起素材全部随包，不再使用；保留给旧测试/调用方）。 */
export function checkTotalSize(used, next) {
  if (used + next > MAX_TOTAL_BYTES) return { ok: false, reason: 'total-budget-exceeded' }
  return { ok: true }
}

/** 客户端会索取的素材清单（12 张随包贴图；音频清单在 audio-manifest.js）。 */
export const NEEDED_ASSETS = IMAGE_FILES

/** 随包清单转出给 Host / 测试（定义仍在各自的 manifest）。 */
export { AUDIO_FILES, IMAGE_FILES }
