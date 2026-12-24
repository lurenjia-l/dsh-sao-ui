// 白名单逻辑测试（纯 Node，无依赖）。运行：node test/whitelist.test.mjs
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import {
  classify, normalizeRelative, contentTypeOf, checkFileSize, checkTotalSize,
  MAX_FILE_BYTES, MAX_TOTAL_BYTES, MAX_SOUND_BYTES, NEEDED_ASSETS,
} from '../lib/whitelist.js'
import {
  AUDIO_DIR, AUDIO_FILES, bundledSfx, bundledVoices,
  STARTUP_VOICE_PREFIX, STARTUP_SFX_PREFIX,
} from '../lib/audio-manifest.js'
import { IMAGE_DIR, IMAGE_FILES } from '../lib/image-manifest.js'

const here = dirname(fileURLToPath(import.meta.url))
const pluginRoot = resolve(here, '..')

let pass = 0
const fails = []
function t(name, fn) {
  try { fn(); pass++ } catch (e) { fails.push(name + ' :: ' + e.message) }
}

// ---------- 随包贴图 ----------
t('hp-main.png', () => assert.equal(classify('Images/etc/hp-main.png').kind, 'image'))
t('hp-bar-mask.png', () => assert.equal(classify('Images/etc/hp-bar-mask.png').kind, 'image'))
t('hp-bar-green.png', () => assert.equal(classify('Images/etc/hp-bar-green.png').kind, 'image'))
t('hp-extra-bar-red.png', () => assert.equal(classify('Images/etc/hp-extra-bar-red.png').kind, 'image'))
t('clock-bg.png', () => assert.equal(classify('Images/etc/clock-bg.png').kind, 'image'))
t('panel.png', () => assert.equal(classify('Images/etc/panel.png').kind, 'image'))
t('info.png', () => assert.equal(classify('Images/etc/info.png').kind, 'image'))
t('反斜杠归一化', () => assert.equal(classify('Images\\etc\\hp-main.png').kind, 'image'))
t('清单外贴图拒收',
  () => assert.equal(classify('Images/etc/hp-main-ex.png').reason, 'bundled-image-not-allowed'))
t('旧图片目录拒收',
  () => assert.equal(classify('Images/background/btn.png').reason, 'image-dir-not-allowed'))
t('拒收 Images/etc 下多一层目录',
  () => assert.equal(classify('Images/etc/sub/hp-main.png').reason, 'image-path-shape'))
t('拒收 Images 根下直接放文件',
  () => assert.equal(classify('Images/hp-main.png').reason, 'image-path-shape'))
t('拒收非图片扩展名',
  () => assert.equal(classify('Images/etc/screenshot.exe').reason, 'image-file-not-allowed'))

// ---------- 外部素材根已移除 ----------
t('theme 根已移除',
  () => assert.equal(classify('Images/etc/hp-main.png', 'theme').reason, 'external-assets-removed'))
t('theme 根取音频也拒绝',
  () => assert.equal(classify('Sounds/Feedback.SAO.Click.wav', 'theme').reason, 'external-assets-removed'))
t('app 根同样拒绝',
  () => assert.equal(classify('Sounds/PopupPanel.wav', 'app').reason, 'external-assets-removed'))

// ---------- 随包音频 ----------
t('bundled：Feedback 音效', () => assert.equal(classify('Sounds/Feedback.SAO.Click.wav', 'bundled').kind, 'sound'))
t('bundled：Popup 音效', () => assert.equal(classify('Sounds/Popup.SAO.Menu.wav', 'bundled').kind, 'sound'))
t('bundled：Dismiss 音效', () => assert.equal(classify('Sounds/Dismiss.SAO.Message.wav', 'bundled').kind, 'sound'))
t('bundled：LinkStart 语音', () => assert.equal(classify('Sounds/LinkStart.SAO.Kirito.wav', 'bundled').kind, 'sound'))
t('bundled：Startup 下潜音', () => assert.equal(classify('Sounds/Startup.ALO.AmuSphere.wav', 'bundled').kind, 'sound'))
t('bundled：程序音效 PopupPanel', () => assert.equal(classify('Sounds/PopupPanel.wav', 'bundled').kind, 'sound'))
t('bundled：程序音效 ProgramStart', () => assert.equal(classify('Sounds/ProgramStart.wav', 'bundled').kind, 'sound'))
t('bundled：反斜杠归一化', () => assert.equal(classify('Sounds\\PopupPanel.wav', 'bundled').kind, 'sound'))
t('bundled：拒绝清单外文件名',
  () => assert.equal(classify('Sounds/Random.wav', 'bundled').reason, 'bundled-sound-not-allowed'))
t('bundled：拒绝非 wav', () => assert.equal(classify('Sounds/PopupPanel.dll', 'bundled').reason, 'sound-ext-not-allowed'))
t('bundled：拒绝子目录', () => assert.equal(classify('Sounds/sub/PopupPanel.wav', 'bundled').reason, 'sound-must-be-flat'))
t('bundled：拒绝未知顶层目录',
  () => assert.equal(classify('Textures/etc/hp-main.png', 'bundled').reason, 'bundled-asset-not-allowed'))

// ---------- 路径穿越 / 绝对路径 ----------
t('拒绝 ..', () => assert.equal(classify('../Images/etc/hp-main.png').reason, 'traversal'))
t('拒绝中段 ..', () => assert.equal(classify('Images/../etc/hp-main.png').reason, 'traversal'))
t('拒绝 .', () => assert.equal(classify('./Images/etc/hp-main.png').reason, 'traversal'))
t('拒绝盘符', () => assert.equal(classify('E:\\Steam\\hp-main.png').reason, 'drive-letter'))
t('拒绝 POSIX 绝对路径', () => assert.equal(classify('/etc/passwd').reason, 'absolute-path'))
t('拒绝 UNC-ish', () => assert.equal(classify('//host/share/x.png').ok, false))
t('拒绝隐藏段', () => assert.equal(classify('Images/.git/hp-main.png').reason, 'hidden-segment'))
t('拒绝冒号段', () => assert.equal(classify('Images/etc/C:hp.png').reason, 'colon-segment'))
t('拒绝空字符串', () => assert.equal(classify('').reason, 'empty'))
t('拒绝非字符串', () => assert.equal(classify(null).reason, 'not-a-string'))

// ---------- 清单自身 ----------
t('随包贴图 12 张', () => assert.equal(IMAGE_FILES.length, 12))
t('随包音频 35 条（33 主题 + 2 程序）', () => assert.equal(AUDIO_FILES.length, 35))
t('两份清单都无重复', () => {
  assert.equal(new Set(IMAGE_FILES).size, IMAGE_FILES.length)
  assert.equal(new Set(AUDIO_FILES).size, AUDIO_FILES.length)
})
t('所有贴图通过 bundled 白名单', () => {
  for (const rel of IMAGE_FILES) {
    assert.equal(classify(rel, 'bundled').ok, true, rel + ' 被拒：' + classify(rel, 'bundled').reason)
  }
})
t('所有音频通过 bundled 白名单', () => {
  for (const rel of AUDIO_FILES) {
    assert.equal(classify(rel, 'bundled').ok, true, rel + ' 被拒：' + classify(rel, 'bundled').reason)
  }
})
t('贴图文件都真的在 assets/images 里', () => {
  for (const rel of IMAGE_FILES) {
    const full = join(pluginRoot, IMAGE_DIR, ...rel.split('/'))
    assert.equal(existsSync(full), true, '缺文件：' + full)
  }
})
t('音频文件都真的在 assets/audio 里', () => {
  for (const rel of AUDIO_FILES) {
    const full = join(pluginRoot, AUDIO_DIR, ...rel.split('/'))
    assert.equal(existsSync(full), true, '缺文件：' + full)
  }
})
t('清单里每个文件都能反查出 id', () => {
  assert.equal(bundledVoices().length, 9)
  assert.equal(bundledSfx().length, 4)
  assert.deepEqual(bundledVoices().slice(0, 2), ['ALO.Asuna', 'ALO.Kirito'])
  assert.deepEqual(bundledSfx(), ['ALO.AmuSphere', 'ALO.NerveGear', 'GGO.AmuSphere', 'SAO.NerveGear'])
})
t('STARTUP_VOICE_PREFIX 与清单一致', () => {
  assert.equal(STARTUP_VOICE_PREFIX, 'LinkStart.')
  assert.equal(bundledVoices().includes('SAO.Kirito'), true)
})
t('STARTUP_SFX_PREFIX 与清单一致', () => {
  assert.equal(STARTUP_SFX_PREFIX, 'Startup.')
  assert.equal(bundledSfx().includes('SAO.NerveGear'), true)
})
t('NEEDED_ASSETS 就是 12 张贴图', () => assert.deepEqual(NEEDED_ASSETS, IMAGE_FILES))

// ---------- 大小闸门 ----------
t('单文件上限内', () => assert.equal(checkFileSize(MAX_FILE_BYTES).ok, true))
t('单文件超限', () => assert.equal(checkFileSize(MAX_FILE_BYTES + 1).reason, 'file-too-large'))
t('图片默认按 512KB 算', () => assert.equal(checkFileSize(600 * 1024, 'image').reason, 'file-too-large'))
t('音频按 2MB 算（988KB 的 Ready.ALO.Welcome 要过）', () => assert.equal(checkFileSize(987942, 'sound').ok, true))
t('音频超 2MB 仍被拒', () => assert.equal(checkFileSize(MAX_SOUND_BYTES + 1, 'sound').reason, 'file-too-large'))
t('单文件负数', () => assert.equal(checkFileSize(-1).reason, 'bad-size'))
t('总量上限内', () => assert.equal(checkTotalSize(MAX_TOTAL_BYTES - 10, 10).ok, true))
t('总量超限', () => assert.equal(checkTotalSize(MAX_TOTAL_BYTES, 1).reason, 'total-budget-exceeded'))

// ---------- Content-Type ----------
t('png type', () => assert.equal(contentTypeOf('Images/etc/hp-main.png'), 'image/png'))
t('wav type', () => assert.equal(contentTypeOf('Sounds/Popup.SAO.Menu.wav'), 'audio/wav'))
t('未知 type', () => assert.equal(contentTypeOf('Images/etc/hp-main.exe'), 'application/octet-stream'))

// ---------- 长度上限 ----------
t('超长路径', () => assert.equal(normalizeRelative('a/'.repeat(200) + 'x.png').reason, 'too-long'))

console.log('PASS ' + pass + ' / ' + (pass + fails.length))
if (fails.length > 0) {
  console.log('FAILURES:')
  for (const f of fails) console.log('  - ' + f)
  process.exit(1)
}
