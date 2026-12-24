// 音效表一致性测试（静态解析 client.js，纯 Node）。
//
// 这张表是"动作 → 文件"的唯一事实来源（SOUND_FILES / SOUND_TRIM / UI_SOUND）。
// 它散在 8600 行的 client.js 里，靠人眼是保不住的，所以这里做五件事：
//   1. 每一处 playUiSound('x') 的 x 都在 UI_SOUND 里；
//   2. UI_SOUND 每个值都是 SOUND_FILES / EXTRA_SOUNDS 的键；
//   3. SOUND_FILES 每个路径都在随包清单 AUDIO_FILES 里（否则运行时 404）；
//   4. EXTRA_SOUNDS 也是随包文件，src 必须是 bundled；
//   5. 每个音效键都有 SOUND_TRIM（响度不齐会很明显）。
//
// 运行：node test/ui-sounds.test.mjs
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'

import { classify } from '../lib/whitelist.js'
import { AUDIO_FILES } from '../lib/audio-manifest.js'

const here = dirname(fileURLToPath(import.meta.url))
const clientPath = resolve(here, '..', 'client.js')
const source = readFileSync(clientPath, 'utf8')

const pass = []
const fails = []
function t(name, fn) {
  try { fn(); pass.push(name) } catch (e) { fails.push(name + ' :: ' + e.message) }
}

/** 取出 `const NAME = { ... }` 这一段（表是扁平的，按行切）。 */
function tableText(name) {
  const start = source.indexOf('const ' + name + ' = {')
  assert.notEqual(start, -1, '找不到 ' + name)
  const open = source.indexOf('{', start)
  let depth = 0
  for (let i = open; i < source.length; i++) {
    const ch = source[i]
    if (ch === '{') depth++
    else if (ch === '}') {
      depth--
      if (depth === 0) return source.slice(open + 1, i)
    }
  }
  throw new Error(name + ' 没闭合')
}

function pairs(name) {
  const body = tableText(name)
  const out = []
  const re = /([A-Za-z_$][\w$]*)\s*:\s*([0-9.]+|'[^']*')/g
  let m
  while ((m = re.exec(body)) !== null) out.push([m[1], m[2]])
  return out
}

const soundFiles = pairs('SOUND_FILES')
const soundTrim = pairs('SOUND_TRIM')
const uiSound = pairs('UI_SOUND')

/** 额外随包音效：`key: ['bundled', 'Sounds/…']` */
const extra = (() => {
  const start = source.indexOf('const EXTRA_SOUNDS = {')
  assert.notEqual(start, -1, '找不到 EXTRA_SOUNDS')
  const open = source.indexOf('{', start)
  let depth = 0
  let end = -1
  for (let i = open; i < source.length; i++) {
    if (source[i] === '{') depth++
    else if (source[i] === '}') {
      depth--
      if (depth === 0) { end = i; break }
    }
  }
  const body = source.slice(open + 1, end)
  const out = []
  const re = /([A-Za-z_$][\w$]*)\s*:\s*\[\s*'([^']*)'\s*,\s*'([^']*)'\s*\]/g
  let m
  while ((m = re.exec(body)) !== null) out.push([m[1], m[2], m[3]])
  return out
})()

const extraKeys = new Set(extra.map(([k]) => k))
const bundled = new Set(AUDIO_FILES)

t('三张表 + 额外表都解析到了', () => {
  assert.equal(soundFiles.length >= 18, true, 'SOUND_FILES ' + soundFiles.length)
  assert.equal(soundTrim.length >= 18, true, 'SOUND_TRIM ' + soundTrim.length)
  assert.equal(uiSound.length >= 17, true, 'UI_SOUND ' + uiSound.length)
  assert.equal(extra.length >= 2, true, 'EXTRA_SOUNDS ' + extra.length)
})

t('SOUND_FILES 没有重复键（v35 之前 panel 键被音效覆盖过）', () => {
  const keys = soundFiles.map(([k]) => k)
  assert.equal(new Set(keys).size, keys.length, '重复：' + keys.join(','))
})

t('每条音效路径都在随包清单里（否则运行时 404）', () => {
  for (const [key, raw] of soundFiles) {
    const path = raw.replace(/^'|'$/g, '')
    const cls = classify(path, 'bundled')
    assert.equal(cls.ok, true, key + ' → ' + path + ' 被拒：' + cls.reason)
    assert.equal(cls.kind, 'sound')
    assert.equal(bundled.has(path), true, key + ' → ' + path + ' 不在 AUDIO_FILES')
  }
})

t('UI_SOUND 的每个值都在 SOUND_FILES 或 EXTRA_SOUNDS 里', () => {
  const keys = new Set(soundFiles.map(([k]) => k))
  for (const [action, raw] of uiSound) {
    const key = raw.replace(/^'|'$/g, '')
    assert.equal(keys.has(key) || extraKeys.has(key), true,
      action + ' → ' + key + ' 既不在 SOUND_FILES 也不在 EXTRA_SOUNDS')
  }
})

t('额外音效：src 必须是 bundled，路径必须在随包清单里', () => {
  for (const [key, src, path] of extra) {
    assert.equal(src, 'bundled', key + ' 的 src 只支持 bundled')
    assert.equal(classify(path, 'bundled').ok, true, key + ' → ' + path + ' 被拒')
    assert.equal(bundled.has(path), true, key + ' → ' + path + ' 不在 AUDIO_FILES')
  }
})

t('主题音效路径不能出现在额外表里（避免两张表混用）', () => {
  const themePaths = new Set(soundFiles.map(([, v]) => v.replace(/^'|'$/g, '')))
  for (const [key, , path] of extra) {
    assert.equal(themePaths.has(path), false, key + ' 同时出现在两张表里：' + path)
  }
})

t('每个音效键都有音量修正（否则按默认 0.28 播，响度不齐）', () => {
  const trims = new Set(soundTrim.map(([k]) => k))
  for (const [key] of soundFiles) assert.equal(trims.has(key), true, key + ' 缺 SOUND_TRIM')
})

t('代码里出现的每个动作都在 UI_SOUND 里', () => {
  const known = new Set(uiSound.map(([k]) => k))
  const used = new Set([...source.matchAll(/playUiSound\('([A-Za-z]+)'\)/g)].map((m) => m[1]))
  assert.equal(used.size >= 15, true, '实际用到的动作数 ' + used.size)
  for (const action of used) {
    assert.equal(known.has(action), true, '未登记的动作：' + action)
  }
})

t('不再有旧的 playSfx( 调用', () => {
  assert.equal(/playSfx\(/.test(source), false)
})

t('素材 URL 显式带 src=bundled（v51 贴图与音频都随包）', () => {
  assert.match(source, /new URLSearchParams\(\{ p: rel, src: 'bundled' \}\)/u)
})

t('普通点击带音色随机与音高抖动（避免"点哪儿都一样"）', () => {
  assert.match(source, /action === 'tap' && Math\.random\(\) < 0\.18/u)
  assert.match(source, /audio\.playbackRate = 0\.96 \+ Math\.random\(\) \* 0\.1/u)
})

t('同一动作映射到唯一文件（除了 tap 的随机音色）', () => {
  const seen = new Map()
  for (const [action, raw] of uiSound) {
    assert.equal(seen.has(action), false, 'UI_SOUND 重复动作：' + action)
    seen.set(action, raw)
  }
  /* 至少 15 个动作，覆盖窗口的 收/放/还原/关 四类 */
  for (const required of ['windowMin', 'windowMax', 'windowRestore', 'windowClose', 'panelOpen', 'panelClose']) {
    assert.equal(seen.has(required), true, '缺动作：' + required)
  }
})

console.log('PASS ' + pass.length + ' / ' + (pass.length + fails.length))
if (fails.length > 0) {
  console.log('FAILURES:')
  for (const f of fails) console.log('  - ' + f)
  process.exit(1)
}
