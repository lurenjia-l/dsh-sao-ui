/**
 * 素材白名单（本版已收窄）
 *
 * 只允许：
 *   Images/etc/hp-*.png        —— 血条底板 / 血槽遮罩 / 三档填充 / 余额条
 *   Images/etc/clock-bg.png    —— 时钟底板
 *   Images/etc/info.png        —— 左侧「角色状态」浮板里的节点人形
 *   Images/etc/panel.png       —— 左侧「角色状态」浮板的纸面底板
 *   Sounds/{Feedback,Popup,Dismiss}.*.wav —— 交互音效
 *   Sounds/Notify.*.wav        —— v35 提示音（归档 / 恢复 / 应用设置等）
 *   Sounds/LinkStart.*.wav     —— v34 启动画面的角色语音（见下）
 *   Sounds/Startup.*.wav       —— v34.1 启动画面的「下潜」加载音效（NerveGear / AmuSphere）
 *
 * 上一版用的 Images/background/*（btn / item / panel / dialog）**已移出白名单**：
 * 本版菜单与卡片改用内嵌 SVG + 纯 CSS，不再需要那些贴图。
 *
 * v34 把 `Sounds/LinkStart.*.wav` 放行，v34.1 又把 `Sounds/Startup.*.wav` 放行：
 * 启动画面需要主题包里的那几段「Link Start」语音与「下潜」音效。放行的只是
 * **本机运行时播放**——Host 仍然是从用户自己的安装目录读、读到多少算多少，
 * 插件包里没有任何音频，所以「不打包分发」这条约束没有被破坏。
 * v35 再把 `Sounds/Notify.*.wav` 放行：不同操作的提示音（归档/恢复/应用设置）用它，
 * 否则只有 Click/Menu/Panel/Dismiss 四五个文件，点哪儿都一样。
 * v35.1 起 `Ready.*` 也放行 —— 33 个音效全部可指派（用户要自己挑音色配到具体操作）。
 * 前缀清单仍然保留：只允许 `Sounds/<已知前缀>.<id>.wav` 这种扁平命名，不接受子目录。
 *
 * 纯函数、无依赖，便于单独跑测试（test/whitelist.test.mjs）。
 */

export const MAX_FILE_BYTES = 512 * 1024
/**
 * 音频单文件上限。图片 512KB 够用，但启动画面的下潜音效
 * （`Startup.SAO.NerveGear.wav` 688KB、`Startup.ALO.AmuSphere.wav` 776KB）
 * 本来就比图片大，所以音频单独给一个更宽的上限。
 */
export const MAX_SOUND_BYTES = 2 * 1024 * 1024
export const MAX_TOTAL_BYTES = 4 * 1024 * 1024
export const MAX_PATH_LENGTH = 300

/** Images/etc 下允许的文件名（血条一族 + 时钟底板 + 角色状态浮板）。 */
const ETC_FILE_ALLOW = /^(hp-[a-z0-9-]+|clock-bg|info|panel)\.(png|webp|jpg|jpeg)$/i

/** 启动画面语音的文件名前缀（`Sounds/LinkStart.SAO.Kirito.wav`）。 */
export const STARTUP_VOICE_PREFIX = 'LinkStart.'
/** 启动画面加载音效的文件名前缀（`Sounds/Startup.SAO.NerveGear.wav`）。 */
export const STARTUP_SFX_PREFIX = 'Startup.'

/**
 * 第二个素材根：SAO Utils 2 程序自带的 `Sounds/`（不是主题包）。
 *
 * 命名是通用名：`FeedbackClick.wav` / `PopupPanel.wav` / `NotifyWarning.wav` …，
 * 没有主题包那种 `SAO.` / `ALO.` / `GGO.` 中缀。v36 起放行这一组，
 * 因为用户挑中的 `PopupPanel.wav`（0.93s）在主题包里没有对应物
 * （主题包的 `Popup.SAO.Panel.wav` 只有 0.35s，是另一段音）。
 */
export const APP_SOUND_ALLOW = /^(Feedback|Popup|Dismiss|Notify|LinkStart|Program|Credits)[A-Za-z0-9]*\.wav$/i
/** 程序自带素材根的标志文件（相对于 `SAO Utils 2\Sounds` 这一层）。 */
export const APP_ROOT_MARKER = 'FeedbackClick.wav'

/** 允许的音效前缀（Sounds 下的文件名开头）。 */
const SOUND_PREFIXES = ['Feedback.', 'Popup.', 'Dismiss.', 'Notify.', 'Ready.', STARTUP_VOICE_PREFIX, STARTUP_SFX_PREFIX]
/** 拒收清单：目前是空的（33 个音效全部放行），保留结构方便以后回退。 */
const SOUND_DENY = []

const SOUND_EXT = 'wav'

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
 * 判定一个相对路径是否在允许范围内。
 * @param {string} raw
 * @param {'theme'|'app'} [src] 哪个素材根：theme=主题包（默认），app=程序自带 Sounds
 * @returns {{ ok: true, kind: 'image'|'sound' } | { ok: false, reason: string }}
 */
export function classify(raw, src = 'theme') {
  const norm = normalizeRelative(raw)
  if (!norm.ok) return norm
  const segs = norm.segments

  if (segs.length < 2) return { ok: false, reason: 'too-shallow' }

  const [top] = segs

  if (src === 'app') {
    /* 程序自带根只放 Sounds/<通用名>.wav，扁平、无子目录 */
    if (top !== 'Sounds') return { ok: false, reason: 'app-only-sounds' }
    if (segs.length !== 2) return { ok: false, reason: 'sound-must-be-flat' }
    const file = segs[1]
    if (extOf(file) !== SOUND_EXT) return { ok: false, reason: 'sound-ext-not-allowed' }
    if (!APP_SOUND_ALLOW.test(file)) return { ok: false, reason: 'app-sound-not-allowed' }
    return { ok: true, kind: 'sound' }
  }

  if (top === 'Images') {
    // 只允许 Images/etc/<hp-*|clock-bg>.png —— 三个段，且中间必须是 etc
    if (segs.length !== 3) return { ok: false, reason: 'image-path-shape' }
    if (segs[1] !== 'etc') return { ok: false, reason: 'image-dir-not-allowed' }
    const file = segs[2]
    if (!ETC_FILE_ALLOW.test(file)) return { ok: false, reason: 'image-file-not-allowed' }
    return { ok: true, kind: 'image' }
  }

  if (top === 'Sounds') {
    if (segs.length !== 2) return { ok: false, reason: 'sound-must-be-flat' }
    const file = segs[1]
    if (extOf(file) !== SOUND_EXT) return { ok: false, reason: 'sound-ext-not-allowed' }
    if (SOUND_DENY.some((p) => file.startsWith(p))) return { ok: false, reason: 'sound-denied' }
    if (!SOUND_PREFIXES.some((p) => file.startsWith(p))) return { ok: false, reason: 'sound-not-allowed' }
    return { ok: true, kind: 'sound' }
  }

  return { ok: false, reason: 'top-dir-not-allowed' }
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

/** 累计大小闸门。 */
export function checkTotalSize(used, next) {
  if (used + next > MAX_TOTAL_BYTES) return { ok: false, reason: 'total-budget-exceeded' }
  return { ok: true }
}

/**
 * 客户端会请求的素材清单（相对路径），与原型用到的贴图/音效一一对应。
 * 缺失的那些 Host 不会列进 available，客户端对应部件切到纯 CSS 形态。
 */
export const NEEDED_ASSETS = [
  // 血条
  'Images/etc/hp-main.png',
  'Images/etc/hp-bar-mask.png',
  'Images/etc/hp-bar-green.png',
  'Images/etc/hp-bar-yellow.png',
  'Images/etc/hp-bar-red.png',
  'Images/etc/hp-extra.png',
  'Images/etc/hp-extra-bar-green.png',
  'Images/etc/hp-extra-bar-yellow.png',
  'Images/etc/hp-extra-bar-red.png',
  // 时钟
  'Images/etc/clock-bg.png',
  // 左侧角色状态浮板
  'Images/etc/info.png',
  'Images/etc/panel.png',
  // 音效（v35 起每个动作一个文件；全部来自本机主题包，不打包）
  'Sounds/Feedback.SAO.Click.wav',
  'Sounds/Feedback.ALO.Click.wav',
  'Sounds/Popup.SAO.Menu.wav',
  'Sounds/Popup.SAO.Panel.wav',
  'Sounds/Popup.SAO.Launcher.wav',
  'Sounds/Popup.SAO.Message.wav',
  'Sounds/Popup.ALO.Launcher.wav',
  'Sounds/Dismiss.SAO.Message.wav',
  'Sounds/Dismiss.SAO.Launcher.wav',
  'Sounds/Dismiss.ALO.Message.wav',
  'Sounds/Dismiss.ALO.Launcher.wav',
  'Sounds/Notify.SAO.System.wav',
  'Sounds/Notify.SAO.Message.wav',
  'Sounds/Notify.SAO.Warning.wav',
  'Sounds/Notify.SAO.Present.wav',
  // v36：用户挑中的几条（menuClose / windowClose / newSession / apply 用）
  'Sounds/Popup.ALO.Message.wav',
  'Sounds/Notify.ALO.Message.wav',
  'Sounds/Ready.ALO.Welcome.wav',
  'Sounds/Notify.SAO.Alert.wav',
]

/** 判定某个目录是否是合法的主题素材根（用标志文件确认，而不是只信路径）。 */
export const ROOT_MARKER = 'Images/etc/hp-main.png'
