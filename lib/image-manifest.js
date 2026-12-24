/**
 * 内置贴图清单（v51）
 *
 * 从 v51 起，血条 / 时钟 / 角色状态浮板的 12 张贴图**随插件打包**，
 * 不再运行时去 SAO Utils 主题目录读：
 *   - 9 张血条（底板 / 遮罩 / 三档填充 / 副槽）
 *   - clock-bg.png（时钟底板）
 *   - info.png / panel.png（左侧角色状态浮板，白名单保留）
 *
 * 物理位置：`<插件根>/assets/images/Images/etc/<文件名>`（沿用主题包相对路径，
 * 下载/对照都直观）。对外仍然用 `Images/etc/<文件名>` 这种相对路径，
 * 客户端、Host 的 `/asset?p=…&src=bundled` 与 `/state` 的 `available` 都沿用同一套字符串。
 *
 * 这份清单同时是**允许清单**：只有列在这里的文件才会被下发。
 *
 * 纯数据 / 纯函数、无 Node API，Host 与测试都能直接 import。
 */

/** 相对插件根的贴图目录（`assets/images`）。 */
export const IMAGE_DIR = 'assets/images'

/** 所有随包贴图，`Images/etc/<文件名>`。 */
export const IMAGE_FILES = Object.freeze([
  'Images/etc/hp-main.png',
  'Images/etc/hp-bar-mask.png',
  'Images/etc/hp-bar-green.png',
  'Images/etc/hp-bar-yellow.png',
  'Images/etc/hp-bar-red.png',
  'Images/etc/hp-extra.png',
  'Images/etc/hp-extra-bar-green.png',
  'Images/etc/hp-extra-bar-yellow.png',
  'Images/etc/hp-extra-bar-red.png',
  'Images/etc/clock-bg.png',
  'Images/etc/info.png',
  'Images/etc/panel.png',
])

const IMAGE_INDEX = new Set(IMAGE_FILES)

/**
 * 归一化并确认是不是随包贴图。
 * @param {string} rel
 * @returns {string | undefined} 归一化后的相对路径
 */
export function imageRelOf(rel) {
  if (typeof rel !== 'string') return undefined
  const norm = rel.replace(/\\/g, '/')
  return IMAGE_INDEX.has(norm) ? norm : undefined
}

/** 是不是随包贴图。 */
export function isBundledImage(rel) {
  return imageRelOf(rel) !== undefined
}
