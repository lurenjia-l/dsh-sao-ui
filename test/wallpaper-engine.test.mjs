// Wallpaper Engine 壁纸库测试（真实临时目录 + 真实 Request/Response）
// 运行：node test/wallpaper-engine.test.mjs
//
// 覆盖三件事：
//   1. 扫库规则（Asset 类不列、没有媒体不列、数字目录才算）
//   2. 安全边界（客户端只能传 id，路径一律服务端解析；坏 id / 不存在的 id 分别 400 / 404）
//   3. Range（视频循环与 seek 的必要条件）与 416
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import {
  createWallpaperEngineApi,
  parseRange,
  scanWeLibrary,
  weRootCandidates,
  wePlayArgs,
  DEFAULT_WE_ROOTS,
} from '../lib/wallpaper-engine.js'
import { createAssetApi, ROUTE_PREFIX } from '../index.js'

const pass = []
const fails = []
async function t(name, fn) {
  try { await fn(); pass.push(name) } catch (e) { fails.push(name + ' :: ' + e.message) }
}

/* 每个 api 可能起一个网页壁纸回环服务（`/we` 清单里带 Web 类就会起），
   收尾统一 close —— 否则监听句柄会让测试进程退不出去。 */
const apis = []
function mkApi(options) {
  const api = createWallpaperEngineApi(options)
  apis.push(api)
  return api
}

/* ---------------- fixture ---------------- */

const MP4 = Buffer.from('0123456789', 'utf8') // 10 字节，方便断言 Range
/* 一张 4×4 的最小 JPEG（SOI + SOF0 + EOI）：v38 要能从预览图读出真实尺寸 */
const JPG = Buffer.from([
  0xff, 0xd8,
  0xff, 0xc0, 0x00, 0x11, 0x08,
  0x00, 0x04, // height 4
  0x00, 0x04, // width 4
  0x03,
  0x01, 0x11, 0x00,
  0x02, 0x11, 0x01,
  0x03, 0x11, 0x01,
  0xff, 0xd9,
])

const bases = []
async function makeLibrary() {
  const base = await mkdtemp(join(tmpdir(), 'sao-we-test-'))
  bases.push(base)
  const root = join(base, 'steamapps', 'workshop', 'content', '431960')
  const write = async (rel, bytes) => {
    const full = join(root, ...rel.split('/'))
    await mkdir(join(full, '..'), { recursive: true })
    await writeFile(full, bytes)
  }
  const project = (obj) => Buffer.from(JSON.stringify(obj), 'utf8')

  // 1001：视频类（真实 mp4 + 预览图）
  await write('1001/project.json', project({ type: 'video', file: 'scene.mp4', preview: 'preview.jpg', title: '视频壁纸' }))
  await write('1001/scene.mp4', MP4)
  await write('1001/preview.jpg', JPG)

  // 1002：scene 类（scene.pkg 解不开，只有预览图可用）
  await write('1002/project.json', project({ type: 'scene', file: 'scene.json', preview: 'preview.jpg', title: '场景壁纸' }))
  await write('1002/scene.pkg', Buffer.alloc(64, 1))
  await write('1002/preview.jpg', JPG)

  // 1003：Asset（可视化挂件）—— 不是壁纸，必须不列
  await write('1003/project.json', project({ category: 'Asset', file: 'assets.json', title: '音频可视化' }))
  await write('1003/preview.png', JPG)

  // 1004：project.json 说 video 但 mp4 丢了 —— 退化成静态（用预览图）
  await write('1004/project.json', project({ type: 'video', file: 'missing.mp4', preview: 'preview.png', title: '视频丢了的' }))
  await write('1004/preview.png', JPG)

  // 1005：连 project.json 都没有，只有一张 preview.jpg —— 仍然能当静态壁纸
  await write('1005/preview.jpg', JPG)

  // 1006：空目录 —— 没图没视频，不列
  await mkdir(join(root, '1006'), { recursive: true })

  // 1007：Web 类 —— HTML/JS 能在 iframe 里真跑
  await write('1007/project.json', project({ type: 'web', file: 'index.html', preview: 'preview.jpg', title: '网页壁纸' }))
  await write('1007/index.html', Buffer.from('<!doctype html><title>web</title><script src="app.js"></script>'))
  await write('1007/app.js', Buffer.from('console.log(1)'))
  await write('1007/preview.jpg', JPG)

  // 1008：WE 图片项目（preset）—— 目录幻灯片 + 切换间隔（2 = 5 分钟）
  await write('1008/project.json', project({
    type: 'image',
    preview: 'preview.jpg',
    title: '图片项目',
    preset: { wallpapermode: 2, customdirectory: 'images', imageswitchtimes: 2 },
  }))
  await write('1008/preview.jpg', JPG)
  for (const name of ['1.jpg', '2.jpg', '10.jpg']) await write('1008/images/' + name, JPG)

  // 非数字目录：不是工坊条目，忽略
  await write('README.txt', Buffer.from('not a wallpaper', 'utf8'))

  return { base, root }
}

const { base, root } = await makeLibrary()
const itemRoot = join(root, '1001')

/* ---------------- 扫库 ---------------- */

await t('扫库：列出 6 项（Asset / 空目录 / 非数字目录都不列）', async () => {
  const items = await scanWeLibrary(root)
  assert.deepEqual(items.map((i) => i.id).sort(), ['1001', '1002', '1004', '1005', '1007', '1008'])
})

await t('扫库：video 类 → kind=video + 有 videoPath', async () => {
  const items = await scanWeLibrary(root)
  const video = items.find((i) => i.id === '1001')
  assert.equal(video.kind, 'video')
  assert.equal(video.hasVideo, true)
  assert.equal(video.size, MP4.length)
  assert.equal(video.title, '视频壁纸')
  assert.equal(video.videoPath, join(itemRoot, 'scene.mp4'))
})

await t('扫库：scene 类 → kind=scene，主容器解析到 scene.pkg', async () => {
  const items = await scanWeLibrary(root)
  const scene = items.find((i) => i.id === '1002')
  assert.equal(scene.kind, 'scene')
  assert.equal(scene.hasVideo, false)
  assert.equal(scene.sceneEntry, 'scene.pkg')
  assert.equal(scene.mainPath, join(root, '1002', 'scene.pkg'))
  assert.equal(scene.previewPath, join(root, '1002', 'preview.jpg'))
})

await t('扫库：project.json 指向的 mp4 不存在 → 退化成静态，不报错', async () => {
  const items = await scanWeLibrary(root)
  const item = items.find((i) => i.id === '1004')
  assert.equal(item.kind, 'image')
  assert.equal(item.hasVideo, false)
})

await t('扫库：没有 project.json 但有 preview.jpg → 仍然列出（title=id）', async () => {
  const items = await scanWeLibrary(root)
  const item = items.find((i) => i.id === '1005')
  assert.equal(item.title, '1005')
  assert.equal(item.kind, 'image')
})

await t('扫库 v38：列出预览图真实像素尺寸（4×4 测试图）', async () => {
  const items = await scanWeLibrary(root)
  for (const id of ['1001', '1002', '1004', '1005']) {
    const item = items.find((i) => i.id === id)
    assert.equal(item.previewWidth, 4, id + ' width')
    assert.equal(item.previewHeight, 4, id + ' height')
  }
})

await t('扫库 v38：尺寸读不出来时给 null（不是 0 / 不是崩）', async () => {
  const items = await scanWeLibrary(root)
  const video = items.find((i) => i.id === '1001')
  // fixture 的「mp4」只有 10 字节，没有 moov/tkhd → 认不出就 null
  assert.equal(video.videoWidth, null)
  assert.equal(video.videoHeight, null)
})

await t('扫库：目录不存在 → 空数组（不抛）', async () => {
  assert.deepEqual(await scanWeLibrary(join(base, 'nope')), [])
})

/* ---------------- 库根解析 ---------------- */

await t('库根：没配置也没默认候选 → found:false', async () => {
  const api = mkApi({ defaults: [], steam: false })
  const res = await api.handleList(new URL('http://x/we'))
  const data = await res.json()
  assert.equal(data.ok, true)
  assert.equal(data.found, false)
  assert.deepEqual(data.items, [])
})

await t('库根：显式 dir 优先，source=request', async () => {
  const api = mkApi({ defaults: [], steam: false })
  const res = await api.handleList(new URL('http://x/we?dir=' + encodeURIComponent(root)))
  const data = await res.json()
  assert.equal(data.found, true)
  assert.equal(data.source, 'request')
  assert.equal(data.root, root)
  assert.equal(data.counts.total, 6)
  assert.equal(data.counts.video, 1)
  assert.equal(data.counts.image, 3)
  assert.equal(data.counts.web, 1)
  assert.equal(data.counts.scene, 1)
  assert.equal(data.counts.picture, 1)
})

await t('库根：给 `…/workshop/content` 父级也认（自动补 431960）', async () => {
  const api = mkApi({ defaults: [], steam: false })
  const parent = join(base, 'steamapps', 'workshop', 'content')
  const res = await api.handleList(new URL('http://x/we?dir=' + encodeURIComponent(parent)))
  const data = await res.json()
  assert.equal(data.found, true)
  assert.equal(data.root, root)
})

await t('库根：目录里没有数字子目录 → 不算库', async () => {
  const empty = join(base, 'empty-lib')
  await mkdir(empty, { recursive: true })
  const api = mkApi({ defaults: [], steam: false })
  const data = await (await api.handleList(new URL('http://x/we?dir=' + encodeURIComponent(empty)))).json()
  assert.equal(data.found, false)
})

await t('库根候选：配置值排在第一（在默认候选之前）', async () => {
  const list = await weRootCandidates({ configured: 'X:\\we' })
  assert.equal(list[0], 'X:\\we')
  assert.ok(list.includes(DEFAULT_WE_ROOTS[0]))
})

/* ---------------- 媒体 / 安全边界 ---------------- */

function mediaUrl(params) {
  const q = new URLSearchParams(params)
  return 'http://x' + ROUTE_PREFIX + '/we/media?' + q.toString()
}
function mediaRequest(init) {
  return new Request('http://x' + ROUTE_PREFIX + '/we/media', init)
}

const api = mkApi({ configured: root, defaults: [], steam: false })

await t('媒体：视频不带 Range → 200 + accept-ranges + 完整字节', async () => {
  const res = await api.handleMedia(new URL(mediaUrl({ id: '1001', kind: 'video' })), mediaRequest())
  assert.equal(res.status, 200)
  assert.equal(res.headers.get('accept-ranges'), 'bytes')
  assert.equal(res.headers.get('content-type'), 'video/mp4')
  assert.equal(res.headers.get('content-length'), String(MP4.length))
  const bytes = Buffer.from(await res.arrayBuffer())
  assert.equal(bytes.toString('utf8'), '0123456789')
})

await t('媒体：bytes=2-4 → 206 + content-range + 3 字节', async () => {
  const res = await api.handleMedia(
    new URL(mediaUrl({ id: '1001', kind: 'video' })),
    mediaRequest({ headers: { range: 'bytes=2-4' } }),
  )
  assert.equal(res.status, 206)
  assert.equal(res.headers.get('content-range'), 'bytes 2-4/10')
  assert.equal(res.headers.get('content-length'), '3')
  assert.equal(Buffer.from(await res.arrayBuffer()).toString('utf8'), '234')
})

await t('媒体：bytes=7-（开区间）→ 789', async () => {
  const res = await api.handleMedia(
    new URL(mediaUrl({ id: '1001', kind: 'video' })),
    mediaRequest({ headers: { range: 'bytes=7-' } }),
  )
  assert.equal(res.status, 206)
  assert.equal(Buffer.from(await res.arrayBuffer()).toString('utf8'), '789')
})

await t('媒体：bytes=-3（后缀区间）→ 789', async () => {
  const res = await api.handleMedia(
    new URL(mediaUrl({ id: '1001', kind: 'video' })),
    mediaRequest({ headers: { range: 'bytes=-3' } }),
  )
  assert.equal(res.status, 206)
  assert.equal(Buffer.from(await res.arrayBuffer()).toString('utf8'), '789')
})

await t('媒体：越界 Range → 416 + content-range: bytes */size', async () => {
  const res = await api.handleMedia(
    new URL(mediaUrl({ id: '1001', kind: 'video' })),
    mediaRequest({ headers: { range: 'bytes=999-' } }),
  )
  assert.equal(res.status, 416)
  assert.equal(res.headers.get('content-range'), 'bytes */10')
})

await t('媒体：HEAD 只回头，不回字节', async () => {
  const res = await api.handleMedia(
    new URL(mediaUrl({ id: '1001', kind: 'video' })),
    mediaRequest({ method: 'HEAD' }),
  )
  assert.equal(res.status, 200)
  assert.equal(res.headers.get('content-length'), String(MP4.length))
  assert.equal(await res.text(), '')
})

await t('媒体：预览图 → image/jpeg', async () => {
  const res = await api.handleMedia(new URL(mediaUrl({ id: '1002', kind: 'preview' })), mediaRequest())
  assert.equal(res.status, 200)
  assert.equal(res.headers.get('content-type'), 'image/jpeg')
})

await t('媒体：视频类要 preview 也能给（当 poster）', async () => {
  const res = await api.handleMedia(new URL(mediaUrl({ id: '1001', kind: 'preview' })), mediaRequest())
  assert.equal(res.status, 200)
  assert.equal(res.headers.get('content-type'), 'image/jpeg')
})

await t('安全：id 含路径穿越 → 400（客户端只能传数字 id）', async () => {
  for (const id of ['../../etc/passwd', '1001/../1002', '1001%2F..']) {
    const res = await api.handleMedia(new URL(mediaUrl({ id, kind: 'video' })), mediaRequest())
    assert.equal(res.status, 400, id)
  }
})

await t('安全：合法格式但不存在的 id → 404', async () => {
  const res = await api.handleMedia(new URL(mediaUrl({ id: '999999', kind: 'video' })), mediaRequest())
  assert.equal(res.status, 404)
})

await t('媒体：scene 类没有视频 → 404 no-video', async () => {
  const res = await api.handleMedia(new URL(mediaUrl({ id: '1002', kind: 'video' })), mediaRequest())
  assert.equal(res.status, 404)
  assert.equal((await res.json()).reason, 'no-video')
})

await t('媒体：库根缺失 → 404 no-library', async () => {
  const none = mkApi({ defaults: [], steam: false })
  const res = await none.handleMedia(new URL(mediaUrl({ id: '1001', kind: 'video' })), mediaRequest())
  assert.equal(res.status, 404)
  assert.equal((await res.json()).reason, 'no-library')
})

/* ---------------- v48：Scene / 图片项目 / 回环媒体源 ---------------- */

const PLUGIN_DIR = fileURLToPath(new URL('..', import.meta.url))

await t('扫库 v48：图片项目 → preset 目录 + 自然序 + 切换间隔', async () => {
  const items = await scanWeLibrary(root)
  const picture = items.find((i) => i.id === '1008')
  assert.equal(picture.kind, 'image')
  assert.deepEqual(picture.slides, ['images/1.jpg', 'images/2.jpg', 'images/10.jpg'])
  assert.equal(picture.slideIntervalMs, 300000)
  assert.equal(picture.imageEntry, 'images/1.jpg')
})

const sceneApi = mkApi({
  configured: root,
  defaults: [],
  steam: false,
  weExecutables: [],
  sceneEngineCandidates: [join(PLUGIN_DIR, 'vendor', 'webwallgl', 'webwallgl.global.min.js')],
})

await t('/we 清单 v48：scene 给渲染页 URL，图片项目给 slides', async () => {
  const data = await (await sceneApi.handleList(new URL('http://x/we'))).json()
  const scene = data.items.find((i) => i.id === '1002')
  assert.match(scene.sceneUrl, /\/scene\/index\.html\?id=1002/)
  assert.equal(scene.sceneBytes, 64)
  assert.equal(data.sceneEngine.found, true)
  const picture = data.items.find((i) => i.id === '1008')
  assert.equal(picture.slides.length, 3)
  assert.match(picture.slides[0].url, /kind=slide&p=images%2F1\.jpg/)
})

await t('回环源：Scene 渲染页 / 引擎 / 渲染脚本都能取到', async () => {
  const data = await (await sceneApi.handleList(new URL('http://x/we'))).json()
  const origin = data.webOrigin
  const page = await fetch(origin + '/scene/index.html')
  assert.equal(page.status, 200)
  assert.match(await page.text(), /webwallgl/i)
  const engine = await fetch(origin + '/engine/webwallgl.global.min.js', { method: 'HEAD' })
  assert.equal(engine.status, 200)
  assert.ok(Number(engine.headers.get('content-length')) > 100000)
  const renderer = await fetch(origin + '/scene/renderer.js')
  assert.equal(renderer.status, 200)
})

await t('回环源：/wall/<id>/<file> 支持 Range（scene.pkg 靠它流式读）', async () => {
  const data = await (await sceneApi.handleList(new URL('http://x/we'))).json()
  const res = await fetch(data.webOrigin + '/wall/1002/scene.pkg', { headers: { range: 'bytes=0-7' } })
  assert.equal(res.status, 206)
  assert.equal(res.headers.get('content-range'), 'bytes 0-7/64')
  assert.equal(res.headers.get('content-type'), 'application/octet-stream')
  assert.equal((await res.arrayBuffer()).byteLength, 8)
})

await t('回环源：非白名单扩展名 / 路径穿越 / 未知 id 全部拒绝', async () => {
  const data = await (await sceneApi.handleList(new URL('http://x/we'))).json()
  const origin = data.webOrigin
  const exe = await fetch(origin + '/wall/1002/app.exe')
  assert.equal(exe.status, 403)
  for (const path of [
    '/wall/1002/../../etc/passwd',
    '/wall/1002/%2e%2e%2fsecret',
    '/wall/999999/scene.pkg',
  ]) {
    const res = await fetch(origin + path)
    assert.ok([403, 404].includes(res.status), path + ' → ' + res.status)
  }
})

await t('媒体 v48：image / slide（幻灯片只认扫描白名单）', async () => {
  const image = await sceneApi.handleMedia(
    new URL('http://x/we/media?id=1008&kind=image'),
    new Request('http://x/we/media'),
  )
  assert.equal(image.status, 200)
  assert.equal(image.headers.get('content-type'), 'image/jpeg')

  const slide = await sceneApi.handleMedia(
    new URL('http://x/we/media?id=1008&kind=slide&p=' + encodeURIComponent('images/2.jpg')),
    new Request('http://x/we/media'),
  )
  assert.equal(slide.status, 200)

  const bad = await sceneApi.handleMedia(
    new URL('http://x/we/media?id=1008&kind=slide&p=' + encodeURIComponent('images/9.jpg')),
    new Request('http://x/we/media'),
  )
  assert.equal(bad.status, 404)
  assert.equal((await bad.json()).reason, 'no-slide')
})

/* ---------------- Range 解析（纯函数） ---------------- */

await t('parseRange：没带 Range → null', async () => {
  assert.equal(parseRange(null, 10), null)
  assert.equal(parseRange('', 10), null)
})

await t('parseRange：非法格式 → invalid', async () => {
  assert.equal(parseRange('bytes=0-1,3-4', 10), 'invalid')
  assert.equal(parseRange('items=0-1', 10), 'invalid')
  assert.equal(parseRange('bytes=-', 10), 'invalid')
  assert.equal(parseRange('bytes=5-2', 10), 'invalid')
})

await t('parseRange：end 超过文件大小 → 夹到 size-1', async () => {
  assert.deepEqual(parseRange('bytes=8-100', 10), { start: 8, end: 9 })
})

/* ---------------- index.js 路由挂载 ---------------- */

await t('index.js：/we 与 /we/media 都挂到同一个前缀路由下', async () => {
  const host = createAssetApi({ autoCandidates: [], wallpaperEngineDir: root })
  const list = await host.handle(new Request('http://127.0.0.1:1' + ROUTE_PREFIX + '/we'))
  const data = await list.json()
  assert.equal(data.found, true)
  assert.equal(data.items.length, 6)

  const media = await host.handle(new Request(
    'http://127.0.0.1:1' + ROUTE_PREFIX + '/we/media?id=1001&kind=video',
    { headers: { range: 'bytes=0-1' } },
  ))
  assert.equal(media.status, 206)
  assert.equal(Buffer.from(await media.arrayBuffer()).toString('utf8'), '01')
  /* 清单里含网页壁纸 → 内部起过回环服务；收尾关掉，免得测试进程退不出去 */
  host.close()
})

await t('index.js：/we/media 的 URL 仍是相对本前缀的（客户端可直接给 <video src>）', async () => {
  const host = createAssetApi({ autoCandidates: [], wallpaperEngineDir: root })
  const data = await (await host.handle(new Request('http://127.0.0.1:1' + ROUTE_PREFIX + '/we'))).json()
  const video = data.items.find((i) => i.id === '1001')
  assert.equal(video.videoUrl, ROUTE_PREFIX + '/we/media?id=1001&kind=video')
  assert.equal(video.previewUrl, ROUTE_PREFIX + '/we/media?id=1001&kind=preview')
  host.close()
})

/* ---------------- v39：网页壁纸（跨源回环服务） ---------------- */

await t('扫库 v39：Web 类识别出 index.html 入口与主文件', async () => {
  const items = await scanWeLibrary(root)
  const web = items.find((i) => i.id === '1007')
  assert.equal(web.type, 'web')
  assert.equal(web.webEntry, 'index.html')
  assert.equal(web.mainPath, join(root, '1007', 'index.html'))
})

await t('扫库 v39：非 Web 类的 webEntry 是 null（不会被当网页下发）', async () => {
  const items = await scanWeLibrary(root)
  for (const id of ['1001', '1002', '1004', '1005']) {
    assert.equal(items.find((i) => i.id === id).webEntry, null, id)
  }
})

await t('wePlayArgs：默认带 -playInWindow（不改桌面壁纸）', async () => {
  const args = wePlayArgs({ file: 'D:\\we\\1001\\scene.pkg', windowName: 'SAO 壁纸' })
  assert.deepEqual(args, ['-control', 'openWallpaper', '-file', 'D:\\we\\1001\\scene.pkg', '-playInWindow', 'SAO 壁纸'])
})

await t('wePlayArgs：inWindow:false → 直接设为桌面壁纸', async () => {
  const args = wePlayArgs({ file: 'x.mp4', inWindow: false })
  assert.deepEqual(args, ['-control', 'openWallpaper', '-file', 'x.mp4'])
})

const webSpy = { spawned: [] }
const webApi = mkApi({
  configured: root,
  defaults: [],
  steam: false,
  weExecutables: [join(root, '1007', 'index.html')], // 拿一份存在的文件当假 exe
  spawn: (exe, args) => { webSpy.spawned.push({ exe, args }); return { unref() {} } },
})

await t('/we 清单：返回 webOrigin + 每项 webUrl', async () => {
  const data = await (await webApi.handleList(new URL('http://x/we'))).json()
  assert.ok(/^http:\/\/127\.0\.0\.1:\d+$/.test(data.webOrigin), String(data.webOrigin))
  const web = data.items.find((i) => i.id === '1007')
  assert.equal(web.webUrl, data.webOrigin + '/w/1007/index.html')
  const video = data.items.find((i) => i.id === '1001')
  assert.equal(video.webUrl, null)
})

await t('网页服务：能取到 index.html / app.js，Content-Type 正确', async () => {
  const data = await (await webApi.handleList(new URL('http://x/we'))).json()
  const page = await fetch(data.webOrigin + '/w/1007/index.html')
  assert.equal(page.status, 200)
  assert.match(page.headers.get('content-type'), /text\/html/)
  assert.match(await page.text(), /doctype html/)
  const js = await fetch(data.webOrigin + '/w/1007/app.js')
  assert.equal(js.status, 200)
  assert.match(js.headers.get('content-type'), /javascript/)
})

await t('网页服务：非 Web 条目不从这里下发（403）', async () => {
  const data = await (await webApi.handleList(new URL('http://x/we'))).json()
  const res = await fetch(data.webOrigin + '/w/1002/preview.jpg')
  assert.equal(res.status, 403)
})

await t('网页服务：路径穿越 / 未知扩展名 / 坏 id 全部拒绝', async () => {
  const data = await (await webApi.handleList(new URL('http://x/we'))).json()
  for (const path of [
    '/w/1007/../../etc/passwd',
    '/w/1007/%2e%2e%2fsecret',
    '/w/1007/app.exe',
    '/w/abc/index.html',
    '/w/1007/missing.js',
  ]) {
    const res = await fetch(data.webOrigin + path)
    assert.ok([403, 404].includes(res.status), path + ' → ' + res.status)
  }
})

await t('/we/play：找不到 WE 时给 404 no-wallpaper-engine（不抛）', async () => {
  const none = mkApi({ configured: root, defaults: [], steam: false, weExecutables: [] })
  const res = await none.handle(new URL('http://x/we/play?id=1001'), new Request('http://x/we/play'))
  assert.equal(res.status, 404)
  assert.equal((await res.json()).reason, 'no-wallpaper-engine')
})

await t('/we/play：视频类 → 用 mp4 主文件唤起 WE，参数正确', async () => {
  webSpy.spawned.length = 0
  const res = await webApi.handle(new URL('http://x/we/play?id=1001&window=SAO'), new Request('http://x/we/play'))
  const data = await res.json()
  assert.equal(data.ok, true)
  assert.equal(webSpy.spawned.length, 1)
  assert.deepEqual(webSpy.spawned[0].args, [
    '-control', 'openWallpaper', '-file', join(root, '1001', 'scene.mp4'), '-playInWindow', 'SAO',
  ])
})

await t('/we/play：scene 类 → 用 scene.pkg 主文件', async () => {
  webSpy.spawned.length = 0
  const res = await webApi.handle(new URL('http://x/we/play?id=1002'), new Request('http://x/we/play'))
  const data = await res.json()
  assert.equal(data.ok, true)
  assert.equal(webSpy.spawned[0].args[3], join(root, '1002', 'scene.pkg'))
})

await t('/we/engine：能找到 WE 时报告路径（不启动它）', async () => {
  const res = await webApi.handle(new URL('http://x/we/engine'), new Request('http://x/we/engine'))
  const data = await res.json()
  assert.equal(data.ok, true)
  assert.equal(data.found, true)
  assert.equal(data.exe, join(root, '1007', 'index.html'))
})

await t('/we/engine：没装 WE 时 found:false（不报错）', async () => {
  const none = mkApi({ configured: root, defaults: [], steam: false, weExecutables: [] })
  const data = await (await none.handle(new URL('http://x/we/engine'), new Request('http://x/we/engine'))).json()
  assert.equal(data.ok, true)
  assert.equal(data.found, false)
  assert.equal(data.exe, null)
})

await t('/we/play：坏 id → 400；不存在的 id → 404', async () => {
  const bad = await webApi.handle(new URL('http://x/we/play?id=../x'), new Request('http://x/we/play'))
  assert.equal(bad.status, 400)
  const missing = await webApi.handle(new URL('http://x/we/play?id=999999'), new Request('http://x/we/play'))
  assert.equal(missing.status, 404)
})

webApi.close()

/* 收尾：每个起过网页壁纸服务的 api 都关掉，否则监听句柄吊住进程 */
for (const api of apis) {
  try { api.close() } catch { /* 已经关了 */ }
}

/* ---------------- 输出 ---------------- */

for (const name of pass) console.log('PASS ' + name)
for (const name of fails) console.log('FAIL ' + name)
console.log('----')
console.log(fails.length === 0 ? 'PASS ' + pass.length + ' / ' + (pass.length + fails.length)
  : 'FAILED ' + fails.length + ' / ' + (pass.length + fails.length))
process.exitCode = fails.length === 0 ? 0 : 1

for (const dir of bases) {
  try { await rm(dir, { recursive: true, force: true }) } catch { /* 清理失败不影响结论 */ }
}
