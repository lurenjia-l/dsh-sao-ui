// 白名单逻辑测试（纯 Node，无依赖）。运行：node test/whitelist.test.mjs
import assert from 'node:assert/strict'
import {
  classify, normalizeRelative, contentTypeOf, checkFileSize, checkTotalSize,
  MAX_FILE_BYTES, MAX_TOTAL_BYTES, MAX_SOUND_BYTES, NEEDED_ASSETS,
  STARTUP_VOICE_PREFIX, STARTUP_SFX_PREFIX,
} from '../lib/whitelist.js'

let pass = 0
const fails = []
function t(name, fn) {
  try { fn(); pass++ } catch (e) { fails.push(name + ' :: ' + e.message) }
}

// ---------- 允许（本版收窄后的白名单） ----------
t('hp-main.png', () => assert.equal(classify('Images/etc/hp-main.png').kind, 'image'))
t('hp-bar-mask.png', () => assert.equal(classify('Images/etc/hp-bar-mask.png').kind, 'image'))
t('hp-bar-green.png', () => assert.equal(classify('Images/etc/hp-bar-green.png').kind, 'image'))
t('hp-extra-bar-red.png', () => assert.equal(classify('Images/etc/hp-extra-bar-red.png').kind, 'image'))
t('clock-bg.png', () => assert.equal(classify('Images/etc/clock-bg.png').kind, 'image'))
t('反斜杠归一化', () => assert.equal(classify('Images\\etc\\hp-main.png').kind, 'image'))
t('Feedback 音效', () => assert.equal(classify('Sounds/Feedback.SAO.Click.wav').kind, 'sound'))
t('Popup 音效', () => assert.equal(classify('Sounds/Popup.SAO.Menu.wav').kind, 'sound'))
t('Dismiss 音效', () => assert.equal(classify('Sounds/Dismiss.SAO.Message.wav').kind, 'sound'))

// ---------- 本版已移出白名单的旧素材，必须被拒 ----------
t('拒绝 Images/background/btn.png（已移出）',
  () => assert.equal(classify('Images/background/btn.png').reason, 'image-dir-not-allowed'))
t('拒绝 Images/background/item.png',
  () => assert.equal(classify('Images/background/item.png').reason, 'image-dir-not-allowed'))
t('拒绝 Images/item/skills.png',
  () => assert.equal(classify('Images/item/skills.png').reason, 'image-dir-not-allowed'))
t('拒绝 Images/symbol/msg.png',
  () => assert.equal(classify('Images/symbol/msg.png').reason, 'image-dir-not-allowed'))
t('允许左侧状态浮板的 panel.png',
  () => assert.equal(classify('Images/etc/panel.png').kind, 'image'))
t('允许左侧状态浮板的 info.png',
  () => assert.equal(classify('Images/etc/info.png').kind, 'image'))
t('拒绝 Images/etc 下多一层目录',
  () => assert.equal(classify('Images/etc/sub/hp-main.png').reason, 'image-path-shape'))
t('拒绝 Images 根下直接放文件',
  () => assert.equal(classify('Images/hp-main.png').reason, 'image-path-shape'))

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

// ---------- 音效排除（spec §1 的核心约束） ----------
t('v34 放行 LinkStart 启动语音（仍由本机运行时读，不打包）',
  () => assert.equal(classify('Sounds/LinkStart.SAO.Kirito.wav').kind, 'sound'))
t('放行 ALO 语音', () => assert.equal(classify('Sounds/LinkStart.ALO.Asuna.wav').kind, 'sound'))
t('放行 GGO 语音', () => assert.equal(classify('Sounds/LinkStart.GGO.Sinon2.wav').kind, 'sound'))
t('拒绝 LinkStart 下非 wav 的文件', () => assert.equal(classify('Sounds/LinkStart.csv').reason, 'sound-ext-not-allowed'))
t('拒绝伪造前缀（LinkStartX）', () => assert.equal(classify('Sounds/LinkStartX.wav').reason, 'sound-not-allowed'))
t('v34.1 放行 Startup 加载音效',
  () => assert.equal(classify('Sounds/Startup.SAO.NerveGear.wav').kind, 'sound'))
t('放行 AmuSphere 加载音效', () => assert.equal(classify('Sounds/Startup.ALO.AmuSphere.wav').kind, 'sound'))
t('拒绝伪造前缀（StartupX）', () => assert.equal(classify('Sounds/StartupX.wav').reason, 'sound-not-allowed'))
t('v35 放行 Notify 提示音', () => assert.equal(classify('Sounds/Notify.SAO.Warning.wav').kind, 'sound'))
t('放行 Notify.Present', () => assert.equal(classify('Sounds/Notify.SAO.Present.wav').kind, 'sound'))
t('v35.1 放行 Ready（33 个音效全部可指派）',
  () => assert.equal(classify('Sounds/Ready.SAO.Welcome.wav').kind, 'sound'))
t('放行 Ready.ALO', () => assert.equal(classify('Sounds/Ready.ALO.Welcome.wav').kind, 'sound'))
t('拒绝非白名单音效', () => assert.equal(classify('Sounds/Random.wav').reason, 'sound-not-allowed'))
t('拒绝音效子目录', () => assert.equal(classify('Sounds/sub/x.wav').reason, 'sound-must-be-flat'))
t('STARTUP_VOICE_PREFIX 与放行规则一致', () => {
  assert.equal(STARTUP_VOICE_PREFIX, 'LinkStart.')
  assert.equal(classify('Sounds/' + STARTUP_VOICE_PREFIX + 'SAO.Asuna.wav').ok, true)
})
t('STARTUP_SFX_PREFIX 与放行规则一致', () => {
  assert.equal(STARTUP_SFX_PREFIX, 'Startup.')
  assert.equal(classify('Sounds/' + STARTUP_SFX_PREFIX + 'GGO.AmuSphere.wav').ok, true)
})

// ---------- v36：第二个素材根（程序自带 Sounds，通用名） ----------
t('app 根：PopupPanel.wav 放行', () => assert.equal(classify('Sounds/PopupPanel.wav', 'app').kind, 'sound'))
t('app 根：ProgramStart.wav 放行', () => assert.equal(classify('Sounds/ProgramStart.wav', 'app').kind, 'sound'))
t('app 根：Credits.wav 放行', () => assert.equal(classify('Sounds/Credits.wav', 'app').kind, 'sound'))
t('app 根：拒绝非已知前缀（Sounds/Random.wav）',
  () => assert.equal(classify('Sounds/Random.wav', 'app').reason, 'app-sound-not-allowed'))
t('app 根：拒绝图片目录', () => assert.equal(classify('Images/etc/hp-main.png', 'app').reason, 'app-only-sounds'))
t('app 根：拒绝非 wav', () => assert.equal(classify('Sounds/PopupPanel.dll', 'app').reason, 'sound-ext-not-allowed'))
t('app 根：拒绝子目录', () => assert.equal(classify('Sounds/sub/PopupPanel.wav', 'app').reason, 'sound-must-be-flat'))
t('app 根：拒绝路径穿越', () => assert.equal(classify('../Sounds/PopupPanel.wav', 'app').reason, 'traversal'))
t('同一路径在两个根里判定不同（ProgramStart 只有 app 根放行）', () => {
  assert.equal(classify('Sounds/ProgramStart.wav', 'theme').reason, 'sound-not-allowed')
  assert.equal(classify('Sounds/ProgramStart.wav', 'app').ok, true)
})
t('单文件上限内', () => assert.equal(checkFileSize(MAX_FILE_BYTES).ok, true))
t('单文件超限', () => assert.equal(checkFileSize(MAX_FILE_BYTES + 1).reason, 'file-too-large'))
t('图片默认按 512KB 算', () => assert.equal(checkFileSize(600 * 1024, 'image').reason, 'file-too-large'))
t('音频按 2MB 算（688KB 的下潜音效要过）', () => assert.equal(checkFileSize(688006, 'sound').ok, true))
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

// ---------- 清单自身必须全部合法 ----------
t('NEEDED_ASSETS 全部通过白名单', () => {
  for (const rel of NEEDED_ASSETS) {
    assert.equal(classify(rel).ok, true, rel + ' 被拒：' + classify(rel).reason)
  }
})
t('NEEDED_ASSETS 覆盖血条 9 帧 + 时钟 + 状态浮板 2 + 19 音效', () => assert.equal(NEEDED_ASSETS.length, 31))

console.log('PASS ' + pass + ' / ' + (pass + fails.length))
if (fails.length > 0) {
  console.log('FAILURES:')
  for (const f of fails) console.log('  - ' + f)
  process.exit(1)
}
