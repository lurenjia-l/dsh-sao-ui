/**
 * dsh-sao-ui — Client 半（v2：整体 UI）
 *
 * 视觉源：prototype/index.html（菜单形态 / 图标表 / 四方案 / 纯 CSS 降级形态）
 *          + Compare SAO Utils 的图标透明度与发光手感
 * 素材：血的贴图与时钟底板经 Host 的 /sao-ui-assets 路由读取；取不到就切纯 CSS 形态。
 *
 * 不变量：不替换 sidebar slot，只做视觉隐藏；菜单条目读原生边栏、点击驱动原生按钮。
 */
window.__ModuleLoader__.load({
  id: '@local/dsh-sao-ui',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    /* ================================================================ *
     * 常量
     * ================================================================ */
    const ROUTE = '/sao-ui-assets'
    /** 客户端版本标记：右上角标题条与诊断里都会带上，用来确认页面跑的是哪一版。 */
    const CLIENT_VERSION = 'v39'
    const STYLE_ID = 'dsh-sao-ui-style'
    const HIDE_ATTR = 'data-sao-hide'
    const PREF_KEY = 'dsh-sao-ui.prefs.v2'

    /**
     * 音效文件表：key → 素材白名单里的相对路径。
     *
     * 下面三张表（SOUND_FILES / SOUND_TRIM / UI_SOUND）会被 test/ui-sounds.test.mjs
     * 静态解析，所以**保持一行一条、值用单引号**，别改成模板串或计算表达式。
     * 素材仍然全部来自本机 SAO Utils 主题包，插件包里没有任何音频文件。
     */
    const SOUND_FILES = {
      clickSao: 'Sounds/Feedback.SAO.Click.wav',
      clickAlo: 'Sounds/Feedback.ALO.Click.wav',
      popupMenu: 'Sounds/Popup.SAO.Menu.wav',
      popupPanel: 'Sounds/Popup.SAO.Panel.wav',
      popupLauncher: 'Sounds/Popup.SAO.Launcher.wav',
      popupMessage: 'Sounds/Popup.SAO.Message.wav',
      popupLauncherAlo: 'Sounds/Popup.ALO.Launcher.wav',
      dismissMessage: 'Sounds/Dismiss.SAO.Message.wav',
      dismissLauncher: 'Sounds/Dismiss.SAO.Launcher.wav',
      dismissMessageAlo: 'Sounds/Dismiss.ALO.Message.wav',
      dismissLauncherAlo: 'Sounds/Dismiss.ALO.Launcher.wav',
      notifySystem: 'Sounds/Notify.SAO.System.wav',
      notifyMessage: 'Sounds/Notify.SAO.Message.wav',
      notifyWarning: 'Sounds/Notify.SAO.Warning.wav',
      notifyPresent: 'Sounds/Notify.SAO.Present.wav',
      notifyAlert: 'Sounds/Notify.SAO.Alert.wav',
      notifyAloMessage: 'Sounds/Notify.ALO.Message.wav',
      popupAloMessage: 'Sounds/Popup.ALO.Message.wav',
      readyAloWelcome: 'Sounds/Ready.ALO.Welcome.wav',
    }

    /**
     * 第二个素材根的音频（v36）：SAO Utils 2 程序自带的 `Sounds/`。
     * 值写成 `[src, 相对路径]`，URL 由 Host 的 `/asset?src=app&p=…` 现拼。
     * 这些文件不在主题包里（例如 0.93s 的 `PopupPanel.wav`，主题包对应的是 0.35s 的另一段）。
     */
    const EXTERNAL_SOUNDS = {
      appPopupPanel: ['app', 'Sounds/PopupPanel.wav'],
      appProgramStart: ['app', 'Sounds/ProgramStart.wav'],
    }

    /** 各文件的音量修正：Launcher / Notify 本来比 Click 响得多，按 key 压一下。 */
    const SOUND_TRIM = {
      clickSao: 0.34,
      clickAlo: 0.30,
      popupMenu: 0.26,
      popupPanel: 0.24,
      popupLauncher: 0.22,
      popupMessage: 0.26,
      popupLauncherAlo: 0.22,
      dismissMessage: 0.26,
      dismissLauncher: 0.24,
      dismissMessageAlo: 0.24,
      dismissLauncherAlo: 0.22,
      notifySystem: 0.20,
      notifyMessage: 0.22,
      notifyWarning: 0.24,
      notifyPresent: 0.20,
      notifyAlert: 0.20,
      notifyAloMessage: 0.22,
      popupAloMessage: 0.26,
      readyAloWelcome: 0.16,
      appPopupPanel: 0.26,
      /* ProgramStart 是 4.1s 的"下潜"音，本来就比 UI 音效响，压得更狠一点 */
      appProgramStart: 0.14,
    }

    /**
     * 动作 → 音效 key。界面里每一处点击都走 playUiSound('<动作>')，
     * 不再各处自己挑文件 —— 想调某个操作的音色只改这张表。
     */
    const UI_SOUND = {
      tap: 'clickSao',
      tapSoft: 'clickAlo',
      menuOpen: 'dismissLauncher',
      menuClose: 'popupAloMessage',
      panelOpen: 'dismissLauncherAlo',
      panelClose: 'dismissLauncher',
      windowMin: 'popupMessage',
      windowMax: 'popupLauncher',
      windowRestore: 'popupLauncherAlo',
      windowClose: 'notifySystem',
      floatOff: 'dismissLauncher',
      newSession: 'readyAloWelcome',
      archive: 'notifyMessage',
      unarchive: 'notifyAloMessage',
      apply: 'notifyAlert',
      /* 事件音（v36）：对话跑完 → ProgramStart（4.1s 下潜音）；
         需要用户做选择 → PopupPanel（0.93s）。两个都在程序自带 Sounds 里。 */
      turnDone: 'appProgramStart',
      needsChoice: 'appPopupPanel',
    }

    /** 素材键 → 白名单相对路径（必须与 lib/whitelist.js 的 NEEDED_ASSETS 一致）。 */
    const ASSET_MAP = {
      hpMain: 'Images/etc/hp-main.png',
      hpMask: 'Images/etc/hp-bar-mask.png',
      hpGreen: 'Images/etc/hp-bar-green.png',
      hpYellow: 'Images/etc/hp-bar-yellow.png',
      hpRed: 'Images/etc/hp-bar-red.png',
      mpMain: 'Images/etc/hp-extra.png',
      mpGreen: 'Images/etc/hp-extra-bar-green.png',
      mpYellow: 'Images/etc/hp-extra-bar-yellow.png',
      mpRed: 'Images/etc/hp-extra-bar-red.png',
      clock: 'Images/etc/clock-bg.png',
      info: 'Images/etc/info.png',
      /* v35 修 bug：这个键原来叫 panel，被下面同名的音效键覆盖掉了（图片永远取不到） */
      panelImg: 'Images/etc/panel.png',
      ...SOUND_FILES,
    }

    /** 宿主 DOM 选择器集中区 —— DSH 升级只需改这里。见 docs/DOM-NOTES.md */
    const SEL = {
      sidebarSlot: '[data-slot="sidebar"]',
      nav: 'nav',
      toggle: '[data-sidebar-toggle]',
      panelButton: 'button[aria-label]',
      moreButton: 'button[aria-haspopup="menu"]',
      glyph: 'span[aria-hidden="true"]',

      /* ---- 对话区（见 docs/DOM-NOTES.md「对话区」，全是 data-* 属性） ---- */
      chatFlow: '[data-chat-flow]',
      chatSeat: '[data-chat-flow-kind]',
      chatSlotFlow: '[data-slot="conversation.chat.flow"]',
      chatSlotNode: '[data-slot="conversation.chat.node"]',
      chatResponse: '[data-chat-group-part="response"]',
    }

    /** 对话外观开关：属性存在即套用对应方案，移除即完全复原。 */
    const SCHEME_ATTR = 'data-sao-cv'

    /* ================================================================ *
     * 图标：搬自 prototype/index.html 的 ICONS 表（18 条，原创 SVG 线稿）
     * ================================================================ */
    const ICONS = {
      'item/equipment.png': 'M8 8h8v8H8z M12 4.5v3.5 M12 16v3.5 M4.5 12H8 M16 12h3.5 M6.8 6.8L9 9 M15 15l2.2 2.2 M17.2 6.8L15 9 M9 15l-2.2 2.2',
      'item/skills.png': 'M12 9.8a2.2 2.2 0 100 4.4 2.2 2.2 0 000-4.4z M12 3.5v2.2 M12 18.3v2.2 M3.5 12h2.2 M18.3 12h2.2 M6 6l1.6 1.6 M16.4 16.4L18 18 M6 18l1.6-1.6 M16.4 7.6L18 6',
      'symbol/msg.png': 'M12 3.5l8 4.3-8 4.3-8-4.3 8-4.3z M4 12.2l8 4.3 8-4.3 M4 16.4l8 4.3 8-4.3',
      'item/items.png': 'M7 3.5h6.5L18 8v12.5H7z M13.5 3.5V8H18',
      'item/file.png': 'M7 3.5h6.5L18 8v12.5H7z M13.5 3.5V8H18',
      'item/folder.png': 'M3.5 6.5h5.5l2 2.5h9.5v10.5h-17z',
      'symbol/setting.png': 'M12 9.6a2.4 2.4 0 100 4.8 2.4 2.4 0 000-4.8z M12 3.2v2 M12 18.8v2 M3.2 12h2 M18.8 12h2 M5.8 5.8l1.4 1.4 M16.8 16.8l1.4 1.4 M5.8 18.2l1.4-1.4 M16.8 7.2l1.4-1.4',
      'symbol/info.png': 'M20 12a8 8 0 10-8 8 M12 12l5.6-5.6 M13.6 12a1.6 1.6 0 11-3.2 0 1.6 1.6 0 013.2 0z',
      'item/theme.png': 'M12 3.5c3.2 4 5.5 6.4 5.5 9.2a5.5 5.5 0 11-11 0c0-2.8 2.3-5.2 5.5-9.2z',
      'item/appearance.png': 'M2.8 12S6.3 6.2 12 6.2 21.2 12 21.2 12S17.7 17.8 12 17.8 2.8 12 2.8 12z M12 9.4a2.6 2.6 0 100 5.2 2.6 2.6 0 000-5.2z',
      'item/guide.png': 'M12 3.5a8.5 8.5 0 100 17 8.5 8.5 0 000-17z M15.6 8.4l-2.1 5.1-5.1 2.1 2.1-5.1 5.1-2.1z',
      'item/run.png': 'M8 4.8l11 7.2-11 7.2V4.8z',
      'item/add.png': 'M12 5.5v13 M5.5 12h13',
      'item/help.png': 'M12 3.5a8.5 8.5 0 100 17 8.5 8.5 0 000-17z M9.6 9.4a2.5 2.5 0 114.9 1.5c-.6.9-2.4 1.3-2.4 3.1 M12 17.2v.1',
      'item/option.png': 'M14.6 4.6a4 4 0 105.2 5.2l-1.6-1.6-3.6-3.6z M12.6 8.6L4 17.2l3.2 3.2 8.6-8.6',
      'item/logout.png': 'M14.5 4h-9v16h9 M11 12h10 M17.5 8.5L21 12l-3.5 3.5',
      'item/graphics.png': 'M4 20V9 M9.3 20V4 M14.7 20v-7 M20 20V7',
      'symbol/party.png': 'M9.2 11.2a3.1 3.1 0 100-6.2 3.1 3.1 0 000 6.2z M3 20c0-3.2 2.8-5.4 6.2-5.4S15.4 16.8 15.4 20 M16.6 6.6a2.6 2.6 0 100-5.2 M21 19.6c0-2.6-1.7-4.4-4.2-4.9',
      'icon/next.png': 'M9 5l7 7-7 7',
      'item/search.png': 'M10.5 4a6.5 6.5 0 100 13 6.5 6.5 0 000-13z M15.6 15.6L21 21',
      /* 顶部原生「应用 / 编辑」菜单，搬进左侧主菜单后的图标 */
      'app/application.png': 'M4 5h16v14H4z M4 9h16 M8 5v4',
      'app/edit.png': 'M4 20h4l11-11-4-4L4 16z M13.5 6.5l4 4',
    }
    /** 找不到 key 时回退到 page 图标（与原型一致）。 */
    const ICON_FALLBACK = 'item/file.png'

    function iconMarkup(key) {
      const d = ICONS[key] || ICONS[ICON_FALLBACK]
      return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"'
        + ' stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + d + '"/></svg>'
    }


    /** 「还原窗口尺寸与位置」图标（四角向内收）。 */
    const RESTORE_GLYPH = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4"'
      + ' stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
      + '<path d="M2.6 9.2V12a1.4 1.4 0 0 0 1.4 1.4h2.8"/>'
      + '<path d="M13.4 6.8V4A1.4 1.4 0 0 0 12 2.6H9.2"/>'
      + '<path d="M2.9 13.1 6.6 9.4"/><path d="M13.1 2.9 9.4 6.6"/></svg>'

    function restoreIcon() {
      return h('span', { className: 'sao-hbtn-ico', dangerouslySetInnerHTML: { __html: RESTORE_GLYPH } })
    }

    /** 「全屏 / 还原」图标（四角向外，v31 —— 不用 ⛶：系统字体里经常缺这个字形）。 */
    const FULLSCREEN_GLYPH = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3"'
      + ' stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
      + '<path d="M6 2H2v4"/><path d="M10 2h4v4"/>'
      + '<path d="M6 14H2v-4"/><path d="M10 14h4v-4"/></svg>'

    function fullscreenIcon() {
      return h('span', { className: 'sao-hbtn-ico', dangerouslySetInnerHTML: { __html: FULLSCREEN_GLYPH } })
    }

    /** 主钮图形：沿用原型 index.html 定稿的四格圆角方块（不是六边形）。 */
    const MAIN_GLYPH = '<svg viewBox="0 0 100 100" fill="currentColor" aria-hidden="true">'
      + '<rect x="17" y="17" width="27" height="27" rx="3"/>'
      + '<rect x="56" y="17" width="27" height="27" rx="3"/>'
      + '<rect x="17" y="56" width="27" height="27" rx="3"/>'
      + '<rect x="56" y="56" width="27" height="27" rx="3"/></svg>'

    /* ================================================================ *
     * 原生面板标签 → 图标 key / 游戏化名
     * ================================================================ */
    function iconKeyFor(label) {
      const s = String(label || '')
      if (/对话|聊天|会话|chat/i.test(s) && !/工作区/.test(s)) return 'symbol/msg.png'
      if (/插件|plugin/i.test(s)) return 'item/equipment.png'
      if (/自动化|定时|任务|automation|schedule/i.test(s)) return 'item/skills.png'
      if (/工作区|项目|workspace/i.test(s)) return 'item/folder.png'
      if (/文件|交付|files?/i.test(s)) return 'item/items.png'
      if (/洞察|context/i.test(s)) return 'item/graphics.png'
      if (/设置|账号|偏好|settings?|account/i.test(s)) return 'symbol/setting.png'
      if (/更多|more/i.test(s)) return 'item/add.png'
      return ICON_FALLBACK
    }

    function gameNameOf(label) {
      const s = String(label || '')
      if (/插件/.test(s)) return '装备'
      if (/自动化|定时|任务/.test(s)) return '技能'
      if (/工作区|项目/.test(s)) return '通讯'
      if (/文件|交付/.test(s)) return '道具'
      if (/设置|账号/.test(s)) return '系统'
      return s
    }


    /* ================================================================ *
     * 诊断：把「右栏能不能拖 / 页签能不能弹出」需要的事实一次抓齐
     *
     * 起因：右栏拖不动、浮动页签出不了面板。原因只可能是 CSS 层面
     * （position:fixed 被某个祖先变成了包含块，或被 overflow 裁住），
     * 但看不到用户的 DOM 就只能猜 —— 这里把祖先链上的可疑属性全量记下来，
     * 同时 POST 给 Host 落盘（<工作区>/.debug/client-dump.json）。
     * ================================================================ */
    const CB_PROPS = ['transform', 'translate', 'rotate', 'scale', 'filter',
      'backdrop-filter', 'perspective', 'contain', 'container-type',
      'content-visibility', 'clip-path', 'mask', 'mask-image',
      'will-change', '-webkit-mask', '-webkit-mask-image']

    /** 这个属性值会不会创建「fixed 的包含块」。 */
    function createsContainingBlock(prop, value) {
      if (!value || value === 'none' || value === 'auto' || value === 'normal') return false
      if (prop === 'will-change') return /transform|translate|rotate|scale|filter|perspective/.test(value)
      if (prop === 'contain') return /paint|strict|content|layout|size/.test(value)
      if (prop === 'container-type') return true
      if (prop === 'content-visibility') return value === 'auto' || value === 'hidden'
      return true
    }

    /** 各属性的「不创建包含块」复位值（不能一律写 none，有的属性不认）。 */
    const CB_RESET = {
      'will-change': 'auto',
      'contain': 'none',
      'container-type': 'normal',
      'content-visibility': 'visible',
      'clip-path': 'none',
      'mask': 'none',
      'mask-image': 'none',
      '-webkit-mask': 'none',
      '-webkit-mask-image': 'none',
    }
    const CB_RESET_DEFAULT = 'none'

    function describeNode(node) {
      if (!node || !node.tagName) return '?'
      const slot = node.getAttribute && node.getAttribute('data-slot')
      const cls = typeof node.className === 'string' ? node.className.split(/\s+/).slice(0, 2).join('.') : ''
      return node.tagName.toLowerCase() + (slot ? '[' + slot + ']' : '') + (cls ? '.' + cls : '')
    }

    let lastClearedBlocks = []

    /**
     * 清道夫：从浮动页签往上爬，把会创建包含块的属性就地清零。
     * 不清的话 position:fixed 的页签会被困在右栏面板坐标系里、还会被 overflow:clip 裁掉。
     * @returns {string[]} 清掉了哪些（诊断用）
     */
    function clearFloatContainingBlocks(floatEl) {
      const cleared = []
      let node = floatEl && floatEl.parentElement
      let depth = 0
      while (node && node !== document.documentElement && node.nodeType === 1 && depth < 40) {
        let cs = null
        try { cs = window.getComputedStyle(node) } catch { cs = null }
        if (cs) {
          for (const prop of CB_PROPS) {
            let value = ''
            try { value = cs.getPropertyValue(prop) } catch { value = '' }
            if (!createsContainingBlock(prop, value)) continue
            try {
              node.style.setProperty(prop, CB_RESET[prop] || CB_RESET_DEFAULT, 'important')
              cleared.push(prop + '=' + value + ' @ ' + describeNode(node))
            } catch { /* 元素被卸掉了 */ }
          }
          // overflow:clip / hidden 也会裁剪浮动页签 —— 只对右栏这条链放开
          const overflow = (cs.getPropertyValue('overflow') || '').trim()
          if (overflow && !/visible/.test(overflow)
            && node.matches && node.matches('[data-sidebar-right-panel],[data-rightbar-col],[data-dockkit-host],[data-dockkit-content],[data-dockkit-pane]')) {
            try {
              node.style.setProperty('overflow', 'visible', 'important')
              cleared.push('overflow=' + overflow + ' @ ' + describeNode(node))
            } catch { /* 元素被卸掉了 */ }
          }
        }
        node = node.parentElement
        depth += 1
      }
      if (cleared.length > 0) lastClearedBlocks = cleared.slice(0, 16)
      return cleared
    }

    /** 诊断快照：纯 JSON，可直接贴给作者。 */
    function diagnosticsSnapshot() {
      const panel = findRightPanel()
      const chain = []
      let node = panel
      let depth = 0
      while (node && node !== document.body && node.nodeType === 1 && depth < 30) {
        const rows = []
        let cs = null
        try { cs = window.getComputedStyle(node) } catch { cs = null }
        if (cs) {
          for (const prop of CB_PROPS) {
            let value = ''
            try { value = cs.getPropertyValue(prop) } catch { value = '' }
            if (createsContainingBlock(prop, value)) rows.push(prop + '=' + value)
          }
        }
        chain.push({
          node: describeNode(node),
          cb: rows,
          overflow: cs ? cs.overflow : '',
          position: cs ? cs.position : '',
        })
        node = node.parentElement
        depth += 1
      }
      const floats = Array.from(document.querySelectorAll('[data-dockkit-float]')).map((el) => {
        const rect = el.getBoundingClientRect()
        const cs = window.getComputedStyle(el)
        const modelX = parseFloat(el.style.getPropertyValue('--dsh-dockkit-float-x'))
        const modelY = parseFloat(el.style.getPropertyValue('--dsh-dockkit-float-y'))
        const inner = []
        let node = el.parentElement
        let depth = 0
        while (node && node !== document.body && node.nodeType === 1 && depth < 8) {
          let ncs = null
          try { ncs = window.getComputedStyle(node) } catch { ncs = null }
          inner.push({
            node: describeNode(node),
            overflow: ncs ? ncs.overflow : '',
            transform: ncs ? ncs.transform : '',
            filter: ncs ? ncs.filter : '',
            contain: ncs ? ncs.contain : '',
            willChange: ncs ? ncs.willChange : '',
          })
          node = node.parentElement
          depth += 1
        }
        return {
          rect: {
            left: Math.round(rect.left), top: Math.round(rect.top),
            width: Math.round(rect.width), height: Math.round(rect.height),
          },
          computed: { position: cs.position, left: cs.left, top: cs.top },
          model: { x: Number.isFinite(modelX) ? modelX : null, y: Number.isFinite(modelY) ? modelY : null },
          viewportRelative: Number.isFinite(modelX) ? Math.abs(rect.left - modelX) < 3 : null,
          anchored: el.hasAttribute(FLOAT_ANCHOR_ATTR),
          inner,
        }
      })
      const style = document.documentElement.style
      let nativeSetComp = { found: false }
      const nativeSet = findNativeSettingsDialog()
      if (nativeSet) {
        const rect = nativeSet.getBoundingClientRect()
        const cs = window.getComputedStyle(nativeSet)
        nativeSetComp = {
          found: true,
          rect: {
            left: Math.round(rect.left), top: Math.round(rect.top),
            width: Math.round(rect.width), height: Math.round(rect.height),
          },
          position: cs.position, left: cs.left, top: cs.top,
          width: cs.width, height: cs.height,
          margin: cs.margin, transform: cs.transform,
          parent: describeNode(nativeSet.parentElement),
          inlineStyle: nativeSet.getAttribute('style') || '',
        }
      }
      let panelComp = null
      if (panel) {
        const cs = window.getComputedStyle(panel)
        const rect = panel.getBoundingClientRect()
        panelComp = {
          found: true,
          rect: {
            left: Math.round(rect.left), top: Math.round(rect.top),
            width: Math.round(rect.width), height: Math.round(rect.height),
          },
          position: cs.position, left: cs.left, top: cs.top,
          width: cs.width, height: cs.height,
          transform: cs.transform, translate: cs.translate,
          willChange: cs.willChange, backdropFilter: cs.backdropFilter,
          overflow: cs.overflow, overflowClip: cs.overflowClipMargin,
          zIndex: cs.zIndex, pointerEvents: cs.pointerEvents,
          animation: cs.animationName + ' ' + cs.animationFillMode,
          animations: typeof panel.getAnimations === 'function'
            ? panel.getAnimations().map((a) => {
              let fill = ''
              try { fill = a.effect && a.effect.getTiming ? a.effect.getTiming().fill : '' } catch { fill = '' }
              return { name: a.animationName, state: a.playState, fill }
            })
            : [],
          offsetParent: describeNode(panel.offsetParent),
          inlineStyle: panel.getAttribute('style') || '',
          hasOpenAttr: panel.hasAttribute('data-sidebar-right-open'),
        }
      } else {
        panelComp = { found: false }
      }

      /* 指针命中测试：光标位置到底落在谁身上 —— 一眼能看出是不是我们的覆盖层抢了事件 */
      const hitAt = (label, rect) => {
        if (!rect || !(rect.width > 2) || !(rect.height > 2)) return null
        const x = Math.round(rect.left + rect.width / 2)
        const y = Math.round(rect.top + Math.min(14, rect.height / 2))
        try {
          const hit = document.elementFromPoint(x, y)
          return {
            label, x, y,
            hit: describeNode(hit),
            hitSlot: hit && hit.getAttribute ? hit.getAttribute('data-slot') : null,
            inOurUi: Boolean(hit && hit.closest && hit.closest('.sao-ui')),
          }
        } catch { return null }
      }
      const hits = []
      for (const el of document.querySelectorAll('[data-dockkit-float-grip]')) {
        hits.push(hitAt('float-grip', el.getBoundingClientRect()))
      }
      for (const el of Array.from(document.querySelectorAll('[data-dockkit-tab]')).slice(0, 3)) {
        hits.push(hitAt('tab', el.getBoundingClientRect()))
      }
      if (panel) hits.push(hitAt('panel-top', panel.getBoundingClientRect()))
      const ourChrome = []
      for (const sel of ['.sao-win-right', '.sao-win-rbar', '.sao-win-chat']) {
        const el = document.querySelector(sel)
        if (!el) { ourChrome.push({ sel, missing: true }); continue }
        const r = el.getBoundingClientRect()
        const cs = window.getComputedStyle(el)
        ourChrome.push({
          sel,
          rect: { left: Math.round(r.left), top: Math.round(r.top), width: Math.round(r.width), height: Math.round(r.height) },
          zIndex: cs.zIndex, pointerEvents: cs.pointerEvents,
        })
      }
      return {
        version: CLIENT_VERSION,
        at: new Date().toISOString(),
        viewport: viewportSize(),
        attrs: {
          saoFloat: document.documentElement.hasAttribute('data-sao-float'),
          saoUi: document.documentElement.getAttribute('data-sao-ui'),
          windowsTitlebar: document.documentElement.hasAttribute('data-windows-titlebar'),
        },
        prefs: { float: store.prefs.float, ui: store.prefs.ui },
        /* v37：壁纸层实况 —— 视频到底在不在、有没有真的解出画面，一眼可查 */
        wallpaper: {
          on: document.documentElement.hasAttribute('data-sao-wall'),
          videoMode: document.documentElement.hasAttribute('data-sao-wall-video'),
          /* v39：网页壁纸（iframe 真渲染）是否挂上 */
          webMode: document.documentElement.hasAttribute('data-sao-wall-web'),
          webFrame: (() => {
            const el = document.getElementById(WALL_WEB_ID)
            if (!el) return null
            return { src: el.getAttribute('src') || '', sandbox: el.getAttribute('sandbox') || '' }
          })(),
          /* v38：适配模式与源头像素（"糊/被裁"先看这两个数） */
          fit: document.documentElement.getAttribute('data-sao-fit'),
          fitPref: store.prefs.wallFit || 'auto',
          source: { width: wallpaper.width, height: wallpaper.height },
          layers: {
            image: Boolean(document.getElementById(WALL_IMAGE_ID)),
            blur: Boolean(document.getElementById(WALL_BLUR_ID)),
          },
          kind: wallpaper.kind,
          weId: wallpaper.weId,
          title: wallpaper.title,
          error: wallpaper.error,
          video: (() => {
            const el = document.getElementById(WALL_VIDEO_ID)
            if (!el) return null
            return {
              readyState: el.readyState,
              paused: el.paused,
              width: el.videoWidth,
              height: el.videoHeight,
              duration: Math.round((Number(el.duration) || 0) * 10) / 10,
              current: Math.round((Number(el.currentTime) || 0) * 10) / 10,
            }
          })(),
          library: {
            found: weCatalog.found,
            count: weCatalog.items.length,
            root: weCatalog.root,
            error: weCatalog.error,
          },
        },
        vars: {
          x: style.getPropertyValue('--sao-rw-x'),
          y: style.getPropertyValue('--sao-rw-y'),
          w: style.getPropertyValue('--sao-rw-w'),
          h: style.getPropertyValue('--sao-rw-h'),
          win: Math.round(winGeom.right ? winGeom.right.w : -1),
        },
        panel: panelComp,
        nativeSettings: nativeSetComp,
        chain,
        floats,
        hits,
        ourChrome,
        lastClearedBlocks,
      }
    }

    let lastDiagnostics = null

    /** 抓一份诊断并 POST 给 Host 落盘（失败就算了，快照仍留在内存里给设置页看）。 */
    async function reportDiagnostics() {
      const snapshot = diagnosticsSnapshot()
      lastDiagnostics = snapshot
      try {
        await fetch(ROUTE + '/debug', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(snapshot),
        })
      } catch { /* Host 没有这个路由（旧版）或离线 */ }
      return snapshot
    }

    /* ================================================================ *
     * 偏好
     * ================================================================ */
    const DEFAULT_PREFS = {
      scheme: 'native', // native|a|b|c|d
      naming: 'dsh',    // dsh|game
      theme: 'dark',    // dark|light
      bar: 'cont',      // cont|seg
      blur: '8',        // 6|8|12|16（壁纸虚化，毛玻璃强度）
      danger: 'off',    // off|on
      sound: true,
      assetsDir: '',
      wallpaper: '',    // 壁纸文件绝对路径；留空 = Host 自动探测
      weWall: '',       // v37：Wallpaper Engine 壁纸 id（创意工坊目录名）；非空时优先于 wallpaper
      weDir: '',        // v37：WP Engine 库根；留空 = Host 自动探测（含 Steam 库配置）
      wallFit: 'auto',  // v38：壁纸适配 —— auto|cover|contain|blur（auto：方图缩略图走模糊底）
      wallOn: true,     // 壁纸 + UI 透明开关
      float: true,      // 浮窗模式：会话列 / 右栏做成窗口
      ui: 'frost',      // 界面材质：frost=磨砂半透明 / clear=透明
      startup: true,    // v34：启动画面（Link Start）
      startupVoice: 'SAO.Kirito', // 启动语音：取自本机主题包 Sounds/LinkStart.<id>.wav
      startupSfx: 'SAO.NerveGear', // v34.1：下潜／加载音效：Sounds/Startup.<id>.wav
      startupVolume: 0.7,
    }

    function loadPrefs() {
      try {
        const raw = window.localStorage.getItem(PREF_KEY)
        const parsed = raw ? JSON.parse(raw) : null
        return { ...DEFAULT_PREFS, ...(parsed && typeof parsed === 'object' ? parsed : {}) }
      } catch {
        return { ...DEFAULT_PREFS }
      }
    }

    const store = {
      prefs: loadPrefs(),
      listeners: new Set(),
      set(patch) {
        this.prefs = { ...this.prefs, ...patch }
        try {
          window.localStorage.setItem(PREF_KEY, JSON.stringify(this.prefs))
        } catch { /* 仅在本次会话生效 */ }
        for (const fn of [...this.listeners]) fn(this.prefs)
      },
      subscribe(fn) {
        this.listeners.add(fn)
        return () => { this.listeners.delete(fn) }
      },
    }

    function usePrefs() {
      const [, bump] = React.useState(0)
      React.useEffect(() => store.subscribe(() => bump((v) => v + 1)), [])
      return store.prefs
    }

    /* ================================================================ *
     * 启动画面偏好（v34）
     *
     * startup.js 由 Host 注入在 <head> 里，比客户端模块早跑，读不到插件状态，
     * 所以这里把三项设置镜像到同源 localStorage，刷新页面即生效（无需重启 Host）。
     * ================================================================ */
    const STARTUP_KEY = 'dsh-sao-ui.startup.v1'

    function startupSnapshot(prefs) {
      return {
        enabled: prefs.startup !== false,
        voice: typeof prefs.startupVoice === 'string' && prefs.startupVoice !== ''
          ? prefs.startupVoice
          : 'SAO.Kirito',
        sfx: typeof prefs.startupSfx === 'string' && prefs.startupSfx !== ''
          ? prefs.startupSfx
          : 'SAO.NerveGear',
        volume: typeof prefs.startupVolume === 'number' ? prefs.startupVolume : 0.7,
      }
    }

    function syncStartupPrefs(prefs) {
      try {
        window.localStorage.setItem(STARTUP_KEY, JSON.stringify(startupSnapshot(prefs)))
      } catch { /* 隐私模式：下次刷新回落到 Host 配置 */ }
    }

    syncStartupPrefs(store.prefs)
    store.subscribe(syncStartupPrefs)

    /** 加载音效的可读名。 */
    const SFX_LABELS = {
      'SAO.NerveGear': 'NerveGear SAO',
      'ALO.NerveGear': 'NerveGear ALO',
      'ALO.AmuSphere': 'AmuSphere ALO',
      'GGO.AmuSphere': 'AmuSphere GGO',
    }
    const VOICE_LABELS = {
      'SAO.Kirito': '桐人 SAO',
      'SAO.Asuna': '亚丝娜 SAO',
      'ALO.Kirito': '桐人 ALO',
      'ALO.Asuna': '亚丝娜 ALO',
      'ALO.Leafa': '莉法 ALO',
      'GGO.Kirito': '桐人 GGO',
      'GGO.Kirito2': '桐人 GGO II',
      'GGO.Sinon': '诗乃 GGO',
      'GGO.Sinon2': '诗乃 GGO II',
    }

    /* ================================================================ *
     * 素材
     * ================================================================ */
    let assets = { found: false, root: null, urls: {}, available: [], error: null }

    function assetUrl(rel, dir) {
      const q = new URLSearchParams({ p: rel })
      if (dir) q.set('dir', dir)
      return ROUTE + '/asset?' + q.toString()
    }

    async function loadAssets(dirOverride) {
      const need = Object.values(ASSET_MAP).join(',')
      const q = new URLSearchParams({ need })
      if (dirOverride) q.set('dir', dirOverride)
      let state
      try {
        const res = await fetch(ROUTE + '/state?' + q.toString(), { credentials: 'same-origin' })
        state = await res.json()
      } catch (error) {
        assets = { found: false, root: null, urls: {}, available: [], error: String(error) }
        notifyAssets()
        return assets
      }
      if (!state || !state.ok || !state.found) {
        assets = { found: false, root: null, urls: {}, available: [], error: state && state.reason }
        notifyAssets()
        return assets
      }
      const urls = {}
      for (const [key, rel] of Object.entries(ASSET_MAP)) {
        if (state.available.includes(rel)) urls[key] = assetUrl(rel, state.root)
      }
      assets = { found: true, root: state.root, urls, available: state.available, limits: state.limits }
      notifyAssets()
      return assets
    }

    /** 血条/时钟能不能用贴图形态：三档血条贴图 + 底板 + 遮罩都在。 */
    function maskReady() {
      const u = assets.urls
      return Boolean(u.hpMain && u.hpMask && u.hpGreen && u.hpRed && u.mpMain && u.clock)
    }

    /* 素材是模块级可变状态，浮层要能跟着它重渲染（否则换素材目录后形态不会切） */
    const assetListeners = new Set()
    function notifyAssets() {
      for (const fn of [...assetListeners]) fn()
    }
    function useAssets() {
      const [, bump] = React.useState(0)
      React.useEffect(() => {
        const fn = () => bump((v) => v + 1)
        assetListeners.add(fn)
        return () => { assetListeners.delete(fn) }
      }, [])
      return assets
    }

    /**
     * 音效 key → URL。
     * 主题包的走 `/asset`（`/state` 已经确认可用，URL 缓存在 assets.urls）；
     * 程序自带的走 `/asset?src=app`（不在 /state 的清单里，现拼、按 key 缓存）。
     * @param {string} key
     * @returns {string | undefined}
     */
    const externalUrls = new Map()
    function soundUrlOf(key) {
      const ext = EXTERNAL_SOUNDS[key]
      if (!ext) return assets.urls[key]
      if (!externalUrls.has(key)) {
        externalUrls.set(key, ROUTE + '/asset?src=' + encodeURIComponent(ext[0])
          + '&p=' + encodeURIComponent(ext[1]))
      }
      return externalUrls.get(key)
    }

    /**
     * 播一个界面音效。
     *
     * v35 起不再只区分「点击/菜单/面板/关闭」四种：每个动作有各自的文件
     * （见 UI_SOUND），普通点击还会随机换音色 + 抖一点音高，连着点不腻。
     *
     * @param {string} action UI_SOUND 里的动作名
     */
    function playUiSound(action) {
      if (store.prefs.sound === false) return
      let key = UI_SOUND[action]
      if (!key) return
      /* 普通点击：18% 概率换成 ALO 那版音色 */
      if (action === 'tap' && Math.random() < 0.18) key = 'clickAlo'
      const url = soundUrlOf(key)
      if (!url) return
      try {
        const audio = new window.Audio(url)
        const base = typeof SOUND_TRIM[key] === 'number' ? SOUND_TRIM[key] : 0.28
        audio.volume = Math.max(0, Math.min(1, base * (0.94 + Math.random() * 0.12)))
        /* 只有短点击做音高抖动：窗框类音效抖了会显得飘 */
        if (key === 'clickSao' || key === 'clickAlo') {
          audio.playbackRate = 0.96 + Math.random() * 0.1
        }
        const p = audio.play()
        if (p && typeof p.catch === 'function') p.catch(() => {})
      } catch { /* 浏览器策略或解码失败，静默 */ }
    }

    /* ================================================================ *
     * 壁纸 + UI 透明（v37：支持 Wallpaper Engine 壁纸库）
     *
     * 浏览器读不到 file://，所以壁纸一律由 Host 的 /sao-ui-assets 路由提供
     * （用户自己的文件，不打包）。v37 起两种来源共用同一个覆盖层：
     *   - 图片：/wallpaper（单文件）或 /we/media?kind=preview（库里的静帧）
     *   - 动态：/we/media?kind=video（Wallpaper Engine 视频类壁纸的 mp4）
     *     → 一个静音循环的 <video> 垫在 z-index:-1，object-fit:cover
     * 取到后：
     *   - html 铺壁纸（图片走 background，视频走 <video>）
     *   - body 压一层暗色渐变保证可读
     *   - 主题 token（bg-base / layer / overlay / sidebar-fill …）改成半透明
     *   - 主要面板加 backdrop blur（毛玻璃），强度由设置里的「壁纸虚化」控制
     * 关掉开关或找不到壁纸 → 移除属性与 <video>，宿主外观完全复原。
     * ================================================================ */
    const WALL_VIDEO_ID = 'sao-wall-video'
    const WALL_IMAGE_ID = 'sao-wall-image'
    const WALL_BLUR_ID = 'sao-wall-blur'
    const WALL_WEB_ID = 'sao-wall-web'
    const WE_ROUTE = ROUTE + '/we'

    let wallpaper = {
      found: false,
      kind: 'image',   // image | video | web（v39：Web 类壁纸在沙箱 iframe 里真跑）
      path: null,
      url: null,
      poster: null,
      size: 0,
      width: null,     // v38：源头真实像素宽（视频=视频宽，静态=预览图宽）
      height: null,
      weId: null,
      title: '',
      error: null,
    }
    const wallpaperListeners = new Set()

    function notifyWallpaper() {
      for (const fn of [...wallpaperListeners]) fn()
    }

    function useWallpaperState() {
      const [, bump] = React.useState(0)
      React.useEffect(() => {
        const fn = () => bump((v) => v + 1)
        wallpaperListeners.add(fn)
        return () => { wallpaperListeners.delete(fn) }
      }, [])
      return wallpaper
    }

    /* ---------------- Wallpaper Engine 库清单 ---------------- */

    let weCatalog = {
      loaded: false,
      loading: false,
      found: false,
      root: null,
      source: null,
      items: [],
      counts: { total: 0, video: 0, image: 0 },
      error: null,
    }
    const weListeners = new Set()

    function notifyWe() {
      for (const fn of [...weListeners]) fn()
    }

    function useWeCatalog() {
      const [, bump] = React.useState(0)
      React.useEffect(() => {
        const fn = () => bump((v) => v + 1)
        weListeners.add(fn)
        return () => { weListeners.delete(fn) }
      }, [])
      return weCatalog
    }

    /** 问 Host 要壁纸库清单。`dir` 为空 = 让 Host 自动探测；force 才真的重扫。 */
    async function loadWeLibrary(dir, force) {
      if (weCatalog.loading) return weCatalog
      if (weCatalog.loaded && !force && (weCatalog.dir || '') === (dir || '')) return weCatalog
      weCatalog = { ...weCatalog, loading: true, dir: dir || '' }
      notifyWe()
      let data = null
      let failed = false
      try {
        const q = new URLSearchParams()
        if (dir) q.set('dir', dir)
        if (force) q.set('fresh', '1')
        const res = await fetch(WE_ROUTE + '?' + q.toString(), { credentials: 'same-origin' })
        data = await res.json()
      } catch {
        failed = true
      }
      const okData = !failed && data && data.ok ? data : null
      const items = okData && Array.isArray(okData.items) ? okData.items : []
      weCatalog = {
        loaded: true,
        loading: false,
        found: Boolean(okData && okData.found),
        root: okData ? okData.root || null : null,
        source: okData ? okData.source || null : null,
        items,
        counts: okData && okData.counts
          ? okData.counts
          : { total: items.length, video: items.filter((i) => i.kind === 'video').length, image: 0 },
        dir: dir || '',
        error: failed ? 'fetch' : null,
      }
      notifyWe()
      return weCatalog
    }

    /** 把库里的一项变成当前壁纸（视频类走 <video>，其余用 preview 静帧）。 */
    async function loadWeWallpaper(item) {
      if (!item || !item.id) {
        wallpaper = { found: false, kind: 'image', path: null, url: null, poster: null, size: 0, weId: null, title: '', error: 'missing' }
        notifyWallpaper()
        return wallpaper
      }
      const video = item.kind === 'video' && item.hasVideo !== false
      /* v39：Web 类壁纸是 HTML/JS，Host 会单独起一个跨源回环服务，能真跑 */
      const web = typeof item.webUrl === 'string' && item.webUrl !== ''
      const url = web ? item.webUrl : (video ? item.videoUrl : item.previewUrl)
      wallpaper = {
        found: Boolean(url),
        kind: web ? 'web' : (video ? 'video' : 'image'),
        path: video ? item.videoPath || null : item.previewPath || null,
        url: url || null,
        poster: item.previewUrl || null,
        size: Number(item.size) || 0,
        width: video ? Number(item.videoWidth) || null : Number(item.previewWidth) || null,
        height: video ? Number(item.videoHeight) || null : Number(item.previewHeight) || null,
        weId: String(item.id),
        title: item.title || String(item.id),
        error: url ? null : 'no-media',
      }
      notifyWallpaper()
      return wallpaper
    }

    /** 问 Host 要壁纸元信息（path 为空 = 让 Host 自动探测）。 */
    async function loadWallpaper(path) {
      let meta = null
      try {
        const q = new URLSearchParams({ meta: '1' })
        if (path) q.set('path', path)
        const res = await fetch(ROUTE + '/wallpaper?' + q.toString(), { credentials: 'same-origin' })
        meta = await res.json()
      } catch { meta = null }
      wallpaper = meta && meta.ok && meta.found
        ? {
          found: true, kind: 'image', path: meta.path, url: meta.url, poster: null,
          size: meta.size, width: meta.width || null, height: meta.height || null,
          weId: null, title: '', error: null,
        }
        : {
          found: false, kind: 'image', path: null, url: null, poster: null, size: 0,
          width: null, height: null, weId: null, title: '', error: null,
        }
      notifyWallpaper()
      return wallpaper
    }

    /* ---------------- 视频背景层 ---------------- */

    /** 挂/更新底层 <video>。同一个 URL 重复调用只补一次 play()，不重建元素。 */
    function mountWallVideo(url, poster) {
      let el = document.getElementById(WALL_VIDEO_ID)
      if (!el) {
        el = document.createElement('video')
        el.id = WALL_VIDEO_ID
        el.muted = true
        el.defaultMuted = true
        el.loop = true
        el.autoplay = true
        el.playsInline = true
        el.setAttribute('muted', '')
        el.setAttribute('playsinline', '')
        el.setAttribute('aria-hidden', 'true')
        el.setAttribute('disablepictureinpicture', '')
        el.preload = 'auto'
        el.addEventListener('error', () => {
          wallpaper = { ...wallpaper, error: 'video-error' }
          notifyWallpaper()
        })
        document.body.appendChild(el)
      }
      if (poster && el.getAttribute('poster') !== poster) el.setAttribute('poster', poster)
      if (el.getAttribute('data-src') !== url) {
        el.setAttribute('data-src', url)
        el.src = url
      }
      try {
        const p = el.play()
        if (p && typeof p.catch === 'function') p.catch(() => { /* 自动播放被策略拦截：留着静帧 */ })
      } catch { /* 元素已脱离文档或浏览器不支持 */ }
      return el
    }

    function removeWallVideo() {
      const el = document.getElementById(WALL_VIDEO_ID)
      if (!el) return
      try {
        el.pause()
        el.removeAttribute('src')
        el.load()
      } catch { /* 已经销毁 */ }
      el.remove()
    }

    /* ---------------- 摆放方式（v38） --------------------------------
     * 为什么要有这个：创意工坊的 preview 是**正方形缩略图**（150² ~ 1200²），
     * 视频却是 1080p~4K。同一套 `cover` 用在方图上就是"放大 1.4~17 倍 + 横切掉 44%"，
     * 观感上就是"又糊又被裁"。所以：
     *   cover   铺满裁切（视频默认，宽图也合适）
     *   contain 完整放进屏（留黑边，不加模糊）
     *   blur    完整放进屏 + 同一张图放大模糊当底（方图默认，不裁也不空）
     *   auto    视频 → cover；方图（比例 0.84~1.19）→ blur；其余 → cover
     * ---------------------------------------------------------------- */
    function effectiveFit() {
      const pref = store.prefs.wallFit || 'auto'
      if (pref !== 'auto') return pref
      if (wallpaper.kind === 'video') return 'cover'
      const w = Number(wallpaper.width)
      const h = Number(wallpaper.height)
      if (Number.isFinite(w) && Number.isFinite(h) && w >= 16 && h >= 16) {
        const ratio = w / h
        if (ratio > 0.84 && ratio < 1.19) return 'blur'
      }
      return 'cover'
    }

    /** 铺一层 fixed 背景（同一 id 复用元素，只换图）。 */
    function mountWallLayer(id, url) {
      let el = document.getElementById(id)
      if (!el) {
        el = document.createElement('div')
        el.id = id
        el.setAttribute('aria-hidden', 'true')
        document.body.appendChild(el)
      }
      el.style.backgroundImage = 'url("' + url + '")'
      return el
    }

    function removeWallLayer(id) {
      const el = document.getElementById(id)
      if (el) el.remove()
    }

    /* ---------------- 网页壁纸层（v39） ----------------
     * WE 的 Web 类型本来就是 HTML/JS，能在 iframe 里原样跑。
     * 沙箱：allow-scripts + allow-same-origin（跨源 iframe 因此有自己的 origin，
     * 但**碰不到父页面**）；不给 allow-top-navigation / allow-popups。
     * 背景层不吃鼠标（pointer-events:none），否则会把 DSH 的点击吞掉。
     * ---------------------------------------------------------------- */
    function mountWallWeb(url) {
      let el = document.getElementById(WALL_WEB_ID)
      if (!el) {
        el = document.createElement('iframe')
        el.id = WALL_WEB_ID
        el.setAttribute('aria-hidden', 'true')
        el.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-pointer-lock')
        el.setAttribute('allow', 'autoplay')
        el.setAttribute('referrerpolicy', 'no-referrer')
        el.setAttribute('scrolling', 'no')
        el.setAttribute('tabindex', '-1')
        document.body.appendChild(el)
      }
      if (el.getAttribute('src') !== url) el.setAttribute('src', url)
      return el
    }

    function removeWallWeb() {
      const el = document.getElementById(WALL_WEB_ID)
      if (el) el.remove()
    }

    /** 让 Wallpaper Engine 本体真渲染这张（scene/application 类唯一可行的路）。 */
    async function playInWallpaperEngine(id) {
      if (!id) return { ok: false, reason: 'no-selection' }
      try {
        const res = await fetch(WE_ROUTE + '/play?id=' + encodeURIComponent(id), {
          credentials: 'same-origin',
        })
        return await res.json()
      } catch (error) {
        return { ok: false, reason: 'fetch-failed', message: String(error && error.message) }
      }
    }

    function applyWallpaper() {
      const root = document.documentElement
      const prefs = store.prefs
      const on = prefs.wallOn !== false && wallpaper.found && wallpaper.url
      if (!on) { clearWallpaper(); return }
      const blur = Number(prefs.blur)
      root.style.setProperty('--sao-wall-blur', (Number.isFinite(blur) && blur > 0 ? blur : 12) + 'px')

      /* 网页壁纸：整屏 iframe，不走 fit 逻辑 */
      if (wallpaper.kind === 'web') {
        root.setAttribute('data-sao-wall', '')
        root.setAttribute('data-sao-wall-web', '')
        root.removeAttribute('data-sao-wall-video')
        root.removeAttribute('data-sao-fit')
        root.style.removeProperty('--sao-wallpaper')
        removeWallVideo()
        removeWallLayer(WALL_IMAGE_ID)
        removeWallLayer(WALL_BLUR_ID)
        mountWallWeb(wallpaper.url)
        return
      }
      root.removeAttribute('data-sao-wall-web')
      removeWallWeb()

      const fit = effectiveFit()
      root.setAttribute('data-sao-wall', '')
      root.setAttribute('data-sao-fit', fit)

      /* 先清上一轮的层，再按当前 fit 重新摆（切壁纸/切模式都不会留残影） */
      removeWallLayer(WALL_IMAGE_ID)
      removeWallLayer(WALL_BLUR_ID)

      const isVideo = wallpaper.kind === 'video'
      if (isVideo) {
        /* 视频自己铺满整屏，html 上不再挂 background-image */
        root.style.removeProperty('--sao-wallpaper')
        root.setAttribute('data-sao-wall-video', '')
        mountWallVideo(wallpaper.url, wallpaper.poster)
      } else {
        removeWallVideo()
        root.removeAttribute('data-sao-wall-video')
        if (fit === 'cover') {
          root.style.setProperty('--sao-wallpaper', 'url("' + wallpaper.url + '")')
        } else {
          /* contain / blur：走独立层，html 底色只留 #05090f */
          root.style.removeProperty('--sao-wallpaper')
          mountWallLayer(WALL_IMAGE_ID, wallpaper.url)
        }
      }

      /* 模糊底：视频拿它的 preview 当底（不额外解码第二个视频），图片拿原图 */
      if (fit === 'blur') {
        const backdrop = isVideo ? wallpaper.poster : wallpaper.url
        if (backdrop) mountWallLayer(WALL_BLUR_ID, backdrop)
      }
    }

    function clearWallpaper() {
      const root = document.documentElement
      root.removeAttribute('data-sao-wall')
      root.removeAttribute('data-sao-wall-video')
      root.removeAttribute('data-sao-wall-web')
      root.removeAttribute('data-sao-fit')
      root.style.removeProperty('--sao-wallpaper')
      root.style.removeProperty('--sao-wall-blur')
      removeWallVideo()
      removeWallWeb()
      removeWallLayer(WALL_IMAGE_ID)
      removeWallLayer(WALL_BLUR_ID)
    }

    /* ================================================================ *
     * 界面材质：磨砂半透明 / 透明
     *
     * 只切 html 上的 data-sao-ui —— 具体色值/模糊强度全在样式表里，
     * 关掉插件时属性一起摘掉，宿主外观零残留。
     * ================================================================ */
    function applyMaterial() {
      document.documentElement.setAttribute('data-sao-ui',
        store.prefs.ui === 'clear' ? 'clear' : 'frost')
    }
    function clearMaterial() {
      document.documentElement.removeAttribute('data-sao-ui')
    }

    /* ================================================================ *
     * 浮窗：真正的浮动窗口（对齐 prototype/compare-sao-utils.html 的 .win）
     *
     * 会话列不是 [data-slot="main"] 本身（它是 display:contents 的锚点），结构是
     * centerCol > mainPanel > [data-slot="main"]。浮窗模式下把 centerCol 变成
     * position:fixed 的窗口：几何（x/y/w/h）写进 html 的 CSS 变量，拖动/缩放只改
     * 变量，窗口内容与覆盖层里的括号/手柄永远同一帧移动，不触发 React 重渲染。
     *
     * 标题栏不另画：直接用宿主自己的会话头（标题 + 视图页签 + 右侧按钮 + 我们的 — ✕），
     * 和原型的 .p-head 结构一致。右栏同理，只加窗框与位移。
     * ================================================================ */
    const FRAME_ATTR = 'data-sao-frame'
    const RIGHT_ATTR = 'data-sao-right-panel'
    const NATIVE_SET_ATTR = 'data-sao-set-native'
    const ACCOUNT_SILENT_ATTR = 'data-sao-account-silent'
    const SIDEBAR_COL_ATTR = 'data-sao-sidebar-col'
    const WIN_KEY = 'dsh-sao-ui.win.v2'

    const WIN_HEAD_H = 44    // 找不到会话头时最小化后的兜底高度
    const WIN_MIN_W = 380
    const WIN_MIN_H = 240
    const WIN_PAD = 8

    const clampNum = (value, min, max) => Math.min(Math.max(value, min), max)
    const roundOrNull = (value) => (typeof value === 'number' && Number.isFinite(value) ? Math.round(value) : null)

    /** Windows 上原生标题栏占着顶部一条，窗口不许拖进去（否则窗口按钮点不到）。 */
    function chromeTop() {
      if (!document.documentElement.hasAttribute('data-windows-titlebar')) return WIN_PAD
      let raw = ''
      try {
        raw = window.getComputedStyle(document.documentElement).getPropertyValue('--dsh-windows-titlebar-height')
      } catch { raw = '' }
      const px = parseInt(raw, 10)
      return Math.max(WIN_PAD, Number.isFinite(px) ? px : 0)
    }

    /** 视口尺寸（测试环境里 innerWidth 可能缺失）。 */
    function viewportSize() {
      return {
        w: Number(window.innerWidth) > 0 ? window.innerWidth : 1280,
        h: Number(window.innerHeight) > 0 ? window.innerHeight : 800,
      }
    }

    /** 把窗口矩形夹进视口并保证不小于最小尺寸。 */
    function clampRect(rect) {
      const vp = viewportSize()
      const top = chromeTop()
      const maxW = Math.max(WIN_MIN_W, vp.w - WIN_PAD * 2)
      const maxH = Math.max(WIN_MIN_H, vp.h - top - WIN_PAD)
      const w = Math.round(clampNum(rect.w, WIN_MIN_W, maxW))
      const h = Math.round(clampNum(rect.h, WIN_MIN_H, maxH))
      const x = Math.round(clampNum(rect.x, WIN_PAD, Math.max(WIN_PAD, vp.w - w - WIN_PAD)))
      const y = Math.round(clampNum(rect.y, top, Math.max(top, vp.h - WIN_HEAD_H - WIN_PAD)))
      return { x, y, w, h }
    }

    /** 浮窗几何 + 右栏位移 + 原生设置窗（localStorage；坏数据一律当没有）。 */
    function readWinGeom() {
      const empty = { chat: null, settings: null, right: null, native: null }
      try {
        const parsed = JSON.parse(window.localStorage.getItem(WIN_KEY) || 'null')
        if (!parsed || typeof parsed !== 'object') return empty
        const rect = (value) => {
          if (!value || typeof value !== 'object') return null
          const x = roundOrNull(value.x)
          const y = roundOrNull(value.y)
          const w = roundOrNull(value.w)
          const h = roundOrNull(value.h)
          return x === null || y === null || w === null || h === null ? null : { x, y, w, h }
        }
        return {
          chat: rect(parsed.chat),
          settings: rect(parsed.settings),
          right: rect(parsed.right),
          native: rect(parsed.native),
        }
      } catch {
        return empty
      }
    }

    let winGeom = readWinGeom()
    let winMinimized = false
    /* v33：会话窗被 ✕ 隐藏（浮动模式不变；点左栏任意会话/面板就回来） */
    let chatHidden = false
    /* v31：其余浮动窗口的「收起」状态（收起到只剩最上面那条按钮） */
    let rightMinimized = false
    let settingsMinimized = false
    let nativeSetMinimized = false
    let chatHeadH = WIN_HEAD_H
    let settingsWindowOpen = false

    /* 窗口状态的极小订阅器：会话头里的 — ✕ 由另一个槽位组件渲染，必须共享状态 */
    const winListeners = new Set()
    function notifyWin() {
      for (const fn of [...winListeners]) fn()
    }
    function useWinState() {
      const [, bump] = React.useState(0)
      React.useEffect(() => {
        const fn = () => bump((v) => v + 1)
        winListeners.add(fn)
        return () => { winListeners.delete(fn) }
      }, [])
      return winMinimized
    }

    function saveWinGeom() {
      try { window.localStorage.setItem(WIN_KEY, JSON.stringify(winGeom)) } catch { /* 无痕模式 */ }
    }

    /** 会话列元素：锚点的祖父（centerCol）。宿主结构变了就改这里。 */
    function findCenterFrame() {
      const slot = document.querySelector('[data-slot="main"]')
      if (!slot) return null
      const panel = slot.parentElement
      if (!panel) return null
      return panel.parentElement || panel
    }

    /** 会话头（= 窗口标题栏）。锚点全是宿主稳定的 data-* 属性。 */
    function findChatHeader() {
      const pick = (selector) => {
        const node = document.querySelector(selector)
        if (!node || typeof node.closest !== 'function') return null
        return node.closest('header')
      }
      return pick('[data-conversation-header-corner]') || pick('[data-conversation-header-leading]')
    }

    function tagCenterFrame() {
      const el = findCenterFrame()
      if (!el) return null
      document.querySelectorAll('[' + FRAME_ATTR + ']').forEach((node) => {
        if (node !== el) node.removeAttribute(FRAME_ATTR)
      })
      el.setAttribute(FRAME_ATTR, '')
      return el
    }

    function untagCenterFrame() {
      document.querySelectorAll('[' + FRAME_ATTR + ']').forEach((node) => node.removeAttribute(FRAME_ATTR))
    }

    /** 窗口几何 → CSS 变量（窗口本体、括号与手柄共用这一组）。 */
    function writeChatVars(geom, minimized) {
      const style = document.documentElement.style
      style.setProperty('--sao-win-x', geom.x + 'px')
      style.setProperty('--sao-win-y', geom.y + 'px')
      style.setProperty('--sao-win-w', geom.w + 'px')
      // 全局面板（上下文洞察）没有会话头，收起高度按自绘的 36px 标题条算
      const global = document.documentElement.hasAttribute('data-sao-global')
      const head = global ? 36 : Math.max(36, chatHeadH)
      style.setProperty('--sao-win-h', (minimized ? head : geom.h) + 'px')
    }

    const RIGHT_INLINE_PROPS = ['position', 'left', 'top', 'width', 'height', 'right', 'bottom']

    /** 直接写面板行内样式（!important）：不依赖 CSS 变量与优先级，任何覆盖都压得住。 */
    function paintRightGeometry(panel, box) {
      if (!panel || !box || !panel.style) return
      const set = (name, value) => {
        try { panel.style.setProperty(name, value, 'important') } catch { /* 元素被卸掉了 */ }
      }
      set('position', 'fixed')
      set('left', box.x + 'px')
      set('top', box.y + 'px')
      set('width', box.w + 'px')
      set('height', box.h + 'px')
      set('right', 'auto')
      set('bottom', 'auto')
    }

    function clearRightGeometryInline() {
      document.querySelectorAll('[data-sidebar-right-panel]').forEach((panel) => {
        for (const prop of RIGHT_INLINE_PROPS) {
          try { panel.style.removeProperty(prop) } catch { /* ignore */ }
        }
      })
    }

    /** 右栏窗口几何 → CSS 变量 + 面板行内样式（覆盖层标题条读变量，面板读行内）。 */
    function writeRightVars(box) {
      const geom = box || winGeom.right
      if (!geom) return
      // 收起态：高度压到 34px 标题条（CSS 里再把宿主内容 visibility:hidden）
      const out = rightMinimized ? { ...geom, h: 34 } : geom
      const style = document.documentElement.style
      style.setProperty('--sao-rw-x', out.x + 'px')
      style.setProperty('--sao-rw-y', out.y + 'px')
      style.setProperty('--sao-rw-w', out.w + 'px')
      style.setProperty('--sao-rw-h', out.h + 'px')
      const panel = document.querySelector('[' + RIGHT_ATTR + ']') || findRightPanel()
      paintRightGeometry(panel, out)
    }

    function writeSettingsVars(geom) {
      if (!geom) return
      const out = settingsMinimized ? { ...geom, h: 40 } : geom
      const style = document.documentElement.style
      style.setProperty('--sao-set-x', out.x + 'px')
      style.setProperty('--sao-set-y', out.y + 'px')
      style.setProperty('--sao-set-w', out.w + 'px')
      style.setProperty('--sao-set-h', out.h + 'px')
    }

    /** 设置窗默认位置：视口正中偏上。 */
    function settingsDefaultRect() {
      const vp = viewportSize()
      const w = Math.min(680, Math.max(WIN_MIN_W, vp.w - 60))
      const h = Math.min(580, Math.max(WIN_MIN_H, vp.h - 100))
      return clampRect({ x: Math.round((vp.w - w) / 2), y: Math.round((vp.h - h) / 2 - 20), w, h })
    }

    /** 没有保存过几何时，用会话列当时的自然位置内缩一圈当默认窗口。 */
    function naturalChatRect(el) {
      const rect = el.getBoundingClientRect()
      return clampRect({
        x: rect.left + 24,
        y: rect.top + 18,
        w: rect.width - 48,
        h: rect.height - 36,
      })
    }

    /** 最小化 / 关闭浮窗：会话头里的按钮和覆盖层共用。 */
    function toggleWinMin() {
      playUiSound('windowMin')
      winMinimized = !winMinimized
      if (winGeom.chat) writeChatVars(winGeom.chat, winMinimized)
      notifyWin()
    }

    /** 右栏：收起到只剩顶部标题条；再点还原。 */
    function toggleRightMin() {
      playUiSound('windowMin')
      rightMinimized = !rightMinimized
      const root = document.documentElement
      if (rightMinimized) root.setAttribute('data-sao-rw-min', '')
      else root.removeAttribute('data-sao-rw-min')
      applyRightWindow()
      notifyWin()
    }

    /** SAO 设置窗：收起到只剩标题条（标题条上的按钮仍可点）。 */
    function toggleSettingsMin() {
      playUiSound('windowMin')
      settingsMinimized = !settingsMinimized
      if (winGeom.settings) writeSettingsVars(winGeom.settings)
      notifyWin()
    }

    /** 原生 DSH 设置窗：收起到只剩左上角两颗按钮。 */
    function toggleNativeSetMin() {
      playUiSound('windowMin')
      nativeSetMinimized = !nativeSetMinimized
      const root = document.documentElement
      if (nativeSetMinimized) root.setAttribute('data-sao-nset-min', '')
      else root.removeAttribute('data-sao-nset-min')
      if (winGeom.native) writeNativeSettingsVars(winGeom.native)
      notifyWin()
    }

    function closeFloatWin() {
      playUiSound('floatOff')
      store.set({ float: false })
    }

    /**
     * 把「会话窗隐藏」状态同步到 <html>（v33）。
     *
     * 只隐藏会话窗本身；`prefs.float` 与右栏 / 设置窗完全不动。
     * 有全局面板（上下文洞察）时不受影响 —— 那时窗口显示的是面板，不是会话。
     */
    function applyChatHidden() {
      const root = document.documentElement
      const hidden = chatHidden && store.prefs.float !== false && !root.hasAttribute('data-sao-global')
      if (hidden) root.setAttribute('data-sao-chat-hidden', '')
      else root.removeAttribute('data-sao-chat-hidden')
    }

    /** 会话窗 ✕：隐藏窗口（不关浮动模式）。 */
    function hideChatWindow() {
      playUiSound('windowClose')
      chatHidden = true
      winMinimized = false
      applyChatHidden()
      notifyWin()
    }

    /** 把会话窗叫回来（点左栏会话 / 新建会话 / 从全局面板回来时调用）。 */
    function showChatWindow() {
      if (!chatHidden) return
      chatHidden = false
      applyChatHidden()
      notifyWin()
    }

    /** 进入浮窗：打标记 + 写几何；返回会话窗口矩形（找不到会话列时 null）。 */
    function applyFloat(options) {
      const reset = Boolean(options && options.reset)
      const root = document.documentElement
      if (store.prefs.float === false) {
        clearFloat()
        return null
      }
      const el = tagCenterFrame()
      if (!el) {
        clearFloat()
        return null
      }
      const header = findChatHeader()
      if (header) {
        const height = header.getBoundingClientRect().height
        if (height > 20) chatHeadH = Math.round(height)
      }
      if (reset) winGeom.chat = null
      if (winGeom.chat) {
        winGeom.chat = clampRect(winGeom.chat)
      } else {
        // 量「停靠时的自然位置」，必须先退出 fixed
        root.removeAttribute('data-sao-float')
        winGeom.chat = naturalChatRect(el)
        saveWinGeom()
      }
      root.setAttribute('data-sao-float', '')
      applyChatHidden()
      writeChatVars(winGeom.chat, winMinimized)
      if (winGeom.right) writeRightVars(winGeom.right)
      return winGeom.chat
    }

    function clearFloat() {
      const root = document.documentElement
      root.removeAttribute('data-sao-float')
      for (const name of ['--sao-win-x', '--sao-win-y', '--sao-win-w', '--sao-win-h',
        '--sao-rw-x', '--sao-rw-y', '--sao-rw-w', '--sao-rw-h',
        '--sao-setn-x', '--sao-setn-y', '--sao-setn-w', '--sao-setn-h']) {
        root.style.removeProperty(name)
      }
      untagCenterFrame()
      clearRightPanel()
      clearRightGeometryInline()
      clearNativeSettings()
      resetWindowMinStates()
      document.documentElement.removeAttribute('data-sao-global')
    }

    /** 全部恢复默认位置（会话窗 / 设置窗 / 右栏 / 原生设置窗）。 */
    function resetFloat() {
      winGeom = { chat: null, settings: null, right: null, native: null }
      saveWinGeom()
      window.dispatchEvent(new Event('sao-ui:float-reset'))
    }

    /* ================================================================ *
     * 右栏 = 独立浮动窗口
     *
     * 面板改成 position:fixed + 自己的 x/y/w/h（CSS 变量），拖动/缩放只改变量。
     * ⚠️ 不能用 translate / will-change 移动它：那会让面板成为 position:fixed
     *    子元素的包含块，dockkit 拖出来的浮动页签会被钉在面板坐标系里、
     *    还会被面板的 overflow:clip 裁掉 —— 表现为「页签拉不出来」。
     * ================================================================ */
    const RIGHT_BOX_MIN_W = 300
    const RIGHT_BOX_MIN_H = 220

    /** 当前可见的右栏面板（展开 + 所在会话可见；跳过我们自己覆盖层里的东西）。 */
    function findRightPanel() {
      for (const node of document.querySelectorAll('[data-sidebar-right-open]')) {
        if (typeof node.closest !== 'function') continue
        if (node.closest('[hidden]')) continue
        if (node.closest('.sao-ui')) continue
        return node
      }
      return null
    }

    /** 把右栏窗口夹进视口（允许一部分探出，方便拖到边上）。 */
    function clampRightBox(box) {
      const vp = viewportSize()
      const top = chromeTop()
      const w = Math.round(clampNum(box.w, RIGHT_BOX_MIN_W, Math.max(RIGHT_BOX_MIN_W, vp.w - 16)))
      const h = Math.round(clampNum(box.h, RIGHT_BOX_MIN_H, Math.max(RIGHT_BOX_MIN_H, vp.h - top - 8)))
      const x = Math.round(clampNum(box.x, -w + 140, Math.max(-w + 140, vp.w - 120)))
      const y = Math.round(clampNum(box.y, top, Math.max(top, vp.h - 60)))
      return { x, y, w, h }
    }

    /** 第一次打开时给一个「靠右的窗口」：宽度沿用宿主给面板的宽度，贴右缘。 */
    function defaultRightBox(panel) {
      const vp = viewportSize()
      const top = chromeTop()
      let width = 440
      try {
        const px = parseInt(panel && panel.style ? panel.style.width : '', 10)
        if (Number.isFinite(px) && px > 200) width = px
      } catch { /* 读不到就用默认宽度 */ }
      const w = Math.round(clampNum(width, 320, Math.max(320, vp.w - 380)))
      return clampRightBox({ x: vp.w - w - 10, y: top + 6, w, h: vp.h - top - 18 })
    }

    /** 保证右栏窗口有几何并写进变量；返回（可能新建的）矩形。 */
    /**
     * 右栏第一次打开时给会话窗让位：把会话窗右边缘收到右栏左侧。
     * 和宿主「右栏占一条轨道 → 中间列让开」的行为一致，避免右栏一开就压住对话。
     */
    function yieldChatRoom() {
      if (store.prefs.float === false) return
      const chat = winGeom.chat
      const right = winGeom.right
      if (!chat || !right) return
      const limit = right.x - 12
      if (chat.x + chat.w <= limit) return
      const width = Math.max(WIN_MIN_W, Math.round(limit - chat.x))
      if (width >= chat.w) return
      winGeom.chat = { ...chat, w: width }
      saveWinGeom()
      writeChatVars(winGeom.chat, winMinimized)
    }

    /** 保证右栏窗口有几何并写进变量；返回（可能新建的）矩形。 */
    function applyRightWindow() {
      if (store.prefs.float === false) return null
      const panel = findRightPanel()
      if (!panel) return null
      const first = !winGeom.right
      if (winGeom.right) winGeom.right = clampRightBox(winGeom.right)
      else {
        winGeom.right = defaultRightBox(panel)
        saveWinGeom()
      }
      writeRightVars(winGeom.right)
      if (first) yieldChatRoom()
      return winGeom.right
    }

    function tagRightPanel(panel) {
      document.querySelectorAll('[' + RIGHT_ATTR + ']').forEach((node) => {
        if (node !== panel) node.removeAttribute(RIGHT_ATTR)
      })
      if (panel) panel.setAttribute(RIGHT_ATTR, '')
      return panel
    }

    function clearRightPanel() {
      document.querySelectorAll('[' + RIGHT_ATTR + ']').forEach((node) => node.removeAttribute(RIGHT_ATTR))
    }

    /* ================================================================ *
     * 浮动页签「视口重锚」
     *
     * dockkit 的浮签是 position:fixed + --dsh-dockkit-float-x/y（视口坐标），
     * 只要任一祖先成了包含块，浏览器就会把它按「祖先坐标」画出来 —— 表现为
     * 「浮窗只能在右栏里」。清道夫清属性之外，这里再做一层几何兜底：
     * 量出浮签实际 rect 与模型坐标的差，差多少就用行内 left/top 补多少。
     *
     * 与 dockkit 拖动的关系：
     *   - 拖动时 dockkit 写的是无 !important 的 inline left/top（预览），本函数让路；
     *   - 我们写的是带 !important 的 left/top，pointerdown 时先撤掉，绝不抢拖动。
     * ================================================================ */
    const FLOAT_ANCHOR_ATTR = 'data-sao-float-anchored'
    const FLOAT_ANCHOR_PROPS = ['left', 'top', 'right', 'bottom', 'position']

    function clearFloatAnchor(el) {
      if (!el || !el.style) return
      for (const prop of FLOAT_ANCHOR_PROPS) {
        try { el.style.removeProperty(prop) } catch { /* 元素被卸掉了 */ }
      }
      try { el.removeAttribute(FLOAT_ANCHOR_ATTR) } catch { /* 元素被卸掉了 */ }
    }

    function reanchorFloat(el) {
      if (!el || !el.style || !el.getBoundingClientRect) return
      // dockkit 正在拖动：它写的 inline left/top 没有 !important，别覆盖
      if (el.style.getPropertyValue('left') && el.style.getPropertyPriority('left') !== 'important') return
      const modelX = parseFloat(el.style.getPropertyValue('--dsh-dockkit-float-x'))
      const modelY = parseFloat(el.style.getPropertyValue('--dsh-dockkit-float-y'))
      if (!Number.isFinite(modelX) || !Number.isFinite(modelY)) return
      const rect = el.getBoundingClientRect()
      if (!(rect.width > 20 && rect.height > 20)) return
      const vp = viewportSize()
      const wantX = Math.round(clampNum(modelX, 0, Math.max(0, vp.w - rect.width)))
      const wantY = Math.round(clampNum(modelY, 0, Math.max(0, vp.h - rect.height)))
      const dx = Math.round(rect.left - wantX)
      const dy = Math.round(rect.top - wantY)
      if (Math.abs(dx) <= 1 && Math.abs(dy) <= 1) {
        if (el.hasAttribute(FLOAT_ANCHOR_ATTR)) clearFloatAnchor(el)
        return
      }
      let usedLeft = 0
      let usedTop = 0
      try {
        const cs = window.getComputedStyle(el)
        usedLeft = parseFloat(cs.left)
        usedTop = parseFloat(cs.top)
      } catch { /* 取不到就按 0 算 */ }
      if (!Number.isFinite(usedLeft)) usedLeft = 0
      if (!Number.isFinite(usedTop)) usedTop = 0
      try {
        el.setAttribute(FLOAT_ANCHOR_ATTR, '')
        el.style.setProperty('position', 'fixed', 'important')
        el.style.setProperty('left', (usedLeft - dx) + 'px', 'important')
        el.style.setProperty('top', (usedTop - dy) + 'px', 'important')
        el.style.setProperty('right', 'auto', 'important')
        el.style.setProperty('bottom', 'auto', 'important')
        lastClearedBlocks = ['reanchor dx=' + dx + ' dy=' + dy].concat(lastClearedBlocks).slice(0, 16)
      } catch { /* 元素被卸掉了 */ }
    }

    function reanchorAllFloats() {
      document.querySelectorAll('[data-dockkit-float]').forEach((el) => reanchorFloat(el))
    }

    /** 右栏窗框上的原生动作：全屏 / 收起（直接点宿主自己那两颗按钮）。 */
    function clickRightPanelButton(selector) {
      const panel = document.querySelector('[' + RIGHT_ATTR + ']') || findRightPanel()
      const button = panel ? panel.querySelector(selector) : null
      if (!button) return false
      try { button.click(); return true } catch { return false }
    }




    /* ---- 窗口还原：只回默认尺寸/位置，不等于关浮窗 ---- */
    /** 会话窗：清掉保存的几何 → 重新按会话列自然位置量一次（SaoLayer 负责重渲染）。 */
    function resetChatWindow() {
      playUiSound('windowRestore')
      window.dispatchEvent(new Event('sao-ui:reset-chat'))
    }

    /** 右栏窗：清掉保存的几何，下次打开按默认窗口重算。 */
    function resetRightWindow() {
      playUiSound('windowRestore')
      // 收起态下点 ⟲：先展开，否则「还原」看不出来
      if (rightMinimized) {
        rightMinimized = false
        document.documentElement.removeAttribute('data-sao-rw-min')
      }
      winGeom.right = null
      saveWinGeom()
      applyRightWindow()
      window.dispatchEvent(new Event('sao-ui:right-changed'))
      notifyWin()
    }

    /* ================================================================ *
     * 原生 DSH 设置 = 浮动窗口
     *
     * 宿主的设置是一层 body 里的 modal：
     *   div[role=presentation] > div[aria-hidden]（遮罩） + div[role=dialog][data-shortcut-modal=settings]
     * 它本身就在 body 直下，没有包含块问题；只要接管几何、去掉居中/遮罩，
     * 再给它套 SAO 窗框与拖动/缩放手势，就是与原设置窗同级的浮动窗口。
     * ================================================================ */
    function findNativeSettingsDialog() {
      return document.querySelector('[data-shortcut-modal="settings"]')
    }

    /** 原生设置窗默认几何：比宿主 800×800 略小，视口正中偏上。 */
    function nativeSettingsDefaultRect() {
      const vp = viewportSize()
      const w = Math.min(880, Math.max(560, vp.w - 120))
      const h = Math.min(640, Math.max(420, vp.h - 120))
      return clampRect({
        x: Math.round((vp.w - w) / 2),
        y: Math.round((vp.h - h) / 2 - 8),
        w,
        h,
      })
    }

    function writeNativeSettingsVars(geom) {
      if (!geom) return
      // 收起态：只留左上角那颗还原 / 收起按钮所在的一条
      const out = nativeSetMinimized ? { ...geom, h: 34 } : geom
      const style = document.documentElement.style
      style.setProperty('--sao-setn-x', out.x + 'px')
      style.setProperty('--sao-setn-y', out.y + 'px')
      style.setProperty('--sao-setn-w', out.w + 'px')
      style.setProperty('--sao-setn-h', out.h + 'px')
      paintNativeSettings(findNativeSettingsDialog(), out)
    }

    const NATIVE_SET_PROPS = ['position', 'left', 'top', 'width', 'height', 'right', 'bottom',
      'margin', 'transform', 'max-width', 'max-height']

    /** 直接写行内 !important：宿主 CSS 的 width/height/margin 都是强规则，不能只靠选择器。 */
    function paintNativeSettings(dialog, geom) {
      if (!dialog || !geom || !dialog.style || typeof dialog.setAttribute !== 'function') return
      dialog.setAttribute(NATIVE_SET_ATTR, '')
      const set = (name, value) => {
        try { dialog.style.setProperty(name, value, 'important') } catch { /* 元素被卸掉了 */ }
      }
      set('position', 'fixed')
      set('left', geom.x + 'px')
      set('top', geom.y + 'px')
      set('width', geom.w + 'px')
      set('height', geom.h + 'px')
      set('right', 'auto')
      set('bottom', 'auto')
      set('margin', '0')
      set('transform', 'none')
      set('max-width', 'none')
      set('max-height', 'none')
    }

    function clearNativeSettings() {
      document.querySelectorAll('[' + NATIVE_SET_ATTR + ']').forEach((node) => {
        node.removeAttribute(NATIVE_SET_ATTR)
        for (const prop of NATIVE_SET_PROPS) {
          try { node.style.removeProperty(prop) } catch { /* ignore */ }
        }
      })
    }

    /** 收起状态复位（关窗/退出浮窗时调用，下一次打开是正常大小）。 */
    function resetWindowMinStates() {
      const root = document.documentElement
      rightMinimized = false
      settingsMinimized = false
      nativeSetMinimized = false
      winMinimized = false
      chatHidden = false
      root.removeAttribute('data-sao-rw-min')
      root.removeAttribute('data-sao-nset-min')
      root.removeAttribute('data-sao-chat-hidden')
    }

    /* (账号菜单的静默门闩在下一节) */

    /* ---------------- 原生账号菜单里的三项 ---------------- */

    const NATIVE_MENU_MATCHERS = {
      settings: /^(设置|偏好设置|settings?)/i,
      contact: /^(意见反馈|反馈|contact)/i,
      signout: /^(退出登录|退出|登出|sign\s*out|log\s*out|logout)/i,
    }

    function nativeMenuText(el) {
      const label = el && el.getAttribute ? el.getAttribute('aria-label') : ''
      return ((el && el.textContent) || '') + ' ' + (label || '')
    }

    /** 原生菜单（portal 里的 <Menu>）；必须排除我们自己的级联菜单和右栏页签菜单。 */
    function nativeMenuRoots() {
      return Array.from(document.querySelectorAll('[role="menu"]')).filter(
        (el) => !el.closest('.sao-ui') && !el.closest('[data-sao-right-panel]'))
    }

    function clickNativeMenuAction(matcher) {
      for (const root of nativeMenuRoots()) {
        const items = Array.from(root.querySelectorAll('[role="menuitem"], button'))
        const hit = items.find((el) => matcher.test(nativeMenuText(el).trim()))
        if (hit) {
          try { hit.click() } catch { /* 元素已卸载 */ }
          return true
        }
      }
      return false
    }

    /** 侧栏底部那个账号按钮（aria-haspopup="menu" + aria-expanded，且不在 nav / 覆盖层里）。 */
    function findAccountTrigger() {
      const usable = Array.from(document.querySelectorAll('button[aria-haspopup="menu"][aria-expanded]'))
        .filter((el) => !el.closest('nav') && !el.closest('.sao-ui')
          && !el.closest('[data-sao-right-panel]') && !el.closest('[data-dockkit-float]'))
      const inSidebar = usable.filter((el) => el.closest('[data-slot="sidebar"]'))
      return inSidebar[inSidebar.length - 1] || usable[usable.length - 1] || null
    }

    /* ---- 账号菜单静默门闩：程序化点「意见反馈 / 退出登录」时别让菜单闪出来 ---- */
    let silentAccountTimer = 0
    function beginSilentAccount() {
      try {
        window.clearTimeout(silentAccountTimer)
        document.documentElement.setAttribute(ACCOUNT_SILENT_ATTR, '')
      } catch { /* 元素被卸掉了 */ }
    }
    function endSilentAccount(delay) {
      try {
        window.clearTimeout(silentAccountTimer)
        silentAccountTimer = window.setTimeout(() => {
          document.documentElement.removeAttribute(ACCOUNT_SILENT_ATTR)
        }, Math.max(0, delay || 0))
      } catch { /* 元素被卸掉了 */ }
    }

    /**
     * 打开原生账号菜单里的某一项：设置 / 意见反馈 / 退出登录。
     *
     * 「设置」不再走账号菜单 —— 侧栏底部本来就有一颗 `aria-haspopup="dialog"`
     * 的设置触发器，点它直接开设置，不会闪一下左下角那三样。
     * 「意见反馈 / 退出登录」只有账号菜单入口：点开前先给 <html> 打静默标记，
     * CSS 把原生 portal 菜单压成 visibility:hidden（仍在 DOM 里、仍可点），
     * 用户看不到菜单弹一下，点完再撤掉标记。
     */
    function openNativeAccountItem(kind) {
      if (kind === 'settings' && openNativeSettings()) return
      const matcher = NATIVE_MENU_MATCHERS[kind] || NATIVE_MENU_MATCHERS.settings
      // 先把原生菜单压成不可见，再点触发器 —— 菜单挂载的第一帧就是隐藏的，没有闪烁
      beginSilentAccount()
      if (clickNativeMenuAction(matcher)) {
        endSilentAccount(120)
        return
      }
      const trigger = findAccountTrigger()
      if (!trigger) {
        endSilentAccount(0)
        return
      }
      if (trigger.getAttribute('aria-expanded') !== 'true') {
        try { trigger.click() } catch { endSilentAccount(0); return }
      }
      let tries = 0
      const poll = () => {
        if (clickNativeMenuAction(matcher)) {
          endSilentAccount(120)
          return
        }
        tries += 1
        if (tries <= 16) window.setTimeout(poll, 60)
        else endSilentAccount(0)
      }
      window.setTimeout(poll, 60)
    }


    /* ================================================================ *
     * 真实上下文压力（HP）
     *
     * shell.overlay 没有 useProjection，所以在 session 作用域的一个 loose list 槽位
     * （conversation.session.header.utilities）挂一个渲染 null 的探针，读
     * useProjection('contextPressure') 后发布到这里。
     * 形状与官方 ContextMeter 一致：projectedTokens ?? pressureTokens、contextWindow。
     * ================================================================ */
    let ctxPressure = {
      percent: null,
      usedTokens: undefined,
      contextWindow: undefined,
      todos: [],
      sessionId: undefined,
      turns: null,
      cacheHit: null,
    }
    const pressureListeners = new Set()

    /** todos 投影 → 规整成 [{ status, content }]，其它形状一律丢掉。 */
    function normalizeTodos(value) {
      if (!Array.isArray(value)) return []
      const out = []
      for (const item of value.slice(0, 200)) {
        if (!item || typeof item !== 'object') continue
        const status = item.status === 'completed' || item.status === 'in_progress' || item.status === 'pending'
          ? item.status : 'pending'
        out.push({ status, content: String(item.content ?? '') })
      }
      return out
    }

    /**
     * 把当前会话的三组真数据发布给覆盖层：
     * - HP：剩余上下文（contextPressure，projectedTokens ?? pressureTokens）
     * - LV：对话轮次（sessionStats.turns；没有投影时退回数 DOM 上的 data-chat-turn）
     * - 余额槽：缓存命中率（tokenUsage.cacheReadTokens / 计费输入总量）
     */
    function publishPressure(pressure, sessionId, rawTodos, stats, usage) {
      const used = pressure ? (pressure.projectedTokens ?? pressure.pressureTokens) : undefined
      const windowTokens = pressure ? pressure.contextWindow : undefined
      const valid = typeof used === 'number' && typeof windowTokens === 'number' && windowTokens > 0
      const todos = normalizeTodos(rawTodos)
      const todoSignature = todos.map((t) => t.status + ':' + t.content).join('|')
      const turns = stats && typeof stats.turns === 'number' && Number.isFinite(stats.turns)
        ? Math.max(0, Math.round(stats.turns)) : null
      let cacheHit = null
      if (usage) {
        const read = Number(usage.cacheReadTokens) || 0
        const write = Number(usage.cacheWriteTokens) || 0
        const uncached = Number(usage.uncachedInputTokens) || 0
        const billed = read + write + uncached
        if (billed > 0) cacheHit = Math.max(0, Math.min(1, read / billed))
      }
      const next = {
        percent: valid ? Math.min(100, Math.round((used / windowTokens) * 100)) : null,
        usedTokens: valid ? used : undefined,
        contextWindow: valid ? windowTokens : undefined,
        todos,
        sessionId,
        turns,
        cacheHit,
      }
      if (next.percent === ctxPressure.percent
        && next.usedTokens === ctxPressure.usedTokens
        && next.contextWindow === ctxPressure.contextWindow
        && next.sessionId === ctxPressure.sessionId
        && next.turns === ctxPressure.turns
        && next.cacheHit === ctxPressure.cacheHit
        && todoSignature === ctxPressure.todos.map((t) => t.status + ':' + t.content).join('|')) return
      ctxPressure = next
      for (const fn of [...pressureListeners]) fn()
    }

    /** 没有 sessionStats 投影时：数对话流里的 data-chat-turn（最大轮次 = 对话次数）。 */
    function domTurnCount() {
      let max = null
      for (const node of document.querySelectorAll('[data-chat-turn]')) {
        const value = Number(node.getAttribute('data-chat-turn'))
        if (Number.isFinite(value) && (max === null || value > max)) max = value
      }
      return max
    }

    function usePressure() {
      const [, bump] = React.useState(0)
      React.useEffect(() => {
        const fn = () => bump((v) => v + 1)
        pressureListeners.add(fn)
        return () => { pressureListeners.delete(fn) }
      }, [])
      return ctxPressure
    }

    /** 紧凑 token 数：74200 → 74.2K，1280000 → 1.3M。 */
    function formatTokens(value) {
      if (!Number.isFinite(value)) return '—'
      if (value >= 1e6) return (value / 1e6).toFixed(1).replace(/\.0$/, '') + 'M'
      if (value >= 1e3) return (value / 1e3).toFixed(1).replace(/\.0$/, '') + 'K'
      return String(Math.round(value))
    }

    /** 不可见探针：把当前会话的上下文压力 + 待办发布给覆盖层。 */
    function SaoPressureProbe(props) {
      const useProjectionHook = (props && typeof props.useProjection === 'function')
        ? props.useProjection : null
      const pressure = useProjectionHook ? useProjectionHook('contextPressure') : undefined
      const todos = useProjectionHook ? useProjectionHook('todos') : undefined
      const stats = useProjectionHook ? useProjectionHook('sessionStats') : undefined
      const usage = useProjectionHook ? useProjectionHook('tokenUsage') : undefined
      const sessionId = props ? props.sessionId : undefined
      React.useEffect(() => {
        publishPressure(pressure, sessionId, todos, stats, usage)
      }, [pressure, todos, sessionId, stats, usage])
      return null
    }

    /** 对话流里的任务条文案：`QUEST 3/5 · 进行中：xxx`。 */
    function questText(todos) {
      if (!Array.isArray(todos) || todos.length === 0) return ''
      const done = todos.filter((t) => t.status === 'completed').length
      const running = todos.find((t) => t.status === 'in_progress')
      const pending = running || todos.find((t) => t.status === 'pending')
      const tail = pending
        ? '  ·  ' + (running ? '进行中' : '待办') + '：' + String(pending.content || '').slice(0, 46)
        : ''
      return 'QUEST  ' + done + '/' + todos.length + tail
    }

    /** 对话消息列（最外层；折叠组内部还有一层嵌套的 [data-chat-flow]）。 */
    function findOuterChatFlow() {
      const all = document.querySelectorAll('[data-chat-flow]')
      for (const el of all) {
        if (el.parentElement && el.parentElement.closest('[data-chat-flow]')) continue
        return el
      }
      return all.length > 0 ? all[0] : null
    }

    /* ================================================================ *
     * 宿主 DOM
     * ================================================================ */
    /**
     * 原生边栏根节点。
     *
     * 主路径：[data-slot="sidebar"] —— DSH 每个 slot 都由 SlotOutlet 包一层
     * `<div data-slot="<slotKey>" style="display:contents">`（dsh-client-ui-renderer），
     * 而 AppFrame 用 `renderSlot('sidebar', …)` 渲染左栏，所以本版本
     * （client-ui-* 0.1.7-rc.2）里这个属性确实存在。见 docs/DOM-NOTES.md §1。
     *
     * 兜底（版本漂移）：① 旧版收起按钮带 data-sidebar-toggle，向上爬找它；
     * ② 新版没有该属性，退到「父级是 grid/flex 布局容器」的那一层（= AppFrame 的列）。
     * 都失败就返回 null —— 客户端只显示提示，**不隐藏任何东西**。
     */
    function findSidebarRoot() {
      const bySlot = document.querySelector(SEL.sidebarSlot)
      if (bySlot) return bySlot

      const nav = document.querySelector(SEL.nav + '[aria-label]') || document.querySelector(SEL.nav)
      if (!nav) return null

      let el = nav
      while (el) {
        if (el.querySelector(SEL.toggle)) return el
        el = el.parentElement
      }

      el = nav
      while (el && el.parentElement && el.parentElement !== document.body) {
        let display = ''
        try { display = window.getComputedStyle(el.parentElement).display } catch { /* 环境无 getComputedStyle */ }
        if (display === 'grid' || display === 'flex') return el
        el = el.parentElement
      }
      return nav.parentElement
    }

    /** 列宽变化监听器的挂载函数（由插件 apply 里的 effect 注入；hide() 里会重新挂）。 */
    let refreshSidebarObserver = () => {}

    /**
     * 原生左栏**列**节点（真正占位、可量宽度的那个盒子）。
     *
     * 主路径：[data-slot="sidebar"] 是 display:contents 锚点，它的父元素才是列；
     * 兜底路径下 findSidebarRoot() 直接返回列（nav 的布局父级）。
     * @returns {Element | null}
     */
    function sidebarColumnNode() {
      const tagged = document.querySelector('[' + SIDEBAR_COL_ATTR + ']')
      if (tagged) return tagged
      const root = findSidebarRoot()
      if (!root) return null
      const isSlot = typeof root.hasAttribute === 'function' && root.hasAttribute('data-slot')
      return isSlot ? root.parentElement : root
    }

    /**
     * 量出原生左栏列的右边界，写进 `--sao-left-fade`。
     *
     * 叠色渐变以这条边界为终点（v32）：DSH 的 SIDEBAR_DEFAULT = 280px，
     * 用户拖过栏宽后就跟着变；折叠成 56px 图标栏时不用它（SAO 菜单仍在 168px 处），
     * 退回 280px，避免渐变缩成一条。
     * @returns {number} 实际写进变量的像素值
     */
    function measureSidebarEdge() {
      let width = 0
      const column = sidebarColumnNode()
      if (column && column !== document.body && typeof column.getBoundingClientRect === 'function') {
        const rect = column.getBoundingClientRect()
        if (rect && Number.isFinite(rect.width) && rect.width > 0) {
          width = rect.left > 8 ? Math.round(rect.right) : Math.round(rect.width)
        }
      }
      const vp = viewportSize()
      if (!(width >= 120) || width > vp.w) width = 280
      width = Math.min(Math.max(width, 120), 480)
      document.documentElement.style.setProperty('--sao-left-fade', width + 'px')
      return width
    }

    let lastLogged = ''
    function readPanels() {      const root = findSidebarRoot()
      if (!root) {
        if (lastLogged !== '<missing>') {
          lastLogged = '<missing>'
          // eslint-disable-next-line no-console
          console.warn('[dsh-sao-ui] 未找到原生边栏根节点，选择器：', SEL.sidebarSlot, '/', SEL.toggle)
        }
        return []
      }
      const nav = root.querySelector(SEL.nav)
      if (!nav) return []
      const out = []
      for (const button of nav.querySelectorAll(SEL.panelButton)) {
        if (button.getAttribute('aria-haspopup') === 'menu') continue
        // 0.2.x 的面板行是 `div > button（面板）+ button.panelUnpin（取消固定）`：
        // 同一个父节点里不是第一个 button 的，都不是面板本身（否则菜单里会多出
        // 「从侧边栏取消固定 xxx」这种动作项）。
        const parent = button.parentElement
        if (parent && typeof parent.querySelector === 'function'
          && parent.querySelector('button') !== button) continue
        out.push({
          id: undefined,
          label: button.getAttribute('aria-label') || '',
          active: button.getAttribute('aria-current') === 'page',
          button,
        })
      }
      const signature = out.map((p) => (p.active ? '*' : '') + p.label).join('|')
      if (signature !== lastLogged) {
        lastLogged = signature
        // eslint-disable-next-line no-console
        console.info('[dsh-sao-ui] 读到 ' + out.length + ' 个面板条目:', out.map((p) => p.label))
      }
      return out
    }

    /* ================================================================ *
     * 面板清单（sidebar.panellist 槽位 = 唯一事实来源）
     *
     * 原生侧栏的面板列表并不是写死的：每个面板（含第三方插件注册的，比如
     * dsh-context 的「上下文洞察」）都会往 `sidebar.panellist` 这个 list 槽位
     * 注册一条 entry，options 带 id / order / label。
     *
     * 直接读槽位比抓 DOM 好三点：
     *   ① 未固定、只出现在原生「更多」菜单里的面板也能拿到（DOM 里根本没有）；
     *   ② 有 id 就能直接 ctx.layout.selectPanel(id)，不依赖按钮还挂在 DOM 上；
     *   ③ 不会把面板行里的第二个按钮（取消固定）误读成面板。
     * DOM 读取降级为兜底（老版本 / 槽位不可用时）。
     * ================================================================ */

    let slotPanels = []
    let slotPanelSignature = ''
    const slotPanelListeners = new Set()

    /** label 可能是字符串或 thunk（thunk 会按当前语言返回文案）。 */
    function resolvePanelLabel(value) {
      try {
        if (typeof value === 'function') return String(value() ?? '')
        if (typeof value === 'string') return value
      } catch { /* thunk 抛错就当没有 label */ }
      return ''
    }

    function notifySlotPanels() {
      for (const fn of [...slotPanelListeners]) fn()
    }

    function useSlotPanels() {
      const [, bump] = React.useState(0)
      React.useEffect(() => {
        const fn = () => bump((v) => v + 1)
        slotPanelListeners.add(fn)
        return () => { slotPanelListeners.delete(fn) }
      }, [])
      return slotPanels
    }

    /** 由 apply() 注入：按 id 切面板；拿不到 layout 服务时返回 false（退回点 DOM）。 */
    let selectPanelById = () => false
    /** 由 apply() 注入：立刻重读一遍 sidebar.panellist（打开菜单时补一次）。 */
    let refreshSlotPanels = () => {}

    /* ================================================================ *
     * 顶部原生「应用 / 编辑」菜单（Windows caption menubar）
     *
     * 这两个按钮不是 Web 端的，而是 preload 注入的一个 shadow host：
     *   div[data-windows-menu] > #shadow-root > [role=menubar] > button ×2
     * 点按钮会 IPC 调 Electron 在按钮 rect 下方弹出原生菜单。
     * 插件把整个 host 隐藏，改在左侧 SAO 菜单里提供入口；点击时先把 host
     * 移到该入口的位置，再点一下 shadow 里的原生按钮 —— 弹出菜单就锚在左侧。
     * ================================================================ */
    function captionMenuHost() {
      return document.querySelector('div[data-windows-menu]')
    }

    function captionMenuButtons() {
      const host = captionMenuHost()
      if (!host || !host.shadowRoot || typeof host.shadowRoot.querySelectorAll !== 'function') return []
      return Array.from(host.shadowRoot.querySelectorAll('button'))
    }

    /** 文案跟随 preload（中/英/日…）；host 还没挂上时按页面语言兜底。 */
    function captionMenuLabels() {
      const buttons = captionMenuButtons()
      const zh = String(document.documentElement.lang || '').toLowerCase().startsWith('zh')
      return [
        (buttons[0] && buttons[0].textContent) || (zh ? '应用' : 'Application'),
        (buttons[1] && buttons[1].textContent) || (zh ? '编辑' : 'Edit'),
      ]
    }

    /**
     * 在指定矩形处弹出原生应用/编辑菜单。
     * @param {'application'|'edit'} name
     * @param {{left:number,top:number}|undefined} rect
     */
    function openCaptionMenu(name, rect) {
      const host = captionMenuHost()
      const buttons = captionMenuButtons()
      const button = buttons[name === 'edit' ? 1 : 0]
      if (!host || !button) return false
      try {
        if (rect) {
          host.style.left = Math.round(rect.left) + 'px'
          host.style.top = Math.round(rect.top) + 'px'
        }
        button.click()
        return true
      } catch {
        return false
      } finally {
        window.setTimeout(() => {
          try { host.style.left = ''; host.style.top = '' } catch { /* host 已卸载 */ }
        }, 700)
      }
    }

    /**
     * 打开原生「设置」。
     *
     * 设置不是 main 槽位的面板（main 的 occupant 只有 conversation / plugins /
     * schedules / 第三方），它是 sidebar 底部的设置壳（sidebar.settings）。
     * 那个壳里有两颗按钮：设置触发器（aria-haspopup="dialog"）和账号菜单
     * （aria-haspopup="menu"）。只点前者，设置会直接打开，不会先弹账号菜单。
     * 我们把原生边栏视觉隐藏了，按钮仍在 DOM 里 —— 直接点最稳，不依赖未公开服务。
     * @returns {boolean} 是否发出了一次点击
     */
    function openNativeSettings() {
      const click = (el) => {
        if (!el) return false
        try { el.click(); return true } catch { return false }
      }
      try {
        const seat = document.querySelector('[data-slot="sidebar.settings"]')
        const dialogTrigger = seat && seat.querySelector('button[aria-haspopup="dialog"]')
        if (click(dialogTrigger)) return true

        const sidebar = document.querySelector('[data-slot="sidebar"]') || seat
        if (sidebar) {
          for (const button of sidebar.querySelectorAll('button[aria-haspopup="dialog"]')) {
            if (click(button)) return true
          }
          for (const button of sidebar.querySelectorAll('button[aria-label]')) {
            if (button.getAttribute('aria-haspopup') === 'menu') continue
            if (/设置|偏好|settings?|preferences/i.test(button.getAttribute('aria-label') || '')) {
              if (click(button)) return true
            }
          }
        }
        return false
      } catch {
        return false
      }
    }

    /* ================================================================ *
     * 工作区 / 会话导航
     *
     * 数据来自 shell.overlay 注入的两个全局 hook（standardProps）：
     *   useWorkspaces() → { items: WorkspaceView[] }（含 workspaceId/title/sessionIds[]）
     *   useSessions()   → { byId: Record<SessionId, SessionSummary> }（含 displayTitle/running/blank/retainedBy）
     * 当前会话的判定与原生侧栏完全一致：retainedBy.mainView > 0 的那一行。
     * 打开/新建走 ctx.uiWorkspace 服务（openSession / startSession），不抓 DOM。
     * ================================================================ */

    /**
     * `useWorkspaces` / `useSessions` 都是 SnapshotSelectorHook：
     * 签名为 `(selector, isEqual?) => Selected`，**必须传 selector**，无参调用会抛
     * `selector is not a function`。这里用稳定引用的恒等 selector 取整份快照。
     */
    function passthroughSnapshot(snapshot) { return snapshot }

    /** 宿主没注入 hook 时的兜底：给 selector 一个 null（= 没有工作区数据）。 */
    function emptySelectorHook(selector) { return selector(null) }

    /** 由 apply() 注入；组件里只调用这两个壳，拿不到服务时是空操作。 */
    let openSessionById = () => {}
    let startSessionFor = () => {}
    let archiveSessionById = () => {}
    let unarchiveSessionById = () => {}
    /** 由 apply() 注入：会话内容搜索（宿主 sessions.search）。 */
    let searchSessionsAction = () => Promise.resolve(null)
    /** 部署把 session-query 索引关掉时（openAt: never），不必每次再问一遍宿主。 */
    let hostSearchDisabled = false
    const SEARCH_DISABLED_NOTICE = '宿主内容索引未启用（session-query openAt=never）· 仅按标题匹配'

    /**
     * 本地标题匹配：宿主内容索引不可用时的兜底。
     * 只读已经拿到的 useSessions 快照，不发请求、不读磁盘。
     * @returns {Array<{ sessionId: string, snippet: string }>}
     */
    function localTitleMatches(sessionSnapshot, query) {
      const q = String(query || '').toLowerCase()
      if (q === '') return []
      const byId = sessionSnapshot && sessionSnapshot.byId ? sessionSnapshot.byId : {}
      const out = []
      for (const [id, row] of Object.entries(byId)) {
        if (!row || row.blank) continue
        const title = row.displayTitle || row.title || ''
        if (String(title).toLowerCase().includes(q)) {
          out.push({ sessionId: id, snippet: '' })
          if (out.length >= 20) break
        }
      }
      return out
    }

    /**
     * 把两个快照整理成级联菜单需要的数据。纯函数，便于自检。
     * @returns {{ hasWorkspaces: boolean, workspaces: Array<object>, currentSessionId: string | undefined, archivedSessions: Array<{ id: string, title: string }> }}
     */
    function cascadeModel(workspaceSnapshot, sessionSnapshot) {
      const items = workspaceSnapshot && Array.isArray(workspaceSnapshot.items) ? workspaceSnapshot.items : null
      const list = sessionSnapshot && sessionSnapshot.byId ? sessionSnapshot : { ids: [], byId: {} }
      const archived = new Set((workspaceSnapshot && workspaceSnapshot.archivedSessionIds) || [])
      const current = Object.values(list.byId).find(
        (row) => row && row.retainedBy && (row.retainedBy.mainView || 0) > 0)
      const currentSessionId = current ? current.id : undefined

      const workspaces = (items || []).map((ws) => {
        const sessions = []
        for (const id of ws.sessionIds || []) {
          const row = list.byId[id]
          if (!row) continue
          if (archived.has(id)) continue
          // 空白会话只有作为「当前会话」时才出现（与原生树的规则一致）
          if (row.blank && id !== currentSessionId) continue
          sessions.push({
            id,
            title: row.displayTitle || row.title || String(id),
            running: Boolean(row.running),
            active: id === currentSessionId,
            blank: Boolean(row.blank),
          })
        }
        return {
          id: ws.workspaceId,
          title: ws.title || ws.path || String(ws.workspaceId),
          sessions,
          active: sessions.some((s) => s.active),
        }
      })

      // 已归档会话：二级里单列一项，点开可恢复（unarchiveSession）
      const archivedSessions = []
      for (const id of (workspaceSnapshot && workspaceSnapshot.archivedSessionIds) || []) {
        const row = list.byId[id]
        archivedSessions.push({
          id,
          title: row ? (row.displayTitle || row.title || String(id)) : String(id),
        })
        if (archivedSessions.length >= 100) break
      }

      return { hasWorkspaces: items !== null, workspaces, currentSessionId, archivedSessions }
    }

    /* ================================================================ *
     * 样式（照抄 index.html；命名空间统一在 .sao-ui 下）
     * ================================================================ */
    const CSS = `
/* ================================================================ *
   SAO UI 字体（v31）：从本机 SAO Utils 安装目录读，不随插件分发。
   Host 的 /sao-ui-assets/font 找不到文件时返回 404，浏览器自动退回
   --latin 里的系统字体，不会白屏也不会卡住。
   ================================================================ */
@font-face{
  font-family:"SAO UI";
  src:url("${ROUTE}/font") format("opentype");
  font-display:swap;
  font-weight:400;
  font-style:normal}

html[${HIDE_ATTR}],[${HIDE_ATTR}],
/* 槽位锚点 [data-slot="sidebar"] 是 display:contents：它自己不生成盒子，
   opacity 对它无效，必须把隐身压到它的直接子元素（真正占位的那一列）上。 */
[${HIDE_ATTR}] > *{opacity:0 !important;pointer-events:none !important}

/* ================================================================ *
   壁纸 + UI 透明（html[data-sao-wall] 时生效，关掉即完全复原）
   - html：铺壁纸（fixed + cover）
   - body：只在**原生左栏那一条**压渐变压暗（v32）
     · 终点 = 原生左栏列的右边界（运行时量出来的 --sao-left-fade，
       默认 280px —— DSH 的 SIDEBAR_DEFAULT；用户拖过栏宽就跟着变）
     · 曲线是「先快后慢」：越靠近边界，每一像素减少的幅度越小，
       收尾是一条很长的柔和尾巴，不再在边界前突然掉光
   - 主题 token：大块底板改成半透明，卡片/菜单/输入框跟着透
   - 主要面板：backdrop blur 毛玻璃，强度 = 设置里的「壁纸虚化」
   ================================================================ */
html[data-sao-wall]{
  background:#05090f var(--sao-wallpaper,none) center center / cover no-repeat fixed !important}
/* v37：Wallpaper Engine 动态壁纸（视频）。垫在 z-index:-1 —— html 的 canvas 底色在它
   下面、body 的渐变压暗在它上面，和图片壁纸是同一层观感。
   注意不能用 position:absolute 挂 body：滚动容器会把它带走。 */
#sao-wall-video{position:fixed;inset:0;width:100%;height:100%;object-fit:cover;
  pointer-events:none;user-select:none;z-index:-1;background:#05090f}
html[data-sao-wall-video]{background-image:none !important}
/* v38：壁纸适配。创意工坊的 preview 是方形缩略图（150²~1200²），
   cover 会把它放大并裁掉一大截；contain/blur 走独立层，html 只留底色。
   blur = 中间完整显示 + 同一张图放大模糊当底（方图的默认）。 */
html[data-sao-wall][data-sao-fit="contain"],
html[data-sao-wall][data-sao-fit="blur"]{background-image:none !important}
html[data-sao-fit="contain"] #sao-wall-video,
html[data-sao-fit="blur"] #sao-wall-video{object-fit:contain}
#sao-wall-image{position:fixed;inset:0;pointer-events:none;user-select:none;z-index:-1;
  background-color:#05090f;background-position:center center;background-repeat:no-repeat;
  background-size:contain}
#sao-wall-blur{position:fixed;inset:-6%;pointer-events:none;user-select:none;z-index:-2;
  background-position:center center;background-repeat:no-repeat;background-size:cover;
  filter:blur(26px) saturate(112%) brightness(.62)}
/* v39：网页壁纸（WE 的 Web 类型）在跨源沙箱 iframe 里真跑。
   不吃鼠标事件，否则 DSH 的点击全被它吞掉。 */
#sao-wall-web{position:fixed;inset:0;width:100%;height:100%;border:0;z-index:-1;
  pointer-events:none;background:#05090f}
html[data-sao-wall-web]{background-image:none !important}
/* 左侧压暗带：0 → .25 → .5 → .75 → 1 的 alpha 依次是 .58/.33/.15/.04/0，
   每段的「每像素减幅」单调递减（约 0.0036 → 0.0026 → 0.0016 → 0.0006）。
   调参只改这五个 stops 与 --sao-left-fade 即可。 */
html[data-sao-wall] body{
  background:linear-gradient(90deg,
    rgba(4,10,18,.58) 0,
    rgba(4,10,18,.33) calc(var(--sao-left-fade,280px) * .25),
    rgba(4,10,18,.15) calc(var(--sao-left-fade,280px) * .5),
    rgba(4,10,18,.04) calc(var(--sao-left-fade,280px) * .75),
    rgba(4,10,18,0) var(--sao-left-fade,280px)) 0 0 / 100% 100% no-repeat !important;
  background-color:transparent !important;
  --dsw-alias-bg-base:rgba(7,15,26,.30) !important;
  --dsw-alias-bg-layer-1:rgba(12,24,38,.44) !important;
  --dsw-alias-bg-layer-2:rgba(9,19,31,.56) !important;
  --dsw-alias-bg-layer-3:rgba(7,15,26,.64) !important;
  --dsw-alias-bg-overlay:rgba(10,19,30,.78) !important;
  --dsw-alias-bg-mask-1:rgba(0,0,0,.42) !important;
  --dsw-specific-sidebar-fill:rgba(6,12,20,.34) !important;
  --dsw-specific-menu:rgba(12,22,34,.84) !important;
  --dsw-specific-input-major:rgba(10,20,32,.55) !important;
  --dsw-specific-bubble:rgba(22,44,70,.55) !important;
  --dsw-specific-selector:rgba(10,20,32,.60) !important;
}
/* 亮色主题下的壁纸层：不能再用上面那组暗色 token（否则去掉 body 的
   data-ds-dark-theme 后仍会被 !important 压回暗色）。 */
html[data-sao-wall] body:not([data-ds-dark-theme]){
  background:linear-gradient(90deg,
    rgba(238,245,251,.48) 0,
    rgba(238,245,251,.27) calc(var(--sao-left-fade,280px) * .25),
    rgba(238,245,251,.12) calc(var(--sao-left-fade,280px) * .5),
    rgba(238,245,251,.03) calc(var(--sao-left-fade,280px) * .75),
    rgba(238,245,251,0) var(--sao-left-fade,280px)) 0 0 / 100% 100% no-repeat !important;
  background-color:transparent !important;
  --dsw-alias-bg-base:rgba(250,252,254,.42) !important;
  --dsw-alias-bg-layer-1:rgba(252,253,255,.60) !important;
  --dsw-alias-bg-layer-2:rgba(250,252,254,.72) !important;
  --dsw-alias-bg-layer-3:rgba(246,250,253,.80) !important;
  --dsw-alias-bg-overlay:rgba(250,252,254,.88) !important;
  --dsw-alias-bg-mask-1:rgba(15,30,45,.24) !important;
  --dsw-specific-sidebar-fill:rgba(250,252,254,.62) !important;
  --dsw-specific-menu:rgba(250,252,254,.92) !important;
  --dsw-specific-input-major:rgba(252,253,255,.80) !important;
  --dsw-specific-bubble:rgba(228,240,250,.86) !important;
  --dsw-specific-selector:rgba(250,252,254,.84) !important;
}
/* 只给小面板加毛玻璃：对话区/浮窗卡片整块区域内加 backdrop-filter 会在
   侧栏开合、窗口缩放等布局动画里每帧重算模糊，直接卡顿，所以不放大面积模糊。 */
html[data-sao-wall] [data-slot="settings.section"],
html[data-sao-wall] [role="dialog"]{
  -webkit-backdrop-filter:blur(var(--sao-wall-blur,12px)) saturate(118%);
  backdrop-filter:blur(var(--sao-wall-blur,12px)) saturate(118%)}
/* 壁纸打开时左缘压暗可以轻一点（壁纸本身已经是视觉主角） */
html[data-sao-wall] .sao-ui .sao-scrim{opacity:.55}

/* ================================================================ *
   原生左栏的残留：列本身的底色与右边界去掉
   （[${HIDE_ATTR}] 只让子元素透明，列自己的 background/border 还在，
    看起来就是一条「DSH 原始边栏」的边界 —— JS 给列打标记后一起清掉）
   ================================================================ */
[data-sao-sidebar-col]{
  background:transparent !important;
  border-right:0 !important;
  box-shadow:none !important}

/* ================================================================ *
   顶部 40px 标题栏（Windows caption row）
   - .frame 与 .frame::before 都铺 --dsw-specific-sidebar-fill；插件接管后改透明，
     让壁纸/桌面直接透上来，只保留原生最小化/最大化/关闭按钮。
   - preload 会用一个隐藏探针读 --dsw-specific-sidebar-fill，把颜色发给
     BrowserWindow.setTitleBarOverlay；只把探针自身改透明，不动全局 token
     （TaskManager / Trajectory / Workspace 也在用这个 token）。
   ================================================================ */
html[data-windows-titlebar] #root *:has(> [data-rightbar-col]),
html[data-windows-titlebar] body > *:has(> [data-rightbar-col]){
  background:transparent !important}
html[data-windows-titlebar] #root *:has(> [data-rightbar-col])::before,
html[data-windows-titlebar] body > *:has(> [data-rightbar-col])::before{
  background:transparent !important}
/* preload 用 body 直下的隐藏 <span> 读 --dsw-specific-sidebar-fill，再经 IPC 把颜色
   发给 BrowserWindow.setTitleBarOverlay。要让三个原生窗口按钮背后的色块消失，
   必须把这颗探针的底色压成透明。
   ⚠️ v31 修：CSSOM 会把内联样式序列化成「visibility: hidden」（冒号后有空格），
   旧选择器 [style*="visibility:hidden"] 永远匹配不到 —— 这就是那圈暗色边界的来源。
   两种写法都写上，兼容不同浏览器的序列化差异。 */
html[data-windows-titlebar] body > span[style*="visibility:hidden"],
html[data-windows-titlebar] body > span[style*="visibility: hidden"]{
  background-color:transparent !important}
/* 顶部右侧的柔光过渡：即使 Electron 的 titleBarOverlay 只接受不透明色，
   这块渐变也会把窗口按钮区与页面背景接起来，不再是一条硬边色块。 */
.sao-ui .sao-cap-blend{position:fixed;right:0;top:0;width:340px;height:40px;pointer-events:none;
  background:linear-gradient(90deg,transparent 0%,rgba(4,10,18,.16) 45%,rgba(4,10,18,.34) 100%)}
.sao-ui[data-theme="light"] .sao-cap-blend{
  background:linear-gradient(90deg,transparent 0%,rgba(240,246,252,.22) 45%,rgba(240,246,252,.42) 100%)}
/* preload 注入的「应用 / 编辑」菜单栏：隐藏原来的顶部按钮，
   入口改由左侧 SAO 主菜单提供（插件内部仍然会移动它来锚定原生弹出菜单）。 */
html[data-sao-ui]:has(.sao-ui) div[data-windows-menu]{
  opacity:0 !important;
  visibility:hidden !important;
  pointer-events:none !important}

/* ================================================================ *
   界面材质变量：磨砂半透明（默认） / 透明
   - 宿主把暗色属性放在 <body data-ds-dark-theme> 上（不是 html！）
     所以亮色分支一律写 body:not([data-ds-dark-theme])，否则暗色下也会命中亮色
   ================================================================ */
html{
  --sao-win-bg:rgba(9,26,46,.55);
  --sao-win-line:rgba(127,208,255,.30);
  --sao-win-blur:12px;
  --sao-plate-bg:linear-gradient(180deg,rgba(10,26,44,.94),rgba(8,20,34,.70));
  --sao-plate-line:rgba(127,208,255,.16);
  --sao-ease:cubic-bezier(.165,.84,.44,1)}
html[data-sao-ui="clear"]{
  --sao-win-bg:rgba(7,16,28,.14);
  --sao-win-line:rgba(127,208,255,.42);
  --sao-win-blur:0px;
  --sao-plate-bg:linear-gradient(180deg,rgba(10,26,44,.52),rgba(8,20,34,.30))}
body:not([data-ds-dark-theme]){
  --sao-win-bg:rgba(244,249,253,.62);
  --sao-win-line:rgba(43,127,184,.32);
  --sao-plate-bg:linear-gradient(180deg,rgba(250,252,254,.94),rgba(232,240,247,.80));
  --sao-plate-line:rgba(43,127,184,.22)}
html[data-sao-ui="clear"] body:not([data-ds-dark-theme]){
  --sao-win-bg:rgba(250,252,255,.20);
  --sao-win-line:rgba(43,127,184,.44);
  --sao-plate-bg:linear-gradient(180deg,rgba(250,252,254,.60),rgba(232,240,247,.40))}

/* ================================================================ *
   浮窗：会话列 = 固定窗口（对齐原型 compare-sao-utils.html 的 .win）
   - 几何全是 CSS 变量：拖动/缩放只写变量，窗口与括号/手柄同一帧
   - 标题栏就是宿主自己的会话头（标题 + 视图页签 + 右侧按钮）
   ================================================================ */
html[data-sao-float] [data-sao-frame]{
  position:fixed !important;
  left:var(--sao-win-x,48px);
  top:var(--sao-win-y,48px);
  width:var(--sao-win-w,900px);
  height:var(--sao-win-h,700px);
  /* v33：宿主的 shell.overlay 层是 z-index:20 的独立堆叠上下文
     （.frame > .overlayLayer），覆盖层整层都在里面。会话窗/右栏必须排在它下面，
     否则右栏的标题条按钮会被右栏面板自己盖住（看得见、点不到）。
     顺序：会话窗 18 < 右栏 19 < 覆盖层 20。 */
  z-index:18;
  display:flex;
  flex-direction:column;
  box-sizing:border-box;
  margin:0;
  border:1px solid var(--sao-win-line);
  border-radius:4px;
  background:var(--sao-win-bg);
  -webkit-backdrop-filter:blur(var(--sao-win-blur)) saturate(112%);
  backdrop-filter:blur(var(--sao-win-blur)) saturate(112%);
  box-shadow:0 30px 70px rgba(0,0,0,.46),inset 0 0 60px rgba(24,72,110,.14);
  overflow:hidden;
  text-shadow:0 1px 3px rgba(0,0,0,.50);
  transition:border-color .2s,box-shadow .2s,background .2s}
html[data-sao-float] body:not([data-ds-dark-theme]) [data-sao-frame]{
  box-shadow:0 24px 56px rgba(20,40,60,.28),inset 0 0 60px rgba(255,255,255,.35);
  text-shadow:none}

/* 原生会话头 = 窗口标题栏：整条可拖，按钮/页签照常点 */
html[data-sao-float] [data-sao-frame] header{
  -webkit-app-region:no-drag;
  cursor:grab;
  user-select:none;
  background:var(--sao-plate-bg);
  border-bottom-color:var(--sao-plate-line) !important}
html[data-sao-float] [data-sao-frame] header:active{cursor:grabbing}
/* 标题前的 SAO 菱形点心 */
html[data-sao-float] [data-sao-frame] [data-conversation-header-leading]::after{
  content:"";
  display:block;
  width:5px;
  height:5px;
  flex:none;
  margin-left:6px;
  background:#7fd0ff;
  box-shadow:0 0 8px #7fd0ff;
  transform:rotate(45deg)}
html[data-sao-float] body:not([data-ds-dark-theme]) [data-sao-frame] [data-conversation-header-leading]::after{
  background:#2b7fb8;
  box-shadow:0 0 6px rgba(43,127,184,.7)}

/* 窗口按钮（— ✕ ⟲）：会话头里的 .sao-hbtns 与覆盖层里的 .sao-win-btn 共用外观 */
html[data-sao-float] .sao-hbtns{display:flex;align-items:center;gap:2px;margin:0 2px 0 8px}
html[data-sao-float] .sao-hbtns-lead{margin:0 2px 0 0}
html[data-sao-float] .sao-hbtn{width:20px;height:20px;display:flex;align-items:center;justify-content:center;
  padding:0;font-size:11px;line-height:1;font-family:"Segoe UI",system-ui,sans-serif;
  color:var(--dsw-alias-label-tertiary);background:none;border:1px solid transparent;
  border-radius:2px;cursor:pointer;transition:color .15s,border-color .15s,background .15s}
html[data-sao-float] .sao-hbtn:hover{color:#7fd0ff;border-color:rgba(127,208,255,.42);
  background:rgba(127,208,255,.12)}
html[data-sao-float] .sao-hbtn.close:hover{color:#ff8080;border-color:rgba(255,110,110,.5);
  background:rgba(255,80,80,.14)}
html[data-sao-float] .sao-hbtn svg{width:12px;height:12px;display:block}

/* ================================================================ *
   全局面板（「上下文洞察」这类 main 槽位面板）= 可拖动的浮动窗口（v31）
   - 宿主把面板渲染进 [data-slot="main"]，外面套 [data-global-panel]
   - 它没有会话头（没有标题栏可拖），所以由覆盖层补一条 SAO 标题条：
     给 centerCol 让出 36px 的 padding-top，条子画在这条空白上
   - 拖动 / ⟲ / — / ✕ 都在条子上；✕ = 关掉面板回到对话
   - 标记由客户端写在 <html data-sao-global>；:has 作为首帧兜底
   ================================================================ */
html[data-sao-global] [data-sao-frame],
html[data-sao-float] [data-sao-frame]:has([data-global-panel]){padding-top:36px}
html[data-sao-global] [data-sao-frame] > [data-global-panel],
html[data-sao-float] [data-sao-frame]:has([data-global-panel]) > [data-global-panel]{
  min-height:0 !important}
.sao-ui .sao-win-gbar{position:absolute;left:1px;right:1px;top:1px;height:34px;
  display:flex;align-items:center;gap:8px;padding:0 8px;
  pointer-events:auto;cursor:grab;user-select:none;
  border-radius:3px 3px 0 0;
  background:var(--sao-plate-bg);border-bottom:1px solid var(--sao-plate-line)}
.sao-ui .sao-win-gbar:active{cursor:grabbing}
.sao-ui .sao-win-gbar .sao-win-title{min-width:0;flex:0 1 auto;overflow:hidden;text-overflow:ellipsis}
.sao-ui .sao-win-gbar .sao-hbtns{margin-left:0}
/* 全局面板收起后：条子还在，内容被窗口高度裁掉 */
html[data-sao-float] [data-sao-frame]:has([data-global-panel]) > [data-global-panel] > *{
  min-height:0}

/* ================================================================ *
   浮动窗口的「收起」状态（v31）
   - 右栏：高度压到 34px 标题条，宿主内容 visibility:hidden（保留布局，避免
     dockkit 重新测量）；条子本身在覆盖层上，照常可点
   - 原生设置：同理压到 34px，宿主 dialog 的 overflow 必须锁住
   ================================================================ */
html[data-sao-rw-min] [data-sidebar-right-panel]{
  padding-top:0 !important;
  overflow:hidden !important;
  min-height:0 !important}
html[data-sao-rw-min] [data-sidebar-right-panel] > *{
  visibility:hidden !important;
  pointer-events:none !important}
html[data-sao-nset-min] [data-sao-set-native]{
  overflow:hidden !important;
  min-height:0 !important}
html[data-sao-nset-min] [data-sao-set-native] > *{
  visibility:hidden !important;
  pointer-events:none !important}
.sao-ui .sao-win-setn .sao-setn-min{position:absolute;left:23px;top:2px;z-index:2}

/* ================================================================ *
   v33：会话窗 ✕ = 隐藏窗口本身
   - 只 display:none 会话窗（宿主 centerCol）与覆盖层的窗框；
     prefs.float 与右栏 / 设置窗 / 原生设置窗都不动
   - 点左栏任意会话、新建会话，或从全局面板回到对话，都会自动取消隐藏
   ================================================================ */
html[data-sao-chat-hidden] [data-sao-frame],
html[data-sao-chat-hidden] .sao-ui .sao-win.sao-win-chat{display:none !important}

/* ================================================================ *
   右栏 = 独立浮动窗口
   - position:fixed + 自己的 x/y/w/h（--sao-rw-*），可拖动、可缩放
   - ⚠️ 绝不能用 translate / will-change / filter / backdrop-filter 移动它：
     它们会让面板成为 position:fixed 子元素的包含块，dockkit 拖出来的浮动页签
     会被钉在面板坐标系里并被 overflow:clip 裁掉（表现为「页签拉不出来」）
   ================================================================ */
html[data-sao-float] [data-sidebar-right-panel]{
  position:fixed !important;
  left:var(--sao-rw-x,calc(100vw - 450px));
  top:var(--sao-rw-y,44px);
  width:var(--sao-rw-w,440px) !important;
  height:var(--sao-rw-h,calc(100vh - 60px)) !important;
  right:auto !important;
  bottom:auto !important;
  /* v33：必须低于宿主 overlayLayer 的 z-index:20 —— 覆盖层的标题条（⟲ — ⛶ ✕）
     画在这个面板上面，32 会把整条按钮压到面板后面（看得到、点不到）。
     同时要高于会话窗（18），保持「右栏压在对话窗上」的层次。 */
  z-index:19;
  padding-top:34px;
  box-sizing:border-box !important;
  /* 窗口不能被裁：dockkit 的浮动页签是面板子元素，宿主面板默认 overflow:clip
     会把它们裁在窗口边界内（表现为「浮窗只能在右栏范围内」）。 */
  overflow:visible !important;
  border:1px solid var(--sao-win-line);
  border-radius:4px;
  background:var(--sao-win-bg);
  box-shadow:0 26px 60px rgba(0,0,0,.50),inset 0 0 40px rgba(24,72,110,.16);
  opacity:0;
  visibility:hidden;
  pointer-events:none;
  transition:opacity .16s ease,visibility 0s linear .16s}
html[data-sao-float] [data-sidebar-right-panel][data-sidebar-right-open]{
  opacity:1;
  visibility:visible;
  pointer-events:auto;
  transition:opacity .18s var(--sao-ease),visibility 0s;
  animation:saoRightDrop .26s var(--sao-ease) both}
@keyframes saoRightDrop{
  /* 只动 opacity：transform / translate 会让面板变成 fixed 的包含块，
     从面板里拖出来的浮动页签就会被钉回右栏。 */
  from{opacity:0}
  to{opacity:1}}
/* 面板里一旦有浮动页签，就别再裁切内容：正常情况 fixed 页签会自己逃出 overflow，
   但有祖先把包含块钉住时，至少不要再被 clip 掉一半。 */
html[data-sao-float] [data-sidebar-right-panel]:has([data-dockkit-float]){
  overflow:visible !important}
/* 全屏：还给宿主（满视口、无窗框），标题条也隐藏 */
html[data-sao-float] [data-sidebar-right-panel="fullscreen"]{
  left:0 !important;
  top:0 !important;
  width:100vw !important;
  height:100vh !important;
  padding-top:0;
  border:0;
  border-radius:0}
/* 停掉宿主的 translateX 滑入：可见性/定位改由上面的 opacity + 动画负责 */
html[data-sao-float] [data-sidebar-right-panel] [data-dockkit-host="dock"],
html[data-sao-float] [data-sidebar-right-panel] [data-dockkit-empty],
html[data-sao-float] [data-sidebar-right-panel] [data-dockkit-divider]{
  transform:none !important;
  transition:none !important}
/* 标题条底板（内容由覆盖层的 .sao-win-rbar 画） */
html[data-sao-float] [data-sidebar-right-panel]::before{content:"";position:absolute;left:0;right:0;top:0;height:34px;
  z-index:2;pointer-events:none;border-radius:3px 3px 0 0;
  background:var(--sao-plate-bg);
  border-bottom:1px solid var(--sao-plate-line)}

/* dockkit 拖出来的浮动页签（context/文件/变更…）：同样套 SAO 窗框，
   它们本身就是 position:fixed 的独立窗口，拖动/缩放由 dockkit 自己管。 */
html[data-sao-float] [data-dockkit-float]{
  border:1px solid var(--sao-win-line);
  border-radius:4px;
  background:var(--sao-win-bg);
  box-shadow:0 26px 60px rgba(0,0,0,.50),inset 0 0 30px rgba(24,72,110,.14);
  overflow:hidden}
html[data-sao-float] [data-dockkit-float-grip]{
  background:var(--sao-plate-bg);
  border-bottom:1px solid var(--sao-plate-line);
  cursor:grab;
  user-select:none;
  -webkit-app-region:no-drag}
html[data-sao-float] [data-dockkit-float-grip]:active{cursor:grabbing}
html[data-sao-float] [data-dockkit-float-resize]{
  background:linear-gradient(135deg,transparent 52%,rgba(127,208,255,.45) 52%);
  border-bottom-right-radius:4px}


/* ---- 覆盖层里的窗口外壳：四角括号 + 缩放手柄 ---- */
.sao-ui .sao-win{position:fixed;z-index:6;pointer-events:none;box-sizing:border-box;
  left:var(--sao-win-x,48px);top:var(--sao-win-y,48px);
  width:var(--sao-win-w,900px);height:var(--sao-win-h,700px);
  border-radius:4px}
.sao-ui .sao-win.sao-win-right{z-index:7;
  left:var(--sao-rw-x,calc(100vw - 450px));top:var(--sao-rw-y,44px);
  width:var(--sao-rw-w,440px);height:var(--sao-rw-h,calc(100vh - 60px))}
.sao-ui .sao-win.sao-win-set{left:var(--sao-set-x,120px);top:var(--sao-set-y,90px);
  width:var(--sao-set-w,680px);height:var(--sao-set-h,580px);z-index:8}
.sao-ui .sao-win::before,.sao-ui .sao-win::after{content:"";position:absolute;width:16px;height:16px;
  pointer-events:none;opacity:.7;transition:opacity .2s}
.sao-ui .sao-win::before{left:-1px;top:-1px;border-left:2px solid var(--accent);border-top:2px solid var(--accent)}
.sao-ui .sao-win::after{right:-1px;bottom:-1px;border-right:2px solid var(--accent);border-bottom:2px solid var(--accent)}
/* 右栏标题条：左上角还原按钮 + 菱形 + 名称，整条可拖。
   ⚠️ 这里只做视觉：不拦截指针（pointer-events:none），拖动由文档级监听在「面板顶部 34px 空条」上发起。
   否则这条 33px 的覆盖层会盖住宿主标签栏 / dockkit 浮窗的标题条 —— 表现为
   「浮窗拉不出去、也拖不动」。按钮单独恢复可点。 */
.sao-ui .sao-win-rbar{position:absolute;left:1px;right:1px;top:1px;height:33px;
  display:flex;align-items:center;gap:8px;padding:0 8px 0 8px;
  pointer-events:none;cursor:grab;user-select:none;border-radius:3px 3px 0 0}
.sao-ui .sao-win-rbar .sao-win-btn{pointer-events:auto}

/* ================================================================ *
   原生 DSH 设置 = 可拖动 / 可缩放的浮动窗口
   - 目标：body 直下的 div[role="dialog"][data-shortcut-modal="settings"]
   - 去掉全屏遮罩与 flex 居中，几何交给 --sao-setn-*
   ================================================================ */
html[data-sao-float] [data-sao-set-native]{
  position:fixed !important;
  left:var(--sao-setn-x,140px);
  top:var(--sao-setn-y,100px);
  width:var(--sao-setn-w,880px) !important;
  height:var(--sao-setn-h,640px) !important;
  max-width:none !important;
  max-height:none !important;
  margin:0 !important;
  transform:none !important;
  box-sizing:border-box !important;
  border:1px solid var(--sao-win-line);
  border-radius:4px;
  /* 设置页文字用的是宿主 token，底板必须够实，别让后面的对话透上来 */
  background:rgb(9,23,39) !important;
  background-image:none !important;
  box-shadow:0 30px 70px rgba(0,0,0,.55),inset 0 0 60px rgba(24,72,110,.16);
  overflow:hidden;
  pointer-events:auto !important}
body:not([data-ds-dark-theme]) [data-sao-set-native]{
  background:rgb(250,252,254) !important;
  box-shadow:0 24px 56px rgba(20,40,60,.28),inset 0 0 60px rgba(255,255,255,.35)}
html[data-sao-float] div[role="presentation"]:has(> [data-sao-set-native]){
  background:none !important;
  display:block !important;
  pointer-events:none !important}
html[data-sao-float] div[role="presentation"]:has(> [data-sao-set-native]) > div[aria-hidden="true"]{
  display:none !important}
/* 覆盖层上的 SAO 窗框 / ⟲ / 缩放手柄 */
.sao-ui .sao-win.sao-win-setn{
  left:var(--sao-setn-x,140px);top:var(--sao-setn-y,100px);
  width:var(--sao-setn-w,880px);height:var(--sao-setn-h,640px);z-index:9}
.sao-ui .sao-win-setn .sao-win-btn{pointer-events:auto}
.sao-ui .sao-win-setn .sao-setn-restore{position:absolute;left:2px;top:2px;z-index:2}

/* ================================================================ *
   右栏的 dockkit 浮动页签必须相对视口定位
   - [data-dockkit-float] 是 position:fixed 的视口坐标窗口
   - 祖先上任何 transform / filter / backdrop-filter / contain / will-change
     都会把它钉进祖先坐标系（「拉出来还待在右栏里」）
   ================================================================ */
html[data-sao-float] [data-rightbar-col]:has([data-dockkit-float]),
html[data-sao-float] [data-sidebar-right-panel]:has([data-dockkit-float]),
html[data-sao-float] [data-dockkit-host]:has([data-dockkit-float]),
html[data-sao-float] [data-dockkit-content]:has([data-dockkit-float]),
html[data-sao-float] [data-dockkit-pane]:has([data-dockkit-float]),
html[data-sao-float] body:has([data-dockkit-float]) #root,
html[data-sao-float] body:has([data-dockkit-float]) #root > *{
  transform:none !important;
  translate:none !important;
  rotate:none !important;
  scale:none !important;
  filter:none !important;
  -webkit-filter:none !important;
  backdrop-filter:none !important;
  -webkit-backdrop-filter:none !important;
  perspective:none !important;
  contain:none !important;
  container-type:normal !important;
  content-visibility:visible !important;
  clip-path:none !important;
  will-change:auto !important}

/* ================================================================ *
   账号菜单静默门闩：程序化点「意见反馈 / 退出登录」时，原生 portal 菜单
   不能先闪一下。菜单仍在 DOM 里（仍可 .click()），只是不可见。
   ================================================================ */
html[data-sao-account-silent] [role="menu"]{
  opacity:0 !important;
  visibility:hidden !important;
  transition:none !important;
  animation:none !important}

/* 缩放手柄：右边/下边/右下角（上沿是标题栏，留给拖动） */
.sao-ui .sao-win-rh{position:absolute;pointer-events:auto;background:transparent;
  border-radius:2px;transition:background .12s}
.sao-ui .sao-win-rh:hover{background:rgba(127,208,255,.22)}
.sao-ui .sao-win-rh.e{right:-4px;top:52px;bottom:8px;width:8px;cursor:ew-resize}
.sao-ui .sao-win-rh.w{left:-4px;top:52px;bottom:8px;width:8px;cursor:ew-resize}
.sao-ui .sao-win-rh.s{bottom:-4px;left:8px;right:8px;height:8px;cursor:ns-resize}
.sao-ui .sao-win-rh.se{right:-4px;bottom:-4px;width:16px;height:16px;cursor:nwse-resize;
  border-right:2px solid rgba(127,208,255,.45);border-bottom:2px solid rgba(127,208,255,.45)}

/* 自绘窗口（SAO 设置）：底板 + 标题栏 + 可滚动内容 */
.sao-ui .sao-win.sao-win-shell{pointer-events:auto;display:flex;flex-direction:column;overflow:hidden;
  color:var(--ink);
  background:rgba(8,20,34,.94);
  border:1px solid rgba(127,208,255,.30);
  -webkit-backdrop-filter:blur(var(--sao-win-blur)) saturate(112%);
  backdrop-filter:blur(var(--sao-win-blur)) saturate(112%);
  box-shadow:0 30px 70px rgba(0,0,0,.55),inset 0 0 60px rgba(24,72,110,.16);
  transition:background .2s}
html[data-sao-ui="clear"] .sao-ui .sao-win.sao-win-shell{
  background:rgba(8,20,34,.62)}
body:not([data-ds-dark-theme]) .sao-ui .sao-win.sao-win-shell{
  background:rgba(250,252,254,.96);border-color:rgba(43,127,184,.32);
  box-shadow:0 26px 60px rgba(20,40,60,.28)}
html[data-sao-ui="clear"] body:not([data-ds-dark-theme]) .sao-ui .sao-win.sao-win-shell{
  background:rgba(250,252,254,.66)}
.sao-ui .sao-win-head{position:relative;flex:0 0 auto;height:40px;
  display:flex;align-items:center;gap:8px;padding:0 8px 0 12px;
  cursor:grab;user-select:none;
  background:linear-gradient(180deg,rgba(10,26,44,.96),rgba(8,20,34,.72));
  border-bottom:1px solid rgba(127,208,255,.16)}
.sao-ui .sao-win-head:active{cursor:grabbing}
body:not([data-ds-dark-theme]) .sao-ui .sao-win-head{
  background:linear-gradient(180deg,rgba(250,252,254,.96),rgba(232,240,247,.80));
  border-bottom-color:rgba(43,127,184,.22)}
.sao-ui .sao-win-grip{flex:0 0 auto;width:24px;height:3px;border-radius:2px;
  background:linear-gradient(90deg,var(--accent),rgba(127,208,255,.12));opacity:.7}
.sao-ui .sao-win-dot{flex:0 0 auto;width:5px;height:5px;background:var(--accent);
  box-shadow:0 0 8px var(--accent);transform:rotate(45deg)}
.sao-ui .sao-win-title{font-family:var(--latin);font-size:10px;letter-spacing:.20em;
  color:var(--accent);white-space:nowrap}
.sao-ui .sao-win-sub{min-width:0;font-size:12px;color:var(--ink-dim);white-space:nowrap;
  overflow:hidden;text-overflow:ellipsis}
.sao-ui .sao-win-sp{flex:1}
.sao-ui .sao-win-btn{flex:0 0 auto;display:flex;align-items:center;justify-content:center;
  width:18px;height:18px;padding:0;font-size:11px;line-height:1;
  /* 窗口按钮里有 — ▢ ⛶ 这类符号：SAO UI 字体不带这些字形（会渲染成豆腐块），
     所以这里固定用系统 UI 字体，不跟 --latin 走。 */
  font-family:"Segoe UI",system-ui,sans-serif;
  color:var(--ink-faint);background:none;border:1px solid transparent;border-radius:2px;
  cursor:pointer;transition:color .15s,border-color .15s,background .15s}
.sao-ui .sao-win-btn:hover{color:var(--accent);border-color:var(--line);background:rgba(127,208,255,.12)}
.sao-ui .sao-win-btn.close:hover{color:#ff8080;border-color:rgba(255,110,110,.5);background:rgba(255,80,80,.14)}
.sao-ui .sao-win-btn svg{width:12px;height:12px;display:block}
/* 亮色宿主下，覆盖层里的文字/强调色跟着亮底走（否则浅色底 + 浅色字看不清） */
body:not([data-ds-dark-theme]) .sao-ui .sao-win-title{color:#2b7fb8}
body:not([data-ds-dark-theme]) .sao-ui .sao-win-dot{background:#2b7fb8;box-shadow:0 0 6px rgba(43,127,184,.7)}
body:not([data-ds-dark-theme]) .sao-ui .sao-win-btn{color:#5b6b7a}
body:not([data-ds-dark-theme]) .sao-ui .sao-win-grip{
  background:linear-gradient(90deg,#2b7fb8,rgba(43,127,184,.12))}
/* 设置窗本体：底色跟宿主明暗，文字也跟着换（不能只跟插件自己的明暗偏好） */
.sao-ui .sao-win.sao-win-shell{color:#dcecf8}
body:not([data-ds-dark-theme]) .sao-ui .sao-win.sao-win-shell{color:#1f2328}
body:not([data-ds-dark-theme]) .sao-ui .sao-win.sao-win-shell .sao-seg button.on{
  color:#2b7fb8;border-color:#2b7fb8;background:rgba(43,127,184,.16)}
body:not([data-ds-dark-theme]) .sao-ui .sao-win.sao-win-shell .sao-ok{color:#1e7a44}
body:not([data-ds-dark-theme]) .sao-ui .sao-win.sao-win-shell .sao-warn{color:#a35f00}
body:not([data-ds-dark-theme]) .sao-ui .sao-win.sao-win-shell .sao-seg button{
  background:rgba(43,127,184,.06);border-color:rgba(43,127,184,.24)}
body:not([data-ds-dark-theme]) .sao-ui .sao-win.sao-win-shell .sao-dir-btn,
body:not([data-ds-dark-theme]) .sao-ui .sao-win.sao-win-shell .sao-dir-input{
  background:rgba(43,127,184,.06);border-color:rgba(43,127,184,.24);color:inherit}
.sao-ui .sao-win-body{flex:1;min-height:0;overflow-y:auto;padding:4px 18px 16px;color:inherit}
.sao-ui .sao-win-body::-webkit-scrollbar{width:6px}
.sao-ui .sao-win-body::-webkit-scrollbar-thumb{background:rgba(127,208,255,.28)}
.sao-ui .sao-set-native{margin-top:10px}
.sao-ui .sao-diag{margin:0;padding:10px 12px;max-height:280px;overflow:auto;white-space:pre-wrap;
  word-break:break-word;font-family:Consolas,ui-monospace,monospace;font-size:11px;line-height:1.5;
  color:var(--ink);background:rgba(4,10,18,.55);border:1px solid rgba(127,208,255,.22);border-radius:2px}
.sao-ui .sao-set-note code{font-family:Consolas,ui-monospace,monospace;font-size:11px;
  color:var(--accent)}



/* ================================================================ *
   对话流里的 SAO HUD：任务条（QUEST）
   数据来自会话的 todos 投影，写在 ${SEL.chatFlow} 的 data-sao-quest 上，
   这里用 attr() 直接画 —— 不插 DOM、不接管消息渲染。
   ================================================================ */
${SEL.chatFlow}[data-sao-quest]:not([data-sao-quest=""])::before{
  content:attr(data-sao-quest);
  display:block;margin:0 0 10px;padding:8px 12px 8px 11px;
  font-family:"Segoe UI",system-ui,sans-serif;font-size:10.5px;letter-spacing:.10em;line-height:1.4;
  color:rgba(220,236,248,.90);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;
  background:linear-gradient(90deg,rgba(10,30,50,.88),rgba(8,20,34,.32));
  border-left:2px solid #eba601;border-radius:1px;
  text-shadow:0 1px 3px rgba(0,0,0,.5)}
body[data-ds-dark-theme] ${SEL.chatFlow}[data-sao-quest]:not([data-sao-quest=""])::before{
  color:rgba(220,236,248,.90)}
body:not([data-ds-dark-theme]) ${SEL.chatFlow}[data-sao-quest]:not([data-sao-quest=""])::before{
  color:#20303c;background:linear-gradient(90deg,rgba(248,251,254,.94),rgba(232,240,247,.6));
  border-left-color:#b07800;text-shadow:none}

.sao-ui{position:fixed;inset:0;z-index:2147483000;pointer-events:none;
  font-family:"Microsoft YaHei UI","PingFang SC","Noto Sans SC",system-ui,sans-serif;
  --latin:"SAO UI","Segoe UI",system-ui,sans-serif;
  --accent:#7fd0ff;--ink:#dcecf8;--ink-dim:#93b0c7;--ink-faint:#5f7c92;
  --line:rgba(127,208,255,.30);--shadow:rgba(0,0,0,.55);
  --item-a:rgba(18,42,66,.92);--item-b:rgba(6,16,27,.95);
  /* 左侧菜单的高亮跟 prototype/compare-sao-utils.html 对齐：青蓝（var(--accent)），
     不是 index.html 后期那版琥珀。--btn-hi 就是它的悬停底色。 */
  --menu:#7fd0ff;--menu-ink:#dff4ff;
  --btn-hi:rgba(62,150,220,.55);
  --ease-out-quart:cubic-bezier(.165,.84,.44,1)}
.sao-ui[data-theme="light"]{
  --accent:#2b7fb8;--ink:#1f2328;--ink-dim:#4c5560;--ink-faint:#7b858f;
  --line:rgba(60,70,80,.30);--shadow:rgba(20,30,40,.24);
  --item-a:rgba(250,252,254,.95);--item-b:rgba(228,238,246,.96);
  --menu:#2b7fb8;--menu-ink:#1d5d88;
  --btn-hi:rgba(255,255,255,.98)}
.sao-ui [hidden]{display:none !important}
/* 浮层自身不吃事件，只有可交互的子孙吃 */
.sao-ui > *{pointer-events:auto}
.sao-ui .sao-scrim,.sao-ui .sao-hint,.sao-ui .sao-danger-vignette,
.sao-ui .sao-cap-blend,.sao-ui .sao-clock,.sao-ui .sao-hp,.sao-ui .sao-cap{pointer-events:none}

/* 左侧压暗，保证浮层可读（只压到原生左栏边界，不盖整个应用）。
   v32：宽度跟 --sao-left-fade 走，alpha 也是「先快后慢」的尾巴。 */
.sao-ui .sao-scrim{position:absolute;left:0;top:0;bottom:0;
  width:var(--sao-left-fade,280px);pointer-events:none;
  background:linear-gradient(90deg,
    rgba(4,11,20,.52) 0%,
    rgba(4,11,20,.30) 25%,
    rgba(4,11,20,.14) 50%,
    rgba(4,11,20,.04) 75%,
    transparent 100%)}
.sao-ui[data-theme="light"] .sao-scrim{
  background:linear-gradient(90deg,
    rgba(240,246,252,.50) 0%,
    rgba(240,246,252,.28) 25%,
    rgba(240,246,252,.13) 50%,
    rgba(240,246,252,.04) 75%,
    transparent 100%)}

.sao-ui .sao-left{position:absolute;left:26px;top:0;bottom:0;z-index:10;display:flex;align-items:center;
  gap:14px;pointer-events:none}
.sao-ui .sao-left > *{pointer-events:auto}

/* ---- 主钮 / 一级圆钮：圆形 + 细白描边 + 琥珀激活 ---- */
.sao-main{position:relative;flex:0 0 auto;width:64px;height:64px;border:0;padding:0;background:none;
  cursor:pointer;filter:drop-shadow(0 6px 16px rgba(0,0,0,.45))}
.sao-main .sao-skin,.sao-btn .sao-skin{position:absolute;inset:0;border-radius:50%;
  background:radial-gradient(circle at 50% 34%,rgba(251,251,251,.18),transparent 62%),
             linear-gradient(180deg,rgba(26,31,38,.94),rgba(11,14,18,.96));
  border:1.5px solid rgba(251,251,251,.62);
  box-shadow:0 0 14px rgba(251,251,251,.10),inset 0 0 16px rgba(251,251,251,.07);
  transition:border-color .16s,background .16s,box-shadow .16s}
.sao-main:hover .sao-skin,.sao-main.open .sao-skin,
.sao-btn:hover .sao-skin,.sao-btn.active .sao-skin{
  border-color:rgba(127,208,255,.85);
  background:linear-gradient(160deg,rgba(72,148,202,.96),rgba(16,50,80,.98));
  box-shadow:0 0 22px rgba(127,208,255,.45),inset 0 0 26px rgba(110,200,255,.45)}
.sao-ui[data-theme="light"] .sao-main .sao-skin,
.sao-ui[data-theme="light"] .sao-btn .sao-skin{
  background:radial-gradient(circle at 50% 34%,rgba(255,255,255,.90),transparent 62%),
             linear-gradient(180deg,rgba(253,253,252,.96),rgba(226,229,233,.96));
  border-color:rgba(60,70,80,.45);
  box-shadow:0 0 12px rgba(80,90,100,.12),inset 0 0 14px rgba(255,255,255,.5)}
.sao-ui[data-theme="light"] .sao-main:hover .sao-skin,
.sao-ui[data-theme="light"] .sao-main.open .sao-skin,
.sao-ui[data-theme="light"] .sao-btn:hover .sao-skin,
.sao-ui[data-theme="light"] .sao-btn.active .sao-skin{
  border-color:rgba(43,127,184,.70);
  background:linear-gradient(160deg,rgba(206,232,250,.98),rgba(158,204,236,.98));
  box-shadow:0 0 18px rgba(43,127,184,.35),inset 0 0 24px rgba(90,170,225,.35)}

/* ---- 图标：默认 .86，hover 实心 + 主题色发光 + 放大 ---- */
.sao-glyph,.sao-ico{position:absolute;inset:0;margin:auto;width:30px;height:30px;
  display:flex;align-items:center;justify-content:center;color:var(--ink);opacity:.86;
  transition:opacity .16s,filter .16s,transform .16s}
.sao-glyph svg,.sao-ico svg{width:26px;height:26px;display:block}
.sao-main:hover .sao-glyph,.sao-main.open .sao-glyph,
.sao-btn:hover .sao-ico,.sao-btn.active .sao-ico{
  opacity:1;color:#f2f9ff;filter:drop-shadow(0 0 7px var(--accent));transform:scale(1.06)}
.sao-main.open .sao-glyph{transform:rotate(90deg)}
.sao-ui[data-theme="light"] .sao-glyph,.sao-ui[data-theme="light"] .sao-ico{color:#25303a}
.sao-ui[data-theme="light"] .sao-main:hover .sao-glyph,
.sao-ui[data-theme="light"] .sao-main.open .sao-glyph,
.sao-ui[data-theme="light"] .sao-btn:hover .sao-ico,
.sao-ui[data-theme="light"] .sao-btn.active .sao-ico{color:#25303a;filter:drop-shadow(0 0 6px rgba(43,127,184,.55))}
.sao-main:focus-visible,.sao-btn:focus-visible{outline:2px solid var(--accent);outline-offset:4px;border-radius:50%}

/* ---- 一级菜单列 ---- */
.sao-lv1{display:flex;flex-direction:column;gap:6px;opacity:0;visibility:hidden;
  transition:opacity .4s ease,visibility .4s}
.sao-lv1.on{opacity:1;visibility:visible}
.sao-btn{position:relative;width:64px;height:64px;border:0;padding:0;background:none;cursor:pointer;
  filter:drop-shadow(0 5px 14px rgba(0,0,0,.45));opacity:0;transform:translateY(-70px)}
.sao-lv1.on .sao-btn{animation:saoDrop .2s var(--ease-out-quart) forwards;animation-delay:var(--sao-delay,0ms)}
@keyframes saoDrop{from{opacity:0;transform:translateY(-70px)}to{opacity:1;transform:translateY(0)}}
/* 选中态只靠圆钮的蓝色高亮（compare-sao-utils 没有左侧竖条） */

/* ---- 悬停标题气泡 ---- */
.sao-cap{position:absolute;left:178px;padding:5px 11px;font-size:11px;line-height:1.2;
  letter-spacing:.04em;color:var(--ink);background:rgba(5,14,24,.86);
  border-left:2px solid var(--accent);white-space:nowrap;pointer-events:none}
.sao-ui[data-theme="light"] .sao-cap{background:rgba(248,251,254,.9);color:#1f2328}

/* 未找到边栏时的提示 */
.sao-hint{position:absolute;left:104px;top:50%;transform:translateY(-50%);max-width:270px;
  padding:10px 14px;font-size:12px;line-height:1.7;color:var(--ink-dim);
  background:rgba(5,14,24,.9);border-left:2px solid #ffd479;pointer-events:none}

/* ---- 二级 / 三级级联：工作区 → 会话（182×46，图标 26，左内距 35） ---- */
.sao-ui .sao-lv2,.sao-ui .sao-lv3{position:absolute;left:176px;display:flex;flex-direction:column;
  width:182px;z-index:12;opacity:0;visibility:hidden;pointer-events:none;
  max-height:calc(100vh - 120px);overflow-y:auto;overflow-x:hidden;overscroll-behavior:contain;
  transition:opacity .18s ease,visibility .18s}
.sao-ui .sao-lv3{left:348px}
.sao-ui .sao-lv2.on,.sao-ui .sao-lv3.on{opacity:1;visibility:visible;pointer-events:auto}
.sao-ui .sao-lv2-cap{font-family:var(--latin);font-size:9.5px;letter-spacing:.20em;color:var(--menu);
  padding:0 0 5px 5px;text-transform:uppercase;white-space:nowrap;opacity:.95}

.sao-ui .sao-item{position:relative;display:flex;align-items:center;gap:9px;width:100%;height:46px;
  margin-bottom:-2px;padding:0 24px 0 35px;border:0;text-align:left;cursor:pointer;
  color:var(--ink);background:linear-gradient(150deg,var(--item-a),var(--item-b));
  box-shadow:inset 0 0 0 1px rgba(127,208,255,.16),0 4px 10px rgba(0,0,0,.22);
  transition:background .16s,box-shadow .16s}
.sao-ui .sao-item:hover,.sao-ui .sao-item.selected,.sao-ui .sao-item.active{
  background:linear-gradient(150deg,var(--btn-hi),var(--item-a));
  box-shadow:inset 0 0 0 1px rgba(127,208,255,.45),0 4px 12px rgba(0,0,0,.24)}
.sao-ui[data-theme="light"] .sao-item{
  box-shadow:inset 0 0 0 1px rgba(43,127,184,.18),0 3px 8px rgba(20,40,60,.10)}
.sao-ui[data-theme="light"] .sao-item:hover,
.sao-ui[data-theme="light"] .sao-item.selected,
.sao-ui[data-theme="light"] .sao-item.active{
  background:linear-gradient(150deg,var(--btn-hi),var(--item-a));
  box-shadow:inset 0 0 0 1px rgba(43,127,184,.45),0 3px 10px rgba(20,40,60,.12)}
.sao-ui .sao-item-ico{width:24px;height:24px;flex:0 0 auto;display:flex;align-items:center;
  justify-content:center;color:var(--ink-dim);opacity:.9}
.sao-ui .sao-item-ico svg{width:22px;height:22px}
.sao-ui .sao-item:hover .sao-item-ico,.sao-ui .sao-item.selected .sao-item-ico,
.sao-ui .sao-item.active .sao-item-ico{color:#f2f9ff;opacity:1;transform:scale(1.05)}
.sao-ui[data-theme="light"] .sao-item:hover .sao-item-ico,
.sao-ui[data-theme="light"] .sao-item.selected .sao-item-ico,
.sao-ui[data-theme="light"] .sao-item.active .sao-item-ico{color:#25303a}
.sao-ui .sao-item-txt{flex:1;min-width:0;font-size:13.5px;line-height:1.15;
  white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.sao-ui .sao-item:hover .sao-item-txt,.sao-ui .sao-item.selected .sao-item-txt,
.sao-ui .sao-item.active .sao-item-txt{color:var(--accent)}
.sao-ui .sao-item-count{font-family:var(--latin);font-size:9.5px;letter-spacing:.08em;
  color:var(--ink-faint);flex:0 0 auto}
.sao-ui .sao-item-arrow{position:absolute;right:9px;top:50%;margin-top:-4px;width:0;height:0;
  border-left:4px solid var(--menu);border-top:4px solid transparent;border-bottom:4px solid transparent;
  opacity:.85}
.sao-ui .sao-item-run{width:6px;height:6px;border-radius:50%;flex:0 0 auto;background:#8ee6a8;
  box-shadow:0 0 6px rgba(142,230,168,.9);animation:saoRunPulse 1.6s ease-in-out infinite}
@keyframes saoRunPulse{50%{opacity:.35}}
.sao-ui .sao-item-now{flex:0 0 auto;font-family:var(--latin);font-size:8.5px;letter-spacing:.14em;
  color:var(--menu-ink);border:1px solid rgba(127,208,255,.5);padding:1px 4px;border-radius:1px}
.sao-ui .sao-item-empty{pointer-events:none;opacity:.55;font-size:12px;justify-content:center;
  padding:0 12px;letter-spacing:.06em}
.sao-ui .sao-item-new{color:var(--menu-ink)}
.sao-ui .sao-item-new .sao-item-ico{color:var(--menu-ink);opacity:1}

/* 搜索模式：二级加宽成「输入框 + 命中列表」 */
.sao-ui .sao-lv2.sao-search{width:300px}
/* 设置二级菜单：条目带「DSH / 插件」尾注，比工作区宽一点 */
.sao-ui .sao-lv2.sao-lv2-settings{width:222px}
.sao-ui .sao-search-input{width:100%;box-sizing:border-box;margin:0 0 6px;padding:7px 9px;font-size:12px;
  color:var(--ink);background:rgba(6,16,27,.82);border:1px solid rgba(127,208,255,.32);border-radius:2px;
  outline:0;transition:border-color .15s,box-shadow .15s}
.sao-ui .sao-search-input:focus{border-color:rgba(127,208,255,.65);box-shadow:0 0 0 1px rgba(127,208,255,.20)}
.sao-ui .sao-search-input::placeholder{color:var(--ink-faint)}
.sao-ui .sao-search-item{display:flex;flex-direction:column;align-items:flex-start;justify-content:center;gap:2px;
  height:auto;min-height:46px;padding:6px 10px 6px 12px}
.sao-ui .sao-search-main{max-width:100%;font-size:13px;color:var(--ink);
  white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.sao-ui .sao-search-sub{max-width:100%;font-size:11px;line-height:1.4;color:var(--ink-dim);
  white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.sao-ui .sao-search-item:hover .sao-search-main{color:var(--menu-ink)}
.sao-ui .sao-search-note{font-size:10px;line-height:1.5;color:var(--menu-ink);opacity:.85;
  padding:0 2px 6px;letter-spacing:.01em}
/* 有子菜单的一级圆钮：右侧小三角提示 */
.sao-ui .sao-btn.has-sub::before{content:"";position:absolute;right:-5px;top:50%;margin-top:-3px;
  width:0;height:0;border-left:4px solid var(--menu);border-top:3px solid transparent;
  border-bottom:3px solid transparent;opacity:.7}

/* ================================================================
   血条：两种形态（贴图 / 纯 CSS），由 data-hp 切换
   ================================================================ */
.sao-ui .sao-hp{position:absolute;left:26px;bottom:22px;filter:drop-shadow(0 6px 18px var(--shadow))}
.sao-ui .sao-hp-main{position:relative;width:358px;height:62px}
.sao-ui .sao-hp-extra{position:relative;width:218px;height:42px;margin-top:-8px}
.sao-ui .sao-hp-label{position:absolute;font-family:var(--latin);letter-spacing:.10em;color:var(--ink)}

/* --- 形态一：贴图（mask 上色，与原版 ColorOverlay 等价） --- */
.sao-ui[data-hp="mask"] .sao-hp-main::before{content:"";position:absolute;inset:0;pointer-events:none;
  -webkit-mask:var(--sao-mask-hp-main,none) center/100% 100% no-repeat;
  mask:var(--sao-mask-hp-main,none) center/100% 100% no-repeat;
  background:linear-gradient(120deg,rgba(26,56,88,.95),rgba(5,13,23,.97));
  box-shadow:inset 0 0 0 1px rgba(127,208,255,.24)}
.sao-ui[data-hp="mask"] .sao-hp-extra::before{content:"";position:absolute;inset:0;pointer-events:none;
  -webkit-mask:var(--sao-mask-mp-main,none) center/100% 100% no-repeat;
  mask:var(--sao-mask-mp-main,none) center/100% 100% no-repeat;
  background:linear-gradient(120deg,rgba(26,56,88,.92),rgba(5,13,23,.95));
  box-shadow:inset 0 0 0 1px rgba(127,208,255,.20)}
.sao-ui[data-theme="light"][data-hp="mask"] .sao-hp-main::before{
  background:linear-gradient(120deg,rgba(250,252,254,.96),rgba(222,233,243,.97))}
.sao-ui[data-theme="light"][data-hp="mask"] .sao-hp-extra::before{
  background:linear-gradient(120deg,rgba(248,251,254,.94),rgba(222,233,243,.96))}
.sao-ui[data-hp="mask"] .sao-hp-track{position:absolute;left:78px;top:12px;width:258px;height:24px;
  overflow:hidden;-webkit-mask:var(--sao-mask-hp-track,none) center/100% 100% no-repeat;
  mask:var(--sao-mask-hp-track,none) center/100% 100% no-repeat}
.sao-ui[data-hp="mask"] .sao-hp-track img{width:258px;height:24px;
  transition:transform .5s var(--ease-out-quart)}
.sao-ui[data-hp="mask"] .sao-hp-name{left:37px;top:16px;width:46px;color:var(--accent);
  font-size:12px;letter-spacing:.02em;white-space:nowrap}
.sao-ui[data-hp="mask"] .sao-hp-val{left:205px;top:37px;width:92px;text-align:right;font-size:13px}
.sao-ui[data-hp="mask"] .sao-hp-lv{left:305px;top:37px;font-size:13px;color:var(--ink-dim)}
.sao-ui[data-hp="mask"] .sao-hp-extra .sao-hp-track{left:82px;top:12px;width:125px;height:17px;
  -webkit-mask:none;mask:none}
.sao-ui[data-hp="mask"] .sao-hp-extra .sao-hp-track img{width:125px;height:17px}
.sao-ui[data-hp="mask"] .sao-hp-extra .sao-hp-label{font-size:11px;top:8px;left:37px;width:46px;
  color:var(--accent);letter-spacing:.02em;white-space:nowrap}
/* 缓存命中率的数值：贴在标签下方（不要压在副槽进度条上） */
.sao-ui[data-hp="mask"] .sao-hp-extra .sao-mp-val{left:37px;top:22px;width:46px;text-align:left;
  font-size:11px;color:var(--ink);letter-spacing:.02em;white-space:nowrap}

/* --- 形态二：纯 CSS（切角底板 + 斜头填充），素材缺失时启用 --- */
.sao-ui[data-hp="css"] .sao-hp-main::before,.sao-ui[data-hp="css"] .sao-hp-extra::before{
  content:"";position:absolute;inset:0;pointer-events:none;
  background:linear-gradient(120deg,rgba(16,38,62,.93),rgba(5,12,22,.96));
  box-shadow:inset 0 0 0 1px rgba(127,208,255,.26);
  clip-path:polygon(0 0,100% 0,100% calc(100% - 10px),calc(100% - 10px) 100%,0 100%)}
.sao-ui[data-theme="light"][data-hp="css"] .sao-hp-main::before,
.sao-ui[data-theme="light"][data-hp="css"] .sao-hp-extra::before{
  background:linear-gradient(120deg,rgba(252,254,255,.96),rgba(226,236,245,.97));
  box-shadow:inset 0 0 0 1px rgba(43,127,184,.28)}
.sao-ui[data-hp="css"] .sao-hp-track{position:absolute;left:14px;top:30px;width:330px;height:16px;
  overflow:hidden}
.sao-ui[data-hp="css"] .sao-hp-extra .sao-hp-track{left:14px;top:22px;width:190px;height:12px}
.sao-ui[data-hp="css"] .sao-hp-fill{position:absolute;left:0;top:0;height:100%;
  width:calc(var(--fill,.58) * 100%);
  clip-path:polygon(0 0,100% 0,calc(100% - 6px) 100%,0 100%);
  background:linear-gradient(180deg,#9ef389,#4fc23a);
  transition:width .5s var(--ease-out-quart),background .3s}
.sao-ui[data-hp="css"] .sao-hp-fill[data-tone="warn"]{background:linear-gradient(180deg,#ffe89a,#e0a92a)}
.sao-ui[data-hp="css"] .sao-hp-fill[data-tone="danger"]{background:linear-gradient(180deg,#ff9c8a,#d43a2a)}
.sao-ui[data-hp="css"] .sao-hp-name{left:14px;top:9px;font-size:12px;letter-spacing:.14em;color:var(--accent)}
.sao-ui[data-hp="css"] .sao-hp-val{left:150px;top:10px;font-size:11px;color:var(--ink)}
.sao-ui[data-hp="css"] .sao-hp-lv{right:14px;top:10px;font-size:11px;color:var(--ink-dim)}
.sao-ui[data-hp="css"] .sao-hp-extra .sao-hp-label{left:14px;top:5px;font-size:11px;
  letter-spacing:.06em;color:var(--accent);white-space:nowrap}
.sao-ui[data-hp="css"] .sao-hp-extra .sao-mp-val{left:auto;right:14px;top:5px;width:auto;
  font-size:11px;color:var(--ink);letter-spacing:.02em}
/* 分段样式（设置里可切）：两种形态都生效 */
.sao-ui[data-segbar="1"] .sao-hp-track::after{content:"";position:absolute;inset:0;pointer-events:none;
  background:repeating-linear-gradient(90deg,transparent 0 20px,rgba(4,10,18,.55) 20px 22px)}

/* ================================================================
   时钟：两种形态（v31 改成 SAO HUD 风格）
   - 底板仍用 clock-bg.png 的 mask（素材缺失时退回 CSS 切角板）
   - 表盘外圈加一圈刻度（conic-gradient + 环形 mask）
   - 时间/日期用 SAO UI 字体；上方一行 SYSTEM TIME 微标
   - 左侧一条青蓝导轨 + 表盘与文字之间的竖线 + 极慢的扫描高光
   ================================================================ */
.sao-ui .sao-clock{position:absolute;left:26px;top:22px;width:304px;height:80px;
  filter:drop-shadow(0 6px 18px var(--shadow))}
.sao-ui .sao-clock-skin, .sao-ui .sao-clock .sao-clock-skin{position:absolute;inset:0}
.sao-ui[data-clk="mask"] .sao-clock-skin{
  -webkit-mask:var(--sao-mask-clock,none) center/100% 100% no-repeat;
  mask:var(--sao-mask-clock,none) center/100% 100% no-repeat;
  background:linear-gradient(120deg,rgba(26,54,84,.93),rgba(5,13,23,.96));
  box-shadow:inset 0 0 0 1px rgba(127,208,255,.26),inset 0 0 22px rgba(70,170,230,.18)}
.sao-ui[data-theme="light"][data-clk="mask"] .sao-clock-skin{
  background:linear-gradient(120deg,rgba(250,252,254,.94),rgba(224,234,243,.96))}
.sao-ui[data-clk="css"] .sao-clock-skin{
  background:linear-gradient(120deg,rgba(16,38,62,.90),rgba(5,12,22,.94));
  box-shadow:inset 0 0 0 1px rgba(127,208,255,.26);
  clip-path:polygon(0 0,100% 0,100% 100%,12px 100%,0 calc(100% - 12px))}
.sao-ui[data-theme="light"][data-clk="css"] .sao-clock-skin{
  background:linear-gradient(120deg,rgba(252,254,255,.95),rgba(226,236,245,.96));
  box-shadow:inset 0 0 0 1px rgba(43,127,184,.28)}
/* 左导轨 + 表盘刻度 + 中缝竖线 + 扫描高光（都只是装饰层） */
.sao-ui .sao-clock-rail{position:absolute;left:9px;top:14px;bottom:14px;width:2px;
  background:linear-gradient(180deg,rgba(127,208,255,.05),var(--accent),rgba(127,208,255,.05));
  box-shadow:0 0 8px rgba(127,208,255,.55);opacity:.85}
.sao-ui .sao-clock-ticks{position:absolute;left:0;top:10px;width:60px;height:60px;pointer-events:none;
  background:repeating-conic-gradient(from -1deg,
    rgba(127,208,255,.92) 0deg 1.4deg, transparent 1.4deg 30deg);
  -webkit-mask:radial-gradient(circle at 50% 50%,transparent 0 21px,#000 21px 27px,transparent 27px);
  mask:radial-gradient(circle at 50% 50%,transparent 0 21px,#000 21px 27px,transparent 27px);
  filter:drop-shadow(0 0 4px rgba(127,208,255,.55));opacity:.8}
.sao-ui .sao-clock-div{position:absolute;left:96px;top:15px;bottom:15px;width:1px;
  background:linear-gradient(180deg,transparent,rgba(127,208,255,.42) 22%,rgba(127,208,255,.42) 78%,transparent)}
.sao-ui .sao-clock-scan{position:absolute;inset:0;pointer-events:none;opacity:0;border-radius:2px;
  background:linear-gradient(105deg,transparent 38%,rgba(127,208,255,.10) 47%,rgba(190,240,255,.18) 50%,transparent 60%);
  animation:saoClockScan 9s linear infinite}
@keyframes saoClockScan{
  0%,72%{opacity:0;transform:translateX(-26%)}
  80%{opacity:1}
  100%{opacity:0;transform:translateX(26%)}}
.sao-ui .sao-clock-ct{position:absolute;left:112px;top:50%;transform:translateY(-50%);
  display:flex;flex-direction:column;gap:2px}
.sao-ui .sao-clock-cap{font-family:var(--latin);font-size:8px;line-height:1;letter-spacing:.30em;
  color:var(--accent);opacity:.72;text-transform:uppercase}
.sao-ui .sao-clock-t{font-family:var(--latin);font-size:31px;font-weight:400;letter-spacing:.10em;
  color:var(--ink);line-height:1.05;font-variant-numeric:tabular-nums;
  text-shadow:0 0 14px rgba(127,208,255,.38),0 1px 2px rgba(0,0,0,.55)}
.sao-ui .sao-clock-d{font-family:var(--latin);font-size:9.5px;letter-spacing:.22em;color:var(--ink-dim);line-height:1.1}
.sao-ui .sao-clock-d em{font-style:normal;color:var(--accent);opacity:.86;margin-left:6px;font-size:8.5px;
  letter-spacing:.18em}
/* 右侧节点标记：把底板右半边的空档补成 SAO 终端的「在线状态」框 */
.sao-ui .sao-clock-code{position:absolute;right:14px;top:50%;transform:translateY(-50%);
  font-family:var(--latin);font-size:8px;line-height:1.7;letter-spacing:.18em;
  color:var(--accent);opacity:.55;text-align:right;white-space:nowrap;pointer-events:none}
.sao-ui .sao-clock-code b{font-weight:400;color:var(--ink-dim);opacity:.9}
.sao-ui .sao-hand{position:absolute;transform-origin:50% 100%;background:var(--accent);border-radius:1px;
  box-shadow:0 0 6px var(--accent);opacity:.9}
/* 表盘圆心：clock-bg.png 的圆面中心在 (30,40)（实测亮环 x 2..57 / y 12..67）。
   原型注释写的 (55,38) 偏右 25px —— 按实测值放，指针才不会跑到圆外。 */
.sao-ui .sao-hand.h{width:2px;height:16px;margin-left:-1px;left:30px;bottom:40px}
.sao-ui .sao-hand.m{width:1.5px;height:22px;margin-left:-.75px;left:30px;bottom:40px;opacity:.75}
.sao-ui .sao-pivot{position:absolute;left:28px;top:38px;width:4px;height:4px;border-radius:50%;
  background:var(--accent);box-shadow:0 0 8px var(--accent)}
/* 纯 CSS 形态（素材缺失时）：自己画的圆环在 (40,40)，指针与刻度都跟着它 */
.sao-ui[data-clk="css"] .sao-clock::before{content:"";position:absolute;left:14px;top:14px;width:52px;height:52px;
  border-radius:50%;border:1px solid rgba(127,208,255,.42);
  box-shadow:inset 0 0 14px rgba(127,208,255,.15);z-index:1}
.sao-ui[data-theme="light"][data-clk="css"] .sao-clock::before{
  border-color:rgba(43,127,184,.45);box-shadow:inset 0 0 14px rgba(43,127,184,.10)}
.sao-ui[data-clk="css"] .sao-hand.h{left:40px;bottom:40px}
.sao-ui[data-clk="css"] .sao-hand.m{left:40px;bottom:40px}
.sao-ui[data-clk="css"] .sao-pivot{left:38px;top:38px}
.sao-ui[data-clk="css"] .sao-clock-ticks{left:10px}
/* 亮色主题：刻度/导轨/竖线加深，扫描更淡 */
.sao-ui[data-theme="light"] .sao-clock-rail{
  background:linear-gradient(180deg,rgba(43,127,184,.05),#2b7fb8,rgba(43,127,184,.05));
  box-shadow:0 0 6px rgba(43,127,184,.45)}
.sao-ui[data-theme="light"] .sao-clock-ticks{
  background:repeating-conic-gradient(from -1deg,
    rgba(43,127,184,.85) 0deg 1.4deg, transparent 1.4deg 30deg);
  filter:none}
.sao-ui[data-theme="light"] .sao-clock-div{
  background:linear-gradient(180deg,transparent,rgba(43,127,184,.38) 22%,rgba(43,127,184,.38) 78%,transparent)}
.sao-ui[data-theme="light"] .sao-clock-t{text-shadow:0 1px 1px rgba(255,255,255,.7)}
.sao-ui[data-theme="light"] .sao-clock-scan{opacity:0 !important;animation:none}


/* ================================================================
   聊天输入框（v31）：按 prototype 的 .composer 做 SAO 指令台
   宿主结构（来自 dsh-client-ui-conversation 构建产物）：
     [data-composer-seat] > [data-composer-card]
       > [data-composer-input]（contenteditable）/ [data-composer-placeholder]
       > .row > … > 最后一颗 button（发送/停止）
   只用 data-* 与结构选择器，不碰宿主的哈希类名。
   ================================================================ */
html[data-sao-ui] [data-composer-card]{
  position:relative;
  background:rgba(9,24,41,.62) !important;
  border:1px solid rgba(127,208,255,.34) !important;
  border-radius:3px !important;
  box-shadow:inset 0 0 30px rgba(24,72,110,.22),0 6px 20px rgba(0,0,0,.30) !important;
  -webkit-backdrop-filter:blur(10px) saturate(112%);
  backdrop-filter:blur(10px) saturate(112%);
  transition:border-color .18s,box-shadow .18s,background .18s}
html[data-sao-ui] [data-composer-card]:focus-within{
  border-color:rgba(127,208,255,.64) !important;
  box-shadow:inset 0 0 34px rgba(24,72,110,.30),0 0 0 1px rgba(127,208,255,.18),
             0 6px 22px rgba(0,0,0,.36) !important}
/* 左导轨（原型 .prompt 的位置）+ 右上角括号 */
html[data-sao-ui] [data-composer-card]::before{content:"";position:absolute;left:-1px;top:9px;bottom:9px;width:2px;
  pointer-events:none;background:linear-gradient(180deg,rgba(127,208,255,.10),var(--accent),rgba(127,208,255,.10));
  box-shadow:0 0 10px rgba(127,208,255,.45)}
html[data-sao-ui] [data-composer-card]::after{content:"";position:absolute;right:-1px;top:-1px;width:14px;height:14px;
  pointer-events:none;border-top:1px solid var(--accent);border-right:1px solid var(--accent);opacity:.55}
/* 输入文字 / 占位符 / 光标 */
html[data-sao-ui] [data-composer-card] [data-composer-input]{
  color:var(--ink) !important;
  caret-color:var(--accent);
  font-size:14px;
  line-height:1.66;
  letter-spacing:.01em}
html[data-sao-ui] [data-composer-card] [data-composer-input]:focus{outline:none !important}
html[data-sao-ui] [data-composer-card] [data-composer-placeholder]{
  color:var(--ink-faint) !important;
  font-size:13.5px;
  letter-spacing:.04em}
/* 占位符前面加原型里的「>」指令符（只在空输入时出现，不干扰真实文本） */
html[data-sao-ui] [data-composer-card] [data-composer-placeholder]::before{
  content:">";
  margin-right:8px;
  color:var(--accent);
  opacity:.95;
  text-shadow:0 0 8px rgba(127,208,255,.55)}
/* 工具按钮：默认低调，悬停点亮 */
html[data-sao-ui] [data-composer-card] button{
  border-radius:2px;
  transition:color .15s,background .15s,box-shadow .15s}
html[data-sao-ui] [data-composer-card] button:hover{
  color:var(--accent) !important;
  background:rgba(127,208,255,.12) !important}
/* 发送 / 停止 = 圆形 SAO 指令钮 */
html[data-sao-ui] [data-composer-card] > :last-child > :last-child > button:last-child,
html[data-sao-ui] [data-composer-card] > :last-child > :last-child > :last-child > button:last-child{
  width:30px;height:30px;
  padding:0;
  border:1px solid rgba(127,208,255,.55) !important;
  border-radius:50% !important;
  background:linear-gradient(160deg,rgba(58,150,214,.95),rgba(16,64,102,.96)) !important;
  color:#f2f9ff !important;
  box-shadow:0 0 12px rgba(127,208,255,.28),inset 0 0 10px rgba(127,208,255,.30);
  transition:box-shadow .16s,filter .16s,background .16s}
html[data-sao-ui] [data-composer-card] > :last-child > :last-child > button:last-child:hover,
html[data-sao-ui] [data-composer-card] > :last-child > :last-child > :last-child > button:last-child:hover{
  background:linear-gradient(160deg,rgba(96,186,244,.98),rgba(26,92,142,.98)) !important;
  box-shadow:0 0 18px rgba(127,208,255,.55),inset 0 0 12px rgba(190,240,255,.40) !important}
/* 亮色主题 */
body:not([data-ds-dark-theme]) [data-composer-card]{
  background:rgba(252,254,255,.72) !important;
  border-color:rgba(43,127,184,.34) !important;
  box-shadow:inset 0 0 26px rgba(43,127,184,.10),0 6px 18px rgba(20,40,60,.16) !important}
body:not([data-ds-dark-theme]) [data-composer-card]:focus-within{
  border-color:rgba(43,127,184,.60) !important}
body:not([data-ds-dark-theme]) [data-composer-card]::before{
  background:linear-gradient(180deg,rgba(43,127,184,.08),#2b7fb8,rgba(43,127,184,.08));
  box-shadow:0 0 8px rgba(43,127,184,.35)}
body:not([data-ds-dark-theme]) [data-composer-card]::after{
  border-top-color:#2b7fb8;border-right-color:#2b7fb8}
body:not([data-ds-dark-theme]) [data-composer-card] [data-composer-input]{color:#20303c !important}
body:not([data-ds-dark-theme]) [data-composer-card] [data-composer-placeholder]{color:#7b8d9c !important}
body:not([data-ds-dark-theme]) [data-composer-card] [data-composer-placeholder]::before{
  color:#2b7fb8;text-shadow:none}
body:not([data-ds-dark-theme]) [data-composer-card] > :last-child > :last-child > button:last-child,
body:not([data-ds-dark-theme]) [data-composer-card] > :last-child > :last-child > :last-child > button:last-child{
  background:linear-gradient(160deg,rgba(206,232,250,.98),rgba(158,204,236,.98)) !important;
  border-color:rgba(43,127,184,.55) !important;
  color:#17618f !important;
  box-shadow:0 0 10px rgba(43,127,184,.20),inset 0 0 10px rgba(255,255,255,.5)}

/* HP 危险态：底板泛红 + 屏幕边缘红光 */
.sao-ui[data-danger="1"] .sao-hp-main::before,
.sao-ui[data-danger="1"] .sao-hp-extra::before{
  background:linear-gradient(120deg,rgba(96,26,34,.96),rgba(28,6,10,.98)) !important}
.sao-ui .sao-danger-vignette{position:fixed;inset:0;pointer-events:none;z-index:14;
  background:radial-gradient(118% 90% at 50% 50%,transparent 46%,rgba(200,25,35,.55) 100%);
  animation:saoDangerPulse 2.4s ease-in-out infinite}
@keyframes saoDangerPulse{50%{opacity:.5}}

/* 四套对话外观的样式全部在下面的 SCHEME_CSS；这里不再有自有浮窗 */
/* ================================================================
   设置页
   ================================================================ */
.sao-set{display:flex;flex-direction:column;gap:2px}
.sao-set-row{display:flex;align-items:flex-start;gap:14px;padding:12px 0;
  border-bottom:1px solid rgba(127,208,255,.14)}
.sao-set-row:last-child{border-bottom:0}
.sao-set-label{width:112px;flex:0 0 auto;font-size:13px;opacity:.85;padding-top:4px}
.sao-set-label small{display:block;font-size:10.5px;opacity:.6;margin-top:2px}
.sao-seg{display:flex;gap:4px;flex-wrap:wrap;flex:1}
.sao-seg button{padding:6px 12px;font-size:12px;cursor:pointer;border-radius:2px;color:inherit;
  background:rgba(127,208,255,.06);border:1px solid rgba(127,208,255,.22)}
.sao-seg button:hover{background:rgba(127,208,255,.14)}
.sao-seg button.on{color:#7fd0ff;background:rgba(127,208,255,.20);border-color:#7fd0ff}
.sao-set-note{font-size:12px;line-height:1.7;opacity:.72}
.sao-dir-input{flex:1;min-width:0;padding:6px 9px;font-size:12px;color:inherit;
  background:rgba(127,208,255,.06);border:1px solid rgba(127,208,255,.22);border-radius:2px}
.sao-dir-btn{padding:6px 12px;font-size:12px;cursor:pointer;color:inherit;
  background:rgba(127,208,255,.10);border:1px solid rgba(127,208,255,.28);border-radius:2px}
.sao-dir-btn:disabled{opacity:.42;cursor:not-allowed}
.sao-dir-status{font-size:11.5px;line-height:1.7;opacity:.75;word-break:break-all;flex:1}
.sao-ok{color:#8ee6a8}
.sao-warn{color:#ffd479}

/* ---- Wallpaper Engine 壁纸库选择器（v37） ---- */
.sao-we{display:flex;flex-direction:column;gap:8px;flex:1;min-width:0}
.sao-we-bar,.sao-we-dir{display:flex;gap:6px;align-items:center;flex:1;min-width:0}
.sao-we-head{display:flex;flex-direction:column;gap:2px;font-size:11.5px;opacity:.75}
.sao-we-count{color:#9fd8ff}
.sao-we-root{font-size:10.5px;opacity:.65;word-break:break-all}
.sao-we-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(128px,1fr));gap:8px;
  max-height:330px;overflow:auto;padding:2px;scrollbar-width:thin;align-content:start}
.sao-we-card{display:flex;flex-direction:column;width:100%;padding:0;text-align:left;font:inherit;color:inherit;
  cursor:pointer;background:rgba(127,208,255,.05);border:1px solid rgba(127,208,255,.18);
  border-radius:2px;overflow:hidden;transition:border-color .15s,box-shadow .15s}
.sao-we-card:hover{border-color:rgba(127,208,255,.55)}
.sao-we-card.on{border-color:#7fd0ff;box-shadow:0 0 10px rgba(127,208,255,.30)}
.sao-we-thumb-wrap{position:relative;display:block;aspect-ratio:16 / 9;overflow:hidden;background:#08131f}
.sao-we-thumb{width:100%;height:100%;object-fit:cover;display:block}
.sao-we-thumb-empty{display:flex;align-items:center;justify-content:center;font-size:11px;opacity:.5}
.sao-we-badge{position:absolute;left:4px;top:4px;font-size:10px;line-height:1.5;padding:0 5px;
  border-radius:2px;background:rgba(6,14,24,.82);border:1px solid rgba(127,208,255,.35);
  color:#bfe4ff;letter-spacing:.02em}
.sao-we-badge.video{color:#8ee6a8;border-color:rgba(142,230,168,.45)}
.sao-we-dims{position:absolute;right:4px;bottom:4px;font-size:10px;line-height:1.5;padding:0 4px;
  border-radius:2px;background:rgba(6,14,24,.82);border:1px solid rgba(127,208,255,.28);color:#bfe4ff}
.sao-we-dims.low{color:#ffd479;border-color:rgba(255,212,121,.48)}
.sao-we-name{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;
  padding:5px 6px 6px;font-size:11px;line-height:1.35}

@media (prefers-reduced-motion:reduce){
  .sao-lv1.on .sao-btn{animation:none;opacity:1;transform:none}
  .sao-lv1,.sao-glyph,.sao-ico,.sao-skin{transition:none}
  .sao-ui .sao-danger-vignette{animation:none}
}
`

    function installStyle() {
      if (document.getElementById(STYLE_ID)) return
      const style = document.createElement('style')
      style.id = STYLE_ID
      style.textContent = CSS + SCHEME_CSS
      document.head.appendChild(style)
    }
    function removeStyle() {
      const el = document.getElementById(STYLE_ID)
      if (el) el.remove()
    }

    /** 把素材 URL 写进文档级 CSS 变量，供 mask 使用。 */
    function applyAssetVars() {
      const s = document.documentElement.style
      const set = (name, value) => { if (value) s.setProperty(name, value); else s.removeProperty(name) }
      set('--sao-mask-hp-main', assets.urls.hpMain ? `url("${assets.urls.hpMain}")` : '')
      set('--sao-mask-hp-track', assets.urls.hpMask ? `url("${assets.urls.hpMask}")` : '')
      set('--sao-mask-mp-main', assets.urls.mpMain ? `url("${assets.urls.mpMain}")` : '')
      set('--sao-mask-clock', assets.urls.clock ? `url("${assets.urls.clock}")` : '')
      set('--sao-status-panel', assets.urls.panelImg ? `url("${assets.urls.panelImg}")` : '')
      set('--sao-status-info', assets.urls.info ? `url("${assets.urls.info}")` : '')
    }
    function clearAssetVars() {
      const s = document.documentElement.style
      for (const n of ['--sao-mask-hp-main', '--sao-mask-hp-track', '--sao-mask-mp-main', '--sao-mask-clock',
        '--sao-status-panel', '--sao-status-info']) {
        s.removeProperty(n)
      }
    }

    /* ================================================================ *
     * 演示数据
     *
     * 血条/余额/等级目前是**静态占位值**（与原型截图一致）：真实上下文与额度
     * 属于下一步（tokenMeter.contextPressure + 账户额度），届时把 DEMO 整个删掉。
     * 注意：这一段在 v3 重写时被脚本连带删除，但 SaoLayer 里的引用还在，
     * 导致整层渲染抛 ReferenceError —— 只保留仍被引用的字段，不搬回整套演示对话。
     * ================================================================ */
    const DEMO = {
      hpName: 'SAO-UI',
      hpVal: '74.2K/128K',
      hpLv: 'LV:42',
      hpFill: 0.58,
      mpFill: 0.82,
      mpName: '余额',
    }

    /** 时钟：页面上所有时间显示的唯一来源，每 15s 走一格（与原型一致）。 */
    function useClock() {
      const [now, setNow] = React.useState(() => new Date())
      React.useEffect(() => {
        const id = window.setInterval(() => setNow(new Date()), 15000)
        return () => window.clearInterval(id)
      }, [])
      return now
    }

    /** 血条色调阈值（HP 与余额共用）。 */
    function toneOf(fill) {
      return fill <= 0.25 ? 'danger' : fill <= 0.5 ? 'warn' : 'ok'
    }

    /* ================================================================ *
     * 四套对话外观：纯 CSS 变换真实 DOM（不接管 conversation.chat.node）
     *
     * 只在 html[SCHEME_ATTR] 存在时生效；选「原生」时该属性被移除 —— 零残留。
     * 依赖的钩子全部是 data-* 属性（见 docs/DOM-NOTES.md「对话区」）：
     *   [data-chat-flow]       消息列（flex column）
     *   [data-chat-flow-kind]  单条消息外壳（= ChatNode kind）
     *   [data-chat-turn]       轮次号（真实值）
     *   [data-chat-group-part] response / reasoning
     * 不使用任何 CSS Module 哈希类名。
     * ================================================================ */
    const SCHEME_CSS = `
/* 徽章/前缀的公共基底 */
html[${SCHEME_ATTR}] ${SEL.chatSeat}{position:relative}

/* ============ A 任务 HUD：类型徽章 + 工具调用强调边 ============ */
html[${SCHEME_ATTR}="a"] ${SEL.chatSeat}{padding-left:64px}
html[${SCHEME_ATTR}="a"] ${SEL.chatSeat}::before{
  content:attr(data-chat-flow-kind);position:absolute;left:0;top:2px;
  max-width:58px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;
  padding:2px 6px;border-radius:1px;
  font-family:"Segoe UI",system-ui,sans-serif;font-size:9px;letter-spacing:.14em;
  text-transform:uppercase;color:#7fd0ff;
  background:rgba(127,208,255,.10);border:1px solid rgba(127,208,255,.35)}
html[${SCHEME_ATTR}="a"] ${SEL.chatSeat}[data-chat-flow-kind="user"]::before{
  content:"USER";color:#ffd479;background:rgba(235,166,1,.12);border-color:rgba(235,166,1,.45)}
html[${SCHEME_ATTR}="a"] ${SEL.chatSeat}[data-chat-flow-kind="assistant-step"]::before{content:"REPLY"}
html[${SCHEME_ATTR}="a"] ${SEL.chatSeat}[data-chat-flow-kind="tool-call"]::before{
  content:"SKILL";color:#8ee6a8;background:rgba(142,230,168,.12);border-color:rgba(142,230,168,.45)}
html[${SCHEME_ATTR}="a"] ${SEL.chatSeat}[data-chat-flow-kind="turn-process"]::before{
  content:"THINK";color:#b39ddb;background:rgba(179,157,219,.12);border-color:rgba(179,157,219,.45)}
/* 咏唱条：思考中的行底部走一条紫色流光 */
html[${SCHEME_ATTR}="a"] ${SEL.chatSeat}[data-chat-flow-kind="turn-process"]{position:relative}
html[${SCHEME_ATTR}="a"] ${SEL.chatSeat}[data-chat-flow-kind="turn-process"]::after{
  content:"";position:absolute;left:64px;right:0;bottom:1px;height:2px;border-radius:1px;
  background-image:linear-gradient(90deg,transparent,rgba(179,157,219,.85),transparent);
  background-size:38% 100%;background-repeat:no-repeat;
  animation:saoChant 2s linear infinite}
@keyframes saoChant{0%{background-position:-40% 0}100%{background-position:140% 0}}
/* 折叠的步骤组头：不展开也能看到 SKILL 标记 */
html[${SCHEME_ATTR}="a"] [data-chat-group-key]::before{
  content:"SKILL";display:inline-block;margin:0 0 4px 2px;padding:1px 6px;
  font-family:"Segoe UI",system-ui,sans-serif;font-size:9px;letter-spacing:.14em;
  color:#8ee6a8;background:rgba(142,230,168,.12);
  border:1px solid rgba(142,230,168,.45);border-radius:1px}
html[${SCHEME_ATTR}="a"] ${SEL.chatSeat}[data-chat-flow-kind="steering"]::before{content:"STEER"}
html[${SCHEME_ATTR}="a"] ${SEL.chatSeat}[data-chat-flow-kind="turn-error"]::before,
html[${SCHEME_ATTR}="a"] ${SEL.chatSeat}[data-chat-flow-kind="turn-max-tokens"]::before{
  content:"WARN";color:#ff9c8a;background:rgba(255,120,100,.12);border-color:rgba(255,120,100,.45)}
html[${SCHEME_ATTR}="a"] ${SEL.chatSeat}[data-chat-flow-kind="tool-call"]{
  border-left:2px solid rgba(142,230,168,.75);padding-top:4px;padding-bottom:4px;
  background:linear-gradient(90deg,rgba(142,230,168,.06),transparent 60%)}

/* ============ B 任务日志：等宽 + 类型前缀 + 轮次号 + 分隔线 ============ */
html[${SCHEME_ATTR}="b"] ${SEL.chatSeat}{
  font-family:ui-monospace,"Cascadia Mono",Consolas,"Courier New",monospace;
  font-size:12.5px;line-height:1.6;padding:6px 70px 6px 64px;
  border-bottom:1px solid rgba(127,208,255,.12)}
html[${SCHEME_ATTR}="b"] ${SEL.chatSeat}::before{
  content:attr(data-chat-flow-kind);position:absolute;left:0;top:7px;width:58px;
  overflow:hidden;text-overflow:ellipsis;white-space:nowrap;
  font-family:"Segoe UI",system-ui,sans-serif;font-size:9px;letter-spacing:.14em;
  text-transform:uppercase;color:#7fd0ff;opacity:.92}
html[${SCHEME_ATTR}="b"] ${SEL.chatSeat}::after{
  content:"T" attr(data-chat-turn);position:absolute;right:0;top:7px;width:60px;
  text-align:right;font-family:"Segoe UI",system-ui,sans-serif;
  font-size:10px;letter-spacing:.08em;color:#5f7c92}
html[${SCHEME_ATTR}="b"] ${SEL.chatSeat}[data-chat-flow-kind="user"]::before{content:"INPUT";color:#ffd479}
html[${SCHEME_ATTR}="b"] ${SEL.chatSeat}[data-chat-flow-kind="assistant-step"]::before{content:"REPLY"}
html[${SCHEME_ATTR}="b"] ${SEL.chatSeat}[data-chat-flow-kind="tool-call"]::before{content:"SKILL";color:#8ee6a8}
html[${SCHEME_ATTR}="b"] ${SEL.chatSeat}[data-chat-group-part="response"]{
  border-top:1px solid rgba(127,208,255,.30);margin-top:6px;padding-top:8px}

/* ============ C NPC 对话框：圆角卡片 + 强调边（半透明，避免叠成死色） ============ */
html[${SCHEME_ATTR}="c"] ${SEL.chatSeat}{
  margin:10px 0;padding:12px 18px;border-radius:10px;
  border:1px solid rgba(127,208,255,.22);border-left:3px solid rgba(127,208,255,.65);
  background:linear-gradient(180deg,rgba(18,42,66,.40),rgba(8,18,30,.26));
  box-shadow:0 4px 16px rgba(0,0,0,.18)}
html[${SCHEME_ATTR}="c"] ${SEL.chatSeat}[data-chat-flow-kind="user"]{
  border-left-color:rgba(235,166,1,.75);
  background:linear-gradient(180deg,rgba(52,43,20,.38),rgba(20,17,9,.24))}
html[${SCHEME_ATTR}="c"] ${SEL.chatSeat}[data-chat-flow-kind="tool-call"]{
  border-left-color:rgba(142,230,168,.75)}

/* ============ D 双栏：收窄消息列 + 竖向分隔线（不放任何假数字） ============ */
html[${SCHEME_ATTR}="d"] ${SEL.chatFlow}{
  --dsh-chat-content-width:680px;
  padding-right:22px;border-right:1px solid rgba(127,208,255,.30)}
`

    /**
     * 套用对话外观。选「原生」时移除属性 —— 一条样式都不留。
     * @param {string} value native|a|b|c|d
     */
    function applyScheme(value) {
      const root = document.documentElement
      const next = value === undefined || value === null || value === '' ? 'native' : String(value)
      if (next === 'native') root.removeAttribute(SCHEME_ATTR)
      else root.setAttribute(SCHEME_ATTR, next)
    }


    /* ================================================================ *
     * 覆盖层
     * ================================================================ */
    function setProbeText(text) {
      const p = document.getElementById('sao-ui-probe')
      if (p) p.textContent = text
    }

    /* 渲染错误也要能看见：用一个错误边界把异常画到界面上 */
    class SaoErrorBoundary extends React.Component {
      constructor(props) {
        super(props)
        this.state = { error: null }
      }
      static getDerivedStateFromError(error) {
        return { error }
      }
      render() {
        const err = this.state.error
        if (err) {
          const text = String((err && (err.stack || err.message)) || err)
          return h('div', {
            style: {
              position: 'fixed', left: '16px', bottom: '16px', zIndex: 2147483647,
              maxWidth: '72vw', maxHeight: '42vh', overflow: 'auto',
              padding: '10px 12px', font: '12px/1.5 ui-monospace, Consolas, monospace',
              color: '#ffd0d0', background: 'rgba(40,8,12,.96)',
              border: '1px solid rgba(255,120,120,.7)', borderRadius: '4px',
              pointerEvents: 'auto', whiteSpace: 'pre-wrap',
            },
          }, 'SAO 覆盖层渲染报错：\n' + text)
        }
        return this.props.children
      }
    }

    function SaoLayerSafe(props) {
      return h(SaoErrorBoundary, null, h(SaoLayer, props))
    }

    function SaoLayer(props) {
      const prefs = usePrefs()
      useAssets() // 订阅素材变化：换目录/降级切换后本层要重渲染
      const [domPanels, setDomPanels] = React.useState(() => readPanels())
      const registryPanels = useSlotPanels()
      const [open, setOpen] = React.useState(false)
      const [hover, setHover] = React.useState(-1)
      const [sub, setSub] = React.useState(-1)
      const [search, setSearch] = React.useState({ q: '', loading: false, items: [], error: '', notice: '' })
      const searchAbortRef = React.useRef(null)
      const layerRef = React.useRef(null)
      const now = useClock()
      const pressure = usePressure()
      const [frameRect, setFrameRect] = React.useState(() => winGeom.chat)
      const [rightOpen, setRightOpen] = React.useState(false)
      const [rightFullscreen, setRightFullscreen] = React.useState(false)
      const [setWin, setSetWin] = React.useState(false)
      const [nativeSetOpen, setNativeSetOpen] = React.useState(false)
      const [captionReady, setCaptionReady] = React.useState(() => Boolean(captionMenuHost()))
      const winMin = useWinState()


      /* 工作区/会话数据：来自 shell.overlay 的 standardProps（两个全局 hook）。
         旧宿主没注入就退化成只有面板按钮 —— 不会报错，也不会挂错东西。 */
      const useWorkspacesHook = (props && typeof props.useWorkspaces === 'function')
        ? props.useWorkspaces : emptySelectorHook
      const useSessionsHook = (props && typeof props.useSessions === 'function')
        ? props.useSessions : emptySelectorHook
      const workspaceSnapshot = useWorkspacesHook(passthroughSnapshot)
      const sessionSnapshot = useSessionsHook(passthroughSnapshot)
      const cascade = cascadeModel(workspaceSnapshot, sessionSnapshot)

      /* v36：对话跑完 → turnDone。
         要求**同一个会话内** running 由 true 变 false；换会话时 running 也会变，
         但那是"切了个会话"，不是"跑完了"，不该响。 */
      const currentRunningRow = cascade.currentSessionId && sessionSnapshot && sessionSnapshot.byId
        ? sessionSnapshot.byId[cascade.currentSessionId]
        : undefined
      const currentRunning = Boolean(currentRunningRow && currentRunningRow.running)
      const runningRef = React.useRef({ id: cascade.currentSessionId, running: currentRunning })
      React.useEffect(() => {
        const prev = runningRef.current
        runningRef.current = { id: cascade.currentSessionId, running: currentRunning }
        if (prev.id === cascade.currentSessionId && prev.running && !currentRunning) {
          playUiSound('turnDone')
        }
      }, [cascade.currentSessionId, currentRunning])

      /* 当前面板：shell.overlay 同样注入了 usePanelInfo（也是选择器 hook）。 */
      const usePanelInfoHook = (props && typeof props.usePanelInfo === 'function')
        ? props.usePanelInfo : emptySelectorHook
      const activePanelId = usePanelInfoHook((info) => (info ? info.activePanelId : undefined))

      /* 覆盖层挂载成功才通知外层去隐藏原生边栏；挂不上就什么都不动 */
      React.useEffect(() => {
        window.dispatchEvent(new Event('sao-ui:overlay-mounted'))
        refreshSlotPanels()
        // 自动抓一次诊断（Host 侧有 /debug 就落盘，方便定位右栏/浮窗问题）
        const timer = window.setTimeout(() => { void reportDiagnostics() }, 2200)
        return () => window.clearTimeout(timer)
      }, [])

      React.useEffect(() => {
        const root = findSidebarRoot()
        if (!root) return undefined
        const sync = () => setDomPanels(readPanels())
        sync()
        const mo = new MutationObserver(sync)
        mo.observe(root, {
          childList: true,
          subtree: true,
          attributes: true,
          attributeFilter: ['aria-current', 'aria-label'],
        })
        return () => mo.disconnect()
      }, [])

      React.useEffect(() => {
        if (!open) return undefined
        const onKey = (e) => { if (e.key === 'Escape') setOpen(false) }
        const onDown = (e) => {
          const el = layerRef.current
          if (el && !el.contains(e.target)) setOpen(false)
        }
        document.addEventListener('keydown', onKey)
        document.addEventListener('pointerdown', onDown, true)
        return () => {
          document.removeEventListener('keydown', onKey)
          document.removeEventListener('pointerdown', onDown, true)
        }
      }, [open])

      const hpMode = maskReady() ? 'mask' : 'css'

      /* 浮窗几何：进入浮窗时量一次（或读上次保存的值）。
         拖动/缩放过程中只写 CSS 变量，这里不参与 —— 窗口与括号不会慢半拍。 */
      React.useEffect(() => {
        if (prefs.float === false) {
          clearFloat()
          setFrameRect(null)
          setRightOpen(false)
          setRightFullscreen(false)
          return undefined
        }
        const geom = applyFloat()
        setFrameRect(geom)
        if (winGeom.right) applyRightWindow()
        const onResize = () => {
          const next = clampRect(winGeom.chat || { x: 48, y: 48, w: 900, h: 700 })
          winGeom.chat = next
          writeChatVars(next, winMinimized)
          setFrameRect(next)
          if (winGeom.right) { winGeom.right = clampRightBox(winGeom.right); writeRightVars(winGeom.right) }
        }
        const onReset = () => {
          clearFloat()
          const next = applyFloat()
          setFrameRect(next)
          applyRightWindow()
          if (findNativeSettingsDialog()) {
            winGeom.native = nativeSettingsDefaultRect()
            writeNativeSettingsVars(winGeom.native)
            saveWinGeom()
          }
          if (settingsWindowOpen) {
            winGeom.settings = settingsDefaultRect()
            writeSettingsVars(winGeom.settings)
            saveWinGeom()
          }
        }
        const onResetChat = () => {
          winMinimized = false
          notifyWin()
          clearFloat()
          const next = applyFloat({ reset: true })
          setFrameRect(next)
          applyRightWindow()
        }
        window.addEventListener('resize', onResize)
        window.addEventListener('sao-ui:float-reset', onReset)
        window.addEventListener('sao-ui:reset-chat', onResetChat)
        return () => {
          window.removeEventListener('resize', onResize)
          window.removeEventListener('sao-ui:float-reset', onReset)
          window.removeEventListener('sao-ui:reset-chat', onResetChat)
          clearFloat()
        }
      }, [prefs.float])

      /* 右栏窗口：开合由宿主属性切换 → 同步「是否显示 / 是否全屏 / 几何」。
         不测量：几何就是 --sao-rw-*，拖动/缩放只改变量，天然与标题条同帧。 */
      React.useEffect(() => {
        if (prefs.float === false) {
          clearRightPanel()
          setRightOpen(false)
          setRightFullscreen(false)
          return undefined
        }
        let alive = true
        let timer = 0
        let reportTimer = 0
        const sync = () => {
          if (!alive) return
          const panel = findRightPanel()
          if (!panel) {
            clearRightPanel()
            setRightOpen(false)
            setRightFullscreen(false)
            // 关掉右栏就复位收起态，下次打开是完整窗口
            if (rightMinimized) {
              rightMinimized = false
              document.documentElement.removeAttribute('data-sao-rw-min')
            }
            return
          }
          tagRightPanel(panel)
          const fullscreen = panel.getAttribute('data-sidebar-right-panel') === 'fullscreen'
          applyRightWindow()
          setRightFullscreen(fullscreen)
          setRightOpen(true)
          // 右栏每次打开都自动抓一份诊断：用户只要刷新 + 打开右栏，
          // 工作区 .debug/client-dump.json 里就有「浮签为什么出不去」的事实。
          window.clearTimeout(reportTimer)
          reportTimer = window.setTimeout(() => {
            if (alive) void reportDiagnostics()
          }, 700)
        }
        sync()
        const observer = new MutationObserver(() => {
          if (!alive) return
          sync()
          window.clearTimeout(timer)
          timer = window.setTimeout(sync, 280)
        })
        observer.observe(document.body, {
          attributes: true,
          subtree: true,
          attributeFilter: ['data-sidebar-right-open', 'data-sidebar-right-panel'],
        })
        const onResize = () => sync()
        window.addEventListener('resize', onResize)
        window.addEventListener('sao-ui:right-changed', onResize)
        return () => {
          alive = false
          window.clearTimeout(timer)
          window.clearTimeout(reportTimer)
          observer.disconnect()
          window.removeEventListener('resize', onResize)
          window.removeEventListener('sao-ui:right-changed', onResize)
          clearRightPanel()
        }
      }, [prefs.float])

      /* 原生设置窗：portal 在 body 直下，挂载/卸载都在 body 的 childList 上。
         打开后接管几何 + 去掉遮罩；关闭时撤掉标记，原生下一次打开照常。 */
      React.useEffect(() => {
        if (prefs.float === false) {
          clearNativeSettings()
          setNativeSetOpen(false)
          return undefined
        }
        let alive = true
        let timer = 0
        const sync = () => {
          if (!alive) return
          const dialog = findNativeSettingsDialog()
          if (!dialog) {
            setNativeSetOpen(false)
            if (nativeSetMinimized) {
              nativeSetMinimized = false
              document.documentElement.removeAttribute('data-sao-nset-min')
            }
            return
          }
          if (!winGeom.native) {
            winGeom.native = nativeSettingsDefaultRect()
            saveWinGeom()
          }
          winGeom.native = clampRect(winGeom.native)
          writeNativeSettingsVars(winGeom.native)
          // 原生设置是「最高那层」的设置页；我们自己的设置窗让开，别盖住它
          if (settingsWindowOpen) {
            settingsWindowOpen = false
            setSetWin(false)
          }
          setNativeSetOpen(true)
        }
        sync()
        const observer = new MutationObserver(() => {
          window.clearTimeout(timer)
          timer = window.setTimeout(sync, 30)
        })
        observer.observe(document.body, { childList: true })
        const onResize = () => sync()
        window.addEventListener('resize', onResize)
        window.addEventListener('sao-ui:native-settings', onResize)
        return () => {
          alive = false
          window.clearTimeout(timer)
          observer.disconnect()
          window.removeEventListener('resize', onResize)
          window.removeEventListener('sao-ui:native-settings', onResize)
          clearNativeSettings()
        }
      }, [prefs.float])

      /* 顶部原生菜单 host 由 preload 注入，可能比覆盖层晚一拍；挂上后菜单多两项 */
      React.useEffect(() => {
        if (captionReady) return undefined
        let tries = 0
        const timer = window.setInterval(() => {
          tries += 1
          if (captionMenuHost()) {
            setCaptionReady(true)
            window.clearInterval(timer)
          } else if (tries >= 20) {
            window.clearInterval(timer)
          }
        }, 500)
        return () => window.clearInterval(timer)
      }, [captionReady])

      /* 面板清单：优先用 sidebar.panellist 槽位（含第三方插件面板与未固定面板），
         拿不到再退回原生 DOM 读取。 */
      const panelItems = registryPanels.length > 0
        ? registryPanels.map((p) => ({
          id: p.id,
          label: p.label,
          active: activePanelId !== undefined && activePanelId !== null && String(activePanelId) === p.id,
          button: undefined,
        }))
        : domPanels

      const missing = panelItems.length === 0

      /* v31：main 槽位里的全局面板（例如 dsh-context 的「上下文洞察」）。
         这类面板没有会话头，需要覆盖层补一条标题条，否则窗口拖不动、也收不起。 */
      const globalPanelId = (activePanelId !== undefined && activePanelId !== null)
        ? String(activePanelId) : null
      const globalPanel = globalPanelId === null
        ? null
        : (panelItems.find((p) => p.id === globalPanelId)
          || { id: globalPanelId, label: globalPanelId, button: undefined })
      const globalTitle = (prefs.naming === 'game' ? '情报终端' : 'PANEL')
        + ' · ' + (globalPanel ? globalPanel.label : '')

      /* v31：全局面板（上下文洞察等）→ 给 <html> 打标记。
         CSS 用它给 centerCol 让出 36px 画 SAO 标题条；同时保证打开面板时窗口是展开的。
         v33：从面板回到对话时，把「会话窗被 ✕ 隐藏」也一并解除。
         判断用 <html> 上已有的 data-sao-global（不用 ref：重挂载后也能正确恢复）。 */
      React.useEffect(() => {
        const root = document.documentElement
        const hadGlobal = root.hasAttribute('data-sao-global')
        if (prefs.float !== false && globalPanelId !== null) {
          if (winMinimized) {
            winMinimized = false
            notifyWin()
          }
          root.setAttribute('data-sao-global', '')
        } else {
          if (hadGlobal && winMinimized) {
            winMinimized = false
            notifyWin()
          }
          // 从全局面板回到对话：会话窗如果被 ✕ 隐藏过，这里自动叫回来
          if (hadGlobal && chatHidden) {
            chatHidden = false
          }
          root.removeAttribute('data-sao-global')
        }
        applyChatHidden()
        if (winGeom.chat && prefs.float !== false) writeChatVars(winGeom.chat, winMinimized)
        return () => { root.removeAttribute('data-sao-global') }
      }, [globalPanelId, prefs.float])

      /* 一级条目：工作区（拿到真实数据时才有）+ 面板 */
      const entries = []
      if (cascade.hasWorkspaces) {
        entries.push({
          kind: 'workspaces',
          key: '__workspaces__',
          label: prefs.naming === 'game' ? '通讯' : '工作区',
        })
      }
      entries.push({ kind: 'search', key: '__search__', label: '搜索' })
      panelItems.forEach((panel, index) => {
        entries.push({
          kind: 'panel',
          key: panel.id || panel.label || 'panel-' + index,
          label: prefs.naming === 'game' ? gameNameOf(panel.label) : panel.label,
          panel,
        })
      })
      // 顶部原生的「应用 / 编辑」菜单：Windows 上由 preload 注入，搬进左侧主菜单
      if (captionReady) {
        const captionLabels = captionMenuLabels()
        entries.push({ kind: 'caption', key: '__caption_app__', menuName: 'application', label: captionLabels[0] })
        entries.push({ kind: 'caption', key: '__caption_edit__', menuName: 'edit', label: captionLabels[1] })
      }
      // 原生左下角的「设置」不在面板清单里，单独补一个入口（否则藏了边栏就没法进设置）
      entries.push({
        kind: 'settings',
        key: '__settings__',
        label: prefs.naming === 'game' ? '系统' : '设置',
      })

      /** 一级「设置」的二级菜单（原生三样 + 本插件设置），和 demo 的「设置与账号」一致。 */
      const SETTINGS_ROWS = [
        { key: 'native', icon: 'symbol/setting.png', hint: 'DSH', label: '设置', labelGame: '选项',
          run: () => openNativeAccountItem('settings') },
        { key: 'contact', icon: 'item/help.png', hint: 'DSH', label: '意见反馈', labelGame: '求援',
          run: () => openNativeAccountItem('contact') },
        { key: 'signout', icon: 'item/logout.png', hint: 'DSH', label: '退出登录', labelGame: '登出',
          run: () => openNativeAccountItem('signout') },
        { key: 'sao', icon: 'item/theme.png', hint: '插件', label: 'SAO 界面皮肤', labelGame: '皮肤',
          run: () => openSettingsWin() },
      ]

      const columnHeight = entries.length * 64 + Math.max(0, entries.length - 1) * 6
      const hoverEntry = hover >= 0 && hover < entries.length ? entries[hover] : null
      const showWorkspaces = open && hoverEntry !== null && hoverEntry.kind === 'workspaces'
      const showSettingsMenu = open && hoverEntry !== null && hoverEntry.kind === 'settings'
      const searchVisible = open && hoverEntry !== null && hoverEntry.kind === 'search'
      /** 二级里「已归档会话」那一行的哨兵下标（真实工作区从 0 开始）。 */
      const ARCHIVED_ROW = -2
      const showArchived = showWorkspaces && sub === ARCHIVED_ROW
      const subWorkspace = showWorkspaces && sub >= 0 ? cascade.workspaces[sub] : null
      const subRowIndex = sub === ARCHIVED_ROW ? cascade.workspaces.length : sub
      const baseTop = '50% - ' + (columnHeight / 2) + 'px + ' + (hover * 70 + 32) + 'px - 23px'
      const lv2Top = 'calc(' + baseTop + ')'
      const lv3Top = 'calc(' + baseTop + ' + ' + (subRowIndex * 44) + 'px)'

      const closeMenu = () => { setOpen(false); setHover(-1); setSub(-1) }

      /* 会话搜索：宿主内容索引可用时用 sessions.search；不可用（例如部署把
         session-query 的 openAt 设为 never）就退回本地标题匹配，功能不消失。 */
      React.useEffect(() => {
        const abort = () => {
          if (searchAbortRef.current) {
            try { searchAbortRef.current.abort() } catch { /* 已结束 */ }
            searchAbortRef.current = null
          }
        }
        if (!searchVisible) {
          abort()
          return undefined
        }
        const query = search.q.trim()
        if (query === '') {
          abort()
          setSearch((s) => (s.loading || s.items.length > 0 || s.error || s.notice
            ? { q: s.q, loading: false, items: [], error: '', notice: '' } : s))
          return undefined
        }

        const local = localTitleMatches(sessionSnapshot, query)
        const withLocal = (hostItems) => {
          const out = []
          const seen = new Set()
          for (const item of [...hostItems, ...local]) {
            const id = item && item.sessionId
            if (id === undefined || id === null || seen.has(id)) continue
            seen.add(id)
            out.push(item)
            if (out.length >= 20) break
          }
          return out
        }

        // 已经确认内容索引关闭：不重复请求，直接用标题结果
        if (hostSearchDisabled) {
          setSearch((s) => ({ ...s, loading: false, error: '', items: local, notice: SEARCH_DISABLED_NOTICE }))
          return undefined
        }

        let cancelled = false
        const timer = window.setTimeout(() => {
          abort()
          const controller = new AbortController()
          searchAbortRef.current = controller
          setSearch((s) => ({ ...s, loading: true, error: '', notice: '' }))
          Promise.resolve()
            .then(() => searchSessionsAction(query, controller.signal))
            .then((result) => {
              if (cancelled) return
              const hostOk = Boolean(result && result.ok === true)
              const hostItems = hostOk && result.value && Array.isArray(result.value.items)
                ? result.value.items : []
              const hostError = result && result.ok === false
                ? String((result.error && (result.error.message || result.error.code)) || '') : ''
              if (/session search is disabled|SEARCH_DISABLED|openAt/i.test(hostError)) {
                hostSearchDisabled = true
                setSearch((s) => ({ ...s, loading: false, error: '', items: local, notice: SEARCH_DISABLED_NOTICE }))
                return
              }
              setSearch((s) => ({
                ...s,
                loading: false,
                error: hostOk ? '' : '内容搜索不可用，已按标题匹配',
                items: withLocal(hostItems),
                notice: hostOk ? '' : '内容搜索不可用 · 仅按标题匹配',
              }))
            })
            .catch((error) => {
              if (cancelled) return
              if (error && error.name === 'AbortError') return
              setSearch((s) => ({
                ...s,
                loading: false,
                error: '内容搜索不可用，已按标题匹配',
                items: local,
                notice: '内容搜索不可用 · 仅按标题匹配',
              }))
            })
        }, 250)
        return () => {
          cancelled = true
          window.clearTimeout(timer)
          abort()
        }
      }, [searchVisible, search.q, sessionSnapshot])

      const toggle = () => {
        if (missing) return
        setOpen((v) => {
          const next = !v
          if (next) {
            refreshSlotPanels() // 槽位可能在上次读取之后才注册/换语言
            playUiSound('tap')
            window.setTimeout(() => playUiSound('menuOpen'), 300)
          } else playUiSound('menuClose')
          return next
        })
        setHover(-1)
        setSub(-1)
      }

      const setStyleVar = (name, value) => document.documentElement.style.setProperty(name, value)

      /* 拖动会话窗口：只写 CSS 变量（窗口与括号同一帧移动），不触发重渲染 */
      const startDrag = React.useCallback((event) => {
        if (typeof event.button === 'number' && event.button !== 0) return
        const base = winGeom.chat
        if (!base) return
        event.preventDefault()
        const startX = event.clientX
        const startY = event.clientY
        const vp = viewportSize()
        const top = chromeTop()
        const move = (ev) => {
          const x = clampNum(base.x + ev.clientX - startX, -base.w + 160, vp.w - 120)
          const y = clampNum(base.y + ev.clientY - startY, top, vp.h - WIN_HEAD_H - 4)
          winGeom.chat = { ...base, x: Math.round(x), y: Math.round(y) }
          writeChatVars(winGeom.chat, winMinimized)
        }
        const up = () => {
          document.removeEventListener('pointermove', move)
          document.removeEventListener('pointerup', up)
          saveWinGeom()
        }
        document.addEventListener('pointermove', move)
        document.addEventListener('pointerup', up)
      }, [])

      /* 拖动右栏窗口：只改几何变量 */
      const startRightDrag = React.useCallback((event) => {
        if (typeof event.button === 'number' && event.button !== 0) return
        // 几何还没写好（例如刚从 v24 之前的版本升上来）就从面板当前矩形现取一份
        if (!winGeom.right) {
          const panel = findRightPanel()
          if (!panel) return
          const rect = panel.getBoundingClientRect()
          if (!(rect.width > 100 && rect.height > 100)) return
          winGeom.right = clampRightBox({
            x: Math.round(rect.left), y: Math.round(rect.top),
            w: Math.round(rect.width), h: Math.round(rect.height),
          })
          writeRightVars(winGeom.right)
          saveWinGeom()
        }
        const base = winGeom.right
        if (!base) return
        event.preventDefault()
        const startX = event.clientX
        const startY = event.clientY
        const vp = viewportSize()
        const top = chromeTop()
        const move = (ev) => {
          winGeom.right = {
            ...base,
            x: Math.round(clampNum(base.x + ev.clientX - startX, -base.w + 140, vp.w - 120)),
            y: Math.round(clampNum(base.y + ev.clientY - startY, top, vp.h - 60)),
          }
          writeRightVars(winGeom.right)
        }
        const up = () => {
          document.removeEventListener('pointermove', move)
          document.removeEventListener('pointerup', up)
          saveWinGeom()
        }
        document.addEventListener('pointermove', move)
        document.addEventListener('pointerup', up)
      }, [])

      /* 拖右栏窗口的边/角改大小（左上角留给拖动） */
      const startRightResize = (edge, event) => {
        if (typeof event.button === 'number' && event.button !== 0) return
        if (!winGeom.right) return
        const base = winGeom.right
        if (!base) return
        event.preventDefault()
        event.stopPropagation()
        const startX = event.clientX
        const startY = event.clientY
        const vp = viewportSize()
        const move = (ev) => {
          const deltaX = ev.clientX - startX
          const deltaY = ev.clientY - startY
          let { x, y, w, h } = base
          if (edge.includes('e')) w = clampNum(base.w + deltaX, RIGHT_BOX_MIN_W, Math.max(RIGHT_BOX_MIN_W, vp.w - base.x - 8))
          if (edge.includes('s')) h = clampNum(base.h + deltaY, RIGHT_BOX_MIN_H, Math.max(RIGHT_BOX_MIN_H, vp.h - base.y - 8))
          if (edge.includes('w')) {
            w = clampNum(base.w - deltaX, RIGHT_BOX_MIN_W, Math.max(RIGHT_BOX_MIN_W, base.x + base.w - 8))
            x = base.x + base.w - w
          }
          winGeom.right = { x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) }
          writeRightVars(winGeom.right)
        }
        const up = () => {
          document.removeEventListener('pointermove', move)
          document.removeEventListener('pointerup', up)
          saveWinGeom()
        }
        document.addEventListener('pointermove', move)
        document.addEventListener('pointerup', up)
      }

      /* 原生设置窗的拖动 / 缩放：几何同时写 --sao-setn-*（覆盖层窗框读）
         与对话框行内样式（宿主自己的 800×800 规则很硬）。 */
      const startNativeSettingsDrag = (event) => {
        if (typeof event.button === 'number' && event.button !== 0) return
        if (!winGeom.native) {
          const dialog = findNativeSettingsDialog()
          if (!dialog) return
          const rect = dialog.getBoundingClientRect()
          if (!(rect.width > 200 && rect.height > 160)) return
          winGeom.native = clampRect({
            x: Math.round(rect.left), y: Math.round(rect.top),
            w: Math.round(rect.width), h: Math.round(rect.height),
          })
          saveWinGeom()
        }
        const base = winGeom.native
        if (!base) return
        event.preventDefault()
        const startX = event.clientX
        const startY = event.clientY
        const vp = viewportSize()
        const top = chromeTop()
        const move = (ev) => {
          winGeom.native = {
            ...base,
            x: Math.round(clampNum(base.x + ev.clientX - startX, -base.w + 160, vp.w - 120)),
            y: Math.round(clampNum(base.y + ev.clientY - startY, top, vp.h - 60)),
          }
          writeNativeSettingsVars(winGeom.native)
        }
        const up = () => {
          document.removeEventListener('pointermove', move)
          document.removeEventListener('pointerup', up)
          saveWinGeom()
        }
        document.addEventListener('pointermove', move)
        document.addEventListener('pointerup', up)
      }

      const startNativeSettingsResize = (edge, event) => {
        if (typeof event.button === 'number' && event.button !== 0) return
        const base = winGeom.native
        if (!base) return
        event.preventDefault()
        event.stopPropagation()
        const startX = event.clientX
        const startY = event.clientY
        const vp = viewportSize()
        const move = (ev) => {
          const deltaX = ev.clientX - startX
          const deltaY = ev.clientY - startY
          let { x, y, w, h } = base
          if (edge.includes('e')) w = clampNum(base.w + deltaX, 480, Math.max(480, vp.w - base.x - 8))
          if (edge.includes('s')) h = clampNum(base.h + deltaY, 320, Math.max(320, vp.h - base.y - 8))
          if (edge.includes('w')) {
            w = clampNum(base.w - deltaX, 480, Math.max(480, base.x + base.w - 8))
            x = base.x + base.w - w
          }
          winGeom.native = { x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) }
          writeNativeSettingsVars(winGeom.native)
        }
        const up = () => {
          document.removeEventListener('pointermove', move)
          document.removeEventListener('pointerup', up)
          saveWinGeom()
        }
        document.addEventListener('pointermove', move)
        document.addEventListener('pointerup', up)
      }

      /* 拖动设置窗口 */
      const startSettingsDrag = (event) => {
        if (typeof event.button === 'number' && event.button !== 0) return
        const base = winGeom.settings
        if (!base) return
        event.preventDefault()
        const startX = event.clientX
        const startY = event.clientY
        const vp = viewportSize()
        const top = chromeTop()
        const move = (ev) => {
          const x = clampNum(base.x + ev.clientX - startX, -base.w + 160, vp.w - 120)
          const y = clampNum(base.y + ev.clientY - startY, top, vp.h - WIN_HEAD_H - 4)
          winGeom.settings = { ...base, x: Math.round(x), y: Math.round(y) }
          writeSettingsVars(winGeom.settings)
        }
        const up = () => {
          document.removeEventListener('pointermove', move)
          document.removeEventListener('pointerup', up)
          saveWinGeom()
        }
        document.addEventListener('pointermove', move)
        document.addEventListener('pointerup', up)
      }

      /* 拖右边/下边/右下角改窗口大小：同样只写变量 */
      const startResize = (edge, event) => {
        if (typeof event.button === 'number' && event.button !== 0) return
        const base = winGeom.chat
        if (!base) return
        event.preventDefault()
        event.stopPropagation()
        const startX = event.clientX
        const startY = event.clientY
        const vp = viewportSize()
        const move = (ev) => {
          const deltaX = ev.clientX - startX
          const deltaY = ev.clientY - startY
          let { x, y, w, h } = base
          if (edge.includes('e')) w = clampNum(base.w + deltaX, WIN_MIN_W, Math.max(WIN_MIN_W, vp.w - base.x - WIN_PAD))
          if (edge.includes('s')) h = clampNum(base.h + deltaY, WIN_MIN_H, Math.max(WIN_MIN_H, vp.h - base.y - WIN_PAD))
          if (edge.includes('w')) {
            w = clampNum(base.w - deltaX, WIN_MIN_W, Math.max(WIN_MIN_W, base.x + base.w - WIN_PAD))
            x = base.x + base.w - w
          }
          winGeom.chat = { x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) }
          writeChatVars(winGeom.chat, winMinimized)
        }
        const up = () => {
          document.removeEventListener('pointermove', move)
          document.removeEventListener('pointerup', up)
          saveWinGeom()
        }
        document.addEventListener('pointermove', move)
        document.addEventListener('pointerup', up)
      }

      /* 标题栏拖动：宿主会话头是 data-window-drag（Electron 里会拖 OS 窗口），
         这里改成拖我们的浮动窗口 —— 按钮 / 页签 / 输入控件一律让过去。 */
      React.useEffect(() => {
        if (prefs.float === false) return undefined
        const isInteractive = (target) => Boolean(target && typeof target.closest === 'function'
          && target.closest('button, a, input, textarea, select, [role="tab"], [role="menuitem"], [contenteditable="true"]'))
        const onPointerDown = (event) => {
          if (event.button !== 0) return
          const target = event.target
          if (!target || typeof target.closest !== 'function') return
          if (isInteractive(target)) return
          const header = target.closest('header')
          if (header && header.closest('[data-sao-frame]')) startDrag(event)
        }
        document.addEventListener('pointerdown', onPointerDown, true)
        return () => document.removeEventListener('pointerdown', onPointerDown, true)
      }, [prefs.float, startDrag, startRightDrag])

      /* 右栏标题条拖动：标题条只是视觉层（pointer-events:none），
         真正的拖动在「面板顶部 34px 空条」上发起 —— 不会盖住宿主标签栏 / 浮窗标题条。 */
      React.useEffect(() => {
        if (prefs.float === false) return undefined
        const interactiveSelector = 'button, a, input, textarea, select, [role="tab"], [role="menuitem"], [contenteditable="true"], [data-dockkit-tab], [data-dockkit-pane], [data-dockkit-float], [data-dockkit-float-grip]'
        const onDown = (event) => {
          if (event.button !== 0) return
          const target = event.target
          if (!target || typeof target.closest !== 'function') return
          const panel = target.closest('[data-sidebar-right-panel][data-sidebar-right-open]')
          if (!panel) return
          if (target.closest(interactiveSelector)) return
          const rect = panel.getBoundingClientRect()
          if (event.clientY - rect.top > 34) return
          startRightDrag(event)
        }
        document.addEventListener('pointerdown', onDown, true)
        return () => document.removeEventListener('pointerdown', onDown, true)
      }, [prefs.float, startRightDrag])

      /* 右栏顶部空条显示抓手光标：标题条是纯视觉层（pointer-events:none），
         指针会落到宿主面板上，所以这里按位置切换 cursor。 */
      React.useEffect(() => {
        if (prefs.float === false) return undefined
        const interactive = 'button, a, input, textarea, select, [role="tab"], [role="menuitem"], [data-dockkit-tab], [data-dockkit-float], [data-dockkit-float-grip]'
        const onMove = (event) => {
          const target = event.target
          if (!target || typeof target.closest !== 'function') return
          const panel = target.closest('[data-sidebar-right-panel][data-sidebar-right-open]')
          if (!panel) return
          const rect = panel.getBoundingClientRect()
          const inStrip = event.clientY - rect.top <= 34
          const overInteractive = target.closest(interactive)
          panel.style.cursor = inStrip && !overInteractive ? 'grab' : ''
        }
        document.addEventListener('pointermove', onMove, true)
        return () => document.removeEventListener('pointermove', onMove, true)
      }, [prefs.float])

      /* 原生设置窗：顶部 56px（导航标题 + header 那一行）可拖；
         按钮 / 输入 / 导航项一律让过去。标题区显示抓手光标。 */
      React.useEffect(() => {
        if (prefs.float === false) return undefined
        const interactive = 'button, a, input, textarea, select, [role="tab"], [role="menuitem"], [contenteditable="true"]'
        const dialogAt = (target) => (target && typeof target.closest === 'function'
          ? target.closest('[data-shortcut-modal="settings"]') : null)
        const onDown = (event) => {
          if (event.button !== 0) return
          const target = event.target
          const dialog = dialogAt(target)
          if (!dialog) return
          if (target.closest(interactive)) return
          const rect = dialog.getBoundingClientRect()
          if (event.clientY - rect.top > 56) return
          startNativeSettingsDrag(event)
        }
        const onMove = (event) => {
          const target = event.target
          const dialog = dialogAt(target)
          if (!dialog) return
          const rect = dialog.getBoundingClientRect()
          const strip = event.clientY - rect.top <= 56
          dialog.style.cursor = strip && !target.closest(interactive) ? 'grab' : ''
        }
        document.addEventListener('pointerdown', onDown, true)
        document.addEventListener('pointermove', onMove, true)
        return () => {
          document.removeEventListener('pointerdown', onDown, true)
          document.removeEventListener('pointermove', onMove, true)
        }
      }, [prefs.float])

      /* 设置窗口（左栏「设置」打开的就是它） */
      const openSettingsWin = () => {
        playUiSound('panelOpen')
        settingsMinimized = false
        if (!winGeom.settings) {
          winGeom.settings = settingsDefaultRect()
          saveWinGeom()
        }
        writeSettingsVars(winGeom.settings)
        settingsWindowOpen = true
        setSetWin(true)
      }

      const closeSettingsWin = () => {
        playUiSound('panelClose')
        settingsWindowOpen = false
        settingsMinimized = false
        setSetWin(false)
      }

      /* 浮动页签清道夫：dockkit 把浮动页签渲染成 position:fixed，
         只要祖先链上有 transform/translate/will-change/contain 之类，它就会被
         钉进祖先坐标系并被 overflow:clip 裁掉（表现为「拉不出右栏」）。
         页签一出现、一按下、以及右栏每次打开，都把祖先链上的这类值清掉。 */
      React.useEffect(() => {
        if (prefs.float === false) return undefined
        const sweep = (root) => {
          const list = root && root.matches && root.matches('[data-dockkit-float]')
            ? [root]
            : Array.from((root || document).querySelectorAll('[data-dockkit-float]'))
          for (const floatEl of list) clearFloatContainingBlocks(floatEl)
        }
        let reportTimer = 0
        const scheduleReport = () => {
          window.clearTimeout(reportTimer)
          reportTimer = window.setTimeout(() => { void reportDiagnostics() }, 800)
        }
        const observer = new MutationObserver((records) => {
          for (const record of records) {
            for (const node of record.addedNodes) {
              if (node.nodeType !== 1) continue
              if (node.matches && node.matches('[data-dockkit-float]')) {
                clearFloatContainingBlocks(node)
                window.requestAnimationFrame(() => clearFloatContainingBlocks(node))
                window.setTimeout(() => reanchorFloat(node), 120)
                scheduleReport()
              } else if (node.querySelector && node.querySelector('[data-dockkit-float]')) {
                sweep(node)
                window.setTimeout(reanchorAllFloats, 120)
                scheduleReport()
              }
            }
          }
        })
        observer.observe(document.body, { childList: true, subtree: true })
        const onDown = (event) => {
          const target = event.target
          if (!target || typeof target.closest !== 'function') return
          const floatEl = target.closest('[data-dockkit-float]')
          if (!floatEl) return
          clearFloatAnchor(floatEl)
          clearFloatContainingBlocks(floatEl)
          window.requestAnimationFrame(() => clearFloatContainingBlocks(floatEl))
        }
        const onUp = (event) => {
          if (!event.target || typeof event.target.closest !== 'function') return
          if (!event.target.closest('[data-dockkit-float], [data-dockkit-tab]')) return
          // React 在这一帧之后才把 inline left/top 清掉，等两拍再量
          window.requestAnimationFrame(reanchorAllFloats)
          window.setTimeout(reanchorAllFloats, 80)
        }
        const onResize = () => reanchorAllFloats()
        document.addEventListener('pointerdown', onDown, true)
        document.addEventListener('pointerup', onUp, true)
        window.addEventListener('resize', onResize)
        return () => {
          observer.disconnect()
          window.clearTimeout(reportTimer)
          document.removeEventListener('pointerdown', onDown, true)
          document.removeEventListener('pointerup', onUp, true)
          window.removeEventListener('resize', onResize)
        }
      }, [prefs.float])

      /* 任务条：todos 写到最外层对话流的属性上，CSS 用 attr() 渲染（真数据） */
      React.useEffect(() => {
        const text = questText(pressure.todos)
        const applyQuest = () => {
          const el = findOuterChatFlow()
          if (!el) return
          if (text) el.setAttribute('data-sao-quest', text)
          else el.removeAttribute('data-sao-quest')
        }
        applyQuest()
        // 对话流重挂载（切会话/滚动）后属性会丢，慢速补回
        const timer = window.setInterval(applyQuest, 2500)
        return () => {
          window.clearInterval(timer)
          const el = findOuterChatFlow()
          if (el) el.removeAttribute('data-sao-quest')
        }
      }, [pressure])

      const hh = now.getHours() % 12
      const mm = now.getMinutes()

      const children = []

      // 顶部右侧：给原生窗口按钮背后接一条柔光过渡（v31）
      if (document.documentElement.hasAttribute('data-windows-titlebar')) {
        children.push(h('div', { className: 'sao-cap-blend', key: 'capblend' }))
      }

      // 左缘压暗
      children.push(h('div', { className: 'sao-scrim', key: 'scrim' }))

      // 危险态红光
      if (prefs.danger === 'on') children.push(h('div', { className: 'sao-danger-vignette', key: 'danger' }))

      // 时钟（v31：SAO HUD —— 刻度表盘 + 左导轨 + SYSTEM TIME 微标 + 扫描高光）
      const WEEK = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT']
      children.push(h('div', { className: 'sao-clock', key: 'clock' },
        h('div', { className: 'sao-clock-skin' }),
        h('div', { className: 'sao-clock-scan' }),
        h('div', { className: 'sao-clock-rail' }),
        h('div', { className: 'sao-clock-ticks' }),
        h('i', { className: 'sao-hand h', style: { transform: 'rotate(' + (hh * 30 + mm * 0.5) + 'deg)' } }),
        h('i', { className: 'sao-hand m', style: { transform: 'rotate(' + (mm * 6) + 'deg)' } }),
        h('i', { className: 'sao-pivot' }),
        h('div', { className: 'sao-clock-div' }),
        h('div', { className: 'sao-clock-ct' },
          h('div', { className: 'sao-clock-cap' }, 'System Time'),
          h('div', { className: 'sao-clock-t' }, String(now.getHours()).padStart(2, '0') + ':' + String(mm).padStart(2, '0')),
          h('div', { className: 'sao-clock-d' },
            now.getFullYear() + '.' + String(now.getMonth() + 1).padStart(2, '0') + '.' + String(now.getDate()).padStart(2, '0'),
            h('em', null, WEEK[now.getDay()]))),
        h('div', { className: 'sao-clock-code' }, 'LINK:ON', h('br'), h('b', null, 'NODE.07'))))

      // 血条：HP = 剩余上下文 / LV = 对话次数 / 余额槽 = 缓存命中率
      const hasPressure = pressure.percent !== null
      const hpValue = hasPressure ? Math.max(0, Math.min(1, 1 - pressure.percent / 100)) : DEMO.hpFill
      const hpValText = hasPressure
        ? formatTokens(pressure.usedTokens) + '/' + formatTokens(pressure.contextWindow)
        : DEMO.hpVal
      const hpTone = toneOf(hpValue)
      const turns = Number.isFinite(pressure.turns) ? pressure.turns : domTurnCount()
      const lvText = 'LV:' + (turns === null ? '—' : String(turns))
      const cacheHit = Number.isFinite(pressure.cacheHit) ? pressure.cacheHit : null
      const mpValue = cacheHit === null ? 0 : cacheHit
      const mpText = cacheHit === null ? '—' : Math.round(cacheHit * 100) + '%'
      const mpTone = toneOf(mpValue)
      const hpFillSrc = assets.urls[hpTone === 'danger' ? 'hpRed' : hpTone === 'warn' ? 'hpYellow' : 'hpGreen']
      const mpFillSrc = assets.urls[mpTone === 'danger' ? 'mpRed' : mpTone === 'warn' ? 'mpYellow' : 'mpGreen']
      children.push(h('div', { className: 'sao-hp', key: 'hp' },
        h('div', { className: 'sao-hp-main', title: hasPressure ? '上下文已用 ' + pressure.percent + '%' : DEMO.hpVal },
          h('div', { className: 'sao-hp-track' },
            hpMode === 'mask'
              ? h('img', {
                alt: '',
                src: hpFillSrc,
                style: { transform: 'translateX(' + Math.round((hpValue - 1) * 258) + 'px)' },
              })
              : h('i', { className: 'sao-hp-fill', 'data-tone': hpTone, style: { '--fill': hpValue } })),
          h('span', { className: 'sao-hp-label sao-hp-name' }, DEMO.hpName),
          h('span', { className: 'sao-hp-label sao-hp-val' }, hpValText),
          h('span', { className: 'sao-hp-label sao-hp-lv' }, lvText)),
        h('div', { className: 'sao-hp-extra', title: cacheHit === null ? '缓存命中率：暂无用量数据' : '缓存命中率 ' + mpText },
          h('div', { className: 'sao-hp-track' },
            hpMode === 'mask'
              ? h('img', {
                alt: '',
                src: mpFillSrc,
                style: { transform: 'translateX(' + Math.round((mpValue - 1) * 125 - 3) + 'px)' },
              })
              : h('i', { className: 'sao-hp-fill', 'data-tone': mpTone, style: { '--fill': mpValue } })),
          h('span', { className: 'sao-hp-label' }, '缓存命中'),
          h('span', { className: 'sao-hp-label sao-mp-val' }, mpText))))


      // 左栏菜单
      if (missing) {
        children.push(h('div', { className: 'sao-hint', key: 'hint' },
          '没有找到原生边栏，SAO 菜单暂时无法生成。请查看 docs/DOM-NOTES.md。'))
        children.push(h('div', { className: 'sao-left', key: 'left' },
          h('button', { className: 'sao-main', type: 'button', 'aria-label': 'SAO 主菜单（不可用）', 'aria-disabled': 'true' },
            h('span', { className: 'sao-skin' }),
            h('span', { className: 'sao-glyph', dangerouslySetInnerHTML: { __html: MAIN_GLYPH } }))))
      } else {
        const ico = (key) => h('span', { className: 'sao-ico', dangerouslySetInnerHTML: { __html: iconMarkup(key) } })
        const itemIco = (key) => h('span', { className: 'sao-item-ico', dangerouslySetInnerHTML: { __html: iconMarkup(key) } })

        children.push(h('div', { className: 'sao-left', key: 'left' },
          h('button', {
            type: 'button',
            className: 'sao-main' + (open ? ' open' : ''),
            'aria-label': 'SAO 主菜单',
            'aria-expanded': open,
            title: 'SAO 主菜单',
            onClick: toggle,
          },
          h('span', { className: 'sao-skin' }),
          h('span', { className: 'sao-glyph', dangerouslySetInnerHTML: { __html: MAIN_GLYPH } })),
          h('div', { className: 'sao-lv1' + (open ? ' on' : ''), role: 'menu', 'aria-label': 'SAO 菜单' },
            entries.map((entry, index) => {
              const delay = (Math.min(entries.length, 5) - index) * 100 + 'ms'
              if (entry.kind === 'workspaces') {
                const activeWorkspace = cascade.workspaces.some((ws) => ws.active)
                return h('button', {
                  key: entry.key,
                  type: 'button',
                  role: 'menuitem',
                  className: 'sao-btn has-sub' + (showWorkspaces || activeWorkspace ? ' active' : ''),
                  style: { '--sao-delay': delay },
                  title: entry.label + ' · ' + cascade.workspaces.length + ' 个工作区',
                  'aria-label': entry.label,
                  'aria-haspopup': 'menu',
                  'aria-expanded': showWorkspaces,
                  onMouseEnter: () => { setHover(index); setSub(-1) },
                  onFocus: () => { setHover(index); setSub(-1) },
                  onClick: () => { playUiSound('tap'); setHover(index) },
                },
                h('span', { className: 'sao-skin' }),
                ico('item/folder.png'))
              }

              if (entry.kind === 'search') {
                return h('button', {
                  key: entry.key,
                  type: 'button',
                  role: 'menuitem',
                  className: 'sao-btn' + (searchVisible ? ' active' : ''),
                  style: { '--sao-delay': delay },
                  title: '搜索会话',
                  'aria-label': entry.label,
                  onMouseEnter: () => { setHover(index); setSub(-1) },
                  onFocus: () => { setHover(index); setSub(-1) },
                  onClick: () => { playUiSound('tap'); setHover(index) },
                },
                h('span', { className: 'sao-skin' }),
                ico('item/search.png'))
              }

              if (entry.kind === 'caption') {
                return h('button', {
                  key: entry.key,
                  type: 'button',
                  role: 'menuitem',
                  className: 'sao-btn',
                  style: { '--sao-delay': delay },
                  title: entry.label + ' · 原生菜单',
                  'aria-label': entry.label,
                  'aria-haspopup': 'menu',
                  onMouseEnter: () => { setHover(index); setSub(-1) },
                  onFocus: () => { setHover(index); setSub(-1) },
                  onClick: (event) => {
                    playUiSound('tapSoft')
                    const rect = event.currentTarget.getBoundingClientRect()
                    closeMenu()
                    window.setTimeout(() => { openCaptionMenu(entry.menuName, rect) }, 0)
                  },
                },
                h('span', { className: 'sao-skin' }),
                ico(entry.menuName === 'edit' ? 'app/edit.png' : 'app/application.png'))
              }

              if (entry.kind === 'settings') {
                return h('button', {
                  key: entry.key,
                  type: 'button',
                  role: 'menuitem',
                  className: 'sao-btn has-sub' + (showSettingsMenu ? ' active' : ''),
                  style: { '--sao-delay': delay },
                  title: entry.label + ' · ' + SETTINGS_ROWS.length + ' 项',
                  'aria-label': entry.label,
                  'aria-haspopup': 'menu',
                  'aria-expanded': showSettingsMenu,
                  onMouseEnter: () => { setHover(index); setSub(-1) },
                  onFocus: () => { setHover(index); setSub(-1) },
                  onClick: () => { playUiSound('tap'); setHover(index) },
                },
                h('span', { className: 'sao-skin' }),
                ico('symbol/setting.png'))
              }

              const panel = entry.panel
              return h('button', {
                key: entry.key,
                type: 'button',
                role: 'menuitem',
                className: 'sao-btn' + (panel.active ? ' active' : ''),
                style: { '--sao-delay': delay },
                title: entry.label,
                'aria-label': entry.label,
                'aria-current': panel.active ? 'page' : undefined,
                onMouseEnter: () => { setHover(index); setSub(-1) },
                onFocus: () => { setHover(index); setSub(-1) },
                onClick: () => {
                  playUiSound('tap')
                  closeMenu()
                  if (panel.id && selectPanelById(panel.id)) return
                  try { if (panel.button) panel.button.click() } catch { /* 元素已卸载 */ }
                },
              },
              h('span', { className: 'sao-skin' }),
              ico(iconKeyFor(panel.label)))
            }))))

        /* 悬停标题气泡：只给没有子菜单的面板按钮（工作区由二级标题条代替） */
        if (open && hoverEntry && hoverEntry.kind === 'panel') {
          children.push(h('div', {
            className: 'sao-cap',
            key: 'cap',
            style: { top: 'calc(50% - ' + columnHeight / 2 + 'px + ' + (hover * 70 + 32) + 'px - 12px)' },
          }, hoverEntry.label))
        }

        /* 二级：工作区 */
        if (showWorkspaces) {
          children.push(h('div', {
            className: 'sao-lv2 on',
            key: 'lv2',
            role: 'menu',
            'aria-label': '工作区',
            style: { top: lv2Top },
          },
          h('div', { className: 'sao-lv2-cap' },
            prefs.naming === 'game' ? '通讯 ／ 好友与队伍' : '工作区 ／ 工作区与会话'),
          cascade.workspaces.length === 0 && cascade.archivedSessions.length === 0
            ? h('div', { className: 'sao-item sao-item-empty', key: 'ws-empty' }, '暂无工作区')
            : [
              ...cascade.workspaces.map((ws, index) => h('button', {
                key: ws.id,
                type: 'button',
                role: 'menuitem',
                className: 'sao-item' + (ws.active ? ' active' : '')
                  + (sub === index ? ' selected' : '')
                  + (ws.sessions.length > 0 ? ' has-sub' : ''),
                title: ws.title,
                onMouseEnter: () => setSub(index),
                onFocus: () => setSub(index),
                onClick: () => setSub(index),
              },
              itemIco('item/folder.png'),
              h('span', { className: 'sao-item-txt' }, ws.title),
              h('span', { className: 'sao-item-count' }, String(ws.sessions.length)),
              ws.sessions.length > 0 ? h('span', { className: 'sao-item-arrow' }) : null)),
              cascade.archivedSessions.length > 0
                ? h('button', {
                  key: '__archived__',
                  type: 'button',
                  role: 'menuitem',
                  className: 'sao-item sao-item-archived' + (sub === ARCHIVED_ROW ? ' selected' : ''),
                  title: '已归档会话（点开可恢复）',
                  onMouseEnter: () => setSub(ARCHIVED_ROW),
                  onFocus: () => setSub(ARCHIVED_ROW),
                  onClick: () => setSub(ARCHIVED_ROW),
                },
                itemIco('item/items.png'),
                h('span', { className: 'sao-item-txt' }, '已归档会话'),
                h('span', { className: 'sao-item-count' }, String(cascade.archivedSessions.length)),
                h('span', { className: 'sao-item-arrow' }))
                : null,
            ]))
        }

        /* 三级：该工作区的会话 + 新建会话 */
        if (subWorkspace) {
          children.push(h('div', {
            className: 'sao-lv3 on',
            key: 'lv3',
            role: 'menu',
            'aria-label': subWorkspace.title,
            style: { top: lv3Top },
          },
          h('button', {
            type: 'button',
            className: 'sao-item sao-item-new',
            title: '在「' + subWorkspace.title + '」新建会话',
            onClick: () => { playUiSound('newSession'); startSessionFor(subWorkspace.id); closeMenu() },
          },
          itemIco('item/add.png'),
          h('span', { className: 'sao-item-txt' }, '新建会话')),
          subWorkspace.sessions.length === 0
            ? h('div', { className: 'sao-item sao-item-empty', key: 'ses-empty' }, '暂无会话')
            : subWorkspace.sessions.map((session) => h('button', {
              key: session.id,
              type: 'button',
              role: 'menuitem',
              className: 'sao-item' + (session.active ? ' active' : '') + (session.running ? ' running' : ''),
              title: session.title + '（右键归档）',
              onClick: () => { playUiSound('tap'); openSessionById(session.id); closeMenu() },
              onContextMenu: (event) => {
                event.preventDefault()
                playUiSound('archive')
                archiveSessionById(session.id)
                closeMenu()
              },
            },
            itemIco('symbol/msg.png'),
            h('span', { className: 'sao-item-txt' }, session.title),
            session.running
              ? h('span', { className: 'sao-item-run', title: '进行中' })
              : (session.active ? h('span', { className: 'sao-item-now' }, '当前') : null)))))
        }

        /* 二级：设置（原生设置 / 意见反馈 / 退出登录 / SAO 界面皮肤） */
        if (showSettingsMenu) {
          const game = prefs.naming === 'game'
          children.push(h('div', {
            className: 'sao-lv2 sao-lv2-settings on',
            key: 'lv2-settings',
            role: 'menu',
            'aria-label': '设置',
            style: { top: lv2Top },
          },
          h('div', { className: 'sao-lv2-cap' }, game ? '系统 ／ 选项与登出' : '设置 ／ 原生与本插件'),
          SETTINGS_ROWS.map((row) => h('button', {
            key: row.key,
            type: 'button',
            role: 'menuitem',
            className: 'sao-item' + (row.key === 'sao' ? ' sao-item-new' : ''),
            title: game ? row.labelGame : row.label,
            'aria-label': game ? row.labelGame : row.label,
            onClick: () => {
              playUiSound('tap')
              closeMenu()
              row.run()
            },
          },
          itemIco(row.icon),
          h('span', { className: 'sao-item-txt' }, game ? row.labelGame : row.label),
          h('span', { className: 'sao-item-count' }, row.hint)))))
        }

        /* 二级（搜索模式）：输入框 + 命中会话 */
        if (searchVisible) {
          const results = search.items.map((item) => {
            const id = item.sessionId
            const row = sessionSnapshot && sessionSnapshot.byId ? sessionSnapshot.byId[id] : null
            const title = row ? (row.displayTitle || String(id)) : String(id)
            return h('button', {
              key: String(id),
              type: 'button',
              role: 'menuitem',
              className: 'sao-item sao-search-item',
              title,
              onClick: () => { playUiSound('tap'); openSessionById(id); closeMenu() },
            },
            h('span', { className: 'sao-search-main' }, title),
            h('span', { className: 'sao-search-sub' }, String(item.snippet || '')))
          })
          children.push(h('div', {
            className: 'sao-lv2 sao-search on',
            key: 'search',
            role: 'menu',
            'aria-label': '搜索会话',
            style: { top: lv2Top },
          },
          h('div', { className: 'sao-lv2-cap' }, '搜索 ／ 会话内容'),
          h('input', {
            className: 'sao-search-input',
            value: search.q,
            placeholder: '输入关键词…',
            spellCheck: false,
            autoFocus: true,
            onChange: (e) => setSearch((s) => ({ ...s, q: e.target.value })),
            onKeyDown: (e) => {
              if (e.key === 'Escape') { e.stopPropagation(); closeMenu() }
            },
          }),
          search.notice ? h('div', { className: 'sao-search-note', key: 'search-note' }, search.notice) : null,
          search.loading
            ? h('div', { className: 'sao-item sao-item-empty', key: 'search-loading' }, '搜索中…')
            : search.error
              ? h('div', { className: 'sao-item sao-item-empty', key: 'search-error' }, '搜索失败：' + search.error)
              : search.q.trim() === ''
                ? h('div', { className: 'sao-item sao-item-empty', key: 'search-hint' }, '输入关键词搜索会话')
                : results.length === 0
                  ? h('div', { className: 'sao-item sao-item-empty', key: 'search-empty' }, '没有匹配会话')
                  : results))
        }

        /* 三级（归档模式）：列出已归档会话，点一下就恢复 */
        if (showArchived) {
          children.push(h('div', {
            className: 'sao-lv3 on',
            key: 'lv3-archived',
            role: 'menu',
            'aria-label': '已归档会话',
            style: { top: lv3Top },
          },
          h('div', { className: 'sao-lv2-cap' }, '已归档会话 ／ 点击恢复'),
          cascade.archivedSessions.length === 0
            ? h('div', { className: 'sao-item sao-item-empty', key: 'arch-empty' }, '暂无归档')
            : cascade.archivedSessions.map((session) => h('button', {
              key: session.id,
              type: 'button',
              role: 'menuitem',
              className: 'sao-item',
              title: '恢复：' + session.title,
              onClick: () => { playUiSound('unarchive'); unarchiveSessionById(session.id); closeMenu() },
            },
            itemIco('item/items.png'),
            h('span', { className: 'sao-item-txt' }, session.title),
            h('span', { className: 'sao-item-now' }, '恢复')))))
        }
      }

      /* ---- 窗口外壳：SAO 四角括号 + 缩放手柄（标题栏是宿主自己的会话头） ---- */
      const handleFor = (edge, title) => h('div', {
        key: edge,
        className: 'sao-win-rh ' + edge,
        title,
        onPointerDown: (e) => startResize(edge, e),
      })

      if (prefs.float !== false && frameRect) {
        children.push(h('div', { className: 'sao-win sao-win-chat', key: 'win' },
          // 全局面板没有会话头 → 这条自绘标题条就是它的窗口标题栏（拖 / ⟲ / — / ✕）
          globalPanel ? h('div', {
            className: 'sao-win-gbar',
            title: '拖动标题条移动窗口',
            onPointerDown: (e) => startDrag(e),
          },
          h('button', {
            type: 'button',
            className: 'sao-win-btn',
            title: '还原窗口尺寸与位置',
            'aria-label': '还原窗口尺寸与位置',
            onPointerDown: (e) => { e.stopPropagation() },
            onClick: (e) => { e.stopPropagation(); resetChatWindow() },
          }, restoreIcon()),
          h('span', { className: 'sao-win-dot' }),
          h('span', { className: 'sao-win-title' }, globalTitle),
          h('span', { className: 'sao-win-sp' }),
          h('button', {
            type: 'button',
            className: 'sao-win-btn',
            title: winMin ? '展开窗口' : '收起窗口（只留标题条）',
            'aria-label': winMin ? '展开窗口' : '收起窗口',
            onPointerDown: (e) => { e.stopPropagation() },
            onClick: (e) => { e.stopPropagation(); toggleWinMin() },
          }, winMin ? '▢' : '—'),
          h('button', {
            type: 'button',
            className: 'sao-win-btn close',
            title: '关闭面板（回到对话）',
            'aria-label': '关闭面板',
            onPointerDown: (e) => { e.stopPropagation() },
            onClick: (e) => {
              e.stopPropagation()
              playUiSound('panelClose')
              selectPanelById(null)
            },
          }, '✕')) : null,
          winMin ? null : [
            handleFor('e', '拖动调整宽度'),
            handleFor('w', '拖动调整宽度'),
            handleFor('s', '拖动调整高度'),
            handleFor('se', '拖动调整大小'),
          ]))
      }

      /* 右栏窗口：位置/尺寸来自 --sao-rw-*；顶部自绘标题条（左上角还原按钮） */
      if (prefs.float !== false && rightOpen && !rightFullscreen) {
        const rightTitle = (prefs.naming === 'game' ? '情报面板' : 'RIGHTBAR') + ' · ' + CLIENT_VERSION
        children.push(h('div', { className: 'sao-win sao-win-right', key: 'rwin' },
          h('div', {
            className: 'sao-win-rbar',
            title: '拖动顶部空条移动窗口；页签按住拖到窗口外 = 独立浮窗',
          },
          h('button', {
            type: 'button',
            className: 'sao-win-btn',
            title: '还原窗口尺寸与位置',
            'aria-label': '还原窗口尺寸与位置',
            onPointerDown: (e) => { e.stopPropagation() },
            onClick: resetRightWindow,
          }, restoreIcon()),
          h('span', { className: 'sao-win-dot' }),
          h('span', { className: 'sao-win-title' }, rightTitle),
          h('span', { className: 'sao-win-sp' }),
          h('button', {
            type: 'button',
            className: 'sao-win-btn',
            title: rightMinimized ? '展开右栏窗口' : '收起右栏窗口（只留标题条）',
            'aria-label': rightMinimized ? '展开右栏窗口' : '收起右栏窗口',
            onPointerDown: (e) => { e.stopPropagation() },
            onClick: (e) => { e.stopPropagation(); toggleRightMin() },
          }, rightMinimized ? '▢' : '—'),
          h('button', {
            type: 'button',
            className: 'sao-win-btn',
            title: '右栏全屏 / 还原（全屏时页签不能拖出）',
            'aria-label': '右栏全屏',
            onPointerDown: (e) => { e.stopPropagation() },
            onClick: () => {
              playUiSound('windowMax')
              clickRightPanelButton('[data-sidebar-right-mode]')
              window.setTimeout(() => window.dispatchEvent(new Event('sao-ui:right-changed')), 320)
            },
          }, fullscreenIcon()),
          h('button', {
            type: 'button',
            className: 'sao-win-btn close',
            title: '收起右栏',
            'aria-label': '收起右栏',
            onPointerDown: (e) => { e.stopPropagation() },
            onClick: () => {
              playUiSound('panelClose')
              clickRightPanelButton('[data-sidebar-right-toggle]')
            },
          }, '✕')),
          rightMinimized ? null : [
            h('div', { key: 'rw', className: 'sao-win-rh w', title: '拖动调整宽度',
              onPointerDown: (e) => startRightResize('w', e) }),
            h('div', { key: 're', className: 'sao-win-rh e', title: '拖动调整宽度',
              onPointerDown: (e) => startRightResize('e', e) }),
            h('div', { key: 'rs', className: 'sao-win-rh s', title: '拖动调整高度',
              onPointerDown: (e) => startRightResize('s', e) }),
            h('div', { key: 'rse', className: 'sao-win-rh se', title: '拖动调整大小',
              onPointerDown: (e) => startRightResize('se', e) }),
          ]))
      }

      /* SAO 设置窗：左栏「设置」打开的是它（不是原生左下角那三样） */
      if (setWin) {
        children.push(h('div', {
          className: 'sao-win sao-win-set sao-win-shell',
          key: 'setwin',
        },
        h('div', {
          className: 'sao-win-head',
          title: '拖动移动设置窗口',
          onPointerDown: startSettingsDrag,
        },
        h('span', { className: 'sao-win-grip' }),
        h('span', { className: 'sao-win-dot' }),
        h('span', { className: 'sao-win-title' }, 'SAO SYSTEM'),
        h('span', { className: 'sao-win-sub' }, (prefs.naming === 'game' ? '系统 ／ 选项' : '设置 ／ 外观与皮肤') + ' · ' + CLIENT_VERSION),
        h('span', { className: 'sao-win-sp' }),
        h('button', {
          type: 'button',
          className: 'sao-win-btn',
          title: '还原窗口尺寸与位置',
          'aria-label': '还原窗口尺寸与位置',
          onPointerDown: (e) => { e.stopPropagation() },
          onClick: () => {
            playUiSound('windowRestore')
            settingsMinimized = false
            winGeom.settings = settingsDefaultRect()
            saveWinGeom()
            writeSettingsVars(winGeom.settings)
            notifyWin()
          },
        }, restoreIcon()),
        h('button', {
          type: 'button',
          className: 'sao-win-btn',
          title: settingsMinimized ? '展开设置窗口' : '收起设置窗口（只留标题条）',
          'aria-label': settingsMinimized ? '展开设置窗口' : '收起设置窗口',
          onPointerDown: (e) => { e.stopPropagation() },
          onClick: (e) => { e.stopPropagation(); toggleSettingsMin() },
        }, settingsMinimized ? '▢' : '—'),
        h('button', {
          type: 'button',
          className: 'sao-win-btn close',
          title: '关闭设置窗口',
          'aria-label': '关闭设置窗口',
          onPointerDown: (e) => { e.stopPropagation() },
          onClick: closeSettingsWin,
        }, '✕')),
        settingsMinimized ? null : h('div', { className: 'sao-win-body' },
          h(SaoSettings),
          h('div', { className: 'sao-set-row sao-set-native' },
            h('div', { className: 'sao-set-label' }, '原生设置'),
            h('button', {
              type: 'button',
              className: 'sao-dir-btn',
              onClick: () => { playUiSound('panelOpen'); openNativeAccountItem('settings') },
            }, '打开 DSH 设置'),
            h('span', { className: 'sao-set-note' }, '意见反馈 / 退出登录 也可从左栏「设置」的二级菜单直接进。')))))
      }

      /* 原生设置窗的 SAO 窗框：四角括号 + ⟲ + 右/下缩放手柄。
         标题与 ✕ 仍归宿主自己的设置页（不抢它的按钮）。 */
      if (prefs.float !== false && nativeSetOpen) {
        children.push(h('div', { className: 'sao-win sao-win-setn', key: 'nsetwin' },
          h('button', {
            type: 'button',
            className: 'sao-win-btn sao-setn-restore',
            title: '还原窗口尺寸与位置',
            'aria-label': '还原窗口尺寸与位置',
            onPointerDown: (e) => { e.stopPropagation() },
            onClick: () => {
              playUiSound('windowRestore')
              nativeSetMinimized = false
              document.documentElement.removeAttribute('data-sao-nset-min')
              winGeom.native = nativeSettingsDefaultRect()
              saveWinGeom()
              writeNativeSettingsVars(winGeom.native)
              notifyWin()
            },
          }, restoreIcon()),
          h('button', {
            type: 'button',
            className: 'sao-win-btn sao-setn-min',
            title: nativeSetMinimized ? '展开原生设置窗口' : '收起原生设置窗口（只留按钮）',
            'aria-label': nativeSetMinimized ? '展开原生设置窗口' : '收起原生设置窗口',
            onPointerDown: (e) => { e.stopPropagation() },
            onClick: (e) => { e.stopPropagation(); toggleNativeSetMin() },
          }, nativeSetMinimized ? '▢' : '—'),
          [
            h('div', { key: 'nse', className: 'sao-win-rh e', title: '拖动调整宽度',
              onPointerDown: (e) => startNativeSettingsResize('e', e) }),
            h('div', { key: 'nss', className: 'sao-win-rh s', title: '拖动调整高度',
              onPointerDown: (e) => startNativeSettingsResize('s', e) }),
            h('div', { key: 'nsse', className: 'sao-win-rh se', title: '拖动调整大小',
              onPointerDown: (e) => startNativeSettingsResize('se', e) }),
          ]))
      }

      return h('div', {
        className: 'sao-ui',
        ref: layerRef,
        'data-theme': prefs.theme,
        'data-hp': hpMode,
        'data-clk': hpMode === 'mask' ? 'mask' : 'css',
        'data-segbar': prefs.bar === 'seg' ? '1' : '0',
        'data-danger': prefs.danger,
      }, children)
    }


    /**
     * 会话窗口左上角的「还原窗口尺寸与位置」按钮。
     *
     * 注册进 conversation.header.leading（single 槽位、当前无占用），
     * 它落在原生会话头的第 1 列 = 标题左边，也就是窗口左上角。
     * 浮窗关闭时渲染 null。
     */
    function SaoWindowRestore() {
      const prefs = usePrefs()
      if (prefs.float === false) return null
      return h('div', { className: 'sao-hbtns sao-hbtns-lead' },
        h('button', {
          type: 'button',
          className: 'sao-hbtn',
          title: '还原窗口尺寸与位置',
          'aria-label': '还原窗口尺寸与位置',
          onClick: (event) => { event.stopPropagation(); resetChatWindow() },
        }, restoreIcon()))
    }

    /**
     * 会话头右端的窗口按钮（— ✕）。
     *
     * 注册进 conversation.session.header.utilities（list 槽位 = 纯追加，不动别人的按钮），
     * 所以它落在原生 header 最右端，就是原型 .p-head 里那两颗窗口按钮的位置。
     * 浮窗关闭时渲染 null —— 不留任何残留。
     */
    function SaoWindowControls() {
      const minimized = useWinState()
      const prefs = usePrefs()
      if (prefs.float === false) return null
      return h('div', { className: 'sao-hbtns' },
        h('button', {
          type: 'button',
          className: 'sao-hbtn',
          title: minimized ? '还原窗口' : '收起窗口',
          'aria-label': minimized ? '还原窗口' : '收起窗口',
          onClick: (event) => { event.stopPropagation(); toggleWinMin() },
        }, minimized ? '▢' : '—'),
        h('button', {
          type: 'button',
          className: 'sao-hbtn close',
          title: '隐藏会话窗口（点左栏任意会话恢复）',
          'aria-label': '隐藏会话窗口',
          onClick: (event) => { event.stopPropagation(); hideChatWindow() },
        }, '✕'))
    }

    /* ================================================================ *
     * 设置页
     * ================================================================ */
    function Seg({ value, options, onChange }) {
      return h('div', { className: 'sao-seg' },
        options.map(([val, label]) => h('button', {
          key: val, type: 'button', className: value === val ? 'on' : '',
          onClick: () => onChange(val),
        }, label)))
    }

    /* ---------------------------------------------------------------- *
     * Wallpaper Engine 壁纸库选择器（v37）
     *
     * 卡片网格：缩略图 + 标题 + 类型角标。点一张就换成它（视频类立刻开始播）。
     * 一次只画前 120 张 —— 库能有好几百项，一次画几千个 <img> 会让设置窗卡住；
     * 上面的输入框按标题过滤，够用。
     * ---------------------------------------------------------------- */
    const WE_PAGE = 120

    function WePicker({ prefs }) {
      const cat = useWeCatalog()
      const [filter, setFilter] = React.useState('')
      const [dirDraft, setDirDraft] = React.useState(prefs.weDir || '')

      React.useEffect(() => {
        if (!weCatalog.loaded && !weCatalog.loading) void loadWeLibrary(prefs.weDir)
      }, [prefs.weDir])

      const keyword = filter.trim().toLowerCase()
      const matched = keyword === ''
        ? cat.items
        : cat.items.filter((item) => String(item.title || '').toLowerCase().includes(keyword))
      const shown = matched.slice(0, WE_PAGE)

      const pick = (item) => {
        playUiSound('apply')
        store.set({ weWall: String(item.id), wallpaper: '' })
        void loadWeWallpaper(item).then(() => applyWallpaper())
      }

      const clear = () => {
        playUiSound('apply')
        store.set({ weWall: '' })
        void loadWallpaper(prefs.wallpaper).then(() => applyWallpaper())
      }

      const status = cat.loading
        ? h('div', { className: 'sao-dir-status' }, '正在扫描 Wallpaper Engine 壁纸库…')
        : !cat.found
          ? h('div', { className: 'sao-dir-status' },
            h('span', { className: 'sao-warn' }, '没有找到 Wallpaper Engine 壁纸库'),
            h('br'),
            '装过 Wallpaper Engine 的话，把创意工坊目录填到下面那行；'
            + '也可以写在插件配置的 wallpaperEngineDir 里。')
          : h('div', { className: 'sao-we-head' },
            h('div', { className: 'sao-we-count' },
              '共 ' + cat.counts.total + ' 项 · 动态 ' + cat.counts.video + ' / 静态 ' + cat.counts.image),
            h('div', { className: 'sao-we-root', title: cat.root || '' }, cat.root || ''))

      return h('div', { className: 'sao-we' },
        h('div', { className: 'sao-we-bar' },
          h('input', {
            className: 'sao-dir-input',
            value: filter,
            placeholder: '按标题过滤（例如 亚丝娜 / 露营）',
            spellCheck: false,
            onChange: (e) => setFilter(e.target.value),
          }),
          h('button', {
            type: 'button', className: 'sao-dir-btn',
            onClick: () => { playUiSound('apply'); void loadWeLibrary(prefs.weDir, true) },
          }, cat.loading ? '扫描中…' : '重新扫描'),
          h('button', {
            type: 'button', className: 'sao-dir-btn',
            disabled: !prefs.weWall,
            onClick: clear,
          }, '不用库壁纸')),
        status,
        cat.found && shown.length > 0
          ? h('div', { className: 'sao-we-grid' }, shown.map((item) => {
            const on = String(item.id) === String(prefs.weWall)
            const vw = Number(item.videoWidth) || 0
            const vh = Number(item.videoHeight) || 0
            const pw = Number(item.previewWidth) || 0
            const ph = Number(item.previewHeight) || 0
            const dimText = item.hasVideo
              ? (vw && vh ? vw + '×' + vh : '')
              : (pw && ph ? pw + '×' + ph : '')
            /* 低清判据：视频 < 720p，或静态缩略图长边 < 1280（创意工坊常见的方图都在这档） */
            const low = item.hasVideo
              ? (vh > 0 && vh < 720)
              : (Math.max(pw, ph) > 0 && Math.max(pw, ph) < 1280)
            return h('button', {
              key: item.id,
              type: 'button',
              className: 'sao-we-card' + (on ? ' on' : ''),
              title: item.title + '\n' + item.id
                + (item.hasVideo
                  ? '\n动态壁纸（本机 mp4，' + (dimText || '尺寸未知') + '，可播放）'
                  : '\n静态：创意工坊缩略图 ' + (dimText || '尺寸未知') + '（scene/web 类只有这张方图）')
                + (low ? '\n源分辨率偏低，铺满会放大；建议「壁纸适配 → 完整+模糊底」' : ''),
              onClick: () => pick(item),
            },
              h('span', { className: 'sao-we-thumb-wrap' },
                item.hasPreview
                  ? h('img', { className: 'sao-we-thumb', src: item.previewUrl, loading: 'lazy', alt: '' })
                  : h('span', { className: 'sao-we-thumb sao-we-thumb-empty' }, '无预览'),
                h('span', { className: 'sao-we-badge' + (item.hasVideo ? ' video' : '') },
                  item.hasVideo ? '动态' : (item.type === 'web' ? '网页' : '静态')),
                dimText
                  ? h('span', { className: 'sao-we-dims' + (low ? ' low' : '') }, dimText)
                  : null),
              h('span', { className: 'sao-we-name' }, item.title))
          }))
          : null,
        cat.found && matched.length > shown.length
          ? h('div', { className: 'sao-set-note' },
            '只画前 ' + shown.length + ' 项（共 ' + matched.length + ' 项匹配），输入过滤词可缩小范围。')
          : null,
        h('div', { className: 'sao-set-note' },
          '动态壁纸用你本机的 mp4 直接播（1080p~4K）；**网页类（Web）在跨源沙箱里真跑**；'
          + 'scene 类是 Wallpaper Engine 的私有 3D 场景，里面没有成图，只能拿创意工坊的'
          + '**方形缩略图**当静帧 —— 这类图右下角标着真实尺寸（150²~1200²），铺满会放大并裁切，'
          + '用「壁纸适配 → 完整+模糊底」不裁也不空；要看它真的动，点下面的「用 Wallpaper Engine 播放这张」。'),
        h('div', { className: 'sao-we-dir' },
          h('input', {
            className: 'sao-dir-input', value: dirDraft,
            placeholder: '壁纸库路径（留空 = 自动探测 Steam 库）',
            spellCheck: false, onChange: (e) => setDirDraft(e.target.value),
          }),
          h('button', {
            type: 'button', className: 'sao-dir-btn',
            onClick: () => {
              const next = dirDraft.trim()
              playUiSound('apply')
              store.set({ weDir: next })
              void loadWeLibrary(next, true)
            },
          }, '换路径')))
    }

    function SaoSettings() {
      const prefs = usePrefs()
      const wall = useWallpaperState()
      const [dirDraft, setDirDraft] = React.useState(prefs.assetsDir || '')
      const [wallDraft, setWallDraft] = React.useState(prefs.wallpaper || '')
      const [probe, setProbe] = React.useState({ state: 'loading', info: null })
      const [diag, setDiag] = React.useState('')
      /* v39：用 WE 本体真渲染（scene 类）的调用状态 + WE 本体是否找得到 */
      const [wePlay, setWePlay] = React.useState({ state: 'idle' })
      const [weEngine, setWeEngine] = React.useState({ state: 'loading', found: false, exe: null })

      React.useEffect(() => {
        let alive = true
        try {
          fetch(WE_ROUTE + '/engine', { credentials: 'same-origin' })
            .then((res) => res.json())
            .then((data) => {
              if (!alive) return
              setWeEngine({ state: 'done', found: Boolean(data && data.found), exe: (data && data.exe) || null })
            })
            .catch(() => { if (alive) setWeEngine({ state: 'done', found: false, exe: null }) })
        } catch { /* 非浏览器环境 / 旧版 Host 没有这个端点 */ }
        return () => { alive = false }
      }, [])

      const reprobe = React.useCallback(async (dir) => {
        setProbe({ state: 'loading', info: null })
        const result = await loadAssets(dir)
        applyAssetVars()
        setProbe({ state: 'done', info: result })
      }, [])

      React.useEffect(() => { void reprobe(prefs.assetsDir) }, [reprobe, prefs.assetsDir])

      const status = probe.state === 'loading'
        ? h('div', { className: 'sao-dir-status' }, '正在探测素材目录…')
        : probe.info && probe.info.found
          ? h('div', { className: 'sao-dir-status' },
            h('span', { className: 'sao-ok' }, '已找到素材目录（血条/时钟使用贴图形态）'),
            h('br'), probe.info.root, h('br'),
            '可用素材 ' + probe.info.available.length + ' / ' + Object.keys(ASSET_MAP).length + ' 个')
          : h('div', { className: 'sao-dir-status' },
            h('span', { className: 'sao-warn' }, '未找到素材目录：血条与时钟切换为纯 CSS 形态（功能不受影响）'),
            h('br'), '可在此填写路径，或在插件配置里设置 assetsDir。')

      const wallStatus = wall.found
        ? h('div', { className: 'sao-dir-status' },
          h('span', { className: 'sao-ok' },
            wall.kind === 'video'
              ? '动态壁纸已加载：视频铺满整屏 + UI 半透明已生效'
              : wall.kind === 'web'
                ? '网页壁纸已加载：在跨源沙箱 iframe 里真跑（不是截图）'
                : '壁纸已加载：UI 半透明 + 毛玻璃已生效'),
          h('br'),
          wall.weId ? (wall.title + '（Wallpaper Engine ' + wall.weId + '）') : wall.path,
          h('br'),
          wall.kind === 'web'
            ? '网页 · 不裁不缩放，按你自己的布局铺满'
            : (wall.width && wall.height ? '源头 ' + wall.width + '×' + wall.height + ' · ' : '')
              + (wall.kind === 'video'
                ? '视频 ' + Math.max(1, Math.round(wall.size / 1048576)) + ' MB，静音循环播放'
                : '大小 ' + Math.max(1, Math.round(wall.size / 1024)) + ' KB'))
        : h('div', { className: 'sao-dir-status' },
          h('span', { className: 'sao-warn' }, '没有找到壁纸：只保留 SAO 覆盖层，其他功能不受影响'),
          h('br'), '从上面的壁纸库挑一张，或填一个图片绝对路径（也可以放到插件包同级的测试壁纸.png）。')

      /* 启动画面：脚本是 <head> 注入的，这里只问 Host 要「本机有哪些语音 / 音效」，
         再看注入的脚本在不在（插件配置里 startup:false 时它不会被注入）。 */
      const [voices, setVoices] = React.useState([])
      const [sfxList, setSfxList] = React.useState([])
      const [startupReady, setStartupReady] = React.useState(false)

      React.useEffect(() => {
        let alive = true
        try {
          fetch(ROUTE + '/startup?meta=1', { credentials: 'same-origin' })
            .then((res) => res.json())
            .then((data) => {
              if (!alive || !data || !data.ok) return
              setVoices(Array.isArray(data.voices) ? data.voices : [])
              setSfxList(Array.isArray(data.sfx) ? data.sfx : [])
            })
            .catch(() => { /* Host 是旧版、没有这个端点：语音/音效列表留空 */ })
        } catch { /* 非浏览器环境（离屏自检）/ 相对 URL 解析失败 */ }
        return () => { alive = false }
      }, [])

      React.useEffect(() => {
        setStartupReady(Boolean(window.__saoStartup && typeof window.__saoStartup.play === 'function'))
      }, [])

      const currentVoice = typeof prefs.startupVoice === 'string' && prefs.startupVoice !== ''
        ? prefs.startupVoice
        : 'SAO.Kirito'
      const voiceOptions = [['none', '无声'], ...voices.map((id) => [id, VOICE_LABELS[id] || id])]
      if (!voiceOptions.some(([value]) => value === currentVoice)) {
        voiceOptions.push([currentVoice, VOICE_LABELS[currentVoice] || currentVoice])
      }
      const currentSfx = typeof prefs.startupSfx === 'string' && prefs.startupSfx !== ''
        ? prefs.startupSfx
        : 'SAO.NerveGear'
      const sfxOptions = [['none', '无声'], ...sfxList.map((id) => [id, SFX_LABELS[id] || id])]
      if (!sfxOptions.some(([value]) => value === currentSfx)) {
        sfxOptions.push([currentSfx, SFX_LABELS[currentSfx] || currentSfx])
      }
      const volumeValue = typeof prefs.startupVolume === 'number' ? prefs.startupVolume : 0.7

      const startupStatus = h('div', { className: 'sao-set-note' },
        prefs.startup === false
          ? '启动动画已关闭：下次刷新生效，直接把页面打开。'
          : '语音、音效、音量改完点「播放一次」立刻按新设置试听；只有上面的开/关需要刷新。',
        h('br'),
        voices.length > 0
          ? '本机可用语音 ' + voices.length + ' 条（Sounds/LinkStart.*.wav）'
          : '素材目录里没有 Sounds/LinkStart.*.wav：动画照常播，只是没有语音。',
        h('br'),
        sfxList.length > 0
          ? '可用加载音效 ' + sfxList.length + ' 种（Sounds/Startup.*.wav），默认 NerveGear 下潜音。'
          : '素材目录里没有 Sounds/Startup.*.wav：只有光柱，没有下潜音效。',
        h('br'),
        '所有音频都在运行时从你本机的 SAO Utils 主题包读，插件包内不含任何音频。',
        startupReady ? '' : h('br'),
        startupReady ? '' : h('span', { className: 'sao-warn' }, 'Host 没有注入启动脚本（插件配置里的 startup 被关掉了）。'))

      return h('div', { className: 'sao-set' },
        h('div', { className: 'sao-set-row' },
          h('div', { className: 'sao-set-label' }, '启动动画', h('small', null, 'Link Start')),
          h(Seg, {
            value: prefs.startup === false ? 'off' : 'on',
            options: [['on', '开'], ['off', '关']],
            onChange: (v) => store.set({ startup: v === 'on' }),
          })),
        h('div', { className: 'sao-set-row' },
          h('div', { className: 'sao-set-label' }, '启动语音'),
          h(Seg, {
            value: currentVoice,
            options: voiceOptions,
            onChange: (v) => store.set({ startupVoice: v }),
          })),
        h('div', { className: 'sao-set-row' },
          h('div', { className: 'sao-set-label' }, '加载音效', h('small', null, '下潜 / 光柱')),
          h(Seg, {
            value: currentSfx,
            options: sfxOptions,
            onChange: (v) => store.set({ startupSfx: v }),
          })),
        h('div', { className: 'sao-set-row' },
          h('div', { className: 'sao-set-label' }, '启动音量'),
          h(Seg, {
            value: String(volumeValue),
            options: [['0', '静音'], ['0.3', '30%'], ['0.6', '60%'], ['0.9', '90%']],
            onChange: (v) => store.set({ startupVolume: Number(v) }),
          })),
        h('div', { className: 'sao-set-row' },
          h('div', { className: 'sao-set-label' }, '启动预览'),
          h('button', {
            type: 'button',
            className: 'sao-dir-btn',
            disabled: !startupReady,
            title: startupReady
              ? '立即播放一次（语音与音量按上面的设置）'
              : 'Host 未注入启动脚本：检查插件配置里的 startup',
            onClick: () => {
              playUiSound('apply')
              if (startupReady) window.__saoStartup.play()
            },
          }, startupReady ? '播放一次' : '不可用')),
        h('div', { className: 'sao-set-row' }, startupStatus),
        h('div', { className: 'sao-set-row' },
          h('div', { className: 'sao-set-label' }, '对话方案'),
          h(Seg, {
            value: prefs.scheme,
            options: [['native', '原生'], ['a', 'A 任务 HUD'], ['b', 'B 任务日志'], ['c', 'C NPC 对话框'], ['d', 'D 双栏']],
            onChange: (v) => store.set({ scheme: v }),
          })),
        h('div', { className: 'sao-set-row' },
          h('div', { className: 'sao-set-label' }, '菜单命名'),
          h(Seg, {
            value: prefs.naming,
            options: [['dsh', 'DSH 原名'], ['game', '游戏化']],
            onChange: (v) => store.set({ naming: v }),
          })),
        h('div', { className: 'sao-set-row' },
          h('div', { className: 'sao-set-label' }, '明暗主题'),
          h(Seg, {
            value: prefs.theme,
            options: [['dark', '暗色'], ['light', '亮色']],
            onChange: (v) => store.set({ theme: v }),
          })),
        h('div', { className: 'sao-set-row' },
          h('div', { className: 'sao-set-label' }, '血条样式'),
          h(Seg, {
            value: prefs.bar,
            options: [['cont', '连续'], ['seg', '分段']],
            onChange: (v) => store.set({ bar: v }),
          })),
        h('div', { className: 'sao-set-row' },
          h('div', { className: 'sao-set-label' }, '壁纸'),
          h(Seg, {
            value: prefs.wallOn === false ? 'off' : 'on',
            options: [['on', '开（透明 UI）'], ['off', '关']],
            onChange: (v) => store.set({ wallOn: v === 'on' }),
          })),
        h('div', { className: 'sao-set-row' },
          h('div', { className: 'sao-set-label' }, '壁纸适配', h('small', null, '方形缩略图')),
          h(Seg, {
            value: prefs.wallFit || 'auto',
            options: [['auto', '自动'], ['cover', '铺满裁切'], ['contain', '完整留边'], ['blur', '完整+模糊底']],
            onChange: (v) => store.set({ wallFit: v }),
          })),
        h('div', { className: 'sao-set-row' },
          h('div', { className: 'sao-set-label' }, '壁纸库', h('small', null, 'Wallpaper Engine')),
          h(WePicker, { prefs })),
        h('div', { className: 'sao-set-row' },
          h('div', { className: 'sao-set-label' }, '壁纸虚化'),
          h(Seg, {
            value: prefs.blur,
            options: [['6', '6px'], ['8', '8px'], ['12', '12px'], ['16', '16px']],
            onChange: (v) => store.set({ blur: v }),
          })),
        h('div', { className: 'sao-set-row' },
          h('div', { className: 'sao-set-label' }, '界面材质', h('small', null, '窗口与面板')),
          h(Seg, {
            value: prefs.ui === 'clear' ? 'clear' : 'frost',
            options: [['frost', '磨砂半透明'], ['clear', '透明']],
            onChange: (v) => store.set({ ui: v }),
          })),
        h('div', { className: 'sao-set-row' },
          h('div', { className: 'sao-set-label' }, '壁纸文件'),
          h('input', {
            className: 'sao-dir-input', value: wallDraft, placeholder: '留空 = 自动探测（图片绝对路径）',
            spellCheck: false, onChange: (e) => setWallDraft(e.target.value),
          }),
          h('button', {
            type: 'button', className: 'sao-dir-btn',
            onClick: () => {
              const next = wallDraft.trim()
              /* 手填图片路径 = 不再用壁纸库那张（两者互斥，避免"改了没反应"） */
              store.set({ wallpaper: next, weWall: '' })
              void loadWallpaper(next).then(() => applyWallpaper())
            },
          }, '应用')),
        h('div', { className: 'sao-set-row' }, wallStatus),
        /* v39：交给 Wallpaper Engine 本体真渲染（scene/application 类唯一的路） */
        h('div', { className: 'sao-set-row' },
          h('div', { className: 'sao-set-label' }, '真渲染', h('small', null, '交给 WE')),
          h('div', { className: 'sao-we' },
            h('div', { className: 'sao-we-bar' },
              h('button', {
                type: 'button', className: 'sao-dir-btn',
                disabled: !wall.weId || wePlay.state === 'loading',
                title: wall.weId
                  ? '让 Wallpaper Engine 开一个独立弹窗播放这张（不动你桌面上的壁纸）'
                  : '先在壁纸库里选一张',
                onClick: async () => {
                  playUiSound('apply')
                  setWePlay({ state: 'loading' })
                  const result = await playInWallpaperEngine(wall.weId)
                  setWePlay({ state: 'done', result })
                },
              }, wePlay.state === 'loading' ? '正在唤起 WE…' : '用 Wallpaper Engine 播放这张'),
              wePlay.state === 'done'
                ? (wePlay.result && wePlay.result.ok
                  ? h('span', { className: 'sao-ok' }, '已交给 WE（弹窗「' + (wePlay.result.window || 'SAO 壁纸') + '」）')
                  : h('span', { className: 'sao-warn' }, '没成功：' + String((wePlay.result && wePlay.result.reason) || 'unknown')))
                : null,
              h('span', {
                className: weEngine.found ? 'sao-ok' : 'sao-warn',
                title: weEngine.exe || '',
              }, weEngine.state === 'loading'
                ? '正在查找 WE…'
                : weEngine.found ? '已找到 WE' : '未找到 WE'),),
            h('div', { className: 'sao-set-note' },
              '浏览器里没有 Wallpaper Engine 的渲染器（scene 是私有场景图 + .tex 贴图 + 私有 shader），'
              + '所以「动态」和「网页」类能在 DSH 里真跑，而 scene / application 类必须交给 WE 本体画 —— '
              + '点这里会用官方命令行让 WE 开一个独立弹窗，画质/动画/粒子与桌面完全一致，且不改动你当前的桌面壁纸。'))),
        h('div', { className: 'sao-set-row' },
          h('div', { className: 'sao-set-label' }, '浮窗模式'),
          h(Seg, {
            value: prefs.float === false ? 'off' : 'on',
            options: [['on', '开（可拖动）'], ['off', '关']],
            onChange: (v) => store.set({ float: v === 'on' }),
          })),
        h('div', { className: 'sao-set-row' },
          h('div', { className: 'sao-set-label' }, '窗口位置'),
          h('button', {
            type: 'button',
            className: 'sao-dir-btn',
            onClick: () => {
              playUiSound('apply')
              resetFloat()
            },
          }, '重置位置')),
        h('div', { className: 'sao-set-row' },
          h('div', { className: 'sao-set-label' }, 'HP 危险态'),
          h(Seg, {
            value: prefs.danger,
            options: [['off', '关'], ['on', '开']],
            onChange: (v) => store.set({ danger: v }),
          })),
        h('div', { className: 'sao-set-row' },
          h('div', { className: 'sao-set-label' }, '音效'),
          h(Seg, {
            value: prefs.sound ? 'on' : 'off',
            options: [['on', '开'], ['off', '关']],
            onChange: (v) => store.set({ sound: v === 'on' }),
          })),
        h('div', { className: 'sao-set-row' },
          h('div', { className: 'sao-set-note' },
            '除了点击、菜单、窗口按钮，事件也会响：对话跑完 → 程序自带的 ',
            h('code', null, 'ProgramStart.wav'), '（4.1s 下潜音，音量压到 14%）；'
            + '需要你做选择时（提问/授权弹层出现）→ ',
            h('code', null, 'PopupPanel.wav'), '（0.93s）。',
            h('br'),
            '菜单收起 / 新建会话 / 关窗这几个位置，v36 已按你的分配换成 Popup.ALO.Message / '
            + 'Ready.ALO.Welcome / Notify.SAO.System。')),
        h('div', { className: 'sao-set-row' },
          h('div', { className: 'sao-set-label' }, '诊断'),
          h('button', {
            type: 'button',
            className: 'sao-dir-btn',
            onClick: async () => {
              playUiSound('apply')
              const snapshot = await reportDiagnostics()
              setDiag(JSON.stringify(snapshot, null, 2))
            },
          }, '抓一份右栏/浮窗诊断'),
          h('button', {
            type: 'button',
            className: 'sao-dir-btn',
            onClick: () => { setDiag('') },
          }, '清除')),
        diag ? h('pre', { className: 'sao-diag' }, diag) : h('div', { className: 'sao-set-note' },
          '抓诊断会把当前右栏面板的定位属性、祖先链上的可疑 CSS、浮动页签坐标写进 ',
          h('code', null, '.debug/client-dump.json'),
          '，也显示在下面（可直接复制）。'),
        h('div', { className: 'sao-set-row' },
          h('div', { className: 'sao-set-label' }, '素材目录'),
          h('input', {
            className: 'sao-dir-input', value: dirDraft, placeholder: '留空 = 自动探测',
            spellCheck: false, onChange: (e) => setDirDraft(e.target.value),
          }),
          h('button', {
            type: 'button', className: 'sao-dir-btn',
            onClick: () => { store.set({ assetsDir: dirDraft.trim() }); void reprobe(dirDraft.trim()) },
          }, '应用')),
        h('div', { className: 'sao-set-row' }, status),
        h('div', { className: 'sao-set-row' },
          h('div', { className: 'sao-set-note' },
            '素材来自你本机的 SAO Utils 主题包（血条与时钟贴图），插件本身不包含任何第三方图片或音效。',
            h('br'),
            '壁纸是你自己的图片文件，经本机 Host 路由读取（不打包、不上传）；打开后 UI 会自动切成半透明 + 毛玻璃。',
            h('br'),
            '菜单来自宿主的面板注册表，第三方插件注册的面板会自动出现。')))
    }

    /* ================================================================ *
     * 插件本体
     * ================================================================ */
    return {
      inject: ['slots'],
      apply(ctx) {
        // 0) 探针：把"客户端是否加载 / 覆盖层是否挂上"直接画在界面上（无法看控制台时靠它定位）
        ctx.effect(() => {
          const probe = document.createElement('div')
          probe.id = 'sao-ui-probe'
          probe.textContent = 'SAO 皮肤：客户端已加载，等待覆盖层…'
          probe.style.cssText = 'position:fixed;right:12px;bottom:12px;z-index:2147483647;'
            + 'padding:6px 10px;font:12px/1.4 system-ui;color:#dcecf8;background:rgba(8,16,26,.92);'
            + 'border:1px solid rgba(127,208,255,.55);border-radius:4px;pointer-events:none'
          document.body.appendChild(probe)
          return () => { probe.remove() }
        })

        // 1) 样式 + 视觉接管原生边栏（保留 DOM / 布局）
        ctx.effect(() => {
          installStyle()
          let hiddenRoot = null
          let hiddenColumn = null
          const hide = () => {
            const root = findSidebarRoot()
            if (!root) return
            if (hiddenRoot && hiddenRoot !== root) {
              hiddenRoot.removeAttribute(HIDE_ATTR)
            }
            hiddenRoot = root
            // 只做视觉隐藏，不加 inert：覆盖层万一没挂上，边栏至少还能点
            root.setAttribute(HIDE_ATTR, '')
            // 锚点是 display:contents，列自己的背景与右边界必须单独清（否则留一条原生边界）
            const column = root.parentElement
            if (column && column !== document.body && !column.querySelector('[data-slot="main"]')) {
              hiddenColumn = column
              column.setAttribute(SIDEBAR_COL_ATTR, '')
            }
            // v32：叠色渐变以原生左栏边界为终点，宽度就在这里量
            measureSidebarEdge()
            refreshSidebarObserver()
          }
          // 关键：只有覆盖层真正挂载后才隐藏原生边栏
          const onMounted = () => {
            const layer = document.querySelector('.sao-ui')
            if (!layer) {
              setProbeText('SAO 皮肤：组件已挂载但没渲染出内容')
              return
            }
            hide()
            setProbeText('SAO 皮肤：覆盖层已挂载')
            const p = document.getElementById('sao-ui-probe')
            if (p) window.setTimeout(() => p.remove(), 1800)
          }
          window.addEventListener('sao-ui:overlay-mounted', onMounted)
          let scheduled = false
          const pending = new Set()
          const scheduleHide = () => {
            if (scheduled) return
            scheduled = true
            const raf = window.requestAnimationFrame(() => {
              scheduled = false
              if (!hiddenRoot) return
              if (hiddenRoot.isConnected && hiddenRoot.hasAttribute(HIDE_ATTR)) return
              hide()
              if (store.prefs.float !== false) tagCenterFrame()
            })
            pending.add(raf)
          }
          const mo = new MutationObserver(scheduleHide)
          mo.observe(document.body, { childList: true, subtree: true })

          return () => {
            window.removeEventListener('sao-ui:overlay-mounted', onMounted)
            mo.disconnect()
            for (const raf of pending) window.cancelAnimationFrame(raf)
            pending.clear()
            if (hiddenRoot) {
              hiddenRoot.removeAttribute(HIDE_ATTR)
            }
            if (hiddenColumn) {
              hiddenColumn.removeAttribute(SIDEBAR_COL_ATTR)
              hiddenColumn = null
            }
            clearAssetVars()
            removeStyle()
            document.documentElement.removeAttribute('data-sao-chat-hidden')
            document.querySelectorAll('[data-sao-quest]').forEach((node) => node.removeAttribute('data-sao-quest'))
          }
        })

        // 1.5) v32：跟踪原生左栏列宽 —— 叠色渐变的终点（--sao-left-fade）
        //      hide() 里已经量过一次；这里补「用户拖宽/窗口缩放/列节点被换掉」的情况。
        ctx.effect(() => {
          let column = null
          let observer = null
          const attach = () => {
            const next = sidebarColumnNode()
            if (!next || next === column) return Boolean(column)
            if (observer) {
              try { observer.disconnect() } catch { /* 已释放 */ }
              observer = null
            }
            column = next
            if (typeof ResizeObserver === 'function') {
              try {
                observer = new ResizeObserver(() => { measureSidebarEdge() })
                observer.observe(column)
              } catch { observer = null }
            }
            measureSidebarEdge()
            return true
          }
          refreshSidebarObserver = attach
          attach()
          const onResize = () => { attach(); measureSidebarEdge() }
          window.addEventListener('resize', onResize)
          return () => {
            refreshSidebarObserver = () => {}
            window.removeEventListener('resize', onResize)
            if (observer) {
              try { observer.disconnect() } catch { /* 已释放 */ }
            }
            document.documentElement.style.removeProperty('--sao-left-fade')
          }
        })

        // 2) 素材：首次加载 + 偏好变化时重载
        ctx.effect(() => {
          let cancelled = false
          const run = async () => {
            await loadAssets(store.prefs.assetsDir)
            if (cancelled) return
            applyAssetVars()
          }
          void run()
          const unsubscribe = store.subscribe(() => { void run() })
          return () => { cancelled = true; unsubscribe() }
        })

        // 2.5) 壁纸 + UI 透明：加载元信息 → 写 html 属性/CSS 变量；偏好变化重载；停用复原
        ctx.effect(() => {
          let cancelled = false
          const run = async () => {
            const prefs = store.prefs
            /* v37：选过 Wallpaper Engine 壁纸就优先用它；找不到（库没了/条目被删）退回图片 */
            if (prefs.weWall) {
              const catalog = await loadWeLibrary(prefs.weDir)
              if (cancelled) return
              const item = catalog.items.find((entry) => String(entry.id) === String(prefs.weWall))
              if (item) await loadWeWallpaper(item)
              else await loadWallpaper(prefs.wallpaper)
            } else {
              await loadWallpaper(prefs.wallpaper)
            }
            if (cancelled) return
            applyWallpaper()
          }
          void run()
          const unsubscribe = store.subscribe(() => { void run() })
          return () => {
            cancelled = true
            unsubscribe()
            clearWallpaper()
          }
        })

        // 2.55) 视频壁纸：页面在后台时暂停解码，回到前台继续
        ctx.effect(() => {
          const onVisibility = () => {
            const el = document.getElementById(WALL_VIDEO_ID)
            if (!el) return
            if (document.hidden) {
              try { el.pause() } catch { /* 已销毁 */ }
            } else {
              try {
                const p = el.play()
                if (p && typeof p.catch === 'function') p.catch(() => {})
              } catch { /* 浏览器不支持 */ }
            }
          }
          document.addEventListener('visibilitychange', onVisibility)
          return () => document.removeEventListener('visibilitychange', onVisibility)
        })

        // 2.6) 浮窗模式：给会话列打标记 + 应用位置；关掉时恢复普通布局
        ctx.effect(() => {
          applyFloat()
          const unsubscribe = store.subscribe(() => applyFloat())
          return () => {
            unsubscribe()
            clearFloat()
          }
        })

        // 2.7) 界面材质：磨砂半透明 / 透明（只切 html 上的 data-sao-ui）
        ctx.effect(() => {
          applyMaterial()
          const unsubscribe = store.subscribe(() => applyMaterial())
          return () => {
            unsubscribe()
            clearMaterial()
          }
        })

        /* 2.7.5) 需要用户做选择（提问 / 审批）→ needsChoice（v36）
         *
         * 宿主把「向你提问」和「请求授权」渲染成两种弹层，稳定钩子分别是
         * `[data-question-key]` 与 `[data-approval-key]`（在 app.asar 的
         * dsh-client-ui-user-questions / dsh-client-ui-approval 里核对过）。
         * 用 MutationObserver 而不是轮询：只在 DOM 变动后 180ms 内扫一次。
         * 同一个 key 只响一次；弹层关掉（key 消失）后再出现才会再响。
         */
        ctx.effect(() => {
          const PROMPT_SEL = '[data-question-key],[data-approval-key]'
          const keyOf = (el) => (el
            ? String(el.getAttribute('data-question-key') || el.getAttribute('data-approval-key') || 'prompt')
            : '')
          let last = keyOf(document.querySelector(PROMPT_SEL))
          let timer = 0
          const scan = () => {
            timer = 0
            const key = keyOf(document.querySelector(PROMPT_SEL))
            if (key && key !== last) playUiSound('needsChoice')
            last = key
          }
          const schedule = () => {
            if (!timer) timer = window.setTimeout(scan, 180)
          }
          const observer = new MutationObserver(schedule)
          observer.observe(document.body, { childList: true, subtree: true })
          return () => {
            observer.disconnect()
            if (timer) window.clearTimeout(timer)
          }
        })

        // 2.8) 明暗主题：插件设置控制**整个宿主**，不只是 .sao-ui 覆盖层。        // 宿主把亮/暗 token 分别放在 body 和 body[data-ds-dark-theme] 上，
        // 所以切「亮色」= 摘掉 body 的 data-ds-dark-theme（并让壁纸层用亮色 token）。
        ctx.effect(() => {
          const body = document.body
          const root = document.documentElement
          const originalDark = body.hasAttribute('data-ds-dark-theme')
          const originalScheme = root.style.colorScheme
          const originalSource = root.getAttribute('data-ds-theme-source')
          const apply = () => {
            const light = store.prefs.theme === 'light'
            if (light) body.removeAttribute('data-ds-dark-theme')
            else body.setAttribute('data-ds-dark-theme', '')
            // 原生 UA（滚动条/表单控件）与 preload 的 nativeTheme 也跟着切
            root.style.colorScheme = light ? 'light' : 'dark'
            root.setAttribute('data-ds-theme-source', light ? 'light' : 'dark')
          }
          apply()
          const unsubscribe = store.subscribe(apply)

          /*
           * 启动时"亮色设置却显示暗色"的根因：
           * 宿主有两处会在我们之后**再写一次** body 的 data-ds-dark-theme ——
           *   1. renderer/shell-theme.js（preload）：按 matchMedia('prefers-color-scheme: dark') 写；
           *   2. ui-theme 的 head 引导脚本 + 挂载后的 applyTheme：按 profile 里的
           *      ui-theme.preference（本机是 'dark'）写。
           * 两处都晚于本插件的 apply()，所以第一次渲染是暗的，之后没人再摘。
           *
           * 对策：启动后**头 4 秒**盯着这个属性，被写回就按插件设置再纠正一次
           * （我们自己的写入不会触发重复纠正，因为回调里先比对目标状态）。
           * 4 秒后断开 —— 之后如果用户在宿主原生设置里切主题，不应该一直跟它抢。
           */
          let observer = null
          if (typeof MutationObserver === 'function') {
            /* 8 秒的窗口足够盖住 preload / head 引导 / React 挂载这几处可能的回写 */
            const until = Date.now() + 8000
            observer = new MutationObserver(() => {
              if (Date.now() > until) {
                observer.disconnect()
                observer = null
                return
              }
              const light = store.prefs.theme === 'light'
              const has = body.hasAttribute('data-ds-dark-theme')
              if (has === !light) return // 已经和目标一致：这次多半就是我们自己写的
              apply()
            })
            observer.observe(body, { attributes: true, attributeFilter: ['data-ds-dark-theme'] })
          }

          /* 另外两个已知的回写时机：页面 load 完成、启动画面收工（那之后宿主可能再刷一次主题）。
             这两个事件各补一次 apply，不依赖 8 秒窗口。 */
          const reassert = () => apply()
          window.addEventListener('load', reassert)
          window.addEventListener('sao-startup-done', reassert)

          return () => {
            unsubscribe()
            if (observer) observer.disconnect()
            window.removeEventListener('load', reassert)
            window.removeEventListener('sao-startup-done', reassert)
            if (originalDark) body.setAttribute('data-ds-dark-theme', '')
            else body.removeAttribute('data-ds-dark-theme')
            if (originalScheme) root.style.colorScheme = originalScheme
            else root.style.removeProperty('color-scheme')
            if (originalSource !== null) root.setAttribute('data-ds-theme-source', originalSource)
            else root.removeAttribute('data-ds-theme-source')
          }
        })

        // 3) 对话外观：只加/删 html 属性，样式由 SCHEME_CSS 负责（即时生效、可完全复原）
        ctx.effect(() => {
          applyScheme(store.prefs.scheme)
          const unsubscribe = store.subscribe((prefs) => applyScheme(prefs.scheme))
          return () => {
            unsubscribe()
            applyScheme('native')
          }
        })

        // 4) 面板清单：从 sidebar.panellist 槽位读（第三方插件注册的面板也在这里）
        ctx.effect(() => {
          const slots = ctx.slots
          const sync = () => {
            let next = []
            try {
              if (typeof slots.entries === 'function') {
                next = slots.entries('sidebar.panellist')
                  .map((entry) => {
                    const options = (entry && entry.options) || {}
                    if (options.id === undefined || options.id === null) return null
                    const id = String(options.id)
                    if (id === '') return null
                    return {
                      id,
                      label: resolvePanelLabel(options.label) || id,
                      order: Number(options.order || 0),
                    }
                  })
                  .filter(Boolean)
                  .sort((a, b) => a.order - b.order)
              }
            } catch { next = [] }
            const signature = next.map((p) => p.id + '\u0000' + p.label).join('|')
            if (signature === slotPanelSignature) return
            slotPanelSignature = signature
            slotPanels = next
            notifySlotPanels()
          }
          sync()
          refreshSlotPanels = sync
          let dispose = () => {}
          try {
            if (typeof slots.subscribe === 'function') {
              dispose = slots.subscribe('sidebar.panellist', sync) || (() => {})
            }
          } catch { /* 老版本没有 subscribe，靠 mount/开菜单时的 refresh */ }
          let unsubLocale = () => {}
          try {
            if (ctx.locale && typeof ctx.locale.subscribe === 'function') unsubLocale = ctx.locale.subscribe(sync)
          } catch { /* locale 服务不可用时忽略 */ }
          return () => {
            try { dispose() } catch { /* 已释放 */ }
            try { unsubLocale() } catch { /* 已释放 */ }
            refreshSlotPanels = () => {}
            slotPanels = []
            slotPanelSignature = ''
            notifySlotPanels()
          }
        })

        // 5) 面板切换：layout 服务晚于本插件就绪也没关系，点击时才解析
        ctx.effect(() => {
          selectPanelById = (panelId) => {
            let layout
            try { layout = ctx.get('layout') } catch { layout = undefined }
            if (layout && typeof layout.selectPanel === 'function') {
              try { layout.selectPanel(panelId); return true } catch { return false }
            }
            return false
          }
          return () => { selectPanelById = () => false }
        })

        // 6) 工作区/会话导航：把 ctx.uiWorkspace 的两个动作借给覆盖层
        //    服务可能晚于本插件就绪，所以每次点击时才解析（失败就静默，不炸菜单）。
        ctx.effect(() => {
          const service = () => {
            try { return ctx.get('uiWorkspace') } catch { return undefined }
          }
          openSessionById = (sessionId) => {
            // 会话窗被 ✕ 隐藏时，点任意会话先把它叫回来
            showChatWindow()
            const svc = service()
            if (svc && typeof svc.openSession === 'function') svc.openSession(sessionId)
          }
          startSessionFor = (workspaceId) => {
            showChatWindow()
            const svc = service()
            if (svc && typeof svc.startSession === 'function') svc.startSession(workspaceId)
          }
          archiveSessionById = (sessionId) => {
            const svc = service()
            if (svc && typeof svc.archiveSession === 'function') {
              try { void svc.archiveSession(sessionId) } catch { /* 失败就不要动界面 */ }
            }
          }
          unarchiveSessionById = (sessionId) => {
            const svc = service()
            if (svc && typeof svc.unarchiveSession === 'function') {
              try { void svc.unarchiveSession(sessionId) } catch { /* 失败就不要动界面 */ }
            }
          }
          searchSessionsAction = (query, signal) => {
            let svc
            try { svc = ctx.get('sessions') } catch { svc = undefined }
            if (svc && typeof svc.search === 'function') {
              try { return svc.search(query, signal) } catch (error) { return Promise.resolve({ ok: false, error: { message: String(error) } }) }
            }
            return Promise.resolve(null)
          }
          return () => {
            openSessionById = () => {}
            startSessionFor = () => {}
            archiveSessionById = () => {}
            unarchiveSessionById = () => {}
            searchSessionsAction = () => Promise.resolve(null)
          }
        })

        // 7) 槽位
        ctx.slots.inject('shell.overlay', () => {
          setProbeText('SAO 皮肤：槽位已就绪，正在挂覆盖层…')
          try {
            return ctx.slots.register({
              name: 'shell.overlay',
              id: 'dsh-sao-ui-layer',
              order: 900,
              label: 'SAO skin layer',
            }, SaoLayerSafe)
          } catch (err) {
            setProbeText('SAO 皮肤：槽位注册失败 → ' + ((err && err.message) || err))
            throw err
          }
        })

        ctx.slots.inject('settings.section', () => ctx.slots.register({
          name: 'settings.section',
          id: 'dsh-sao-ui-settings',
          order: 60,
          label: 'SAO 界面皮肤',
        }, SaoSettings))

        // 8) 真实 HP：会话作用域里的不可见探针，读 contextPressure 投影
        //    放 loose list 槽位（utilities），渲染 null，不影响宿主 UI。
        ctx.slots.inject('conversation.session.header.utilities', () => ctx.slots.register({
          name: 'conversation.session.header.utilities',
          id: 'sao-ui-context-probe',
          order: 900,
        }, SaoPressureProbe))

        // 9) 窗口按钮（— ✕）：落在原生会话头最右端，和原型 .p-head 的位置一致
        ctx.slots.inject('conversation.session.header.utilities', () => ctx.slots.register({
          name: 'conversation.session.header.utilities',
          id: 'sao-ui-window-controls',
          order: 950,
        }, SaoWindowControls))

        // 10) 窗口左上角的还原按钮：落在会话头第 1 列（标题左边）
        ctx.slots.inject('conversation.header.leading', () => ctx.slots.register({
          name: 'conversation.header.leading',
        }, SaoWindowRestore))
      },
    }
  },
})
