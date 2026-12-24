// v54 回归：DSH 0.3 面板优先级去重、启动脚本兜底与窗口布局记忆。
// 纯源码断言（真实运行验证见 scripts/verify-client-render.mjs 与手工检查记录）。
// 运行：node test/v54.test.mjs
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'

const here = dirname(fileURLToPath(import.meta.url))
const client = readFileSync(resolve(here, '..', 'client.js'), 'utf8')
const startup = readFileSync(resolve(here, '..', 'startup.js'), 'utf8')
const index = readFileSync(resolve(here, '..', 'index.js'), 'utf8')
const pkg = JSON.parse(readFileSync(resolve(here, '..', 'package.json'), 'utf8'))

const pass = []
const fails = []
function t(name, fn) {
  try { fn(); pass.push(name) } catch (e) { fails.push(name + ' :: ' + e.message) }
}

t('0.3 的 sidebar.panellist：按 entriesOfSlot 取生效项，并保留老宿主 entries 回退', () => {
  assert.match(client, /slots\.entriesOfSlot\('sidebar\.panellist'\)/u)
  assert.match(client, /else if \(typeof slots\.entries === 'function'\)/u)
  assert.match(client, /if \(Array\.isArray\(raw\)\)/u)
  // 不能拿 raw entries 直接排序渲染；必须经过 raw 变量
  assert.equal(/next = slots\.entries\('sidebar\.panellist'\)\s*\n\s*\.map/u.test(client), false)
})

t('插件 / 插件市场有各自独立的图标与游戏化名', () => {
  assert.match(client, /'item\/plugin\.png':/u)
  assert.match(client, /'item\/market\.png':/u)
  assert.match(client, /function iconKeyFor\(label, id\)/u)
  assert.match(client, /dsh-market[^\n]*插件市场[^\n]*item\/market\.png/u)
  assert.match(client, /sid === 'plugins'[^\n]*item\/plugin\.png/u)
  assert.match(client, /gameNameOf\(panel\.label, panel\.id\)/u)
  assert.match(client, /iconKeyFor\(panel\.label, panel\.id\)/u)
})

t('启动脚本：桌面版客户端兜底加载，且不再把「预览不可用」写死', () => {
  assert.match(client, /fetch\(ROUTE \+ '\/startup\?script=1'/u)
  assert.match(client, /window\.__saoStartupNoAuto = true/u)
  assert.match(client, /function ensureStartupFallback\(\)/u)
  assert.match(client, /function queueStartupAuto\(\)/u)
  assert.match(client, /requestIdleCallback\(run, \{ timeout: 350 \}\)/u)
  assert.match(client, /ensureStartupFallback\(\)\.then\(mark\)/u)
  assert.match(index, /url\.searchParams\.get\('script'\) === '1'/u)
  assert.match(index, /text\/javascript; charset=utf-8/u)
})

t('启动动画等首屏空闲才播，并有自适应画质与重采样上限', () => {
  assert.match(startup, /api\.startAuto = function startAuto\(\)/u)
  assert.match(startup, /!hostEnabled \|\| !CFG\.enabled/u)
  assert.match(startup, /Math\.min\(window\.devicePixelRatio \|\| 1, 1\.5,/u)
  assert.match(startup, /setQuality: function \(scale\)/u)
  assert.match(startup, /scene\.setQuality\(0\.75\)/u)
  assert.match(startup, /will-change:opacity/u)
})

t('窗口布局记忆：自动保存打开 / 收起 / 主面板，并能恢复', () => {
  assert.match(client, /const LAYOUT_KEY = 'dsh-sao-ui\.layout\.v1'/u)
  assert.match(client, /function readLayoutState\(\)/u)
  assert.match(client, /function saveLayoutState\(\)/u)
  assert.match(client, /function consumeStartupLayout\(\)/u)
  assert.match(client, /const layoutRestoreRef = React\.useRef\(false\)/u)
  assert.match(client, /selectPanelById\(startupLayout\.activePanel\)/u)
  assert.match(client, /openNativeSettings\(\)/u)
  // 最小化 / 隐藏 / 开关窗口后必须保存
  for (const fn of ['toggleWinMin', 'toggleRightMin', 'toggleSettingsMin', 'toggleWsMin', 'toggleNativeSetMin', 'hideChatWindow', 'showChatWindow']) {
    const start = client.indexOf('function ' + fn + '(')
    assert.notEqual(start, -1, 'missing ' + fn)
    const slice = client.slice(start, start + 1300)
    assert.match(slice, /saveLayoutState\(\)/u, fn + ' must persist layout')
  }
  assert.match(client, /layoutRestore: true/u)
  assert.match(client, /'记住窗口布局'/u)
})

t('布局记忆不能把还没恢复时的默认状态先写回去', () => {
  assert.match(client, /if \(!layoutHydrated\) return/u)
  assert.match(client, /layoutHydrated = true\s*\n\s*\/\* 关闭「记住窗口布局」时保留旧快照不动/u)
})

t('钟表指针层叠：刻度/指针/轴心都在表盘面（z1）之上，不再被玻璃面盖住', () => {
  assert.match(client, /\.sao-ui \.sao-clock::before\{[^}]*z-index:1/su)
  assert.match(client, /\.sao-ui \.sao-clock-ticks\{[^}]*z-index:2/su)
  assert.match(client, /\.sao-ui \.sao-hand\{[^}]*z-index:3/su)
  assert.match(client, /\.sao-ui \.sao-pivot\{[^}]*z-index:4/su)
})

t('亮色模式指针：蓝系深钢蓝、时针 3px、分针 2px、完全不透明（v54.3 不再近黑）', () => {
  assert.match(client, /\.sao-ui\[data-theme="light"\] \.sao-hand\{[^}]*background:#1c5f8a;opacity:1/su)
  assert.match(client, /\.sao-ui\[data-theme="light"\] \.sao-hand\.h\{[^}]*width:3px;height:16px;margin-left:-1\.5px/su)
  assert.match(client, /\.sao-ui\[data-theme="light"\] \.sao-hand\.m\{[^}]*width:2px;height:22px;margin-left:-1px;border-radius:2px;opacity:1/su)
  assert.match(client, /\.sao-ui\[data-theme="light"\] \.sao-pivot\{[^}]*background:#1c5f8a/su)
  assert.equal(client.includes('background:#0d3a5c'), false)
})

t('v54.2 12 格时钟刻度改成独立 DOM，整点（12/3/6/9）加粗加长', () => {
  assert.equal(client.includes('repeating-conic-gradient(from -1deg'), false)
  assert.match(client, /function SaoLayer\(props\)[\s\S]*?\[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11\]\.map/u)
  assert.match(client, /className: 'sao-tick' \+ \(i % 3 === 0 \? ' major' : ''\)/u)
  assert.match(client, /transform: 'rotate\(' \+ \(i \* 30\) \+ 'deg\) translateY\(-24px\)'/u)
  assert.match(client, /\.sao-ui \.sao-tick\{[^}]*width:1\.4px;height:5px/su)
  assert.match(client, /\.sao-ui \.sao-tick\.major\{[^}]*width:2\.4px;height:8px/su)
  assert.match(client, /\.sao-ui\[data-theme="light"\] \.sao-tick\.major\{[^}]*background:#2b7fb8;opacity:\.92/su)
})

t('v54.3 补充：亮色 sao 主菜单的深灰/近黑边框换成蓝系浅环', () => {
  assert.equal(client.includes('border-color:rgba(60,70,80,.45)'), false)
  assert.equal(client.includes('border-color:rgba(60,70,80,.42)'), false)
  assert.match(client, /html\[data-sao-menu="sao"\] body \.sao-ui\[data-theme="light"\] \.sao-main \.sao-skin,[\s\S]*?border-color:rgba\(43,127,184,\.50\);[\s\S]*?inset 0 0 0 3px rgba\(43,127,184,\.15\)/su)
  assert.match(client, /\.sao-ui\[data-theme="light"\] \.sao-main,\s*\n\s*\.sao-ui\[data-theme="light"\] \.sao-btn\{filter:drop-shadow\(0 5px 12px rgba\(24,62,90,\.20\)\)\}/u)
})

t('v54.4 插件头像：icon.png 是 256×256 PNG，≤256 KiB，manifest 指向它', () => {
  assert.equal(pkg.icon, 'icon.png')
  assert.equal(pkg.exports['./icon'], './icon.png')
  assert.equal(pkg.exports['./package.json'], './package.json')
  assert.equal(pkg.files.includes('icon.png'), true)
  assert.equal(pkg.files.includes('icon.svg'), true)
  const icon = readFileSync(resolve(here, '..', 'icon.png'))
  assert.equal(icon[0], 0x89)
  assert.equal(icon.toString('ascii', 1, 4), 'PNG')
  assert.equal(icon.readUInt32BE(16), 256)
  assert.equal(icon.readUInt32BE(20), 256)
  assert.equal(icon.length <= 256 * 1024, true)
  // 运行中的 Host 可能把旧 ./icon → icon.svg 的解析结果缓存住；同路径的 SVG 回退必须内嵌同一张 PNG，
  // 这样不重开 Host 也能刷新头像，并且仍是自包含的合法图标（≤256 KiB）。
  const fallback = readFileSync(resolve(here, '..', 'icon.svg'), 'utf8')
  assert.equal(Buffer.byteLength(fallback, 'utf8') <= 256 * 1024, true)
  assert.match(fallback, /<svg[^>]*viewBox="0 0 256 256"/u)
  assert.match(fallback, /<image href="data:image\/png;base64,/u)
  const embedded = fallback.match(/data:image\/png;base64,([A-Za-z0-9+/=]+)/u)
  assert.ok(embedded)
  assert.equal(Buffer.from(embedded[1], 'base64').equals(icon), true)
})

t('v54.5 多浮窗卡顿：Git 变更树行级 content-visibility，浮窗内新增节点不再反复扫整棵子树', () => {
  assert.match(client, /html\[data-sao-float\] \[data-scm-changes\]\{\s*contain:layout paint style;\s*\}/u)
  assert.match(client, /html\[data-sao-float\] \[data-scm-changes\] \[data-row\]\{\s*content-visibility:auto;\s*contain-intrinsic-size:auto 28px;\s*\}/u)
  assert.match(client, /else if \(node\.closest && node\.closest\('\[data-dockkit-float\]'\)\) \{\s*\/\* v54\.5[\s\S]*?continue\s*\n\s*\} else if \(node\.querySelector/u)
})

t('v54.6 拖动浮窗跟手：拖动中不维护右栏光标，浮窗内不在 pointermove 上读右栏布局 / 写样式', () => {
  assert.match(client, /function clearFloatAnchor\(el\) \{\s*\/\* v54\.6[\s\S]*?if \(!el \|\| !el\.style \|\| !el\.hasAttribute\(FLOAT_ANCHOR_ATTR\)\) return/u)
  assert.match(client, /const onMove = \(event\) => \{\s*\/\* v54\.6[\s\S]*?if \(event\.buttons\) return/u)
  assert.match(client, /if \(event\.buttons\) return\s*\n\s*const target = event\.target\s*\n\s*const dialog = dialogAt\(target\)/u)
  assert.match(client, /if \(target\.closest\('\[data-dockkit-float\]'\)\) \{\s*if \(panel\.style\.cursor\) panel\.style\.cursor = ''\s*return\s*\}/u)
  assert.match(client, /const want = inStrip && !overInteractive \? 'grab' : ''\s*\n\s*if \(panel\.style\.cursor !== want\) panel\.style\.cursor = want/u)
})

t('v54.7 启动动画：不在 head 中抢播，滚动窗口自适应降画质并限到约 80fps；去掉启动自动诊断', () => {
  const tail = startup.slice(startup.lastIndexOf('api.still'))
  assert.equal(tail.includes('start({})'), false)
  assert.match(tail, /mark\(window\.__saoStartupNoAuto === true \? 'manual' : 'pending'\)/u)
  assert.match(startup, /frameTimes\.length >= 18 && qualityStep < 3/u)
  assert.match(startup, /p90 > 22 \|\| slowCount >= 3/u)
  assert.match(startup, /scene\.setQuality\(0\.6\)/u)
  assert.match(startup, /scene\.setQuality\(0\.5\)/u)
  assert.match(startup, /now - lastDraw < 11\.5/u)
  assert.match(startup, /Math\.max\(0\.5, Math\.min\(1\.5, next\)\)/u)
  assert.match(startup, /api\.lastStats = \{/u)
  assert.equal(client.includes('void reportDiagnostics()'), false)
  assert.equal(client.includes('scheduleReport'), false)
  assert.match(client, /const retryUntilPanel = \(\) =>/u)
  assert.match(client, /retryCount <= 4 \? 120 : 300/u)
})

t('v54.12 工作区浮窗：CSS :hover 先即时高亮，停稳 120ms 后再预览会话，离开窗口还原正式选择', () => {
  assert.ok(client.includes('onMouseEnter: () => previewWsSel(index)'))
  assert.ok(client.includes('onMouseEnter: () => previewWsSel(ARCHIVED_ROW)'))
  assert.match(client, /wsPreviewTimer\.current = window\.setTimeout\(\(\) => \{\s*wsPreviewTimer\.current = 0\s*setWsSel\(value\)\s*\}, 120\)/u)
  assert.ok(client.includes('cancelWsPreview(); setWsSel(wsCommitRef.current)'))
  assert.ok(client.includes('const wsCommitRef = React.useRef(wsSelNow)'))
  assert.ok(client.includes('wsCommitRef.current = selected'))
  assert.equal(client.includes('wsSelNow = saved.wsSel'), false)
  assert.match(client, /\.sao-wswin-col\.list:has\(\.sao-item:hover\) \.sao-item\.selected:not\(:hover\)\{/u)
  assert.match(client, /\.sao-ui \.sao-wswin-col\.list \.sao-item\.active:not\(\.selected\):not\(:hover\)\{/u)
  assert.match(client, /\.sao-ui \.sao-wswin-col\.list \.sao-item,\s*\n\.sao-ui \.sao-wswin-col\.list \.sao-item \.sao-item-ico\{transition:none\}/u)
  assert.match(client, /\.sao-ui \.sao-item:hover,\.sao-ui \.sao-item\.selected,\.sao-ui \.sao-item\.active\{/u)
})

t('v54.13 多浮窗拖动跟手：拖动预览只动合成层，松手才提交布局；dockkit 浮窗不再逐帧走宿主 setPreview', () => {
  assert.match(client, /function startPreviewDrag\(event, options\)/u)
  // 会话窗拖动：只调共享预览拖拽，commit 里才写 CSS 变量 + 保存
  const chatStart = client.indexOf('const startDrag = React.useCallback')
  const rightStart = client.indexOf('const startRightDrag = React.useCallback')
  assert.ok(chatStart > 0 && rightStart > chatStart)
  const chatSlice = client.slice(chatStart, rightStart)
  assert.match(chatSlice, /startPreviewDrag\(event, \{/u)
  assert.equal((chatSlice.match(/writeChatVars\(/gu) || []).length, 1)
  assert.match(chatSlice, /commit: \(delta\) => \{[\s\S]*?writeChatVars\(winGeom\.chat/u)
  assert.equal((chatSlice.match(/saveWinGeom\(\)/gu) || []).length, 1)
  // 工作区窗拖动：拖动期间不再逐帧 writeWsVars
  const wsStart = client.indexOf('const startWsDrag =')
  const wsResize = client.indexOf('const startWsResize =', wsStart)
  assert.ok(wsStart > 0 && wsResize > wsStart)
  const wsSlice = client.slice(wsStart, wsResize)
  assert.match(wsSlice, /startPreviewDrag\(event, \{/u)
  assert.equal((wsSlice.match(/writeWsVars\(/gu) || []).length, 1)
  // 右栏：面板不挂 transform（浮签包含块），只改面板 left/top + 覆盖层 transform
  const rightSlice = client.slice(rightStart, client.indexOf('const startRightResize', rightStart))
  assert.match(rightSlice, /targets: overlay \? \[overlay\] : \[\]/u)
  assert.match(rightSlice, /panel\.style\.setProperty\('left', box\.x \+ 'px', 'important'\)/u)
  assert.match(rightSlice, /panel\.style\.setProperty\('top', box\.y \+ 'px', 'important'\)/u)
  assert.match(rightSlice, /panel\.classList\.add\('sao-rw-dragging'\)/u)
  assert.match(rightSlice, /panel\.classList\.remove\('sao-rw-dragging'\)/u)
  assert.equal(rightSlice.includes("setProperty('transform'"), false)
  // 右栏拖动时的轻量底板：临时隐藏整窗滤镜伪元素 + 纯色底，结束后 class 移除即恢复
  assert.match(client, /html\[data-sao-float\] \[data-sidebar-right-panel\]\.sao-rw-dragging\{\s*background:var\(--sao-win-bg\) !important;/u)
  assert.match(client, /html\[data-sao-float\] \[data-sidebar-right-panel\]\.sao-rw-dragging::before,\s*\n\s*html\[data-sao-float\] \[data-sidebar-right-panel\]\.sao-rw-dragging::after\{\s*display:none !important\}/u)
  // dockkit 浮窗拖动桥接：window 捕获阶段截 pointermove；pointerup 放行给宿主提交
  assert.match(client, /html\[data-sao-float\] \[data-dockkit-float\]\.sao-dock-dragging\{/u)
  assert.match(client, /const DRAG_CLASS = 'sao-dock-dragging'/u)
  assert.match(client, /function dockkitDrawnRect\(rect, bounds, reduceMotion\)/u)
  assert.match(client, /window\.addEventListener\('pointermove', onMoveCapture, true\)/u)
  assert.match(client, /window\.addEventListener\('pointerup', onUpCapture, true\)/u)
  assert.match(client, /event\.stopPropagation\(\)\s*\n\s*a\.lastX = event\.clientX\s*\n\s*a\.lastY = event\.clientY\s*\n\s*if \(!a\.rafId\) a\.rafId = requestAnimationFrame\(applyMove\)/u)
  assert.match(client, /a\.cleanupRaf = requestAnimationFrame\(\(\) => \{\s*\n\s*a\.cleanupRaf = 0\s*\n\s*if \(active === a\) active = null\s*\n\s*restoreVisual\(a\)/u)
  // 按标题条 / 手柄拖浮窗时不再每次 pointerdown 沿祖先链强制读样式
  assert.match(client, /if \(target\.closest\('\[data-dockkit-float-grip\], \[data-dockkit-float-resize\]'\)\) return\s*\n\s*clearFloatContainingBlocks\(floatEl\)/u)
})

console.log('PASS ' + pass.length + ' / ' + (pass.length + fails.length))
if (fails.length > 0) {
  console.log('FAILURES:')
  for (const f of fails) console.log('  - ' + f)
  process.exit(1)
}
