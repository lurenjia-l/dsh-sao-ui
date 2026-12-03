/**
 * WebWallGL 引擎定位（Host 半）
 *
 * 为什么需要它：Scene 类壁纸是 Wallpaper Engine 的私有场景（`scene.pkg` 里是
 * LZ4 压缩的 .tex 贴图 + 自定义 shader + 场景图），浏览器**没有**原生能力画它。
 * 社区的做法是用 WebWallGL —— 一个真的解析 pkg、把 HLSL 翻成 GLSL 再用 WebGL2
 * 出帧的开源库。本插件把它的浏览器构建产物随包放在 `vendor/webwallgl/`，
 * 并在运行时按「配置 → 环境变量 → 随包副本 → 已安装 npm 包」的顺序定位。
 *
 * 边界：只读文件、只返回路径；不加载、不执行。找不到就返回 null，调用方退回
 * 作者预览图（不允许因此黑屏或抛错）。
 */
import { readdirSync } from 'node:fs'
import { stat } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { homedir } from 'node:os'
import { dirname, isAbsolute, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

/** 随包副本的相对位置（相对插件根）。 */
export const VENDOR_ENGINE = 'vendor/webwallgl/webwallgl.global.min.js'

/** 引擎文件名：上游 npm 包里的构建产物。 */
export const ENGINE_FILE = 'webwallgl.global.min.js'

const PLUGIN_DIR = fileURLToPath(new URL('..', import.meta.url))

/**
 * 把「用户给的路径」归一成引擎文件的绝对路径。
 * 允许三种写法：直接给 .js 文件、给 webwallgl 包目录、给包目录的上一级。
 * @param {string} value
 * @returns {string[]}
 */
export function enginePathsOf(value) {
  if (typeof value !== 'string' || value.trim() === '') return []
  const raw = value.trim()
  let full
  try {
    full = isAbsolute(raw) ? raw : resolve(raw)
  } catch {
    return []
  }
  if (full.toLowerCase().endsWith('.js')) return [full]
  return [
    join(full, ENGINE_FILE),
    join(full, 'webwallgl', ENGINE_FILE),
    join(full, 'dist', ENGINE_FILE),
  ]
}

/**
 * 已安装的 `webwallgl` 包候选文件（用 profile 的 node_modules 反推）。
 * 不 import 它，只用文件系统判断存在 —— 依赖是运行期可选的。
 * @returns {string[]}
 */
export function installedEngineCandidates() {
  const list = []
  const push = (value) => {
    if (typeof value === 'string' && value !== '' && !list.includes(value)) list.push(value)
  }
  const profileDir = process.env.DSH_PROFILE_DIR
  if (typeof profileDir === 'string' && profileDir !== '') {
    push(join(profileDir, 'node_modules', 'webwallgl', ENGINE_FILE))
  }
  const home = process.env.DSH_HOME
  if (typeof home === 'string' && home !== '') {
    /* 不知道当前 profile 名时，把 profiles 下每个 profile 的 node_modules 都试一遍（数量很少）。 */
    try {
      for (const name of readdirSync(join(home, 'profiles'))) {
        push(join(home, 'profiles', name, 'node_modules', 'webwallgl', ENGINE_FILE))
      }
    } catch {
      // 没有 profiles 目录：跳过
    }
  }
  /* Node 自己的解析：插件被 link 时通常拿不到包，但装成普通依赖时这一条能命中。 */
  try {
    const require = createRequire(import.meta.url)
    push(join(dirname(require.resolve('webwallgl')), ENGINE_FILE))
  } catch {
    // 未安装：正常，落到随包副本
  }
  try {
    push(join(homedir(), 'node_modules', 'webwallgl', ENGINE_FILE))
  } catch {
    // 用户目录不可用
  }
  return list
}

/**
 * 引擎文件候选顺序：显式配置 → 环境变量 → 随包副本 → 已安装 npm 包。
 * @param {{ configured?: string, env?: string, pluginDir?: string }} options
 * @returns {string[]}
 */
export function sceneEngineCandidates(options = {}) {
  const list = []
  const push = (value) => {
    if (typeof value === 'string' && value !== '' && !list.includes(value)) list.push(value)
  }
  const root = typeof options.pluginDir === 'string' ? options.pluginDir : PLUGIN_DIR
  for (const path of enginePathsOf(options.configured ?? '')) push(path)
  for (const path of enginePathsOf(options.env ?? '')) push(path)
  push(join(root, VENDOR_ENGINE))
  for (const path of installedEngineCandidates()) push(path)
  return list
}

/**
 * 找到第一个真实存在的引擎文件。
 * @param {{ configured?: string, env?: string, pluginDir?: string, candidates?: string[] }} options
 * @returns {Promise<{ path: string, source: 'config'|'env'|'vendor'|'installed' } | undefined>}
 */
export async function resolveSceneEngine(options = {}) {
  const explicit = enginePathsOf(options.configured ?? '')
  const fromEnv = enginePathsOf(options.env ?? process.env.DSH_SAO_WEBWALLGL ?? '')
  const root = typeof options.pluginDir === 'string' ? options.pluginDir : PLUGIN_DIR
  const vendor = join(root, VENDOR_ENGINE)
  const list = Array.isArray(options.candidates)
    ? options.candidates
    : sceneEngineCandidates({ ...options, pluginDir: root })
  for (const candidate of list) {
    let info
    try {
      info = await stat(candidate)
    } catch {
      continue
    }
    if (!info.isFile() || info.size <= 0) continue
    const source = explicit.includes(candidate)
      ? 'config'
      : fromEnv.includes(candidate)
        ? 'env'
        : candidate === vendor
          ? 'vendor'
          : 'installed'
    return { path: candidate, source }
  }
  return undefined
}
