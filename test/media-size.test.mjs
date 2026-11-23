// 媒体尺寸解析测试（v38）：只读文件头，认不出就返回 undefined，不猜。
// 运行：node test/media-size.test.mjs
import assert from 'node:assert/strict'
import { mkdtemp, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import {
  imageSizeOf,
  videoSizeOf,
  readImageSize,
  readVideoSize,
} from '../lib/media-size.js'

const pass = []
const fails = []
async function t(name, fn) {
  try { await fn(); pass.push(name) } catch (e) { fails.push(name + ' :: ' + e.message) }
}

/* ---------------- 造头部 ---------------- */

/** 一张 4×4 的最小 PNG 头（只需签名 + IHDR 的宽高）。 */
function pngHeader(width, height) {
  const buf = Buffer.alloc(33)
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(buf, 0)
  buf.writeUInt32BE(13, 8)          // IHDR 长度
  buf.write('IHDR', 12, 'ascii')
  buf.writeUInt32BE(width, 16)
  buf.writeUInt32BE(height, 20)
  return buf
}

/** 一张 4×4 的最小 JPEG：SOI + SOF0（精度/高/宽/3 分量）+ EOI。 */
function jpegHeader(width, height) {
  return Buffer.from([
    0xff, 0xd8,             // SOI
    0xff, 0xc0, 0x00, 0x11, // SOF0，长度 17
    0x08,                   // 精度 8
    (height >> 8) & 0xff, height & 0xff,
    (width >> 8) & 0xff, width & 0xff,
    0x03,                   // 3 个分量
    0x01, 0x11, 0x00,
    0x02, 0x11, 0x01,
    0x03, 0x11, 0x01,
    0xff, 0xd9,             // EOI
  ])
}

/** GIF89a：逻辑屏幕宽高在小端 16 位偏移 6/8。 */
function gifHeader(width, height) {
  const buf = Buffer.alloc(16)
  buf.write('GIF89a', 0, 'ascii')
  buf.writeUInt16LE(width, 6)
  buf.writeUInt16LE(height, 8)
  return buf
}

/** BMP：'BM' + 宽高在偏移 18/22。 */
function bmpHeader(width, height) {
  const buf = Buffer.alloc(30)
  buf.write('BM', 0, 'ascii')
  buf.writeInt32LE(width, 18)
  buf.writeInt32LE(height, 22)
  return buf
}

/** 一段 MP4：size + 'tkhd' + 版本/标志 + 尾部 16.16 宽高。 */
function tkhdHeader(width, height, version = 0) {
  const size = version === 1 ? 104 : 92
  const buf = Buffer.alloc(size)
  buf.writeUInt32BE(size, 0)
  buf.write('tkhd', 4, 'ascii')
  buf[8] = version
  const base = 8 + (version === 1 ? 88 : 76)
  buf.writeUInt32BE(Math.round(width * 65536), base)
  buf.writeUInt32BE(Math.round(height * 65536), base + 4)
  return buf
}

/* ---------------- 图片 ---------------- */

await t('PNG：从 IHDR 读宽高', async () => {
  assert.deepEqual(imageSizeOf(pngHeader(1024, 1024)), { width: 1024, height: 1024 })
})

await t('JPEG：从 SOF0 读宽高', async () => {
  assert.deepEqual(imageSizeOf(jpegHeader(1920, 1080)), { width: 1920, height: 1080 })
})

await t('GIF：从逻辑屏幕读宽高', async () => {
  assert.deepEqual(imageSizeOf(gifHeader(256, 256)), { width: 256, height: 256 })
})

await t('BMP：高度为正 / 为负（自上而下）都取绝对值', async () => {
  assert.deepEqual(imageSizeOf(bmpHeader(320, 200)), { width: 320, height: 200 })
  assert.deepEqual(imageSizeOf(bmpHeader(320, -200)), { width: 320, height: 200 })
})

await t('认不出的字节 → undefined（不猜）', async () => {
  assert.equal(imageSizeOf(Buffer.from('not an image at all')), undefined)
  assert.equal(imageSizeOf(Buffer.alloc(0)), undefined)
  assert.equal(imageSizeOf(null), undefined)
})

await t('尺寸为 0 / 超大的头 → undefined（防止坏文件把界面画崩）', async () => {
  assert.equal(imageSizeOf(pngHeader(0, 100)), undefined)
  assert.equal(imageSizeOf(pngHeader(999999, 10)), undefined)
})

/* ---------------- 视频 ---------------- */

await t('MP4 tkhd v0：1920×1080', async () => {
  assert.deepEqual(videoSizeOf(tkhdHeader(1920, 1080, 0)), { width: 1920, height: 1080 })
})

await t('MP4 tkhd v1（64 位时长）：2560×1440', async () => {
  assert.deepEqual(videoSizeOf(tkhdHeader(2560, 1440, 1)), { width: 2560, height: 1440 })
})

await t('tkhd 宽高为 0（音轨）→ 跳过，继续找下一条', async () => {
  const audio = tkhdHeader(0, 0, 0)
  const video = tkhdHeader(3840, 2160, 0)
  assert.deepEqual(videoSizeOf(Buffer.concat([audio, video])), { width: 3840, height: 2160 })
})

await t('没有 tkhd / 太短 → undefined', async () => {
  assert.equal(videoSizeOf(Buffer.alloc(200)), undefined)
  assert.equal(videoSizeOf(Buffer.from('ftypisom')), undefined)
})

/* ---------------- 真文件（只读头） ---------------- */

const dir = await mkdtemp(join(tmpdir(), 'sao-size-test-'))
const jpgPath = join(dir, 'a.jpg')
const mp4Path = join(dir, 'b.mp4')
await writeFile(jpgPath, jpegHeader(800, 600))
await writeFile(mp4Path, tkhdHeader(1280, 720, 0))

await t('readImageSize：读真文件头', async () => {
  assert.deepEqual(await readImageSize(jpgPath), { width: 800, height: 600 })
})

await t('readVideoSize：读真文件头', async () => {
  assert.deepEqual(await readVideoSize(mp4Path), { width: 1280, height: 720 })
})

await t('readImageSize / readVideoSize：文件不存在 → undefined（不抛）', async () => {
  assert.equal(await readImageSize(join(dir, 'nope.png')), undefined)
  assert.equal(await readVideoSize(join(dir, 'nope.mp4')), undefined)
})

await t('readVideoSize：已知 size 时不必再 stat', async () => {
  assert.deepEqual(await readVideoSize(mp4Path, 92), { width: 1280, height: 720 })
})

/* ---------------- 输出 ---------------- */

for (const name of pass) console.log('PASS ' + name)
for (const name of fails) console.log('FAIL ' + name)
console.log('----')
console.log(fails.length === 0 ? 'PASS ' + pass.length + ' / ' + (pass.length + fails.length)
  : 'FAILED ' + fails.length + ' / ' + (pass.length + fails.length))
process.exitCode = fails.length === 0 ? 0 : 1

try { await rm(dir, { recursive: true, force: true }) } catch { /* 清理失败不影响结论 */ }
