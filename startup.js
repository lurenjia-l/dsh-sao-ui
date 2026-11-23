/**
 * dsh-sao-ui · Link Start 启动画面（v34）
 *
 * 这一段被 Host 以 `webserver/index-inject` 注入到 index.html 的 <head>，
 * 早于 React 与所有客户端模块执行，所以它能盖住「首帧还没画出来」的那一小段。
 *
 * 视觉内容按 SAO Utils 2 启动时的观感重建（白底 + 彩色胶囊沿 z 轴掠过镜头，
 * 白底先淡出、再把整个覆盖层淡掉），参数是我们自己调的，不反汇编、不读原生程序：
 *
 *   - 粒子场：9 层 × 4 环 × 30 格，层间 z 步进 10，环半径 0.42 / 0.72 / 1.02 / 1.32
 *   - 调色板：SAO 启动画面的那七种（红/绿/青/品红/黄/灰/近黑）
 *   - 相机：cam = elapsed / 35 - 40，粒子 z 减去 cam 就是到镜头的距离
 *   - 时间轴：0–220ms 入场、2900–4100ms 白底淡出、3700–4400ms 彩条淡出、
 *             4700ms 收工；点一下 / 按 Esc / 任何键立刻跳过
 *
 * 声音：从用户本机的 SAO Utils 主题包读（Host 的 /asset 白名单），插件包里
 * 没有任何音频文件。读不到、浏览器拒绝自动播放，都只是没声音，动画照常。
 *
 * 偏好：客户端设置页写 localStorage['dsh-sao-ui.startup.v1']，刷新即生效，
 * 不需要重启 Host。
 */
;(function saoStartupBoot() {
  'use strict'

  var STORE_KEY = 'dsh-sao-ui.startup.v1'
  var ROUTE = '/sao-ui-assets'
  /** Host 注入时把这一整段字符串替换成真实配置对象；没被替换就走 JSON.parse 失败分支。 */
  var INJECTED = "__SAO_STARTUP_CONFIG_JSON__"

  var CFG = {
    enabled: true,
    voice: 'SAO.Kirito',
    sfx: 'SAO.NerveGear',
    volume: 0.7,
    sfxDelay: 620,
    sceneMs: 4400,
    totalMs: 4700,
  }

  try {
    /* Host 替换后这里是对象字面量；直接本地预览（没经 Host）时还是字符串 */
    var fromHost = typeof INJECTED === 'string' ? JSON.parse(INJECTED) : INJECTED
    if (fromHost && typeof fromHost === 'object') {
      if (typeof fromHost.enabled === 'boolean') CFG.enabled = fromHost.enabled
      if (typeof fromHost.voice === 'string') CFG.voice = fromHost.voice
      if (typeof fromHost.sfx === 'string') CFG.sfx = fromHost.sfx
      if (typeof fromHost.volume === 'number') CFG.volume = fromHost.volume
      if (typeof fromHost.sfxDelay === 'number') CFG.sfxDelay = fromHost.sfxDelay
      if (typeof fromHost.sceneMs === 'number') CFG.sceneMs = fromHost.sceneMs
      if (typeof fromHost.totalMs === 'number') CFG.totalMs = fromHost.totalMs
    }
  } catch (error) {
    /* 直接本地预览（没经 Host 注入）时走默认值 */
  }

  /**
   * 把「当前」偏好从 localStorage 读进 CFG。
   * 页面刚加载时读一次；设置页点「播放一次」时再读一次 —— 否则预览用的还是
   * 上次加载时的快照，用户会以为"改了必须重启才生效"。
   */
  function readLocalConfig() {
    try {
      var local = JSON.parse(window.localStorage.getItem(STORE_KEY) || 'null')
      if (!local || typeof local !== 'object') return
      if (typeof local.enabled === 'boolean') CFG.enabled = local.enabled
      if (typeof local.voice === 'string') CFG.voice = local.voice
      if (typeof local.sfx === 'string') CFG.sfx = local.sfx
      if (typeof local.volume === 'number') CFG.volume = local.volume
      if (typeof local.sfxDelay === 'number') CFG.sfxDelay = local.sfxDelay
    } catch (error) {
      /* localStorage 被禁：保持当前值 */
    }
  }

  readLocalConfig()

  CFG.volume = Math.max(0, Math.min(1, Number(CFG.volume) || 0))

  var root = document.documentElement
  var api = window.__saoStartup || (window.__saoStartup = {})
  if (api.installed) return
  api.installed = true
  api.enabled = CFG.enabled
  api.voice = CFG.voice

  function mark(value) {
    try { root.setAttribute('data-sao-startup', value) } catch (error) { /* 忽略 */ }
  }

  var active = null
  var started = false

  /** 平滑阶跃：把 x 从 [a,b] 映射到 [0,1]。 */
  function smooth(x, a, b) {
    var t = Math.max(0, Math.min(1, (x - a) / (b - a || 1)))
    return t * t * (3 - 2 * t)
  }

  /* ------------------------------------------------------------------ *
   * 粒子场
   * ------------------------------------------------------------------ */

  var PALETTE = [
    [0.75, 0.10, 0.11],
    [0.10, 0.80, 0.09],
    [0.13, 0.84, 0.81],
    [0.83, 0.12, 0.83],
    [0.80, 0.80, 0.10],
    [0.39, 0.39, 0.39],
    [0.05, 0.05, 0.05],
  ]

  /**
   * 取色：五种饱和色是主体，灰与近黑只占小比例。
   * 原生那七色是等概率的，但等概率下黑条在白底上会抢戏，观感比参考画面硬。
   */
  function pickColor(rnd) {
    var roll = rnd()
    if (roll < 0.16) return PALETTE[5]
    if (roll < 0.26) return PALETTE[6]
    return PALETTE[(rnd() * 5) | 0]
  }

  /** 固定种子的 LCG：同一台机器每次刷新都是同一束彩条，观感稳定、可复现截图。 */
  function buildField() {
    var seed = 0x2545f491
    function rnd() {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      return seed / 4294967296
    }
    var density = [0.70, 0.62, 0.55, 0.45, 0.40, 0.30, 0.21, 0.14, 0.09]
    var out = []
    for (var layer = 0; layer < 9; layer++) {
      var zBase = layer * 10
      for (var ring = 0; ring < 4; ring++) {
        var radius = 0.42 + ring * 0.30
        for (var i = 0; i < 30; i++) {
          if (rnd() > density[layer]) continue
          var angle = (i / 30) * Math.PI * 2
          var bx = Math.sin(angle) * radius
          var by = Math.cos(angle) * radius
          out.push({
            x: bx + (rnd() - 0.5) * 0.12,
            y: by + (rnd() - 0.5) * 0.12,
            z: bx + zBase + (rnd() - 0.5) * 3,
            color: pickColor(rnd),
            len: [5, 12, 22][(rnd() * 3) | 0],
          })
        }
      }
    }
    return out
  }

  /**
   * 圆柱的局部网格：10 边，**两端是平面圆盘**（不是收口胶囊）。
   * 之前那版两端按 0.32 半径收口，飞近了看是两头椭圆的柱子；这里改成
   * 直筒 + 两个 V 形端盖，端面正对镜头时就是一个干净的圆。
   * 顶点用单位半径，真正的粗细在 buildMesh 里乘 RADIUS。
   */
  function cylinderTemplate(len) {
    var sides = 10
    var half = len / 2
    var verts = []
    var indices = []
    var ring = 0
    var side = 0
    for (ring = 0; ring < 2; ring++) {
      var z = ring === 0 ? -half : half
      for (side = 0; side < sides; side++) {
        var theta = (side / sides) * Math.PI * 2
        verts.push([Math.cos(theta), Math.sin(theta), z])
      }
    }
    for (side = 0; side < sides; side++) {
      var a = side
      var b = (side + 1) % sides
      var c = a + sides
      var d = b + sides
      indices.push(a, b, c, b, d, c)
    }
    var negCenter = verts.length
    verts.push([0, 0, -half])
    for (side = 0; side < sides; side++) {
      indices.push(negCenter, (side + 1) % sides, side)
    }
    var posCenter = verts.length
    verts.push([0, 0, half])
    for (side = 0; side < sides; side++) {
      indices.push(posCenter, side + sides, ((side + 1) % sides) + sides)
    }
    return { verts: verts, indices: indices, half: half }
  }

  /** 光条半径（世界单位）。0.022 是截图对比后定的：太粗像楔形，太细看不见。 */
  var RADIUS = 0.022

  function buildMesh(particles) {
    var templates = {}
    var positions = []
    var colors = []
    var indices = []
    for (var p = 0; p < particles.length; p++) {
      var item = particles[p]
      var tpl = templates[item.len] || (templates[item.len] = cylinderTemplate(item.len))
      var base = positions.length / 3
      for (var v = 0; v < tpl.verts.length; v++) {
        var local = tpl.verts[v]
        var lx = local[0] * RADIUS
        var ly = local[1] * RADIUS
        positions.push(item.x + lx, item.y + ly, item.z + local[2])
        /* 顶部亮、底部暗：原生那份顶点色就是按局部 y 烤进去的，这里用同一条思路 */
        var shade = Math.max(0.45, Math.min(1.25, 0.86 - ly * 5.5))
        colors.push(
          Math.min(1, item.color[0] * shade),
          Math.min(1, item.color[1] * shade),
          Math.min(1, item.color[2] * shade),
          1,
        )
      }
      for (var i = 0; i < tpl.indices.length; i++) indices.push(base + tpl.indices[i])
    }
    return {
      positions: new Float32Array(positions),
      colors: new Float32Array(colors),
      indices: new Uint16Array(indices),
      count: particles.length,
    }
  }

  /* ------------------------------------------------------------------ *
   * WebGL
   * ------------------------------------------------------------------ */

  var STREAK_VS = [
    'attribute vec3 position;',
    'attribute vec4 color;',
    'uniform float cam;',
    'uniform float focal;',
    'uniform float aspect;',
    'uniform float fade;',
    'varying vec4 vColor;',
    'void main() {',
    '  float z = position.z - cam;',
    '  gl_Position = vec4(position.x * focal / aspect, position.y * focal, -0.5, z);',
    '  vColor = vec4(color.rgb, color.a * fade);',
    '}',
  ].join('\n')

  var STREAK_FS = [
    'precision mediump float;',
    'varying vec4 vColor;',
    'void main() { gl_FragColor = vColor; }',
  ].join('\n')

  var BG_VS = [
    'attribute vec2 position;',
    'uniform float aspect;',
    'varying vec2 vUv;',
    'void main() {',
    '  vUv = position;',
    '  gl_Position = vec4(position.x, position.y, 0.0, 1.0);',
    '}',
  ].join('\n')

  var BG_FS = [
    'precision mediump float;',
    'varying vec2 vUv;',
    'uniform float alpha;',
    'void main() {',
    '  float d = length(vUv);',
    '  float v = mix(1.0, 0.8, smoothstep(0.0, 1.2, d));',
    '  gl_FragColor = vec4(vec3(v), alpha);',
    '}',
  ].join('\n')

  function compile(gl, type, source) {
    var shader = gl.createShader(type)
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      gl.deleteShader(shader)
      return null
    }
    return shader
  }

  function program(gl, vs, fs) {
    var vertex = compile(gl, gl.VERTEX_SHADER, vs)
    var fragment = compile(gl, gl.FRAGMENT_SHADER, fs)
    if (!vertex || !fragment) return null
    var prog = gl.createProgram()
    gl.attachShader(prog, vertex)
    gl.attachShader(prog, fragment)
    gl.linkProgram(prog)
    gl.deleteShader(vertex)
    gl.deleteShader(fragment)
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      gl.deleteProgram(prog)
      return null
    }
    return prog
  }

  /** 建立一个可绘制的场景。返回 null 表示这台机器没法跑（我们会直接跳过）。 */
  function createScene(canvas) {
    var gl = null
    try {
      /* premultipliedAlpha 必须关：着色器输出的是直通 alpha（rgb 未预乘），
         开预乘会让淡出阶段的彩条发白。 */
      gl = canvas.getContext('webgl', {
        alpha: true,
        antialias: true,
        premultipliedAlpha: false,
        depth: true,
      }) || canvas.getContext('experimental-webgl')
    } catch (error) {
      gl = null
    }
    if (!gl) return null

    var streak = program(gl, STREAK_VS, STREAK_FS)
    var bg = program(gl, BG_VS, BG_FS)
    if (!streak || !bg) return null

    var mesh = buildMesh(buildField())

    var posBuf = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, posBuf)
    gl.bufferData(gl.ARRAY_BUFFER, mesh.positions, gl.STATIC_DRAW)

    var colBuf = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, colBuf)
    gl.bufferData(gl.ARRAY_BUFFER, mesh.colors, gl.STATIC_DRAW)

    var idxBuf = gl.createBuffer()
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idxBuf)
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.indices, gl.STATIC_DRAW)

    var quadBuf = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)

    var loc = {
      aPos: gl.getAttribLocation(streak, 'position'),
      aColor: gl.getAttribLocation(streak, 'color'),
      cam: gl.getUniformLocation(streak, 'cam'),
      focal: gl.getUniformLocation(streak, 'focal'),
      aspect: gl.getUniformLocation(streak, 'aspect'),
      fade: gl.getUniformLocation(streak, 'fade'),
      bgPos: gl.getAttribLocation(bg, 'position'),
      bgAspect: gl.getUniformLocation(bg, 'aspect'),
      bgAlpha: gl.getUniformLocation(bg, 'alpha'),
    }

    var view = { width: 0, height: 0 }

    function resize() {
      var width = Math.max(1, window.innerWidth || root.clientWidth || 1280)
      var height = Math.max(1, window.innerHeight || root.clientHeight || 720)
      var dpr = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt((3840 * 2160) / (width * height)))
      var pw = Math.round(width * dpr)
      var ph = Math.round(height * dpr)
      view.width = width
      view.height = height
      if (canvas.width !== pw || canvas.height !== ph) {
        canvas.width = pw
        canvas.height = ph
      }
    }
    resize()

    return {
      particleCount: mesh.count,
      resize: resize,
      dispose: function () {
        try {
          gl.deleteBuffer(posBuf)
          gl.deleteBuffer(colBuf)
          gl.deleteBuffer(idxBuf)
          gl.deleteBuffer(quadBuf)
          gl.deleteProgram(streak)
          gl.deleteProgram(bg)
        } catch (error) { /* 上下文已经没了 */ }
      },
      draw: function (elapsed) {
        if (gl.isContextLost && gl.isContextLost()) return
        var width = view.width || 1280
        var height = view.height || 720
        var aspect = width / height
        gl.viewport(0, 0, canvas.width, canvas.height)
        gl.clearColor(0, 0, 0, 0)
        gl.clearDepth(1)
        gl.depthMask(true)
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
        gl.enable(gl.BLEND)
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA)

        /* 白底：中心纯白、四角 0.8 灰，2900ms 起淡出，露出下面的界面 */
        var bgAlpha = 1 - smooth(elapsed, 2900, 4100)
        if (bgAlpha > 0.001) {
          gl.disable(gl.DEPTH_TEST)
          gl.depthMask(false)
          gl.useProgram(bg)
          gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf)
          gl.enableVertexAttribArray(loc.bgPos)
          gl.vertexAttribPointer(loc.bgPos, 2, gl.FLOAT, false, 0, 0)
          gl.uniform1f(loc.bgAspect, aspect)
          gl.uniform1f(loc.bgAlpha, bgAlpha)
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
          gl.disableVertexAttribArray(loc.bgPos)
        }

        /* 彩条：入场 220ms、退场 3700–4400ms */
        var fade = smooth(elapsed, 0, 220) * (1 - smooth(elapsed, 3700, 4400))
        if (fade <= 0.001) return
        var cam = elapsed / 35 - 40
        var focal = 2.414213487 * Math.max(1, aspect / (16 / 9))

        gl.enable(gl.DEPTH_TEST)
        gl.depthFunc(gl.LESS)
        gl.depthMask(true)
        gl.useProgram(streak)
        gl.bindBuffer(gl.ARRAY_BUFFER, posBuf)
        gl.enableVertexAttribArray(loc.aPos)
        gl.vertexAttribPointer(loc.aPos, 3, gl.FLOAT, false, 0, 0)
        gl.bindBuffer(gl.ARRAY_BUFFER, colBuf)
        gl.enableVertexAttribArray(loc.aColor)
        gl.vertexAttribPointer(loc.aColor, 4, gl.FLOAT, false, 0, 0)
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idxBuf)
        gl.uniform1f(loc.cam, cam)
        gl.uniform1f(loc.focal, focal)
        gl.uniform1f(loc.aspect, aspect)
        gl.uniform1f(loc.fade, fade)
        gl.drawElements(gl.TRIANGLES, mesh.indices.length, gl.UNSIGNED_SHORT, 0)
      },
    }
  }

  /* ------------------------------------------------------------------ *
   * 声音
   *
   * 两轨，都从用户本机的主题包读（Host 的 /asset 白名单）：
   *   Sounds/LinkStart.<voice>.wav  —— 角色语音（「Link Start!」约 1.0s），t=0 起
   *   Sounds/Startup.<sfx>.wav      —— 下潜／加载音效（NerveGear 约 3.9s），晚 0.62s 起
   * 两段正好接上：语音说完，光柱已经冲进隧道，「嗡——」的下潜声跟着走完。
   * ------------------------------------------------------------------ */

  function soundUrl(prefix, id) {
    if (!id || id === 'none') return ''
    return ROUTE + '/asset?p=' + encodeURIComponent('Sounds/' + prefix + id + '.wav')
  }

  function playSound(prefix, id, volume) {
    var url = soundUrl(prefix, id)
    if (!url) return null
    try {
      var audio = new window.Audio(url)
      audio.volume = Math.max(0, Math.min(1, Number(volume) || 0))
      audio.addEventListener('error', function () { /* 本机没有这个文件：静音播放 */ })
      var started = audio.play()
      if (started && typeof started.catch === 'function') started.catch(function () { /* 自动播放被拦 */ })
      return audio
    } catch (error) {
      return null
    }
  }

  function fadeAudio(audio, ms) {
    if (!audio) return
    var from = audio.volume
    var begin = Date.now()
    function step() {
      var k = (Date.now() - begin) / ms
      if (k >= 1) {
        try { audio.pause() } catch (error) { /* 已经结束 */ }
        return
      }
      try { audio.volume = from * (1 - k) } catch (error) { return }
      window.setTimeout(step, 40)
    }
    step()
  }

  /* ------------------------------------------------------------------ *
   * 覆盖层
   * ------------------------------------------------------------------ */

  function createOverlay() {
    var host = document.body || root
    var canvas = document.createElement('canvas')
    canvas.setAttribute('data-sao-startup-canvas', '')
    canvas.setAttribute('aria-hidden', 'true')
    canvas.style.cssText = [
      'position:fixed',
      'inset:0',
      'width:100%',
      'height:100%',
      'z-index:2147483000',
      'background:#fff',
      'opacity:1',
      'transition:opacity 320ms linear',
      'pointer-events:auto',
      'cursor:pointer',
    ].join(';')
    host.appendChild(canvas)

    var chip = document.createElement('div')
    chip.textContent = 'LINK START · 点击或按 Esc 跳过'
    chip.style.cssText = [
      'position:fixed',
      'right:18px',
      'bottom:16px',
      'z-index:2147483001',
      'font:11px/1.6 system-ui,sans-serif',
      'letter-spacing:.18em',
      'color:#8b1a1c',
      'text-transform:uppercase',
      'opacity:.72',
      'pointer-events:none',
      'user-select:none',
    ].join(';')
    host.appendChild(chip)
    return { canvas: canvas, chip: chip }
  }

  /**
   * 播一次启动画面。
   * @param {{ force?: boolean }} [options] force=true 时忽略 CFG.enabled（设置页的「预览」用）
   */
  function start(options) {
    var force = Boolean(options && options.force)
    if (active) return
    if (!force && !CFG.enabled) {
      mark('off')
      return
    }
    if (!force && started) return
    started = true

    var overlay = createOverlay()
    /* 前缀与 lib/whitelist.js 的 STARTUP_VOICE_PREFIX / STARTUP_SFX_PREFIX 保持一致 */
    var voiceAudio = playSound('LinkStart.', CFG.voice, CFG.volume)
    var scene = null
    var reduce = false
    try { reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches } catch (error) { reduce = false }

    if (reduce && !force) {
      /* 系统开了「减少动态效果」：不播，也不留覆盖层 */
      overlay.canvas.remove()
      overlay.chip.remove()
      fadeAudio(voiceAudio, 200)
      mark('reduced')
      return
    }

    try { scene = createScene(overlay.canvas) } catch (error) { scene = null }
    if (!scene) {
      overlay.canvas.remove()
      overlay.chip.remove()
      fadeAudio(voiceAudio, 300)
      mark('unsupported')
      return
    }

    mark('running')

    var began = 0
    var finished = false
    /* 当前这一次播放的可控句柄：teardown / 跳过 / 截图冻结都走它 */
    var live = {
      scene: scene,
      canvas: overlay.canvas,
      chip: overlay.chip,
      halted: false,
      raf: 0,
      watchdog: 0,
      /* 外部（设置页预览）要打断当前这次播放时用 */
      kill: null,
    }

    /* 下潜／加载音效：比语音晚 sfxDelay（默认 0.62s）起，正好接在「Link Start!」后面 */
    var sfxAudio = null
    var sfxTimer = 0
    if (CFG.sfx && CFG.sfx !== 'none') {
      sfxTimer = window.setTimeout(function () {
        sfxTimer = 0
        if (finished || live.halted) return
        sfxAudio = playSound('Startup.', CFG.sfx, CFG.volume)
      }, Math.max(0, Number(CFG.sfxDelay) || 0))
    }

    /** 两轨一起淡出（跳过 / 收尾都走这里）。 */
    function stopAudio(ms) {
      if (sfxTimer) {
        window.clearTimeout(sfxTimer)
        sfxTimer = 0
      }
      fadeAudio(voiceAudio, ms)
      fadeAudio(sfxAudio, ms)
    }

    function teardown(removeNow) {
      if (finished) return
      finished = true
      if (live.raf) window.cancelAnimationFrame(live.raf)
      if (live.watchdog) window.clearTimeout(live.watchdog)
      if (sfxTimer) {
        window.clearTimeout(sfxTimer)
        sfxTimer = 0
      }
      window.removeEventListener('pointerdown', onSkip, true)
      window.removeEventListener('keydown', onSkip, true)
      window.removeEventListener('resize', onResize, true)
      try { scene.dispose() } catch (error) { /* 上下文已经丢了 */ }
      overlay.chip.remove()
      if (removeNow) {
        overlay.canvas.remove()
      }
      active = null
      mark('done')
      try {
        window.dispatchEvent(new CustomEvent('sao-startup-done'))
      } catch (error) { /* 老浏览器 */ }
    }

    /* 设置页点「播放一次」时，如果上一次还在播（比如刚刷新就点），先把它收掉 */
    live.kill = function () {
      if (finished) return
      stopAudio(120)
      teardown(true)
    }

    function revealAndTeardown() {
      stopAudio(320)
      overlay.canvas.style.opacity = '0'
      overlay.chip.style.opacity = '0'
      window.setTimeout(function () { teardown(true) }, 340)
    }

    function onSkip() {
      if (finished) return
      var elapsed = began ? (performance.now() - began) : 0
      /* 头 400ms 内不认跳过：那多半是页面加载时的误触，不是「我要进去」 */
      if (elapsed < 400) return
      revealAndTeardown()
    }

    function onResize() {
      try { scene.resize() } catch (error) { /* 忽略 */ }
    }

    window.addEventListener('pointerdown', onSkip, true)
    window.addEventListener('keydown', onSkip, true)
    window.addEventListener('resize', onResize, true)

    function frame(now) {
      if (finished || live.halted) return
      if (!began) {
        began = now
        overlay.canvas.style.background = 'transparent'
      }
      var elapsed = now - began
      scene.draw(elapsed)
      if (elapsed >= CFG.totalMs) {
        revealAndTeardown()
        return
      }
      live.raf = window.requestAnimationFrame(frame)
    }

    /* 标签页在后台时 rAF 不跑：给一个看门狗，别让覆盖层一直挂着 */
    live.watchdog = window.setTimeout(function () {
      if (!finished && !live.halted) revealAndTeardown()
    }, CFG.totalMs + 1400)

    live.raf = window.requestAnimationFrame(frame)
    active = live
  }

  /** <head> 里注入时 <body> 还不存在：等它出现再挂覆盖层（同一轮事件循环内，观感无差）。 */
  function whenBody(fn) {
    if (document.body) return fn()
    var tries = 0
    var timer = window.setInterval(function () {
      tries += 1
      if (document.body || tries > 250) {
        window.clearInterval(timer)
        fn()
      }
    }, 8)
  }

  api.play = function play() {
    whenBody(function () {
      /* 关键：预览要按「此刻」的设置播 —— 重新读一遍 localStorage，
         否则换完语音/音效点预览，听到的还是页面加载时的那一套。 */
      readLocalConfig()
      CFG.volume = Math.max(0, Math.min(1, Number(CFG.volume) || 0))
      if (active && typeof active.kill === 'function') active.kill()
      start({ force: true })
    })
  }
  api.config = CFG

  /**
   * 定格到某一毫秒（内部调试 / 截图验收用）。
   * 停掉自动播放、按指定 elapsed 重画一帧并留在屏幕上，方便用无头浏览器
   * 抓「第 1.4 秒长什么样」。正常使用不会碰它。
   * @param {number} ms
   * @returns {boolean} 有没有定格成功
   */
  api.freeze = function freeze(ms) {
    if (!active || !active.scene) return false
    active.halted = true
    if (active.raf) window.cancelAnimationFrame(active.raf)
    if (active.watchdog) window.clearTimeout(active.watchdog)
    window.__saoStartupFrozen = true
    active.canvas.style.background = 'transparent'
    active.canvas.style.opacity = '1'
    try {
      active.scene.resize()
      active.scene.draw(Math.max(0, Number(ms) || 0))
    } catch (error) {
      return false
    }
    return true
  }

  /**
   * 画一张定格图（文档 / 截图验收用）：新建一层画布只画一帧，不自动播放、不留交互。
   * 与 freeze 的区别是它不依赖「正在播的那一次」，随时可调。
   * @param {number} ms
   * @returns {boolean}
   */
  api.still = function still(ms) {
    var layer = createOverlay()
    var scene = null
    try { scene = createScene(layer.canvas) } catch (error) { scene = null }
    if (!scene) {
      layer.canvas.remove()
      layer.chip.remove()
      return false
    }
    layer.chip.remove()
    layer.canvas.style.background = 'transparent'
    layer.canvas.style.pointerEvents = 'none'
    try {
      scene.resize()
      scene.draw(Math.max(0, Number(ms) || 0))
    } catch (error) {
      layer.canvas.remove()
      return false
    }
    return true
  }

  if (window.__saoStartupNoAuto === true) {
    /* 截图 / 文档用：只暴露 API，不自动播 */
    mark('manual')
    return
  }

  if (!CFG.enabled) {
    mark('off')
    return
  }
  whenBody(function () {
    try {
      start({})
    } catch (error) {
      mark('error')
    }
  })
})()
