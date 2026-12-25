/**
 * client.js 无浏览器渲染自检
 *
 * 为什么需要它：插件是「链接安装」的，改完只能靠人刷新浏览器目视；
 * 而之前的事故（DEMO / useClock 被删、selector hook 无参调用）用 `node --check` 抓不到 —— 
 * 语法没问题，一渲染就 ReferenceError / TypeError。
 * 做法：用最小 React / DOM / slots 桩，把 client.js 真实加载一遍，跑完 apply() 的注册路径，
 * 再直接执行 SaoLayer() / SaoSettings() 的 render 体，检查产出的元素树与回调。
 * 它验证「能不能渲染、渲染出什么、点了会调谁」，**不验证视觉与交互**。
 * 菜单初始状态用 React.__overrides 注入（hook 序号见 SaoLayer 里的调用顺序）：
 *   4 open / 5 hover / 16 aboutOpen（v46：18 wsWin / 19 wsSel）
 *
 * 用法：node scripts/verify-client-render.mjs
 */

import { readFileSync } from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { dirname, resolve } from 'node:path'

const here = dirname(fileURLToPath(import.meta.url))
const clientPath = resolve(here, '..', 'client.js')

/* ---------------------------------------------------------------- *
 * 最小 React 桩
 * ---------------------------------------------------------------- */
const React = {
  __hook: 0,
  __overrides: null,
  __effects: [],
  __reset() { this.__hook = 0; this.__effects = [] },
  __runEffects() {
    const list = this.__effects.splice(0)
    for (const fn of list) {
      const cleanup = fn()
      if (typeof cleanup === 'function') cleanup()
    }
  },
  createElement(type, props, ...children) {
    return {
      type,
      props: {
        ...(props || {}),
        children: children.length === 0 ? undefined
          : children.length === 1 ? children[0] : children,
      },
    }
  },
  Fragment: Symbol('Fragment'),
  Component: class Component {
    constructor(props) { this.props = props; this.state = {} }
    setState(patch) { this.state = { ...this.state, ...patch } }
  },
  useState(initial) {
    const index = React.__hook++
    if (React.__overrides && Object.prototype.hasOwnProperty.call(React.__overrides, index)) {
      return [React.__overrides[index], () => {}]
    }
    const value = typeof initial === 'function' ? initial() : initial
    return [value, () => {}]
  },
  useEffect(fn) { React.__effects.push(fn) },
  useLayoutEffect(fn) { React.__effects.push(fn) },
  useRef(value) { return { current: value } },
  useCallback(fn) { return fn },
  useMemo(fn) { return fn() },
  /* v48：组件用 React.memo 罩住壁纸库网格（拖滑块时不必重画 120 张缩略图）。
     假 React 只需要让它在渲染路径上等价于原函数。 */
  memo(fn) { return fn },
}

/* ---------------------------------------------------------------- *
 * 最小 DOM 桩
 * ---------------------------------------------------------------- */
/** 桩里的「已挂到文档上的带 id 元素」：getElementById 靠它找（视频壁纸要用）。*/
const ELEMENTS_BY_ID = new Map()

function fakeElement(tag, attrs = {}) {
  const el = {
    tagName: String(tag).toUpperCase(),
    id: '',
    className: '',
    textContent: '',
    isConnected: true,
    children: [],
    parentElement: null,
    dataset: {},
    style: {
      setProperty() {},
      removeProperty() {},
      getPropertyValue() { return '' },
    },
    _attrs: { ...attrs },
    setAttribute(name, value) { this._attrs[name] = String(value) },
    getAttribute(name) { return name in this._attrs ? this._attrs[name] : null },
    hasAttribute(name) { return name in this._attrs },
    removeAttribute(name) { delete this._attrs[name] },
    appendChild(child) {
      child.parentElement = el
      el.children.push(child)
      if (child.id) ELEMENTS_BY_ID.set(child.id, child)
      return child
    },
    remove() { this.isConnected = false },
    addEventListener() {},
    removeEventListener() {},
    play() { return Promise.resolve() },
    pause() {},
    load() {},
    querySelector(selector) {
      if (selector !== 'button') return null
      const walk = (node) => {
        for (const child of node.children || []) {
          if (String(child.tagName).toLowerCase() === 'button') return child
          const found = walk(child)
          if (found) return found
        }
        return null
      }
      return walk(el)
    },
    querySelectorAll() { return [] },
  }
  return el
}

/**
 * 造一行面板：`div > button.panelRow（面板）+ button.panelUnpin（取消固定）`
 * ——0.2.x 原生侧栏的真实结构，第二个按钮绝不能被当成面板。 */
function makePanelRow(label, active, withUnpin) {
  const row = fakeElement('div')
  const panel = fakeElement('button', active
    ? { 'aria-label': label, 'aria-current': 'page' }
    : { 'aria-label': label })
  row.appendChild(panel)
  const extras = [panel]
  if (withUnpin) {
    const unpin = fakeElement('button', { 'aria-label': '从侧边栏取消固定' + label })
    row.appendChild(unpin)
    extras.push(unpin)
  }
  return { row, panel, all: extras }
}

function makeDom({ found, caption }) {
  ELEMENTS_BY_ID.clear()
  const nav = fakeElement('nav', { 'aria-label': '全局面板' })
  const rows = found
    ? [makePanelRow('插件', true, true), makePanelRow('设置与账号', false, true)]
    : []
  const buttons = rows.flatMap((r) => r.all)
  nav.querySelectorAll = (selector) => (selector === 'button[aria-label]' ? buttons : [])

  const root = fakeElement('div', { 'data-slot': 'sidebar' })
  root.querySelector = (selector) => (selector === 'nav' ? nav : null)

  /* v45：桌面版 preload 注入的「应用 / 编辑」菜单栏 —— 有它菜单里才会多出这两项 */
  const captionHost = fakeElement('div', { 'data-windows-menu': '' })
  const captionButtons = ['应用', '编辑'].map((text) => {
    const button = fakeElement('button')
    button.textContent = text
    return button
  })
  captionHost.shadowRoot = {
    querySelectorAll: (selector) => (selector === 'button' ? captionButtons : []),
  }

  const documentElement = fakeElement('html')
  const head = fakeElement('head')
  const body = fakeElement('body')

  const document = {
    documentElement,
    head,
    body,
    createElement: (tag) => fakeElement(tag),
    getElementById: (id) => ELEMENTS_BY_ID.get(id) ?? null,
    querySelector: (selector) => {
      if (found && selector === '[data-slot="sidebar"]') return root
      if (caption && selector === 'div[data-windows-menu]') return captionHost
      return null
    },
    querySelectorAll: () => [],
    addEventListener() {},
    removeEventListener() {},
  }

  return { document, root, nav, buttons, head, captionHost }
}

const OBSERVERS = []
class MutationObserverStub {
  constructor(callback) {
    this.callback = callback
    this.targets = []
    this.options = []
    OBSERVERS.push(this)
  }
  observe(target, options) { this.targets.push(target); this.options.push(options || {}) }
  disconnect() {}
  takeRecords() { return [] }
}

const STORAGE_WRITES = []

function makeWindow(prefs) {
  return {
    __ModuleLoader__: { load(module) { this._module = module } },
    localStorage: {
      getItem: () => (prefs ? JSON.stringify(prefs) : null),
      /* v49.4：写入统一记到模块级 STORAGE_WRITES —— 点击回调里用的是「当前全局 window」，
         所以不能按场景各存一份（跨场景读会读错对象）。 */
      setItem(key, value) { STORAGE_WRITES.push({ key, value }) },
    },
    addEventListener() {},
    removeEventListener() {},
    dispatchEvent() {},
    /* 长定时器（>1s，例如场景渲染看门狗）在桩里不触发：真实浏览器照常，
       否则一次 75s 的兜底会在断言前把场景降级成静态图。 */
    setTimeout: (fn, ms) => {
      const delay = Number(ms) || 0
      if (delay >= 1000) return 1
      return globalThis.setTimeout(fn, delay)
    },
    clearTimeout: (id) => { try { globalThis.clearTimeout(id) } catch { /* 桩 id */ } },
    setInterval: () => 1,
    clearInterval() {},
    requestAnimationFrame: (fn) => { globalThis.queueMicrotask(fn); return 1 },
    cancelAnimationFrame() {},
    innerWidth: 1600,
    innerHeight: 1000,
    getComputedStyle: () => ({ display: 'block' }),
    Audio: class { play() { return Promise.resolve() } },
  }
}

/* ---------------------------------------------------------------- *
 * 工作区 / 会话 / 面板清单假数据
 * ---------------------------------------------------------------- */
const FAKE_WORKSPACES = {
  items: [
    {
      workspaceId: 'ws1', title: '刀剑神域主题ui', path: 'E:\\w\\sao',
      sessionIds: ['s1', 's2', 's3'], createdAt: '2026-11-21T00:00:00.000Z', updatedAt: '2026-11-22T00:00:00.000Z',
    },
    {
      workspaceId: 'ws2', title: 'DSH 插件开发', path: 'E:\\rj\\AI',
      sessionIds: ['s4'], createdAt: '2026-11-20T00:00:00.000Z', updatedAt: '2026-11-21T00:00:00.000Z',
    },
  ],
  archivedSessionIds: ['s5'],
  pinnedSessionIds: [],
  state: 'ready', phase: 'ready', error: null,
}

const FAKE_SESSIONS = {
  ids: ['s1', 's2', 's3', 's4', 's5'],
  byId: {
    s1: { id: 's1', displayTitle: 'M0 视觉原型', running: false, blank: false, retainedBy: { mainView: 1 } },
    s2: { id: 's2', displayTitle: '素材管线梳理', running: true, blank: false, retainedBy: {} },
    s3: { id: 's3', displayTitle: '空白会话', running: false, blank: true, retainedBy: {} },
    s4: { id: 's4', displayTitle: '已归档会话', running: false, blank: false, retainedBy: {} },
    s5: { id: 's5', displayTitle: '归档', running: false, blank: false, retainedBy: {} },
  },
  phase: 'ready',
  projectionsBySession: {},
}

/** sidebar.panellist 的假 entries：label 故意用 thunk（和 dsh-context 的真实注册一致）。*/
const FAKE_PANELLIST = [
  { options: { id: 'plugins', order: 0, label: () => '插件' } },
  { options: { id: 'schedules', order: 10, label: () => '自动化任务' } },
  { options: { id: 'dsh-context', order: 20, label: () => '上下文洞察' } },
]

/* ---------------------------------------------------------------- *
 * 执行一次「加载 + apply + 渲染」
 * ---------------------------------------------------------------- */
async function runScenario(name, { found, hookData, registry, openMenu, subIndex, hoverIndex, prefs, fetchFor, caption, overrides }) {
  const dom = makeDom({ found, caption })
  const win = makeWindow(prefs)

  globalThis.window = win
  globalThis.document = dom.document
  globalThis.MutationObserver = MutationObserverStub
  globalThis.Event = class Event { constructor(type) { this.type = type } }
  globalThis.fetch = async (url) => {
    const target = String(url)
    const hit = typeof fetchFor === 'function' ? fetchFor(target) : undefined
    if (hit !== undefined) return { json: async () => hit }
    return { json: async () => ({ ok: true, found: false }) }
  }

  const url = pathToFileURL(clientPath).href + '?scenario=' + encodeURIComponent(name) + '&t=' + Date.now()
  await import(url)
  const factory = win.__ModuleLoader__._module.factory
  const plugin = factory((request) => {
    if (request === 'react') return React
    throw new Error('未预期的 require: ' + request)
  })
  if (!plugin || typeof plugin.apply !== 'function') throw new Error('插件没有 apply()')

  const calls = { openSession: [], startSession: [], selectPanel: [], archiveSession: [], unarchiveSession: [] }
  const registered = []
  const slots = {
    inject(_slot, produce) { return produce() },
    register(options, Component) {
      registered.push({ options, Component })
      return () => {}
    },
    entries(slotName) {
      if (slotName === 'sidebar.panellist') return registry ? FAKE_PANELLIST : []
      return []
    },
    subscribe() { return () => {} },
  }
  const ctx = {
    effect(fn) { return fn() },
    get(serviceName) {
      if (serviceName === 'uiWorkspace') {
        return {
          openSession: (sessionId) => calls.openSession.push(sessionId),
          startSession: (workspaceId) => calls.startSession.push(workspaceId),
          archiveSession: (sessionId) => calls.archiveSession.push(sessionId),
          unarchiveSession: (sessionId) => calls.unarchiveSession.push(sessionId),
        }
      }
      if (serviceName === 'layout') {
        return { selectPanel: (panelId) => calls.selectPanel.push(panelId) }
      }
      return undefined
    },
    slots,
  }
  plugin.apply(ctx)

  const overlay = registered.find((r) => r.options.id === 'dsh-sao-ui-layer')
  const settings = registered.find((r) => r.options.id === 'dsh-sao-ui-settings')
  if (!overlay) throw new Error('shell.overlay 没有注册 dsh-sao-ui-layer')
  if (!settings) throw new Error('settings.section 没有注册 dsh-sao-ui-settings')

  const selectorHook = (snapshot) => (selector) => {
    if (typeof selector !== 'function') {
      throw new TypeError('SnapshotSelectorHook 必须传 selector（无参调用会崩）')
    }
    return selector(snapshot)
  }
  const slotProps = {
    useWorkspaces: selectorHook(hookData ? FAKE_WORKSPACES : null),
    useSessions: selectorHook(hookData ? FAKE_SESSIONS : null),
    usePanelInfo: selectorHook({ activePanelId: 'plugins' }),
  }

  React.__overrides = overrides !== undefined
    ? overrides
    : openMenu
      ? { 4: true, 5: hoverIndex === undefined ? 0 : hoverIndex, 6: subIndex === undefined ? 0 : subIndex }
      : null
  React.__reset()
  let layerTree = null
  let layerError = null
  try {
    const safeTree = overlay.Component(slotProps)
    const inner = safeTree.props.children
    layerTree = inner.type(slotProps)
    // 执行组件 effect：effect 里引用的符号（比如被误删的函数）也要能抓到
    React.__runEffects()
  } catch (error) {
    layerError = error
  }

  React.__overrides = null
  React.__reset()
  let settingsTree = null
  let settingsError = null
  try {
    settingsTree = settings.Component({})
    React.__runEffects()
  } catch (error) {
    settingsError = error
  }

  /* 壁纸/素材加载是 async（fetch 桩立即 resolve）：让微任务跑完再断言 */
  await new Promise((resolve) => setTimeout(resolve, 10))

  return {
    layerTree,
    settingsTree,
    head: dom.head,
    document: dom.document,
    videoEl: ELEMENTS_BY_ID.get('sao-wall-video') || null,
    imageEl: ELEMENTS_BY_ID.get('sao-wall-image') || null,
    blurEl: ELEMENTS_BY_ID.get('sao-wall-blur') || null,
    webEl: ELEMENTS_BY_ID.get('sao-wall-web') || null,
    sceneEl: ELEMENTS_BY_ID.get('sao-wall-scene') || null,
    slideAEl: ELEMENTS_BY_ID.get('sao-wall-slide-a') || null,
    slideBEl: ELEMENTS_BY_ID.get('sao-wall-slide-b') || null,
    calls,
    registered,
    layerError,
    settingsError,
  }
}

/* ---------------------------------------------------------------- *
 * 断言工具
 * ---------------------------------------------------------------- */
function nodes(tree) {
  const out = []
  const walk = (node) => {
    if (node === null || node === undefined || typeof node === 'string' || typeof node === 'number') return
    if (Array.isArray(node)) { node.forEach(walk); return }
    if (typeof node !== 'object') return
    out.push(node)
    if (node.props) walk(node.props.children)
  }
  walk(tree)
  return out
}

function classesOf(tree) {
  return nodes(tree)
    .map((n) => (n.props && typeof n.props.className === 'string' ? n.props.className : ''))
    .filter(Boolean)
}

function hasClass(tree, className) {
  return classesOf(tree).some((value) => value.split(/\s+/).includes(className))
}

function countClass(tree, className) {
  return classesOf(tree).filter((value) => value.split(/\s+/).includes(className)).length
}

function byTitle(tree, title) {
  return nodes(tree).find((n) => n.props && n.props.title === title)
}

function byAriaLabel(tree, label) {
  return nodes(tree).find((n) => n.props && n.props['aria-label'] === label)
}

/* 桩 React 不会自动展开子组件：想查某个子组件的产出得自己调一次。
   WePicker 是靠这个方式验的（SaoSettings 里只留下一个未渲染的元素）。*/
async function renderChild(tree, componentName) {
  const el = nodes(tree).find(
    (n) => n.props && typeof n.type === 'function' && n.type.name === componentName)
  if (!el) return { tree: null, error: new Error('没有找到子组件 ' + componentName) }
  React.__overrides = null
  React.__reset()
  let out = null
  let error = null
  try {
    out = el.type(el.props)
    React.__runEffects()
  } catch (caught) {
    error = caught
  }
  await new Promise((resolve) => setTimeout(resolve, 10))
  return { tree: out, error }
}

const checks = []
function check(label, ok, detail = '') {
  checks.push({ label, ok, detail })
}

const withSidebar = await runScenario('dom-fallback', { found: true, hookData: false, registry: false })
const withRegistry = await runScenario('registry+menu', { found: true, hookData: true, registry: true, openMenu: true })
const withArchived = await runScenario('archived', { found: true, hookData: true, registry: true, openMenu: true, subIndex: -2 })
const withSearch = await runScenario('search', { found: true, hookData: true, registry: true, openMenu: true, hoverIndex: 1 })
const withoutSidebar = await runScenario('no-sidebar', { found: false, hookData: false, registry: false })

/* v45：应用 / 编辑 —— 需要 preload 的菜单栏桩，先跑一遍拿这两个一级钮在 entries 里的下标 */
const withCaption = await runScenario('caption', {
  found: true, hookData: true, registry: true, openMenu: true, caption: true,
})
const captionButtonTitles = nodes(withCaption.layerTree || [])
  .filter((n) => n.props && String(n.props.className || '').split(/\s+/).includes('sao-btn'))
  .map((n) => String(n.props.title || ''))
const captionAppIndex = captionButtonTitles.findIndex((title) => title.startsWith('应用'))
const captionEditIndex = captionButtonTitles.findIndex((title) => title.startsWith('编辑'))
const withAppMenu = await runScenario('caption-app', {
  found: true, hookData: true, registry: true, openMenu: true, caption: true, hoverIndex: captionAppIndex,
})
const withEditMenu = await runScenario('caption-edit', {
  found: true, hookData: true, registry: true, openMenu: true, caption: true, hoverIndex: captionEditIndex,
})
/* v47：工作区浮动窗口 —— 长按二级面板才激活；这里直接把 wsWin / wsSel 注成
   「开着 + 选中第 0 个工作区」，归档面板把 wsSel 注成 ARCHIVED_ROW(-2)。
   下标跟着 SaoLayer 的 hook 顺序走（v47 恢复 sub 之后：19 = wsWin、20 = wsSel）。*/
const withWsWin = await runScenario('ws-window', {
  found: true, hookData: true, registry: true, overrides: { 19: true, 20: 0 },
})
const withWsArchived = await runScenario('ws-archived', {
  found: true, hookData: true, registry: true, overrides: { 19: true, 20: -2 },
})
/* 关于卡：aboutOpen 是 SaoLayer 里第 18 个 useState（index 17）。加/删 hook 之后要顺手改。*/
const withAbout = await runScenario('about-card', {
  found: true, hookData: true, registry: true, overrides: { 17: true },
})
/* v49.2：会话（工作区里的对话任务）右键菜单（1） 重命名卡（2）

   注意：这两个 useState 在 wsSel 之后，所以前面的下标不受影响。*/
const withSesCtx = await runScenario('ses-ctx', {
  found: true, hookData: true, registry: true,
  overrides: { 21: { id: 's2', title: '素材管线梳理', archived: false, x: 200, y: 200 } },
})
const withSesRename = await runScenario('ses-rename', {
  found: true, hookData: true, registry: true,
  overrides: { 22: { id: 's2', title: '素材管线梳理', value: '素材管线梳理' } },
})

/* v37：Wallpaper Engine 壁纸库 —— 目录数据走 fetch 桩，检查「选中后挂的是 <video> 还是静帧」。*/
const WE_ITEM_VIDEO = {
  id: '1001', title: '测试动态壁纸', type: 'video', kind: 'video',
  hasVideo: true, hasPreview: true, size: 12345678,
  videoWidth: 1920, videoHeight: 1080, previewWidth: 1080, previewHeight: 1080,
  videoPath: 'D:\\we\\1001\\a.mp4',
  previewPath: 'D:\\we\\1001\\preview.jpg',
  previewUrl: '/sao-ui-assets/we/media?id=1001&kind=preview',
  videoUrl: '/sao-ui-assets/we/media?id=1001&kind=video',
}
/* 方形缩略图（创意工坊的真实形状）：v38 的 auto 适配应该把它放到「完整 + 模糊底」。*/
const WE_ITEM_STATIC = {
  id: '1002', title: '测试静态壁纸', type: 'scene', kind: 'image',
  hasVideo: false, hasPreview: true, size: 0,
  videoWidth: null, videoHeight: null, previewWidth: 1024, previewHeight: 1024,
  videoPath: null,
  previewPath: 'D:\\we\\1002\\preview.jpg',
  previewUrl: '/sao-ui-assets/we/media?id=1002&kind=preview',
  videoUrl: '/sao-ui-assets/we/media?id=1002&kind=video',
}
/* 网页壁纸（v39）：Host 会返回一个跨源 webUrl，客户端应该挂一个沙箱 iframe。*/
const WE_ITEM_WEB = {
  id: '1003', title: '测试网页壁纸', type: 'web', kind: 'image',
  hasVideo: false, hasPreview: true, size: 0,
  videoWidth: null, videoHeight: null, previewWidth: 800, previewHeight: 800,
  webUrl: 'http://127.0.0.1:39999/w/1003/index.html',
  videoPath: null,
  previewPath: 'D:\\we\\1003\\preview.jpg',
  previewUrl: '/sao-ui-assets/we/media?id=1003&kind=preview',
  videoUrl: '/sao-ui-assets/we/media?id=1003&kind=video',
}
/* v48：Scene（WebWallGL 实时渲染）与图片项目（幻灯片） */
const WE_ITEM_SCENE = {
  id: '1004', title: '测试场景壁纸', type: 'scene', kind: 'scene',
  hasVideo: false, hasPreview: true, size: 0,
  videoWidth: null, videoHeight: null, previewWidth: 1024, previewHeight: 1024,
  sceneUrl: 'http://127.0.0.1:39999/scene/index.html?id=1004&fit=cover&fps=30&muted=1&autoq=1',
  sceneEntry: 'scene.pkg', sceneBytes: 27785149,
  slides: [], slideIntervalMs: null,
  videoPath: null,
  previewPath: 'D:\\we\\1004\\preview.jpg',
  previewUrl: '/sao-ui-assets/we/media?id=1004&kind=preview',
  videoUrl: '/sao-ui-assets/we/media?id=1004&kind=video',
  imageUrl: '/sao-ui-assets/we/media?id=1004&kind=image',
}
const WE_ITEM_PICTURE = {
  id: '1005', title: '测试图片项目', type: 'image', kind: 'image',
  hasVideo: false, hasPreview: true, size: 0,
  videoWidth: null, videoHeight: null, previewWidth: 1920, previewHeight: 1080,
  sceneUrl: null, sceneEntry: null, sceneBytes: 0,
  slides: [
    { rel: 'images/1.jpg', url: '/sao-ui-assets/we/media?id=1005&kind=slide&p=images%2F1.jpg' },
    { rel: 'images/2.jpg', url: '/sao-ui-assets/we/media?id=1005&kind=slide&p=images%2F2.jpg' },
    { rel: 'images/10.jpg', url: '/sao-ui-assets/we/media?id=1005&kind=slide&p=images%2F10.jpg' },
  ],
  slideIntervalMs: 60000,
  videoPath: null,
  previewPath: 'D:\\we\\1005\\preview.jpg',
  previewUrl: '/sao-ui-assets/we/media?id=1005&kind=preview',
  videoUrl: '/sao-ui-assets/we/media?id=1005&kind=video',
  imageUrl: '/sao-ui-assets/we/media?id=1005&kind=image',
}
const WE_CATALOG = {
  ok: true,
  found: true,
  root: 'D:\\SteamLibrary\\steamapps\\workshop\\content\\431960',
  source: 'auto',
  webOrigin: 'http://127.0.0.1:39999',
  items: [WE_ITEM_VIDEO, WE_ITEM_STATIC, WE_ITEM_WEB, WE_ITEM_SCENE, WE_ITEM_PICTURE],
  counts: { total: 5, video: 1, image: 3, web: 1, scene: 1, picture: 1 },
}
const weFetch = (url) => (url.includes('/we?') ? WE_CATALOG : undefined)

const withWeVideo = await runScenario('we-video', {
  found: true, hookData: false, registry: false,
  prefs: { weWall: '1001', weDir: '' },
  fetchFor: weFetch,
})
const withWeStatic = await runScenario('we-static', {
  found: true, hookData: false, registry: false,
  prefs: { weWall: '1002', weDir: '' },
  fetchFor: weFetch,
})
const withWeWeb = await runScenario('we-web', {
  found: true, hookData: false, registry: false,
  prefs: { weWall: '1003', weDir: '' },
  fetchFor: weFetch,
})
/* v48：Scene 实时渲染 / 关掉实时渲染的降级 / 图片项目 / 画面效果 / 视频播放控制 */
const withWeScene = await runScenario('we-scene', {
  found: true, hookData: false, registry: false,
  prefs: { weWall: '1004', weDir: '' },
  fetchFor: weFetch,
})
const withWeSceneOff = await runScenario('we-scene-off', {
  found: true, hookData: false, registry: false,
  prefs: { weWall: '1004', weDir: '', sceneOn: false },
  fetchFor: weFetch,
})
const withWePicture = await runScenario('we-picture', {
  found: true, hookData: false, registry: false,
  prefs: { weWall: '1005', weDir: '' },
  fetchFor: weFetch,
})
const withWeFx = await runScenario('we-fx', {
  found: true, hookData: false, registry: false,
  prefs: {
    weWall: '1002', weDir: '',
    wallBrightness: 120, wallContrast: 90, wallSaturate: 140, wallFxBlur: 6,
    wallOpacity: 80, wallScale: 110, wallX: 20, wallFlip: true,
  },
  fetchFor: weFetch,
})
const withWeVideoFx = await runScenario('we-video-fx', {
  found: true, hookData: false, registry: false,
  prefs: { weWall: '1001', weDir: '', wallRate: 1.5, wallMuted: false, wallVolume: 40 },
  fetchFor: weFetch,
})
/* v49：没有任何壁纸时，设置页要明说「未设置」，不能再冒出一张测试图 */
const withNoWall = await runScenario('no-wall', {
  found: true, hookData: false, registry: false,
  prefs: { weWall: '', wallpaper: '', weDir: '' },
  fetchFor: weFetch,
})

// 1) 覆盖层根 + 渲染
check('SaoLayer render + effect 无异常', withSidebar.layerError === null,
  withSidebar.layerError ? String(withSidebar.layerError && withSidebar.layerError.message) : '')
check('SaoSettings render + effect 无异常', withSidebar.settingsError === null,
  withSidebar.settingsError ? String(withSidebar.settingsError && withSidebar.settingsError.message) : '')
check('覆盖层渲染出 .sao-ui', hasClass(withSidebar.layerTree, 'sao-ui'))
check('覆盖层带 data-hp（素材未加载 → css 形态）',
  nodes(withSidebar.layerTree).some((n) => n.props && n.props['data-hp'] === 'css'))
check('覆盖层带 data-theme',
  nodes(withSidebar.layerTree).some((n) => n.props && typeof n.props['data-theme'] === 'string'))

// 2) 时钟 / 血条
for (const cls of ['sao-clock', 'sao-clock-skin', 'sao-hand', 'sao-hp', 'sao-hp-main', 'sao-hp-extra']) {
  check('存在 .' + cls, hasClass(withSidebar.layerTree, cls))
}
check('血条填充走 CSS 形态（.sao-hp-fill）', hasClass(withSidebar.layerTree, 'sao-hp-fill'))

// 3) DOM 兜底：面板行里的「取消固定」按钮不能被当成面板
check('DOM 兜底读到 2 个面板 + 搜索 + 设置 = 4 个圆钮',
  countClass(withSidebar.layerTree, 'sao-btn') === 4,
  '实际 ' + countClass(withSidebar.layerTree, 'sao-btn'))
check('DOM 兜底不出现「从侧边栏取消固定…」',
  !byAriaLabel(withSidebar.layerTree, '从侧边栏取消固定插件'))
check('菜单里有「设置」入口（否则藏了边栏就进不去设置）',
  Boolean(byAriaLabel(withSidebar.layerTree, '设置')))
check('菜单里有「搜索」入口', Boolean(byAriaLabel(withSidebar.layerTree, '搜索')))

// 4) 槽位注册表：第三方插件面板也在清单里
check('注册表 3 面板 + 工作区 + 搜索 + 设置 = 6 个圆钮',
  countClass(withRegistry.layerTree, 'sao-btn') === 6,
  '实际 ' + countClass(withRegistry.layerTree, 'sao-btn'))
check('注册表里的「插件」在菜单里', Boolean(byAriaLabel(withRegistry.layerTree, '插件')))
check('注册表里的「自动化任务」在菜单里', Boolean(byAriaLabel(withRegistry.layerTree, '自动化任务')))
check('第三方插件面板「上下文洞察」在菜单里', Boolean(byAriaLabel(withRegistry.layerTree, '上下文洞察')))
check('注册表路径不出现取消固定按钮',
  !nodes(withRegistry.layerTree).some((n) => n.props && String(n.props['aria-label'] || '').startsWith('从侧边栏取消固定')))
check('当前面板（plugins）打上 .active',
  nodes(withRegistry.layerTree).some((n) => n.props && n.props['aria-label'] === '插件'
    && String(n.props.className || '').split(/\s+/).includes('active')))

// 5) 点面板 → ctx.layout.selectPanel(id)
const insightButton = byAriaLabel(withRegistry.layerTree, '上下文洞察')
if (insightButton && typeof insightButton.props.onClick === 'function') insightButton.props.onClick()
check('点「上下文洞察」调用 selectPanel(dsh-context)',
  withRegistry.calls.selectPanel[0] === 'dsh-context',
  '实际 ' + JSON.stringify(withRegistry.calls.selectPanel))

// 6) v47：工作区 = 悬浮级联（v45 那套）+ 长按二级面板激活浮动窗口
check('一级「工作区」悬停展开二级级联（.sao-lv2 面板回来了）',
  hasClass(withRegistry.layerTree, 'sao-lv2'))
check('二级有 2 个工作区', Boolean(byTitle(withRegistry.layerTree, '刀剑神域主题ui'))
  && Boolean(byTitle(withRegistry.layerTree, 'DSH 插件开发')))
check('二级工作区带会话数徽标（2 工作区 + 归档 = 3）',
  countClass(withRegistry.layerTree, 'sao-item-count') === 3,
  '实际 ' + countClass(withRegistry.layerTree, 'sao-item-count'))
check('二级有「已归档会话」入口', Boolean(byTitle(withRegistry.layerTree, '已归档会话（点开可恢复）')))
check('渲染出 .sao-lv3', hasClass(withRegistry.layerTree, 'sao-lv3'))
check('三级有「新建会话」', Boolean(byTitle(withRegistry.layerTree, '在「刀剑神域主题ui」新建会话')))
check('三级列出真实会话（M0 视觉原型）', Boolean(byTitle(withRegistry.layerTree, 'M0 视觉原型（右键：重命名 / 归档）')))
check('三级列出 running 会话（素材管线梳理）', Boolean(byTitle(withRegistry.layerTree, '素材管线梳理（右键：重命名 / 归档）')))
check('空白会话被过滤', !byTitle(withRegistry.layerTree, '空白会话'))
check('归档会话被过滤', !byTitle(withRegistry.layerTree, '已归档会话'))
check('running 会话有脉冲点', hasClass(withRegistry.layerTree, 'sao-item-run'))
const cascadeSession = byTitle(withRegistry.layerTree, '素材管线梳理（右键：重命名 / 归档）')
if (cascadeSession && typeof cascadeSession.props.onClick === 'function') cascadeSession.props.onClick()
check('点会话调用 openSession(s2)', withRegistry.calls.openSession[0] === 's2',
  '实际 ' + JSON.stringify(withRegistry.calls.openSession))
/* v49.2：右键不再直接归档 —— 先弹菜单（阻止原生菜单），归档由菜单项触发*/
const cascadeMenuEvent = { prevented: false, clientX: 120, clientY: 160, preventDefault() { this.prevented = true }, stopPropagation() {} }
if (cascadeSession && typeof cascadeSession.props.onContextMenu === 'function') {
  cascadeSession.props.onContextMenu(cascadeMenuEvent)
}
check('右键会话弹菜单（阻止原生菜单，不直接归档）',
  cascadeMenuEvent.prevented === true && withRegistry.calls.archiveSession.length === 0,
  'prevented=' + cascadeMenuEvent.prevented + ' 归档=' + JSON.stringify(withRegistry.calls.archiveSession))

// 6.4) 归档模式：三级列出已归档会话，点击恢复
check('归档模式渲染出 .sao-lv3', hasClass(withArchived.layerTree, 'sao-lv3'))
const cascadeArchived = byTitle(withArchived.layerTree, '恢复：归档')
if (cascadeArchived && typeof cascadeArchived.props.onClick === 'function') cascadeArchived.props.onClick()
check('点归档会话调用 unarchiveSession(s5)', withArchived.calls.unarchiveSession[0] === 's5',
  '实际 ' + JSON.stringify(withArchived.calls.unarchiveSession))

// 6.45) v49.2：会话（工作区里的对话任务）右键菜单：重命名 / 归档
check('v49.2 会话行带右键菜单（onContextMenu + aria-haspopup）',
  nodes(withRegistry.layerTree).some((n) => n.props
    && String(n.props.className || '').split(/\s+/).includes('sao-item')
    && String(n.props.title || '').startsWith('M0 视觉原型')
    && typeof n.props.onContextMenu === 'function'
    && String(n.props['aria-haspopup'] || '') === 'menu'))
check('v49.2 工作区行没有右键菜单（选项挪到会话上了）',
  !nodes(withRegistry.layerTree).some((n) => n.props
    && String(n.props.className || '').split(/\s+/).includes('sao-item')
    && String(n.props.title || '').startsWith('刀剑神域主题ui')
    && typeof n.props.onContextMenu === 'function'))
check('v49.2 右键菜单渲染出「重命名 / 归档」两行',
  hasClass(withSesCtx.layerTree, 'sao-ctx')
  && countClass(withSesCtx.layerTree, 'sao-ctx-row') === 2
  && ['重命名', '归档'].every((label) => nodes(withSesCtx.layerTree).some((n) => n.props
    && String(n.props.className || '').includes('sao-ctx-txt') && String(n.props.children) === label)))
check('v49.2 重命名卡：浅色小卡 + 输入框 + 取消 / 确定，标题写「重命名会话」',
  hasClass(withSesRename.layerTree, 'sao-rename')
  && hasClass(withSesRename.layerTree, 'sao-rename-input')
  && countClass(withSesRename.layerTree, 'sao-rename-btn') === 2
  && nodes(withSesRename.layerTree).some((n) => n.props
    && String(n.props.className || '') === 'sao-rename-cap' && String(n.props.children) === '重命名会话'))

// 6.5) v49.4：点一级「工作区」按钮 → 浮动窗口（长按激活已去掉）
check('v49.4 二级面板不再挂长按（没有 onPointerDown / 提示条）',
  !nodes(withRegistry.layerTree).some((n) => n.props
    && String(n.props.className || '').split(/\s+/).includes('sao-lv2')
    && typeof n.props.onPointerDown === 'function')
  && !nodes(withRegistry.layerTree).some((n) => n.props
    && String(n.props.className || '').includes('sao-lv2-cap-hint')))
const wsEntry = nodes(withRegistry.layerTree).find((n) => n.props
  && String(n.props['aria-label'] || '') === '工作区'
  && String(n.props.className || '').split(/\s+/).includes('sao-btn'))
check('v49.4 一级「工作区」提示改成「点一下变浮动窗口」',
  Boolean(wsEntry) && String(wsEntry.props.title || '').includes('点一下变浮动窗口'),
  wsEntry ? String(wsEntry.props.title) : '没找到一级「工作区」按钮')
let wsClickError = null
const storageBefore = STORAGE_WRITES.length
if (wsEntry && typeof wsEntry.props.onClick === 'function') {
  try { wsEntry.props.onClick() } catch (error) { wsClickError = error }
}
check('v49.4 点一级「工作区」按钮会请求打开浮动窗口（写了窗口几何）',
  STORAGE_WRITES.slice(storageBefore).some((call) => String(call.key || '').includes('win.v2')),
  '错误=' + (wsClickError ? String(wsClickError && wsClickError.stack).slice(0, 300) : '无')
  + ' 实际写入 ' + JSON.stringify(STORAGE_WRITES.slice(storageBefore).map((c) => c.key)))
check('v47 工作区窗口是浅色面板 + 两栏（不再是深色窗框）',
  hasClass(withWsWin.layerTree, 'sao-wswin')
  && hasClass(withWsWin.layerTree, 'sao-wswin-body')
  && countClass(withWsWin.layerTree, 'sao-wswin-col') === 2
  && !hasClass(withWsWin.layerTree, 'sao-win-plate'))
check('v47.1 窗口头部只剩两颗按钮：收起 / 关闭（⟲ 还原已按用户要求去掉）',
  countClass(withWsWin.layerTree, 'sao-wswin-btn') === 2
  && countClass(withWsWin.layerTree, 'close') === 1)
check('v47 左栏列出 2 个工作区 + 「已归档会话」入口',
  Boolean(byTitle(withWsWin.layerTree, '刀剑神域主题ui'))
  && Boolean(byTitle(withWsWin.layerTree, 'DSH 插件开发'))
  && Boolean(byTitle(withWsWin.layerTree, '已归档会话（点开可恢复）')))
check('v47 右栏默认选中第 0 个工作区，并列出「新建会话」',
  Boolean(byTitle(withWsWin.layerTree, '在「刀剑神域主题ui」新建会话'))
  && nodes(withWsWin.layerTree).some((n) => n.props && n.props.title === '刀剑神域主题ui'
    && String(n.props.className || '').split(/\s+/).includes('selected')))
check('v47 右栏列出真实会话（M0 视觉原型）', Boolean(byTitle(withWsWin.layerTree, 'M0 视觉原型（右键：重命名 / 归档）')))
check('v47 右栏列出 running 会话（素材管线梳理）', Boolean(byTitle(withWsWin.layerTree, '素材管线梳理（右键：重命名 / 归档）')))
check('v47 空白会话被过滤', !byTitle(withWsWin.layerTree, '空白会话'))
check('v47 归档会话不在普通工作区里', !byTitle(withWsWin.layerTree, '已归档会话（右键：重命名 / 归档）'))
check('v47 running 会话有脉冲点', hasClass(withWsWin.layerTree, 'sao-item-run'))
check('v47 窗口行沿用 .sao-item（和二级面板同一套行样式）',
  countClass(withWsWin.layerTree, 'sao-item') >= 5,
  '实际 ' + countClass(withWsWin.layerTree, 'sao-item'))
const wsSessionButton = byTitle(withWsWin.layerTree, '素材管线梳理（右键：重命名 / 归档）')
if (wsSessionButton && typeof wsSessionButton.props.onClick === 'function') wsSessionButton.props.onClick()
check('v47 点会话调用 openSession(s2) 并关窗口', withWsWin.calls.openSession[0] === 's2',
  '实际 ' + JSON.stringify(withWsWin.calls.openSession))
const wsMenuEvent = { prevented: false, clientX: 160, clientY: 220, preventDefault() { this.prevented = true }, stopPropagation() {} }
if (wsSessionButton && typeof wsSessionButton.props.onContextMenu === 'function') {
  wsSessionButton.props.onContextMenu(wsMenuEvent)
}
check('v49.2 窗口右栏右键会话弹菜单（不直接归档）',
  wsMenuEvent.prevented === true && withWsWin.calls.archiveSession.length === 0,
  'prevented=' + wsMenuEvent.prevented + ' 归档=' + JSON.stringify(withWsWin.calls.archiveSession))

// 6.6) 归档列表：窗口左栏「已归档会话」选中后，右栏列出可恢复的会话
check('v47 归档面板渲染出「恢复：归档」', Boolean(byTitle(withWsArchived.layerTree, '恢复：归档')))
const archivedButton = byTitle(withWsArchived.layerTree, '恢复：归档')
if (archivedButton && typeof archivedButton.props.onClick === 'function') archivedButton.props.onClick()
check('v47 点归档会话调用 unarchiveSession(s5)', withWsArchived.calls.unarchiveSession[0] === 's5',
  '实际 ' + JSON.stringify(withWsArchived.calls.unarchiveSession))

// 6.6) v45：原生「应用 / 编辑」弹窗 —— 换成同款 SAO 面板
check('v45 应用 / 编辑 两个一级钮都在（has-sub，悬停出面板）',
  captionAppIndex >= 0 && captionEditIndex >= 0,
  '下标 ' + captionAppIndex + ' / ' + captionEditIndex)
check('v45 应用面板：关于 / 检查更新 / 系统菜单（原生）三行 + 楔形箭头',
  hasClass(withAppMenu.layerTree, 'sao-lv2-caption')
  && countClass(withAppMenu.layerTree, 'sao-item') === 3
  && Boolean(byTitle(withAppMenu.layerTree, '关于（DSH）'))
  && Boolean(byTitle(withAppMenu.layerTree, '检查更新（DSH）'))
  && Boolean(byTitle(withAppMenu.layerTree, '系统菜单（原生）'))
  && hasClass(withAppMenu.layerTree, 'sao-lv2-wedge'),
  '行数 ' + countClass(withAppMenu.layerTree, 'sao-item'))
check('v45 编辑面板：原生 7 项（撤销 → 全选），带快捷键提示',
  hasClass(withEditMenu.layerTree, 'sao-lv2-caption')
  && countClass(withEditMenu.layerTree, 'sao-item') === 7
  && ['撤销（Ctrl+Z）', '重做（Ctrl+Y）', '剪切（Ctrl+X）', '复制（Ctrl+C）',
    '粘贴（Ctrl+V）', '删除（Del）', '全选（Ctrl+A）']
    .every((title) => Boolean(byTitle(withEditMenu.layerTree, title))),
  '行数 ' + countClass(withEditMenu.layerTree, 'sao-item'))
check('v45 点编辑面板的一行会真的发命令（execCommand），且不抢输入框焦点',
  nodes(withEditMenu.layerTree).some((n) => n.props && typeof n.props.onMouseDown === 'function')
  && nodes(withEditMenu.layerTree).some((n) => n.props && typeof n.props.onClick === 'function'))
/* 编辑面板 7 行 = 360px 高，父钮靠下时必须整块上移，不能沿用可能溢出视口的 calc */
const captionEl = nodes(withEditMenu.layerTree).find(
  (n) => n.props && String(n.props.className || '').split(/\s+/).includes('sao-lv2-caption'))
const captionTopPx = captionEl ? Number(String(captionEl.props.style.top).replace('px', '')) : NaN
check('v45 编辑面板顶点按视口高度钳位（数字 px，不是可能被截断的 calc）',
  Number.isFinite(captionTopPx) && captionTopPx >= 12 && captionTopPx <= 1000 - 360 - 12,
  'top=' + captionTopPx)
check('v45 关于卡能渲染：运行环境 / 宿主 + 关闭按钮（v0.1.2 起不再显示皮肤版本）',
  hasClass(withAbout.layerTree, 'sao-about-scrim')
  && hasClass(withAbout.layerTree, 'sao-about')
  && countClass(withAbout.layerTree, 'sao-about-row') >= 2
  && countClass(withAbout.layerTree, 'sao-about-close') === 1,
  '行数 ' + countClass(withAbout.layerTree, 'sao-about-row'))

// 6.6) 搜索模式：二级渲染成「输入框 + 结果区」
check('搜索模式渲染出 .sao-lv2.sao-search', classesOf(withSearch.layerTree).some((value) => {
  const parts = value.split(/\s+/)
  return parts.includes('sao-lv2') && parts.includes('sao-search')
}))
check('搜索框 .sao-search-input 只有一个', countClass(withSearch.layerTree, 'sao-search-input') === 1,
  '实际 ' + countClass(withSearch.layerTree, 'sao-search-input'))
check('搜索空态提示存在', nodes(withSearch.layerTree).some(
  (n) => n.props && n.props.className === 'sao-item sao-item-empty' && n.props.children === '输入关键词搜索会话'))

// 7) 找不到边栏时走提示路径
check('找不到边栏时渲染 .sao-hint', hasClass(withoutSidebar.layerTree, 'sao-hint'))

// 7.5) 主钮图形：v43 起按形态换（四格方块退役）
check('主钮图形来自 MAIN_GLYPHS（v43 四套形态，不再是四格方块）', nodes(withSidebar.layerTree).some(
  (n) => n.props && typeof n.props.dangerouslySetInnerHTML === 'object'
    && String(n.props.dangerouslySetInnerHTML.__html).includes('viewBox="0 0 24 24"')))

// 7.6) 上下文压力探针已注册（真 HP 的数据来源）
check('注册了 contextPressure 探针',
  withSidebar.registered.some((r) => r.options.id === 'sao-ui-context-probe'))

// 8) 设置页
check('设置页渲染出 .sao-set', hasClass(withSidebar.settingsTree, 'sao-set'))
const segRows = nodes(withSidebar.settingsTree).filter(
  (n) => n.props && typeof n.type === 'function' && Array.isArray(n.props.options))
check('v56 设置页回到 17 组分段选择（v53 16 组 + v54「记住窗口布局」；不再有独立「消息操作栏」）', segRows.length === 17, '实际 ' + segRows.length)
check('v51 设置页不再有素材目录输入框（素材全部随包）',
  countClass(withSidebar.settingsTree, 'sao-dir-input') === 0,
  '实际 ' + countClass(withSidebar.settingsTree, 'sao-dir-input'))

// v37：Wallpaper Engine 壁纸库
{
  const picker = await renderChild(withWeVideo.settingsTree, 'WePicker')
  check('v37 壁纸库组件渲染无异常', picker.error === null,
    picker.error ? String(picker.error && picker.error.message) : '')
  check('v37 壁纸库渲染出 .sao-we-grid', hasClass(picker.tree, 'sao-we-grid'))
  check('v37 壁纸库每项一张卡片（5 项）',
    countClass(picker.tree, 'sao-we-card') === 5,
    '实际 ' + countClass(picker.tree, 'sao-we-card'))
  check('v37 当前选中的那张卡片带 .on', nodes(picker.tree).some(
    (n) => n.props && String(n.props.className || '').split(/\s+/).includes('on')
      && String(n.props.className || '').includes('sao-we-card')))
  check('v37 动态壁纸卡片有「动态」角标',
    nodes(picker.tree).some(
      (n) => n.props && String(n.props.className || '').includes('sao-we-badge')
        && String(n.props.className || '').includes('video')))
  const thumbs = nodes(picker.tree).filter(
    (n) => n.props && n.props.className === 'sao-we-thumb' && typeof n.props.src === 'string')
  check('v37 缩略图指向 /we/media?kind=preview', thumbs.length === 5
    && thumbs.every((n) => n.props.src.includes('/we/media') && n.props.src.includes('kind=preview')),
  '实际 ' + JSON.stringify(thumbs.map((n) => n.props.src)))
  check('v37 缩略图懒加载（loading=lazy）', thumbs.length === 5 && thumbs.every((n) => n.props.loading === 'lazy'))
  check('v37 壁纸库状态行有路径 / 数量', nodes(picker.tree).some(
    (n) => n.props && n.props.className === 'sao-we-root'))
  check('v37 壁纸库有搜索框 + 换路径框（2 个输入）',
    countClass(picker.tree, 'sao-dir-input') === 2,
    '实际 ' + countClass(picker.tree, 'sao-dir-input'))

  // 选中动态壁纸 → html 上打 data-sao-wall-video，body 里挂 <video>
  check('v37 动态壁纸：html 带 data-sao-wall-video',
    withWeVideo.document.documentElement.hasAttribute('data-sao-wall-video'))
  check('v37 动态壁纸：html 同时带 data-sao-wall（UI 透明生效）',
    withWeVideo.document.documentElement.hasAttribute('data-sao-wall'))
  const videoEl = withWeVideo.videoEl
  check('v37 动态壁纸：body 里挂出 #sao-wall-video', Boolean(videoEl))
  if (videoEl) {
    check('v37 视频 src 是 /we/media?id=&kind=video',
      String(videoEl.getAttribute('data-src')).includes('/we/media?id=1001&kind=video'),
      String(videoEl.getAttribute('data-src')))
    check('v37 视频静音 + 循环 + 行内播放（浏览器才允许自动播）',
      videoEl.muted === true && videoEl.loop === true && videoEl.playsInline === true)
    check('v37 视频用预览图当 poster',
      String(videoEl.getAttribute('poster')).includes('kind=preview'))
  }

  // 选中静态壁纸 → 不挂 <video>，走 html background
  check('v37 静态壁纸：不挂 <video>', withWeStatic.videoEl === null)
  check('v37 静态壁纸：没有 data-sao-wall-video',
    !withWeStatic.document.documentElement.hasAttribute('data-sao-wall-video'))
  check('v37 静态壁纸：仍带 data-sao-wall', withWeStatic.document.documentElement.hasAttribute('data-sao-wall'))

  /* v38：分辨率/适配 ——「为什么有的很糊、有的被裁」要能在界面上看出来。*/
  check('v38 卡片显示真实分辨率（5 张都有角标）',
    countClass(picker.tree, 'sao-we-dims') === 5,
    '实际 ' + countClass(picker.tree, 'sao-we-dims'))
  check('v38 低清源标黄（1024² 静态被标 low）', nodes(picker.tree).some(
    (n) => n.props && String(n.props.className || '').includes('sao-we-dims low')))
  check('v38 动态壁纸卡片的角标是 1920×1080', nodes(picker.tree).some(
    (n) => n.props && String(n.props.className || '') === 'sao-we-dims' && n.props.children === '1920×1080'))

  check('v38 auto 适配：视频 → cover', withWeVideo.document.documentElement.getAttribute('data-sao-fit') === 'cover',
    String(withWeVideo.document.documentElement.getAttribute('data-sao-fit')))
  check('v38 auto 适配：方形缩略图 → blur（不裁不放大）',
    withWeStatic.document.documentElement.getAttribute('data-sao-fit') === 'blur',
    String(withWeStatic.document.documentElement.getAttribute('data-sao-fit')))
  check('v38 blur 模式挂出 #sao-wall-image（完整显示）', Boolean(withWeStatic.imageEl))
  check('v38 blur 模式挂出 #sao-wall-blur（模糊底）', Boolean(withWeStatic.blurEl))
  if (withWeStatic.imageEl) {
    check('v38 #sao-wall-image 的背景是这张壁纸',
      String(withWeStatic.imageEl.style.backgroundImage || '').includes('/we/media?id=1002&kind=preview'))
  }
  check('v38 cover 模式不额外挂图层', withWeVideo.imageEl === null && withWeVideo.blurEl === null)

  /* v39：网页壁纸 → 跨源沙箱 iframe 真跑 */
  check('v39 网页壁纸：html 带 data-sao-wall-web',
    withWeWeb.document.documentElement.hasAttribute('data-sao-wall-web'))
  check('v39 网页壁纸：body 里挂出 #sao-wall-web', Boolean(withWeWeb.webEl))
  if (withWeWeb.webEl) {
    check('v39 iframe src 指向 Host 的 webUrl',
      String(withWeWeb.webEl.getAttribute('src')).includes('/w/1003/index.html'),
      String(withWeWeb.webEl.getAttribute('src')))
    check('v39 iframe 带 sandbox（allow-scripts + allow-same-origin，不给 top-navigation）',
      String(withWeWeb.webEl.getAttribute('sandbox')) === 'allow-scripts allow-same-origin allow-pointer-lock',
      String(withWeWeb.webEl.getAttribute('sandbox')))
  }
  check('v39 网页壁纸：不挂 <video> / 不挂图片层',
    withWeWeb.videoEl === null && withWeWeb.imageEl === null && withWeWeb.blurEl === null)

  /* v48：Scene 实时渲染（WebWallGL iframe） */
  check('v48 Scene：html 带 data-sao-wall-scene',
    withWeScene.document.documentElement.hasAttribute('data-sao-wall-scene'))
  check('v48 Scene：body 里挂出 #sao-wall-scene', Boolean(withWeScene.sceneEl))
  if (withWeScene.sceneEl) {
    check('v48 Scene iframe 指向回环渲染页并带壁纸 id',
      String(withWeScene.sceneEl.getAttribute('src')).includes('/scene/index.html')
      && String(withWeScene.sceneEl.getAttribute('src')).includes('id=1004'),
      String(withWeScene.sceneEl.getAttribute('src')))
    check('v48 Scene iframe 沙箱只给 scripts + same-origin',
      String(withWeScene.sceneEl.getAttribute('sandbox')) === 'allow-scripts allow-same-origin',
      String(withWeScene.sceneEl.getAttribute('sandbox')))
  }
  check('v48 Scene：不挂 <video>，图片层只当首帧预览垫底',
    withWeScene.videoEl === null && Boolean(withWeScene.imageEl)
    && String(withWeScene.imageEl.style.backgroundImage || '').includes('kind=preview'))
  check('v48 Scene 关掉实时渲染 → 退回作者预览图',
    withWeSceneOff.sceneEl === null && Boolean(withWeSceneOff.imageEl)
    && String(withWeSceneOff.imageEl.style.backgroundImage || '').includes('kind=preview'))

  /* v48：图片项目 / 幻灯片交叉淡化 */
  check('v48 图片项目：底层用整图（imageUrl）而不是缩略图',
    Boolean(withWePicture.imageEl)
    && String(withWePicture.imageEl.style.backgroundImage || '').includes('kind=image'))
  check('v48 图片项目：挂出两张交叉淡化层',
    Boolean(withWePicture.slideAEl) && Boolean(withWePicture.slideBEl))
  if (withWePicture.slideAEl) {
    check('v48 幻灯片首层是第一张图',
      String(withWePicture.slideAEl.style.backgroundImage || '').includes('kind=slide'))
  }

  /* v48：画面效果 */
  const fxStyle = (withWeFx.imageEl && withWeFx.imageEl.style) || {}
  check('v48 效果：filter 同时带 blur / brightness / contrast / saturate',
    String(fxStyle.filter || '').includes('blur(6px)')
    && String(fxStyle.filter || '').includes('brightness(120%)')
    && String(fxStyle.filter || '').includes('contrast(90%)')
    && String(fxStyle.filter || '').includes('saturate(140%)'),
    String(fxStyle.filter || ''))
  check('v48 效果：不透明度落在壁纸叶子',
    String(fxStyle.opacity || '') === '0.8', String(fxStyle.opacity || ''))
  check('v48 效果：缩放与翻转合进 transform',
    String(fxStyle.transform || '').includes('scale(')
    && String(fxStyle.transform || '').includes('scaleX(-1)'),
    String(fxStyle.transform || ''))
  check('v48 效果：取景偏移写进 background-position',
    String(fxStyle.backgroundPosition || '').startsWith('20%'), String(fxStyle.backgroundPosition || ''))

  /* v48：视频播放控制（原生属性，不重载） */
  if (withWeVideoFx.videoEl) {
    check('v48 视频：倍速走原生 playbackRate',
      Number(withWeVideoFx.videoEl.playbackRate) === 1.5,
      String(withWeVideoFx.videoEl.playbackRate))
    check('v48 视频：音量与 muted 成对写',
      withWeVideoFx.videoEl.muted === false
      && Math.abs(Number(withWeVideoFx.videoEl.volume) - 0.4) < 1e-6,
      String(withWeVideoFx.videoEl.volume))
  }
  check('v39 网页壁纸卡片有「网页」角标', nodes(picker.tree).some(
    (n) => n.props && String(n.props.className || '').includes('sao-we-badge')
      && String(n.props.children) === '网页'))

  /* v49：去掉「真渲染 / 交给 WE」与旧的「壁纸文件」，换成本地壁纸独立设置 */
  const settingsJson = JSON.stringify(withWeVideo.settingsTree)
  check('v49 设置页不再有「用 Wallpaper Engine 播放」按钮', !settingsJson.includes('播放这张'))
  check('v49 设置页不再有旧的「壁纸文件」行', !settingsJson.includes('壁纸文件'))
  check('v49 设置页有「本地壁纸」行（非 Wallpaper Engine）',
    settingsJson.includes('本地壁纸') && settingsJson.includes('非 Wallpaper Engine'))
  const localWall = await renderChild(withWeVideo.settingsTree, 'LocalWallpaper')
  check('v49 本地壁纸组件渲染无异常', localWall.error === null,
    localWall.error ? String(localWall.error && localWall.error.message) : '')
  if (localWall.tree) {
    check('v49 本地壁纸是独立路径输入', nodes(localWall.tree).some(
      (n) => n.props && String(n.props.placeholder || '').includes('图片绝对路径')))
    const buttonLabels = nodes(localWall.tree)
      .filter((n) => n.props && typeof n.props.children === 'string')
      .map((n) => String(n.props.children))
    check('v49 本地壁纸有应用 / 清除两个按钮',
      buttonLabels.includes('应用') && buttonLabels.includes('清除'), JSON.stringify(buttonLabels))
    check('v49 壁纸库选中时，本地壁纸不冒充「已加载」',
      !buttonLabels.some((text) => text.startsWith('已加载')), JSON.stringify(buttonLabels))
  }

  const localEmpty = await renderChild(withNoWall.settingsTree, 'LocalWallpaper')
  const emptyTexts = nodes(localEmpty.tree)
    .filter((n) => n.props && typeof n.props.children === 'string')
    .map((n) => String(n.props.children))
  check('v49 没有任何壁纸时明说「未设置」',
    emptyTexts.includes('未设置：填一张本机图片的绝对路径'), JSON.stringify(emptyTexts))
  check('v51 设置页不再有素材目录与诊断（整块已删）',
    !JSON.stringify(withNoWall.settingsTree).includes('素材目录')
    && !JSON.stringify(withNoWall.settingsTree).includes('诊断'))
}

// v34：启动画面那一组（启动动画 / 语音 / 音量 / 预览）
{
  const setNodes = nodes(withSidebar.settingsTree)
  const labelTexts = []
  const collectText = (node) => {
    if (node === null || node === undefined) return ''
    if (typeof node === 'string' || typeof node === 'number') return String(node)
    if (Array.isArray(node)) return node.map(collectText).join('')
    if (typeof node === 'object' && node.props) return collectText(node.props.children)
    return ''
  }
  for (const n of setNodes) {
    if (!n.props) continue
    const cls = String(n.props.className || '')
    if (!cls.split(/\s+/).includes('sao-set-label')) continue
    labelTexts.push(collectText(n.props.children))
  }
  for (const want of ['启动动画', '启动语音', '加载音效', '启动音量', '启动预览']) {
    check('v34 设置页有 ' + want + ' 这一行', labelTexts.some((t) => t.indexOf(want) === 0),
      '实际 ' + JSON.stringify(labelTexts))
  }
  const preview = setNodes.find((n) => n.props && typeof n.props.onClick === 'function'
    && String(collectText(n.props.children)) === '不可用')
  check('v34 预览按钮在 Host 未注入时显示「不可用」并禁用',
    Boolean(preview && preview.props.disabled === true))
}

// v34.2：亮色主题要顶得住宿主在启动后的回写（监听 body 的 data-ds-dark-theme）
{
  const themed = OBSERVERS.filter((o) => o.options.some((opt) => {
    const filter = opt && opt.attributeFilter
    return Array.isArray(filter) && filter.includes('data-ds-dark-theme')
  }))
  check('v34.2 启动期监听 body 的 data-ds-dark-theme（宿主回写时纠正）',
    themed.length > 0, '观测器 ' + OBSERVERS.length + ' 个')
  check('v34.2 监听目标是 body', themed.some((o) => o.targets.includes(document.body)))
}

// 9) 注入的样式表
const styleText = withSidebar.head.children.map((c) => c.textContent || '').join('\n')
/* 注释里会提到这些选择器 / 声明（比如「旧 .sao-clock-rail 已删」），断言前先把注释剥掉。*/
const styleCode = styleText.replace(/\/\*[\s\S]*?\*\//g, '')
check('注入的样式表非空', styleText.length > 1000, styleText.length + ' 字符')
check('隐身规则压到 [data-sao-hide] > *', styleText.includes('[data-sao-hide] > *'))
check('样式表含四方案 SCHEME_CSS', styleText.includes('data-sao-cv'))
check('样式表含级联 .sao-lv2 / .sao-item', styleText.includes('.sao-lv2') && styleText.includes('.sao-item'))
check('样式表含壁纸规则 html[data-sao-wall]', styleText.includes('html[data-sao-wall]'))
// v52：壁纸虚化设置已删除，不再有 --sao-wall-blur
check('v52 样式表不再有 --sao-wall-blur（壁纸虚化设置已删）',
  !styleText.includes('--sao-wall-blur'))
check('样式表含浮窗规则 html[data-sao-float]', styleText.includes('html[data-sao-float]'))
check('会话列是 fixed 窗口（不是 margin 卡片）',
  /html\[data-sao-float\] \[data-sao-frame\]\{[^}]*position:fixed/.test(styleText))
check('样式表含窗口标题条 .sao-win-head', styleText.includes('.sao-win-head'))
check('样式表含窗口四角括号 .sao-win::before', styleText.includes('.sao-win::before'))
check('样式表含缩放手柄 .sao-win-rh', styleText.includes('.sao-win-rh'))
check('样式表含右栏浮窗 [data-sidebar-right-panel]', styleText.includes('[data-sidebar-right-panel]'))
check('样式表按 body 判暗色（宿主把 data-ds-dark-theme 放 body）',
  styleText.includes('body:not([data-ds-dark-theme])') && !styleText.includes('html:not([data-ds-dark-theme])'))
check('样式表含界面材质开关 [data-sao-ui="clear"]', styleText.includes('[data-sao-ui="clear"]'))
check('右栏入场动画是 SAO 下拉淡入（saoRightDrop）', styleText.includes('@keyframes saoRightDrop'))
check('右栏停掉了宿主从右滑入（dockkit transform !important）',
  styleText.includes('[data-sidebar-right-panel] [data-dockkit-host="dock"]')
  && styleText.includes('transform:none !important'))
check('右栏标题条 .sao-win-rbar', styleText.includes('.sao-win-rbar'))
check('样式表含右栏窗口外壳 .sao-win-right', styleText.includes('.sao-win-right'))
check('样式表含 SAO 设置浮窗 .sao-win-set', styleText.includes('.sao-win-set'))
check('样式表含原生左栏列的清理规则 [data-sao-sidebar-col]', styleText.includes('[data-sao-sidebar-col]'))
check('v43.1 时钟退回横版：底板 316×80，表盘在左、文字在右（圆形表盘不变）',
  /\.sao-ui \.sao-clock\{[^}]*left:14px;top:22px;width:316px;height:80px/s.test(styleCode)
  && /\.sao-ui \.sao-hand\.h\{[^}]*left:42px;bottom:40px/s.test(styleCode)
  && /\.sao-ui \.sao-clock-ct\{[^}]*left:124px/s.test(styleCode)
  && !styleCode.includes('data-sao-clock')
  && !styleCode.includes('sao-clock-dig'))
check('样式表含任务条 data-sao-quest', styleText.includes('data-sao-quest'))
check('样式表含咏唱流光 saoChant', styleText.includes('@keyframes saoChant'))
check('v55 咏唱条保留宿主动态用时（只藏鲸鱼 / 分隔线，不再藏最后一个 span）',
  styleText.includes('html[data-sao-chant="replace"] [data-chat-running]')
  && styleText.includes('html[data-sao-chant="replace"] [data-chat-running] > span:last-child{')
  && !styleText.includes('html[data-sao-chant="replace"] [data-chat-running] > span:last-child{display:none}')
  && styleText.includes('html[data-sao-chant="replace"] [data-chat-running] > span:last-child > span[aria-hidden="true"]{display:none}'))
check('v56 咏唱条只显示用时：data-sao-run 覆盖 ::after（重复的「深度求索中」去掉）',
  /html\[data-sao-chant="replace"\] \[data-chat-running\] > span:last-child > span:last-child\{\s*display:none\}/.test(styleText)
  && /html\[data-sao-chant="replace"\] \[data-chat-running\] > span:last-child::after\{\s*content:attr\(data-sao-run\)/.test(styleText)
  && readFileSync(clientPath, 'utf8').includes('function runClockText(raw)'))
check('v56 收尾区无框：只有 DSH 0.5px 细线 + A / C 适配，不再有 RUNTIME / 按钮重绘',
  styleText.includes('html[data-sao-ui] [data-turn-tail] [data-clock="end"]{')
  && styleText.includes('border-top:0.5px solid var(--dsw-alias-border-l2)')
  && !styleText.includes('content:"RUNTIME"')
  && !styleText.includes('data-sao-msgbar')
  && styleText.includes('html[data-sao-cv="c"] [data-chat-flow-kind="turn-tail"]')
  && styleText.includes('html[data-sao-cv="a"] [data-chat-flow-kind="turn-tail"]::before{content:none;display:none}'))
check('v56 取消独立的「消息操作栏」开关，设置仍只有 对话方案 / 深度思考显示 两轴',
  !readFileSync(clientPath, 'utf8').includes('消息操作栏')
  && !readFileSync(clientPath, 'utf8').includes('msgbar')
  && !readFileSync(clientPath, 'utf8').includes('applyMsgbar'))
check('v57 对话方案标签改成 原生 / 任务HUD / NPC对话框',
  readFileSync(clientPath, 'utf8').includes("options: [['native', '原生'], ['a', '任务HUD'], ['c', 'NPC对话框']]"))
check('v57 NPC对话框：同一回合的完成用时 / 输出内容 / 收尾栏拼成一张卡片',
  styleText.includes('html[data-sao-cv="c"] [data-sao-cgroup]{')
  && styleText.includes('html[data-sao-cv="c"] [data-sao-cgroup="start"]{')
  && styleText.includes('html[data-sao-cv="c"] [data-sao-cgroup="mid"]{')
  && styleText.includes('html[data-sao-cv="c"] [data-sao-cgroup="end"]{')
  && readFileSync(clientPath, 'utf8').includes('function syncCgroups()')
  && readFileSync(clientPath, 'utf8').includes('syncCgroups()'))
check('v58 NPC对话框卡片内的操作栏 / 用量 / 时钟 / 完成用时 提高对比色',
  styleText.includes('--sao-c-act-ink:#103d58')
  && styleText.includes('--sao-c-act-ink:#d6efff')
  && styleText.includes('html[data-sao-cv="c"] [data-turn-tail] [data-clock="end"] button,')
  && styleText.includes('color:var(--sao-c-act-ink)')
  && readFileSync(clientPath, 'utf8').includes('/* v58：NPC卡片是灰蓝半透明底'))
check('v59 最后一个已完成助手回合的收尾操作栏常显：不再依赖 DSH 的 hover 显隐',
  styleText.includes('html[data-sao-ui] [data-turn-tail]:not(:has(~ [data-turn-tail])) [data-clock="end"]{opacity:1 !important}')
  && !styleText.includes('[data-clock="start"]{opacity:1'))
check('v53 深度思考显示只有 咏唱条 / 原生 两挡（默认 replace）',
  readFileSync(clientPath, 'utf8').includes("chant: 'replace'")
  && readFileSync(clientPath, 'utf8').includes("options: [['replace', '咏唱条'], ['native', '原生']]")
  && !readFileSync(clientPath, 'utf8').includes("'overlay'"))
check('v53.3 THINK 只给咏唱条，A 方案思考过程行徽章改成 STEP',
  (styleCode.match(/content:"THINK"/g) || []).length === 1
  && styleCode.includes('content:"STEP"'))
check('A 方案的技能卡徽章是 SKILL', styleText.includes('content:"SKILL"'))
check('样式表含搜索框 .sao-search-input', styleText.includes('.sao-search-input'))
check('样式表含搜索提示 .sao-search-note', styleText.includes('.sao-search-note'))
check('折叠组头有 SKILL 标记', styleText.includes('[data-chat-group-key]::before'))

/* v31 ------------------------------------------------------------------ */
check('v31 字体：@font-face 用 Host 的 /sao-ui-assets/font',
  styleText.includes('@font-face') && styleText.includes('/sao-ui-assets/font'))
check('v31 --latin 首选 SAO UI', styleText.includes('--latin:"SAO UI"'))
check('v31 时钟有刻度表盘 / SYSTEM TIME 微标 / 节点标记',
  styleText.includes('.sao-clock-ticks') && styleText.includes('.sao-clock-cap')
  && styleText.includes('.sao-clock-code'))
check('v31 时钟渲染出刻度与微标',
  hasClass(withSidebar.layerTree, 'sao-clock-ticks') && hasClass(withSidebar.layerTree, 'sao-clock-cap')
  && hasClass(withSidebar.layerTree, 'sao-clock-code'))
check('v31 明暗叠色改成左侧横向渐变（不再整屏叠）',
  styleText.includes('html[data-sao-wall] body{') && styleText.includes('linear-gradient(90deg,'))
check('v32 叠色终点 = 原生左栏边界变量 --sao-left-fade（默认 280px）',
  styleText.includes('var(--sao-left-fade,280px)')
  && styleText.includes('calc(var(--sao-left-fade,280px) * .25)'))
check('v32 叠色曲线「先快后慢」（0/25/50/75/100% 的 alpha 递减）',
  /rgba\(4,10,18,\.58\) 0,[\s\S]{0,220}rgba\(4,10,18,\.33\)[\s\S]{0,160}rgba\(4,10,18,\.15\)[\s\S]{0,160}rgba\(4,10,18,\.04\)[\s\S]{0,160}rgba\(4,10,18,0\) var\(--sao-left-fade,280px\)/.test(styleText))
check('v32 左侧 scrim 宽度也跟 --sao-left-fade 走',
  /\.sao-scrim\{[^}]*width:var\(--sao-left-fade,280px\)/s.test(styleText))
check('v33 堆叠顺序：会话窗 z-index:18（低于覆盖层 20）',
  /\[data-sao-frame\]\{[^}]*z-index:18/s.test(styleText))
check('v33 右栏面板 z-index:19（低于覆盖层，按钮才点得到）',
  /\[data-sidebar-right-panel\]\{[^}]*z-index:19/s.test(styleText))
check('v33 会话窗隐藏态 data-sao-chat-hidden',
  styleText.includes('html[data-sao-chat-hidden] [data-sao-frame]'))
check('v31 探针选择器兼容 CSSOM 序列化（visibility: hidden 带空格）',
  styleText.includes('[style*="visibility:hidden"]') && styleText.includes('[style*="visibility: hidden"]'))
check('v31 顶部右侧有接缝柔光 .sao-cap-blend', styleText.includes('.sao-cap-blend'))
check('v31 聊天输入框 SAO 指令台（data-composer-card / input / placeholder）',
  styleText.includes('[data-composer-card]') && styleText.includes('[data-composer-input]')
  && styleText.includes('[data-composer-placeholder]'))
check('v31 占位符带「>」指令符',
  styleText.includes('[data-composer-placeholder]::before') && styleText.includes('content:">"'))
check('v31 发送钮是圆形 SAO 指令钮',
  /\[data-composer-card\][^{]*button:last-child[^{]*\{[^}]*border-radius:50%/s.test(styleText))
check('v31 全局面板自绘标题条 .sao-win-gbar',
  styleText.includes('.sao-win-gbar') && styleText.includes('html[data-sao-global] [data-sao-frame]'))
check('v31 收起态样式（右栏 / 原生设置）',
  styleText.includes('html[data-sao-rw-min] [data-sidebar-right-panel]')
  && styleText.includes('html[data-sao-nset-min] [data-sao-set-native]'))
check('v31 窗口按钮不再吃 --latin（避免 — ✕ 变豆腐块）',
  /\.sao-win-btn\{[^}]*font-family:"Segoe UI"/s.test(styleText))

/* v40（时钟底板 / 右栏浮签）------------------------------------------- */
check('v40 时钟底板不再拿 clock-bg.png 当 mask（素材自带小方板 + 3px 断缝）',
  !/mask:var\(--sao-mask-clock/.test(styleCode)
  && /\.sao-ui \.sao-clock-skin\{[^}]*mask:linear-gradient\(90deg,#000 0 46%/s.test(styleCode))
check('v40 时钟没有穿过表盘 8~10 点位置的装饰竖线',
  !styleCode.includes('.sao-clock-rail') && !hasClass(withSidebar.layerTree, 'sao-clock-rail'))
check('v40 时钟底板连续：右下切角 + 右端柔和渐隐（横版，v43.1 已还原）',
  /\.sao-clock-skin\{[^}]*clip-path:polygon\(0 0,100% 0,100% calc\(100% - 10px\)/s.test(styleText))
check('v40 时钟表盘圆环画在 (30,40)、r=29（与指针/刻度同一套坐标）',
  /\.sao-clock::before\{[^}]*left:13px;top:11px;width:58px;height:58px/s.test(styleText))
check('v40 右侧状态字放大（LINK:ON / NODE.07 原来是 8px）',
  /\.sao-clock-code\{[^}]*font-size:11px/s.test(styleText))
check('v40 日期 / 星期 / SYSTEM TIME 各放大一档',
  /\.sao-clock-d\{[^}]*font-size:10\.5px/s.test(styleText)
  && /\.sao-clock-d em\{[^}]*font-size:9\.5px/s.test(styleText)
  && /\.sao-clock-cap\{[^}]*font-size:9\.5px/s.test(styleText))
check('v40 右栏收起不再用 opacity / visibility 藏整棵树（浮签会被一起藏掉）',
  !/html\[data-sao-float\] \[data-sidebar-right-panel\]\{[^}]*opacity:0/s.test(styleCode)
  && !/html\[data-sao-float\] \[data-sidebar-right-panel\]\{[^}]*visibility:hidden/s.test(styleCode))
check('v40 浮签不跟右栏收起 / 最小化一起消失（visible + 可点）',
  /\[data-sidebar-right-panel\] \[data-dockkit-float\]\{[^}]*visibility:visible/s.test(styleText)
  && /\[data-sao-rw-min\] \[data-sidebar-right-panel\] \[data-dockkit-float\]/s.test(styleText))
check('v42 收起态面板的底板 / 标题条整体淡出（不再 display:none 藏整棵子树）',
  /\[data-sidebar-right-panel\]::before\{[^}]*opacity:0/s.test(styleCode)
  && /\[data-sidebar-right-panel\]\[data-sidebar-right-open\]::before\{opacity:1\}/s.test(styleCode)
  && /\[data-sidebar-right-panel\]::after\{[^}]*opacity:0/s.test(styleCode))

/* v41 / v43（时钟还原 + 切角线条 + 血条列对齐）-------------------------- */
const clientText = readFileSync(clientPath, 'utf8')
check('v43.1 时钟不再有形态开关（三形态已删，只留横版圆表盘）',
  !styleCode.includes('data-sao-clock')
  && !styleCode.includes('saoBezelSpin')
  && !clientText.includes("clock: 'ring'"))
check('v41 血条两条底板同宽 358 / 62，数值列对齐 205·305',
  /\.sao-hp-extra\{[^}]*width:358px;height:62px/s.test(styleCode)
  && /\.sao-hp-extra \.sao-mp-val\{[^}]*left:205px;width:92px;text-align:right/s.test(styleCode)
  && /\.sao-hp-extra \.sao-bal\{[^}]*left:305px/s.test(styleCode))
check('v41 血条第二行渲染出余额位 .sao-bal', hasClass(withSidebar.layerTree, 'sao-bal'))
check('v41 血条标签改成「上下文」，余额走 Host 路由主动拉（v49.3）',
  clientText.includes("'上下文'") && clientText.includes("'/sao-ui-assets/balance'")
  && clientText.includes('BALANCE_POLL_MS') && clientText.includes('?refresh=1')
  && clientText.includes('formatMoney'))
check('v49.3 血条余额 60s 轮询 + 点击强制刷新',
  /fetchBalance\(false\)[\s\S]{0,200}?setInterval[\s\S]{0,80}?fetchBalance\(false\)/.test(clientText)
  && /onClick: \(\) => \{ playUiSound\('tap'\); fetchBalance\(true\) \}/.test(clientText))
check('v49.3 余额格有可点击样式（cursor:pointer）',
  /\.sao-hp-extra \.sao-bal\{[^}]*cursor:pointer/s.test(styleCode))
check('v42/v43 窗口切角画在 ::before 底板层，元素本身不带 clip-path / filter（否则点击/拖动会坏）',
  /\[data-sao-frame\]\{[^}]*clip-path/s.test(styleCode) === false
  && /\[data-sao-frame\]\{[^}]*[^-]filter:drop-shadow/s.test(styleCode) === false
  && /\[data-sao-frame\]::before\{[^}]*clip-path:polygon\(0 0,100% 0,100% 100%,var\(--sao-cut-len\) 100%,0 calc\(100% - var\(--sao-cut-len\)\)\)/s.test(styleCode))
check('v43 切角大小由 --sao-cut-len 驱动（三块底板共用同一套变量）',
  /\[data-sidebar-right-panel\]::before\{[^}]*var\(--sao-cut-len\)/s.test(styleCode)
  && /sao-win-shell > \.sao-win-plate\{[^}]*var\(--sao-cut-len\)/s.test(styleCode))
check('v43 切角线条三方案都在（clean / double / notch）',
  /html\[data-sao-chamfer="clean"\]\{/.test(styleCode)
  && /html\[data-sao-chamfer="double"\]\{/.test(styleCode)
  && /html\[data-sao-chamfer="notch"\]\{/.test(styleCode)
  && styleCode.includes('--sao-cut-a:linear-gradient(45deg,'))
check('v43 逐层线条落在切边内侧（>50%），不会再画到被裁掉的外面',
  /html\[data-sao-chamfer="double"\]\{[\s\S]{0,460}?transparent 0 58\.1%/s.test(styleCode)
  && /html\[data-sao-chamfer="notch"\]\{[\s\S]{0,560}?transparent 0 58\.2%/s.test(styleCode)
  && !/--sao-cut-a:linear-gradient\(45deg,[\s\S]{0,90}?transparent 0 4[0-6]\./.test(styleCode))
/* v43.2（宿主 superellipse / 切角加大 / 内容一起裁 / 无壁纸实面板）-------- */
check('v43.2 插件范围内把 corner-shape 复位成 round（宿主全局 superellipse 会把圆画成圆角方框）',
  /html\[data-sao-ui\] \.sao-ui \*::before,[\s\S]{0,400}?corner-shape:round/s.test(styleCode)
  && clientText.includes('corner-shape'))
check('v43.2 切角加大：clean/double 34px、notch 30px',
  /html\[data-sao-chamfer="clean"\]\{[^}]*--sao-cut-len:34px/s.test(styleCode)
  && /html\[data-sao-chamfer="double"\]\{[^}]*--sao-cut-len:34px/s.test(styleCode)
  && /html\[data-sao-chamfer="notch"\]\{[^}]*--sao-cut-len:30px/s.test(styleCode))
check('v43.2 窗口内容也裁到切角里（否则宿主内层矩形填充会在三角处露出直角）',
  /\[data-sao-frame\] > \*,[\s\S]{0,120}?\[data-sidebar-right-panel\] > \*\{[\s\S]{0,120}?clip-path:polygon\(0 0,100% 0,100% 100%,var\(--sao-cut-len\) 100%/s.test(styleCode)
  && /\[data-sao-frame\]:has\(\[data-dockkit-float\]\) > \*/.test(styleCode))
check('v43.2 关掉壁纸时窗口有可分辨的实面板（不再和宿主底色糊在一起）',
  /html:not\(\[data-sao-wall\]\) \[data-sao-frame\]::before,[\s\S]{0,200}?rgba\(9,23,39,\.97\)/s.test(styleCode))
/* v43.3（磨砂的切角）------------------------------------------------- */
check('v43.3 毛玻璃不在矩形元素上（切角处不会再留一块磨砂的直角）',
  !/\[data-sao-frame\]\{[^}]*backdrop-filter/s.test(styleCode)
  && !/\[data-sidebar-right-panel\]\{[^}]*backdrop-filter/s.test(styleCode)
  && !/sao-win\.sao-win-shell\{[^}]*backdrop-filter/s.test(styleCode))
check('v43.3 玻璃层带同样的切角 clip-path（会话窗 / 右栏 / 设置窗）',
  /\[data-sao-frame\]::after\{[^}]*clip-path:polygon\(0 0,100% 0,100% 100%,var\(--sao-cut-len\) 100%/s.test(styleCode)
  && /\[data-sao-frame\]::after\{[^}]*backdrop-filter:blur\(var\(--sao-win-blur\)\)/s.test(styleCode)
  && /\[data-sidebar-right-panel\]::after\{[^}]*clip-path:polygon\(0 0,100% 0,100% 100%,var\(--sao-cut-len\) 100%/s.test(styleCode)
  && /\[data-sidebar-right-panel\]::after\{[^}]*backdrop-filter:blur/s.test(styleCode)
  && /sao-win-shell > \.sao-win-plate\{[^}]*backdrop-filter:blur/s.test(styleCode))
check('v43.3 右栏标题条底板改由覆盖层 .sao-win-rbar 画（::after 让给玻璃层）',
  /\.sao-win-rbar\{[^}]*background:var\(--sao-plate-bg\)/s.test(styleCode)
  && !/\[data-sidebar-right-panel\]::after\{[^}]*height:34px/s.test(styleCode))
/* v43.4（血条去掉分段样式）-------------------------------------------- */
check('v43.4 血条不再有「分段」样式（设置项 / 属性 / 样式一起删掉）',
  !styleCode.includes('data-segbar')
  && !clientText.includes('data-segbar')
  && !clientText.includes('血条样式')
  && !clientText.includes("bar: 'cont'"))
check('v42 表盘是实心圆盘（不再是细环）',
  /\.sao-ui \.sao-clock::before\{[^}]*border-radius:50%[\s\S]{0,420}?rgba\(34,96,150,\.60\)/s.test(styleCode))
check('v42 右栏面板同样不带 clip-path / filter，浮签让位规则保留',
  /\[data-sidebar-right-panel\]\{[^}]*clip-path/s.test(styleCode) === false
  && /\[data-sidebar-right-panel\]\{[^}]*filter:/s.test(styleCode) === false
  && /\[data-sidebar-right-panel\]:has\(\[data-dockkit-float\]\)/s.test(styleCode))

check('v41 窗口顶边有渐隐高光线',
  /\.sao-win\{[^}]*linear-gradient\(90deg,transparent,rgba\(127,208,255,\.46\)/s.test(styleCode))

/* v43（形态三件套 / 侧栏残留 / 面板兜底）------------------------------- */
check('v44 主菜单四套形态都在（sao / bracket / octa / rail）',
  ['sao', 'bracket', 'octa', 'rail'].every((f) => styleCode.includes('html[data-sao-menu="' + f + '"]'))
  && !styleCode.includes('html[data-sao-menu="strand"')
  && !styleCode.includes('html[data-sao-menu="hex"'))
check('v44 旧形态值 strand/hex 自动迁到 bracket/octa',
  /MENU_FORM_ALIAS = \{ strand: 'bracket', hex: 'octa' \}/.test(clientText)
  && /normalizeMenuForm\(p\.menu\)/.test(clientText))
check('v43 形态靠 html 属性切换，卸载时一起摘掉',
  clientText.includes("const MENU_ATTR = 'data-sao-menu'")
  && clientText.includes('function applySkin(') && clientText.includes('function clearSkin(')
  && /clearSkin\(\)/.test(clientText))
check('v43 一级按钮外盒仍是 64×64（换形态不会让级联菜单错位）',
  /\.sao-btn\{[^}]*width:64px;height:64px/s.test(styleCode)
  && /\.sao-main\{[^}]*width:64px;height:64px/s.test(styleCode))
check('v44 非圆形态把形状画在皮肤层上（按钮本体仍可点 / 可拖）',
  /html\[data-sao-menu="octa"\] \.sao-ui \.sao-btn \.sao-skin\{[^}]*clip-path:polygon/s.test(styleCode)
  && /html\[data-sao-menu="bracket"\] \.sao-ui \.sao-btn \.sao-skin\{[^}]*--sao-brk-hi/s.test(styleCode))
check('v43 原生左栏列按结构清理（:has，节点被宿主换掉也命中）',
  styleCode.includes('div:has(> [data-slot="sidebar"])'))
check('v43 侧栏收起成导轨时压暗带跟着收窄（data-sao-sidebar-min）',
  styleCode.includes('html[data-sao-sidebar-min]')
  && clientText.includes('SIDEBAR_MIN_ATTR'))
check('v43 面板点击有三层兜底（layout → 原生命令按钮 → 轻提示）',
  clientText.includes('function clickSidebarPanelButton(')
  && clientText.includes('function toastSao(')
  && /selectPanelById\(panel\.id\)\) return[\s\S]{0,140}clickSidebarPanelButton\(panel\.label\)/.test(clientText))

/* v43.1（切角方向 / 六角朝向 / 两个撞脸图标 / 矩形投影）------------------ */
check('v43.1 默认切角方案 = C 刻度切（notch）',
  /chamfer: 'notch'/.test(clientText))
check('v44 断框：4 个角 × 2 笔 = 8 层，左上那对用亮色',
  (styleCode.match(/linear-gradient\(var\(--sao-brk-hi\),var\(--sao-brk-hi\)\)/g) || []).length >= 2
  && (styleCode.match(/linear-gradient\(var\(--sao-brk\),var\(--sao-brk\)\)/g) || []).length >= 6
  && /--sao-brk-fill:linear-gradient\(180deg,rgba\(9,24,38,\.55\)/s.test(styleCode))
check('v44 八边：切 17% 角 + 顶边一道亮线（六边形压扁的问题不存在）',
  /html\[data-sao-menu="octa"\] \.sao-ui \.sao-btn \.sao-skin\{[^}]*clip-path:polygon\(17% 0,83% 0,100% 17%,100% 83%/
    .test(styleCode)
  && /html\[data-sao-menu="octa"\] \.sao-ui \.sao-btn \.sao-skin::after\{[^}]*left:17%;right:17%/.test(styleCode))
/* v44（二级菜单：整块面板 + 楔形箭头 / 形态换成断框 + 八边）-------------- */
check('v44 二级菜单是「一块面板」：底板描边在容器上，条目不再各自成卡',
  /\.sao-ui \.sao-lv2,\.sao-ui \.sao-lv3\{[^}]*background:#eef3f7/s.test(styleCode)
  && /\.sao-ui \.sao-lv2,\.sao-ui \.sao-lv3\{[^}]*border:1px solid rgba\(255,255,255,\.92\)/.test(styleCode)
  && /\.sao-ui \.sao-item\{[^}]*background:transparent/s.test(styleCode)
  && /\.sao-ui \.sao-item\{[^}]*box-shadow:none/s.test(styleCode))
check('v44 面板 216 / 行 48 / 头部条 22（三级样式随级联菜单一起封存）',
  /\.sao-ui \.sao-lv2,\.sao-ui \.sao-lv3\{[^}]*width:216px/s.test(styleCode)
  && /\.sao-ui \.sao-item\{[^}]*height:48px/s.test(styleCode)
  && /\.sao-ui \.sao-lv2-cap\{[^}]*height:22px/s.test(styleCode))
check('v44 楔形箭头是 .sao-ui 的直接子节点（面板 overflow-y:auto 不会裁掉它），带锁点',
  clientText.includes("className: 'sao-lv2-wedge'")
  && clientText.includes("width: '11'") && clientText.includes("height: '22'")
  && styleCode.includes('.sao-ui>.sao-lv2-wedge')
  && !styleCode.includes('.sao-left>.sao-lv2-wedge')
  && styleCode.includes('.sao-wdot'))
check('v44.2 面板 left = 202（176 是相对 .sao-left 的，面板挂在 .sao-ui 下要补 26px），箭头 191 贴面板左边缘',
  styleCode.includes('.sao-ui .sao-lv2,.sao-ui .sao-lv3{position:absolute;left:202px')
  && styleCode.includes('.sao-ui>.sao-lv2-wedge{position:absolute;left:191px;'))
check('v44 选中行整条琥珀 + 图标徽章反色（对应 SAO Utils 2）',
  /\.sao-ui \.sao-item:hover,\.sao-ui \.sao-item\.selected,\s*\.sao-ui \.sao-item\.active\{[^}]*background:#e9a13a/s
    .test(styleCode)
  && /\.sao-item\.active \.sao-item-ico\{background:#fff;border-color:#fff;color:#c07a10\}/.test(styleCode))
check('v44 面板顶边 = 父钮中线 - 47px（箭头才对准父钮）',
  clientText.includes("+ 'px - 47px'"))
check('v44 罗盘环描边跟另外三套统一到青蓝（不再是近白 rgba(251,251,251)）',
  /html\[data-sao-menu="sao"\] \.sao-ui \.sao-btn \.sao-skin\{[^}]*border:1px solid rgba\(127,208,255/s.test(styleCode)
  && !/html\[data-sao-menu="sao"\] \.sao-ui \.sao-btn \.sao-skin\{[^}]*rgba\(251,251,251/s.test(styleCode))


check('v43.1 自动化任务与设置不再共用「太阳」图标',
  clientText.includes("'item/timer.png'") && clientText.includes("'symbol/sliders.png'")
  && /自动化\|定时\|任务\|automation\|schedule\/i\.test\(s\)\) return 'item\/timer\.png'/.test(clientText)
  && /设置\|账号\|偏好\|settings\?\|account\/i\.test\(s\)\) return 'symbol\/sliders\.png'/.test(clientText))
check('v43.1 右栏关掉不再留投影框（投影挪到底板层，跟着切角走）',
  /\[data-sidebar-right-panel\]\{[^}]*box-shadow:none/s.test(styleCode)
  && /\[data-sidebar-right-panel\]::before\{[^}]*filter:drop-shadow\(/s.test(styleCode)
  && !/\[data-sidebar-right-panel\]\{[^}]*box-shadow:0 24px 46px/s.test(styleCode))
check('v43.1 会话窗 / 设置窗的投影也挪到底板层（矩形投影会在切角露出直角）',
  /\[data-sao-frame\]\{[^}]*overflow:visible/s.test(styleCode)
  && !/\[data-sao-frame\]\{[^}]*box-shadow:0 24px 46px/s.test(styleCode)
  && /\[data-sao-frame\]::before\{[^}]*filter:drop-shadow\(/s.test(styleCode)
  && /sao-win-shell > \.sao-win-plate\{[^}]*filter:drop-shadow\(/s.test(styleCode))

/* v54：面板去重 / 图标区分 / 启动兜底 / 布局记忆 ------------------------- */
check('v54 面板清单取 entriesOfSlot 生效项，不再把被覆盖的旧条目也画出来',
  clientText.includes('slots.entriesOfSlot') && clientText.includes("entriesOfSlot('sidebar.panellist')")
  && clientText.includes("else if (typeof slots.entries === 'function')"))
check('v54 「插件」与「插件市场」不再共用同一个图标',
  clientText.includes("'item/plugin.png'") && clientText.includes("'item/market.png'")
  && clientText.includes("if (sid === 'dsh-market' || /插件市场|plugin\\s*market/i.test(s)) return 'item/market.png'")
  && clientText.includes("if (sid === 'plugins' || /插件|plugin/i.test(s)) return 'item/plugin.png'"))
check('v54 启动预览：客户端会用 /startup?script=1 兜底加载同一份脚本',
  clientText.includes("ROUTE + '/startup?script=1'")
  && clientText.includes('window.__saoStartupNoAuto = true')
  && clientText.includes('startupReady ? \'播放一次\' : \'不可用\''))
check('v54 动画等首屏闲下来再 startAuto（不再与 React 首屏抢主线程）',
  clientText.includes('function queueStartupAuto()')
  && clientText.includes('requestIdleCallback(run, { timeout: 350 })')
  && clientText.includes('api.startAuto()'))
check('v54 布局记忆：开启/最小化/主面板选择落到 localStorage，并能恢复',
  clientText.includes("const LAYOUT_KEY = 'dsh-sao-ui.layout.v1'")
  && clientText.includes('function readLayoutState()')
  && clientText.includes('function saveLayoutState()')
  && clientText.includes('function consumeStartupLayout()')
  && clientText.includes('const layoutRestoreRef = React.useRef(false)'))
check('v54 设置里有「记住窗口布局」开关（默认开）',
  clientText.includes('layoutRestore: true')
  && clientText.includes("'记住窗口布局'")
  && clientText.includes("options: [['on', '开'], ['off', '关']]"))

/* v54.1：亮色模式时钟指针被表盘面盖住 / 颜色太淡 ------------------------- */
check('v54.1 时钟刻度、指针、轴心都在表盘面（z1）之上',
  /\.sao-ui \.sao-clock::before\{[^}]*z-index:1/s.test(styleCode)
  && /\.sao-ui \.sao-clock-ticks\{[^}]*z-index:2/s.test(styleCode)
  && /\.sao-ui \.sao-hand\{[^}]*z-index:3/s.test(styleCode)
  && /\.sao-ui \.sao-pivot\{[^}]*z-index:4/s.test(styleCode))
check('v54.1/v54.3 亮色指针用蓝系深钢蓝并加粗（时针 3px / 分针 2px / 不透明）',
  /\.sao-ui\[data-theme="light"\] \.sao-hand\{[^}]*background:#1c5f8a;opacity:1/s.test(styleCode)
  && /\.sao-ui\[data-theme="light"\] \.sao-hand\.h\{[^}]*width:3px;height:16px;margin-left:-1\.5px/s.test(styleCode)
  && /\.sao-ui\[data-theme="light"\] \.sao-hand\.m\{[^}]*width:2px;height:22px;margin-left:-1px;border-radius:2px;opacity:1/s.test(styleCode)
  && /\.sao-ui\[data-theme="light"\] \.sao-pivot\{[^}]*background:#1c5f8a/s.test(styleCode)
  && !styleCode.includes('background:#0d3a5c'))
check('v54.2 12 根时钟刻度是独立 DOM（不再用 conic-gradient），四个整点带 major',
  !styleCode.includes('repeating-conic-gradient(from -1deg')
  && nodes(withSidebar.layerTree).filter((n) => n.props
    && String(n.props.className || '').split(/\s+/).includes('sao-tick')).length === 12
  && nodes(withSidebar.layerTree).filter((n) => n.props
    && String(n.props.className || '').split(/\s+/).includes('sao-tick')
    && String(n.props.className || '').split(/\s+/).includes('major')).length === 4)
check('v54.2/v54.3 整点刻度加粗加长，亮色用 accent 蓝（不用近黑）',
  /\.sao-ui \.sao-tick\{[^}]*width:1\.4px;height:5px/s.test(styleCode)
  && /\.sao-ui \.sao-tick\.major\{[^}]*width:2\.4px;height:8px/s.test(styleCode)
  && /\.sao-ui\[data-theme="light"\] \.sao-tick\.major\{[^}]*background:#2b7fb8;opacity:\.92/s.test(styleCode))
check('v54.3 补充：亮色 sao 主菜单不再用近黑边框和内圈',
  !styleCode.includes('border-color:rgba(60,70,80,.4')
  && /html\[data-sao-menu="sao"\] body \.sao-ui\[data-theme="light"\] \.sao-main \.sao-skin,[\s\S]*?border-color:rgba\(43,127,184,\.50\);[\s\S]*?inset 0 0 0 3px rgba\(43,127,184,\.15\)/s.test(styleCode)
  && /\.sao-ui\[data-theme="light"\] \.sao-main,\s*\n\s*\.sao-ui\[data-theme="light"\] \.sao-btn\{filter:drop-shadow\(0 5px 12px rgba\(24,62,90,\.20\)\)\}/s.test(styleCode))

/* ---------------------------------------------------------------- *
 * 输出
 * ---------------------------------------------------------------- */
let failed = 0
for (const item of checks) {
  if (!item.ok) failed++
  console.log((item.ok ? 'PASS ' : 'FAIL ') + item.label + (item.detail ? '  (' + item.detail + ')' : ''))
}
console.log('----')
console.log('client.js 行数: ' + readFileSync(clientPath, 'utf8').split('\n').length)
console.log('断言 ' + checks.length + ' 项')
console.log(failed === 0 ? 'ALL_RENDER_CHECKS_PASS' : 'FAILED ' + failed + ' / ' + checks.length)
process.exitCode = failed === 0 ? 0 : 1

/* `--dump-css`：把注入到页面的样式表原样落盘，给 verify-wallpaper-mock.mjs 用。
   （假壳页面里必须是**真样式**，否则截图看不出视频壁纸卡片网格到底对不对）。*/
if (process.argv.includes('--dump-css')) {
  const { writeFileSync, mkdirSync } = await import('node:fs')
  const dir = new URL('../.work/', import.meta.url)
  mkdirSync(dir, { recursive: true })
  writeFileSync(new URL('sao-ui.css', dir), styleText, 'utf8')
  console.log('wrote .work/sao-ui.css (' + styleText.length + ' chars)')
}
