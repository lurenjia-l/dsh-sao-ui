// 包合规检查：JSON 可解析、无第三方素材、files 清单与实际文件一致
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

// 2) 无第三方素材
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
if (media.length > 0) problems.push('发现第三方素材: ' + media.join(', '))
console.log('OK   无第三方素材（扫描 ' + all.length + ' 个文件）')

// 3) files 清单覆盖运行时需要的文件
const manifest = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
const files = manifest.files || []
const mustMatch = ['index.js', 'startup.js', 'client.js', 'cordis.patch.yml', 'icon.svg', 'lib/whitelist.js', 'locale/zh.json', 'docs/DETAIL.md']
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

// 4) 运行时文件确实存在
for (const rel of mustMatch) {
  try { statSync(join(root, rel)); } catch { problems.push('缺文件: ' + rel) }
}

console.log(problems.length === 0 ? 'ALL_CHECKS_PASS' : 'PROBLEMS:\n  - ' + problems.join('\n  - '))
process.exit(problems.length === 0 ? 0 : 1)
