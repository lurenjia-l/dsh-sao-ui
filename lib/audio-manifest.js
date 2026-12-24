/**
 * 内置音频清单（v50）
 *
 * 从 v50 起，插件**自带**全部音频，不再在运行时去 SAO Utils 主题包 / 安装目录里找：
 *   - 33 个主题音效（SAO / ALO / GGO 三套界面音 + LinkStart 角色语音 + Startup 下潜音）
 *   - 2 个程序音效（PopupPanel 0.93s / ProgramStart 4.1s）
 *
 * 物理位置：`<插件根>/assets/audio/Sounds/<文件名>`（扁平，无子目录）。
 * 对外仍然用 `Sounds/<文件名>` 这种相对路径：客户端、Host 的 `/asset?p=…&src=bundled`
 * 与 `/state` 的 `available` 都沿用同一套字符串，老代码里的 SOUND_FILES 表不用改。
 *
 * 这份清单同时是**允许清单**：只有列在这里的文件才会被 `/asset` 下发，目录里多出来的
 * 文件也不会被读到（见 lib/whitelist.js 的 classify(rel, 'bundled')）。
 *
 * 为什么不用扫描目录？清单是静态的，单元测试能逐一核对「客户端要的每个音效都真的在包里」，
 * 扫描目录做不到这一点（打包漏文件时只会安静地少一个音效）。
 *
 * 纯数据 / 纯函数、无 Node API，Host 与测试都能直接 import。
 */

/** 相对插件根的音频目录（`assets/audio`）。 */
export const AUDIO_DIR = 'assets/audio'

/** 所有随包音频，`Sounds/<文件名>`。 */
export const AUDIO_FILES = Object.freeze([
  'Sounds/Dismiss.ALO.Launcher.wav',
  'Sounds/Dismiss.ALO.Message.wav',
  'Sounds/Dismiss.SAO.Launcher.wav',
  'Sounds/Dismiss.SAO.Message.wav',
  'Sounds/Feedback.ALO.Click.wav',
  'Sounds/Feedback.SAO.Click.wav',
  'Sounds/LinkStart.ALO.Asuna.wav',
  'Sounds/LinkStart.ALO.Kirito.wav',
  'Sounds/LinkStart.ALO.Leafa.wav',
  'Sounds/LinkStart.GGO.Kirito.wav',
  'Sounds/LinkStart.GGO.Kirito2.wav',
  'Sounds/LinkStart.GGO.Sinon.wav',
  'Sounds/LinkStart.GGO.Sinon2.wav',
  'Sounds/LinkStart.SAO.Asuna.wav',
  'Sounds/LinkStart.SAO.Kirito.wav',
  'Sounds/Notify.ALO.Message.wav',
  'Sounds/Notify.SAO.Alert.wav',
  'Sounds/Notify.SAO.Message.wav',
  'Sounds/Notify.SAO.Present.wav',
  'Sounds/Notify.SAO.System.wav',
  'Sounds/Notify.SAO.Warning.wav',
  'Sounds/Popup.ALO.Launcher.wav',
  'Sounds/Popup.ALO.Message.wav',
  'Sounds/Popup.SAO.Launcher.wav',
  'Sounds/Popup.SAO.Menu.wav',
  'Sounds/Popup.SAO.Message.wav',
  'Sounds/Popup.SAO.Panel.wav',
  'Sounds/PopupPanel.wav',
  'Sounds/ProgramStart.wav',
  'Sounds/Ready.ALO.Welcome.wav',
  'Sounds/Ready.SAO.Welcome.wav',
  'Sounds/Startup.ALO.AmuSphere.wav',
  'Sounds/Startup.ALO.NerveGear.wav',
  'Sounds/Startup.GGO.AmuSphere.wav',
  'Sounds/Startup.SAO.NerveGear.wav',
])

/** 启动画面语音的文件名前缀（`Sounds/LinkStart.SAO.Kirito.wav`）。 */
export const STARTUP_VOICE_PREFIX = 'LinkStart.'
/** 启动画面加载音效的文件名前缀（`Sounds/Startup.SAO.NerveGear.wav`）。 */
export const STARTUP_SFX_PREFIX = 'Startup.'

const AUDIO_INDEX = new Set(AUDIO_FILES)

/**
 * 取文件名（`Sounds/X.wav` → `X.wav`）；不是清单内的路径返回 undefined。
 * 反斜杠会先归一化成 `/`（和 lib/whitelist.js 的 normalizeRelative 保持一致）。
 * @param {string} rel
 * @returns {string | undefined}
 */
export function audioFileNameOf(rel) {
  if (typeof rel !== 'string') return undefined
  const norm = rel.replace(/\\/g, '/')
  if (!AUDIO_INDEX.has(norm)) return undefined
  return norm.slice('Sounds/'.length)
}

/** 是不是随包音频（`Sounds/<清单内的文件>`）。 */
export function isBundledAudio(rel) {
  return audioFileNameOf(rel) !== undefined
}

/**
 * 扫清单里以某个前缀开头的文件，返回 id 列表（`LinkStart.SAO.Kirito.wav` → `SAO.Kirito`）。
 * @param {string} prefix
 * @returns {string[]}
 */
function idsWithPrefix(prefix) {
  const ids = []
  for (const rel of AUDIO_FILES) {
    const name = rel.slice('Sounds/'.length)
    if (!name.startsWith(prefix) || !name.endsWith('.wav')) continue
    ids.push(name.slice(prefix.length, -'.wav'.length))
  }
  return ids.sort()
}

/** 随包的启动语音 id（9 条）。 */
export function bundledVoices() {
  return idsWithPrefix(STARTUP_VOICE_PREFIX)
}

/** 随包的启动加载音效 id（4 种）。 */
export function bundledSfx() {
  return idsWithPrefix(STARTUP_SFX_PREFIX)
}
