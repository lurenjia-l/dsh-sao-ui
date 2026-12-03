/**
 * Scene 壁纸渲染页（由本机回环媒体服务提供，跟宿主页面跨源）
 *
 * 为什么是独立页面 + iframe：
 *   · WebGL 上下文、大包解析、shader 编译都是重活，崩了/卡了不能拖死 DSH 页面；
 *   · 跨源 iframe 拿不到宿主 DOM，壁纸里的脚本碰不到对话内容；
 *   · `scene.pkg` 动辄上百 MB，让它跟渲染页同源，省掉 CORS 与大包走应用源的问题。
 *
 * 与父页面的协议（window.postMessage，全部带 source 字段）：
 *   子 → 父  { source:'sao-scene', state:'ready'|'error', reason?, message? }
 *   父 → 子  { source:'sao-host', cmd:'pause'|'resume'|'setVolume'|'setFit'|'setFps'|'release', value? }
 *
 * 失败时**不自己画兜底图**：把错误报给父页面，由它退回作者预览图（同一条降级链）。
 */
(function () {
  'use strict'

  var params = new URLSearchParams(location.search)
  var id = params.get('id') || ''
  var fit = params.get('fit') || 'cover'
  var fps = Number(params.get('fps')) || 30
  var muted = params.get('muted') !== '0'
  var autoq = params.get('autoq') !== '0'

  var stage = document.getElementById('stage')
  var msg = document.getElementById('msg')
  var settled = false
  var instance = null
  var watchdog = 0

  function post(payload) {
    try {
      parent.postMessage(Object.assign({ source: 'sao-scene' }, payload), '*')
    } catch (error) {
      /* 父页面不在了：静默 */
    }
  }

  function fail(code, detail) {
    if (settled) return
    settled = true
    if (watchdog) { clearTimeout(watchdog); watchdog = 0 }
    msg.textContent = ''
    post({ state: 'error', reason: code, message: String(detail || code) })
  }

  function ready() {
    if (settled) return
    settled = true
    if (watchdog) { clearTimeout(watchdog); watchdog = 0 }
    msg.textContent = ''
    post({ state: 'ready' })
  }

  function normalizeFit(value) {
    return value === 'contain' || value === 'stretch' ? value : 'cover'
  }

  if (!id) {
    fail('no-id', '缺少壁纸 id')
    return
  }
  if (!globalThis.WebWallGL || typeof globalThis.WebWallGL.createScene !== 'function') {
    fail('no-engine', 'WebWallGL 引擎未加载（vendor/webwallgl 缺失或被拦截）')
    return
  }
  /* 有的老显卡/远程桌面没有 WebGL2：提前说清楚，别等引擎抛一句看不懂的错。 */
  try {
    var probe = document.createElement('canvas')
    if (!probe.getContext('webgl2')) {
      fail('no-webgl2', '当前浏览器/显卡没有 WebGL2，无法实时渲染场景壁纸')
      return
    }
  } catch (error) {
    fail('no-webgl2', error && error.message)
    return
  }

  var base = location.origin + '/wall/' + encodeURIComponent(id) + '/'
  var source = globalThis.WebWallGL.httpSource(base)

  try {
    instance = globalThis.WebWallGL.createScene(stage, {
      fit: normalizeFit(fit),
      fps: Math.max(1, Math.min(120, fps)),
      volume: muted ? 0 : 1,
      autoQuality: autoq,
      onDiagnostic: function (text, level) {
        if (level === 'error') post({ state: 'diag', level: level, message: String(text || '') })
      },
    })
  } catch (error) {
    fail('create-failed', error && error.message)
    return
  }

  if (typeof instance.on === 'function') {
    instance.on('error', function (error) {
      /* 装配期间由 load() 的拒绝处理；装配完成后的运行期错误才报。 */
      if (settled) post({ state: 'error', reason: 'runtime', message: String((error && error.message) || error) })
    })
  }

  /* 大包首帧没有固定墙钟：60s 是「远超任何合理装配时间」的挂死判据。 */
  watchdog = setTimeout(function () {
    fail('timeout', '场景壁纸 60s 内没有出帧')
  }, 60000)

  try {
    instance.load(source).then(function () {
      try { instance.setVolume(muted ? 0 : 1) } catch (error) { /* 无音频的场景 */ }
      ready()
    }).catch(function (error) {
      fail('load-failed', (error && error.message) || error)
    })
  } catch (error) {
    fail('load-threw', error && error.message)
  }

  window.addEventListener('message', function (event) {
    var data = event.data
    if (!data || data.source !== 'sao-host' || !instance) return
    try {
      if (data.cmd === 'pause') instance.pause()
      else if (data.cmd === 'resume') instance.resume()
      else if (data.cmd === 'setVolume') instance.setVolume(Math.max(0, Math.min(1, Number(data.value) || 0)))
      else if (data.cmd === 'setFit') instance.setFit(normalizeFit(String(data.value)))
      else if (data.cmd === 'setFps') instance.setFps(Math.max(1, Math.min(120, Number(data.value) || 30)))
      else if (data.cmd === 'release') {
        try { instance.release() } catch (error) { /* 已释放 */ }
      }
    } catch (error) {
      /* 单条命令失败不影响画面 */
    }
  })

  window.addEventListener('pagehide', function () {
    try { if (instance) instance.destroy() } catch (error) { /* 已销毁 */ }
  })
})()
