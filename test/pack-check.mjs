// 包合规检查：JSON 可解析、随包音频范围与数量、files 清单与实际文件一致
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, extname, relative } from 'node:path'

const root = process.argv[2]
const problems = []

// 1) JSON 可解析 + UTF-8 正确
for (const rel of ['package.json', 'locale/zh.json', 'locale/en.json']) {
  try {
    const raw = readFileSync(join(root, rel), 'utf8')
    JSON.parse(raw)
    // 抽查中文是否能原样往返
    if (rel !== 'package.json' && !raw.includes('SAO')) problems.push(rel + ': 文本异常')
    console.log('OK   json ' + rel + ' (' + raw.length + ' chars)')
  } catch (e) {
    problems.push(rel + ': ' + e.message)
  }
}

// 2) 随包素材：v52 只允许 assets/audio/Sounds/*.wav、assets/images/Images/etc/*.png
//    与 assets/fonts/*.otf，其它任何图片 / 字体 / 音频都不该出现在包里。
const AUDIO_PREFIX = 'assets/audio/Sounds/'
const IMAGE_PREFIX = 'assets/images/Images/etc/'
const FONT_PREFIX = 'assets/fonts/'
const ICON_FILE = 'icon.png'
const FORBIDDEN = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.wav', '.mp3', '.otf', '.ttf', '.woff', '.woff2'])
const all = []
function walk(dir) {
  for (const ent of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, ent.name)
    if (ent.isDirectory()) walk(p)
    else all.push(relative(root, p).replace(/\\/g, '/'))
  }
}
walk(root)
const media = all.filter((f) => FORBIDDEN.has(extname(f).toLowerCase()))
const strayMedia = media.filter((f) => f !== ICON_FILE && !f.startsWith(AUDIO_PREFIX)
  && !f.startsWith(IMAGE_PREFIX) && !f.startsWith(FONT_PREFIX))
if (strayMedia.length > 0) problems.push('发现允许范围外的素材: ' + strayMedia.join(', '))
const bundledAudio = media.filter((f) => f.startsWith(AUDIO_PREFIX) && extname(f).toLowerCase() === '.wav')
if (bundledAudio.length !== 35) problems.push('随包音频应为 35 个，实际 ' + bundledAudio.length)
const bundledImages = media.filter((f) => f.startsWith(IMAGE_PREFIX) && extname(f).toLowerCase() === '.png')
if (bundledImages.length !== 12) problems.push('随包贴图应为 12 张，实际 ' + bundledImages.length)
const bundledFonts = media.filter((f) => f.startsWith(FONT_PREFIX) && extname(f).toLowerCase() === '.otf')
if (bundledFonts.length !== 1) problems.push('随包字体应为 1 个，实际 ' + bundledFonts.length)
const audioBytes = bundledAudio.reduce((sum, f) => sum + statSync(join(root, f)).size, 0)
const imageBytes = bundledImages.reduce((sum, f) => sum + statSync(join(root, f)).size, 0)
const fontBytes = bundledFonts.reduce((sum, f) => sum + statSync(join(root, f)).size, 0)
console.log('OK   随包音频 ' + bundledAudio.length + ' 个 / ' + (audioBytes / 1024 / 1024).toFixed(2) + ' MB'
  + '，随包贴图 ' + bundledImages.length + ' 张 / ' + (imageBytes / 1024).toFixed(0) + ' KB'
  + '，随包字体 ' + bundledFonts.length + ' 个 / ' + (fontBytes / 1024).toFixed(0) + ' KB'
  + '（扫描 ' + all.length + ' 个文件）')

// 3) files 清单覆盖运行时需要的文件
const manifest = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
const files = manifest.files || []
const mustMatch = [
  'index.js', 'startup.js', 'client.js', 'cordis.patch.yml', 'icon.png', 'icon.svg',
  'lib/whitelist.js', 'lib/audio-manifest.js', 'lib/image-manifest.js',
  'locale/zh.json', 'docs/DETAIL.md',
  'assets/audio/Sounds/LinkStart.SAO.Kirito.wav',
  'assets/audio/Sounds/PopupPanel.wav',
  'assets/images/Images/etc/hp-main.png',
  'assets/fonts/SAOUI-Regular.otf',
]
for (const rel of mustMatch) {
  const covered = files.some((pattern) => {
    if (pattern === rel) return true
    if (pattern.endsWith('/**')) return rel.startsWith(pattern.slice(0, -3))
    if (pattern.includes('*')) {
      const re = new RegExp('^' + pattern.replace(/\./g, '\\.').replace(/\*/g, '[^/]*') + '$')
      return re.test(rel)
    }
    return pattern === rel.split('/')[0]
  })
  if (!covered) problems.push('files 未覆盖: ' + rel)
}
console.log('OK   files 清单覆盖检查通过')

// 3.5) 插件头像：icon.png 必须是 256×256、≤ 256 KiB 的合法 PNG（Plugin Manager 上限）
try {
  const icon = readFileSync(join(root, ICON_FILE))
  const png = icon.length > 24 && icon[0] === 0x89 && icon.toString('ascii', 1, 4) === 'PNG'
  const width = png ? icon.readUInt32BE(16) : 0
  const height = png ? icon.readUInt32BE(20) : 0
  if (!png || width !== 256 || height !== 256) problems.push(ICON_FILE + ': 不是 256×256 PNG')
  if (icon.length > 256 * 1024) problems.push(ICON_FILE + ': 超过 256 KiB（' + icon.length + '）')
  console.log('OK   插件头像 ' + ICON_FILE + '：' + width + '×' + height + '，' + (icon.length / 1024).toFixed(1) + ' KB')
} catch (error) {
  problems.push(ICON_FILE + ': ' + error.message)
}

// 4) 运行时文件确实存在
for (const rel of mustMatch) {
  try { statSync(join(root, rel)); } catch { problems.push('缺文件: ' + rel) }
}

console.log(problems.length === 0 ? 'ALL_CHECKS_PASS' : 'PROBLEMS:\n  - ' + problems.join('\n  - '))
process.exit(problems.length === 0 ? 0 : 1)
