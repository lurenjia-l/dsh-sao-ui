/**
 * 读媒体文件的**像素尺寸**（v38）
 *
 * 为什么要：壁纸库要能告诉你「这张是 1024×1024 的方形缩略图」「这段视频是 1920×1080」，
 * 否则"为什么有的很糊、有的被裁了"只能靠猜。零依赖，只读文件头：
 *   - 图片：PNG（IHDR）/ JPEG（SOF0-2）/ GIF（逻辑屏幕）/ BMP / WebP（VP8/VP8L/VP8X）
 *   - 视频：MP4 系（moov/trak/tkhd 里的 display width/height，16.16 定点）
 *
 * 边界：只读头部与尾部，不解码像素、不做转码；认不出来就返回 undefined，调用方显示 "—"。
 */
import { open } from 'node:fs/promises'

/** 读图片尺寸允许的最大头部字节：JPEG 的 SOF 可能排得比较靠后。 */
const IMAGE_HEAD_BYTES = 256 * 1024

/** 读视频尺寸时头/尾各读多少（moov 可能在文件头，也可能在文件尾）。 */
const VIDEO_PROBE_BYTES = 512 * 1024

/**
 * 从图片字节里读宽高。
 * @param {Buffer} buf
 * @returns {{ width: number, height: number } | undefined}
 */
export function imageSizeOf(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 16) return undefined

  // PNG：8 字节签名 + 4 字节长度 + 'IHDR' + width(4) + height(4)
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    if (buf.length < 24) return undefined
    return sane(buf.readUInt32BE(16), buf.readUInt32BE(20))
  }

  // GIF：'GIF89a'/'GIF87a' + 逻辑屏幕宽高（小端 16 位）
  if (buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46) {
    return sane(buf.readUInt16LE(6), buf.readUInt16LE(8))
  }

  // BMP：'BM' + 文件头，宽高在偏移 18/22（小端 32 位，高度可为负 = 自上而下）
  if (buf[0] === 0x42 && buf[1] === 0x4d) {
    if (buf.length < 26) return undefined
    return sane(buf.readInt32LE(18), Math.abs(buf.readInt32LE(22)))
  }

  // JPEG：扫段找 SOF0/1/2/…（SOF 里 second byte 是精度，然后高/宽各 2 字节）
  if (buf[0] === 0xff && buf[1] === 0xd8) return jpegSize(buf)

  // WebP：'RIFF'…'WEBP' + VP8 / VP8L / VP8X
  if (buf.length >= 30 && buf.toString('ascii', 0, 4) === 'RIFF'
    && buf.toString('ascii', 8, 12) === 'WEBP') {
    return webpSize(buf)
  }

  return undefined
}

function sane(width, height) {
  if (!Number.isFinite(width) || !Number.isFinite(height)) return undefined
  if (width < 1 || height < 1 || width > 100000 || height > 100000) return undefined
  return { width: Math.round(width), height: Math.round(height) }
}

function jpegSize(buf) {
  let i = 2
  while (i + 9 < buf.length) {
    if (buf[i] !== 0xff) { i += 1; continue }
    const marker = buf[i + 1]
    // 填充字节 / 无长度的标记
    if (marker === 0xff) { i += 1; continue }
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) { i += 2; continue }
    if (marker === 0xd8 || marker === 0xd9) { i += 2; continue }
    if (marker === 0xda) return undefined // 到扫描数据了还没见到 SOF：放弃
    const length = buf.readUInt16BE(i + 2)
    if (length < 2) return undefined
    // SOF0..SOF15，排除 DHT(C4)/JPG(C8)/DAC(CC)
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return sane(buf.readUInt16BE(i + 7), buf.readUInt16BE(i + 5))
    }
    i += 2 + length
  }
  return undefined
}

function webpSize(buf) {
  const chunk = buf.toString('ascii', 12, 16)
  if (chunk === 'VP8 ') {
    // 关键帧起始码 9d 01 2a 之后是宽高（14 位）
    const at = buf.indexOf(Buffer.from([0x9d, 0x01, 0x2a]))
    if (at < 0 || at + 7 > buf.length) return undefined
    const width = buf.readUInt16LE(at + 3) & 0x3fff
    const height = buf.readUInt16LE(at + 5) & 0x3fff
    return sane(width, height)
  }
  if (chunk === 'VP8L') {
    if (buf.length < 25) return undefined
    const bits = buf.readUInt32LE(21)
    return sane((bits & 0x3fff) + 1, ((bits >> 14) & 0x3fff) + 1)
  }
  if (chunk === 'VP8X') {
    if (buf.length < 30) return undefined
    return sane(
      (buf.readUIntLE(24, 3) & 0xffffff) + 1,
      (buf.readUIntLE(27, 3) & 0xffffff) + 1,
    )
  }
  return undefined
}

/**
 * 从 MP4 系的字节里找 tkhd，取出 display 宽高（16.16 定点）。
 * 只认第一个合理的（≥16px）：封面/音轨的 tkhd 宽高是 0，会被跳过。
 * @param {Buffer} buf
 * @returns {{ width: number, height: number } | undefined}
 */
export function videoSizeOf(buf) {
  /* 92 = 盒子头(8) + tkhd v0 到宽高(76+8)；v1 的边界由下面逐个检查兜住 */
  if (!Buffer.isBuffer(buf) || buf.length < 92) return undefined
  const tag = Buffer.from('tkhd', 'ascii')
  let at = buf.indexOf(tag)
  while (at >= 0) {
    const payload = at + 4
    const version = buf[payload]
    if (version === 0 || version === 1) {
      // v0：payload+76 起是 width(4)+height(4)；v1 是 +88
      const base = payload + (version === 1 ? 88 : 76)
      if (base + 8 <= buf.length) {
        const width = buf.readUInt32BE(base) / 65536
        const height = buf.readUInt32BE(base + 4) / 65536
        const size = sane(width, height)
        if (size !== undefined && size.width >= 16 && size.height >= 16) return size
      }
    }
    at = buf.indexOf(tag, at + 4)
  }
  return undefined
}

/**
 * 读一张图片文件的尺寸（只读头部）。
 * @param {string} path
 * @returns {Promise<{ width: number, height: number } | undefined>}
 */
export async function readImageSize(path) {
  let handle
  try {
    handle = await open(path, 'r')
    const info = await handle.stat()
    const length = Math.min(info.size, IMAGE_HEAD_BYTES)
    if (length < 16) return undefined
    const buffer = Buffer.alloc(length)
    await handle.read(buffer, 0, length, 0)
    return imageSizeOf(buffer)
  } catch {
    return undefined
  } finally {
    if (handle !== undefined) {
      try { await handle.close() } catch { /* 已经关了 */ }
    }
  }
}

/**
 * 读视频文件的可显示尺寸：头/尾各探一段，找 moov 里的 tkhd。
 * @param {string} path
 * @param {number} [size] 已知文件大小时可省一次 stat
 * @returns {Promise<{ width: number, height: number } | undefined>}
 */
export async function readVideoSize(path, size) {
  let handle
  try {
    handle = await open(path, 'r')
    let total = size
    if (!Number.isFinite(total)) total = (await handle.stat()).size
    if (!Number.isFinite(total) || total < 92) return undefined

    const probe = Math.min(total, VIDEO_PROBE_BYTES)
    const head = Buffer.alloc(probe)
    await handle.read(head, 0, probe, 0)
    const fromHead = videoSizeOf(head)
    if (fromHead !== undefined) return fromHead

    if (total > probe) {
      const tail = Buffer.alloc(probe)
      await handle.read(tail, 0, probe, total - probe)
      return videoSizeOf(tail)
    }
    return undefined
  } catch {
    return undefined
  } finally {
    if (handle !== undefined) {
      try { await handle.close() } catch { /* 已经关了 */ }
    }
  }
}
