/**
 * dsh-sao-ui — Client 半（v2：整体 UI）
 *
 * 视觉源：prototype/index.html（菜单形态 / 图标表 / 对话外观 / 纯 CSS 降级形态）
 *          + Compare SAO Utils 的图标透明度与发光手感
 * 素材：贴图 / 音效 / 字体全部随包（assets/images、assets/audio、assets/fonts），
 *       Host 用 src=bundled / /font 下发；取不到就切纯 CSS 形态 / 静音 / 系统字体。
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
    /** 客户端版本标记：只写入诊断快照，不再显示在界面上。 */
    const CLIENT_VERSION = 'v59'
    const STYLE_ID = 'dsh-sao-ui-style'
    const HIDE_ATTR = 'data-sao-hide'
    const PREF_KEY = 'dsh-sao-ui.prefs.v2'

    /**
     * 音效文件表：key → 包内音频的相对路径。
     *
     * 下面三张表（SOUND_FILES / SOUND_TRIM / UI_SOUND）会被 test/ui-sounds.test.mjs
     * 静态解析，所以**保持一行一条、值用单引号**，别改成模板串或计算表达式。
     * v50 起这些文件全部随包（assets/audio/Sounds/），Host 用 src=bundled 下发。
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
     * 额外随包音效（v50）：不在上面的主题音效表里，但和它们放在同一个包里。
     * 值写成 `[src, 相对路径]`，URL 由 Host 的 `/asset?src=bundled&p=…` 现拼。
     * 这两段是 SAO Utils 程序自带的通用名文件（主题包里没有对应物）：
     *   - PopupPanel.wav  0.93s：需要用户做选择时的提示音
     *   - ProgramStart.wav 4.1s：对话跑完的"下潜"音
     */
    const EXTRA_SOUNDS = {
      appPopupPanel: ['bundled', 'Sounds/PopupPanel.wav'],
      appProgramStart: ['bundled', 'Sounds/ProgramStart.wav'],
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
         需要用户做选择 → PopupPanel（0.93s）。两段都随包。 */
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
    /**
     * v53 / v56：紫色「咏唱条」用法，属性存在即生效：
     *   replace = 替换宿主的「深度求索中，用时 …」行（宿主 [data-chat-running]），
     *             v56 只去掉重复的「深度求索中」，保留实时用时
     * 移除属性 = 原生（零残留）。
     */
    const CHANT_ATTR = 'data-sao-chant'
    const CHANT_FORMS = ['replace', 'native']

    /* ================================================================ *
     * 图标：搬自 prototype/index.html 的 ICONS 表（18 条，原创 SVG 线稿）
     * ================================================================ */
    const ICONS = {
      'item/equipment.png': 'M8 8h8v8H8z M12 4.5v3.5 M12 16v3.5 M4.5 12H8 M16 12h3.5 M6.8 6.8L9 9 M15 15l2.2 2.2 M17.2 6.8L15 9 M9 15l-2.2 2.2',
      /* v54：「插件」与「插件市场」现在是两个不同的生效条目，不能再共用齿轮图标。 */
      'item/plugin.png': 'M9.2 4.8a2.2 2.2 0 0 1 4.4 0V6h2.5a1.8 1.8 0 0 1 1.8 1.8v2.6h-1.4a2.2 2.2 0 0 0 0 4.4h1.4v2.6a1.8 1.8 0 0 1-1.8 1.8h-2.7v-1.4a2.2 2.2 0 0 0-4.4 0v1.4H6.3a1.8 1.8 0 0 1-1.8-1.8v-2.7H6a2.2 2.2 0 0 0 0-4.4H4.5V7.8A1.8 1.8 0 0 1 6.3 6h2.9V4.8z',
      'item/market.png': 'M4 9.4 5.7 5.2h12.6L20 9.4z M4 9.4c0 1.4 1 2.3 2.3 2.3s2.2-.9 2.2-2.3c0 1.4 1 2.3 2.3 2.3s2.2-.9 2.2-2.3c0 1.4 1 2.3 2.3 2.3s2.2-.9 2.2-2.3 M5.3 11.7V20h13.4v-8.3 M9 20v-5.2h6V20',
      'item/skills.png': 'M12 9.8a2.2 2.2 0 100 4.4 2.2 2.2 0 000-4.4z M12 3.5v2.2 M12 18.3v2.2 M3.5 12h2.2 M18.3 12h2.2 M6 6l1.6 1.6 M16.4 16.4L18 18 M6 18l1.6-1.6 M16.4 7.6L18 6',
      'symbol/msg.png': 'M12 3.5l8 4.3-8 4.3-8-4.3 8-4.3z M4 12.2l8 4.3 8-4.3 M4 16.4l8 4.3 8-4.3',
      'item/items.png': 'M7 3.5h6.5L18 8v12.5H7z M13.5 3.5V8H18',
      /* v49.1：工作区右键菜单「归档 / 恢复」*/
      'item/archive.png': 'M3.5 5.5h17v3.5h-17z M5 9v10.5h14V9 M9.5 13h5',
      'item/file.png': 'M7 3.5h6.5L18 8v12.5H7z M13.5 3.5V8H18',
      'item/folder.png': 'M3.5 6.5h5.5l2 2.5h9.5v10.5h-17z',
      /* v43.1：定时 / 自动化任务 —— 秒表（原来复用 item/skills.png 的太阳/齿轮，
         和「设置」的 symbol/setting.png 撞成一个圆圈 + 放射线，菜单里分不出来） */
      'item/timer.png': 'M12 7.2a5.6 5.6 0 1 0 0 11.2 5.6 5.6 0 1 0 0-11.2'
        + ' M12 9.8v3.4l2.4 1.5 M9.6 3.6h4.8 M12 3.6v1.8',
      /* v43.1：设置 —— 三条滑杆 + 旋钮（和秒表一眼能分开） */
      'symbol/sliders.png': 'M3.5 7.5h17 M3.5 12h17 M3.5 16.5h17'
        + ' M9 5.5a2 2 0 1 0 0 4a2 2 0 1 0 0-4'
        + ' M15 10a2 2 0 1 0 0 4a2 2 0 1 0 0-4'
        + ' M8.5 14.5a2 2 0 1 0 0 4a2 2 0 1 0 0-4',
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
      /* v45：原生「编辑」菜单的 7 项 —— 撤销 / 重做 / 剪切 / 复制 / 粘贴 / 删除 / 全选 */
      'app/undo.png': 'M9.5 6.5 5 11l4.5 4.5 M5 11h9a4.5 4.5 0 0 1 4.5 4.5V18',
      'app/redo.png': 'M14.5 6.5 19 11l-4.5 4.5 M19 11h-9a4.5 4.5 0 0 0-4.5 4.5V18',
      'app/cut.png': 'M6.6 6.2 17.2 16.8 M17.4 6.2 6.8 16.8'
        + ' M4.6 19.2a1.7 1.7 0 1 0 3.4 0 1.7 1.7 0 1 0-3.4 0'
        + ' M16 19.2a1.7 1.7 0 1 0 3.4 0 1.7 1.7 0 1 0-3.4 0',
      'app/copy.png': 'M9 9h10.5v10.5H9z M15 9V4.5H4.5V15H9',
      'app/paste.png': 'M9 4.8h6v2.4H9z M8.4 6H5.5v14h13V6h-2.9 M9 10.5h6 M9 14h6 M9 17.5h4',
      'app/delete.png': 'M4.5 6.5h15 M9.5 6.5V4h5v2.5 M6.5 6.5l.9 13.5h9.2l.9-13.5'
        + ' M10 10v6.5 M14 10v6.5',
      'app/select-all.png': 'M4 8V5.5A1.5 1.5 0 0 1 5.5 4H8 M16 4h2.5A1.5 1.5 0 0 1 20 5.5V8'
        + ' M20 16v2.5a1.5 1.5 0 0 1-1.5 1.5H16 M8 20H5.5A1.5 1.5 0 0 1 4 18.5V16'
        + ' M8.5 12l2.4 2.4 4.6-4.6',
      /* v45：原生「应用」菜单里能复刻的两项 + 收口用的「系统菜单」 */
      'app/update.png': 'M19.6 12a7.6 7.6 0 1 1-3.3-6.2 M20 4.2v4.3h-4.3',
      'app/terminal.png': 'M3.5 5.5h17v13h-17z M7.5 9.5l3 2.5-3 2.5 M12.8 15h4',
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

    /**
     * v44：主钮图形按「主菜单形态」换（四格方块降级成其它形态之一）。
     *   sao     罗盘指针（刀剑神域）
     *   bracket 断框 + 锁点（赛博 HUD）—— 默认
     *   octa    八边 + 内八边
     *   rail    数据导轨（终端风）
     * 旧值 strand / hex 由 MENU_FORM_ALIAS 迁到 bracket / octa。
     */
    const MAIN_GLYPHS = {
      sao: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.25"'
        + ' stroke-linecap="round" aria-hidden="true">'
        + '<circle cx="12" cy="12" r="9.1" opacity=".55"/>'
        + '<path d="M12 3.4 13.7 10.3 20.6 12 13.7 13.7 12 20.6 10.3 13.7 3.4 12 10.3 10.3z"'
        + ' fill="currentColor" stroke="none" opacity=".92"/></svg>',
      bracket: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"'
        + ' stroke-linecap="square" aria-hidden="true">'
        + '<path d="M3.4 8.8V3.4h5.4M15.2 3.4h5.4v5.4M20.6 15.2v5.4h-5.4M8.8 20.6H3.4v-5.4"/>'
        + '<circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none"/></svg>',
      octa: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.3"'
        + ' stroke-linejoin="round" aria-hidden="true">'
        + '<path d="M8.7 2.8h6.6l5.9 5.9v6.6l-5.9 5.9H8.7l-5.9-5.9V8.7z"/>'
        + '<path d="M10.6 7.1h2.8l2.5 2.5v2.8l-2.5 2.5h-2.8L8.1 12.4V9.6z" opacity=".7"/>'
        + '<circle cx="12" cy="12" r="1.3" fill="currentColor" stroke="none"/></svg>',
      rail: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"'
        + ' stroke-linecap="round" aria-hidden="true">'
        + '<path d="M3.6 7h16.8M3.6 12h11.4M3.6 17h16.8"/>'
        + '<circle cx="19" cy="12" r="1.35" fill="currentColor" stroke="none"/></svg>',
    }

    function mainGlyphFor(form) {
      return MAIN_GLYPHS[normalizeMenuForm(form)] || MAIN_GLYPHS.bracket
    }

    /* ================================================================ *
     * 原生面板标签 → 图标 key / 游戏化名
     * ================================================================ */
    function iconKeyFor(label, id) {
      const s = String(label || '')
      const sid = String(id || '')
      if (/对话|聊天|会话|chat/i.test(s) && !/工作区/.test(s)) return 'symbol/msg.png'
      /* v54：先判市场，再判普通插件；不能用同一个 /插件/ 分支一锅端。 */
      if (sid === 'dsh-market' || /插件市场|plugin\s*market/i.test(s)) return 'item/market.png'
      if (sid === 'plugins' || /插件|plugin/i.test(s)) return 'item/plugin.png'
      /* v43.1：定时/自动化任务改成秒表，别再和「设置」共用太阳/齿轮图标 */
      if (/自动化|定时|任务|automation|schedule/i.test(s)) return 'item/timer.png'
      if (/工作区|项目|workspace/i.test(s)) return 'item/folder.png'
      if (/文件|交付|files?/i.test(s)) return 'item/items.png'
      if (/洞察|context/i.test(s)) return 'item/graphics.png'
      /* v43.1：设置改成滑杆图标（原来 symbol/setting.png 是圆圈 + 放射线，像太阳） */
      if (/设置|账号|偏好|settings?|account/i.test(s)) return 'symbol/sliders.png'
      if (/更多|more/i.test(s)) return 'item/add.png'
      return ICON_FALLBACK
    }

    function gameNameOf(label, id) {
      const s = String(label || '')
      const sid = String(id || '')
      if (sid === 'dsh-market' || /插件市场/.test(s)) return '交易所'
      if (/插件/.test(s) || sid === 'plugins') return '装备'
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
          /* v48：Scene 实时渲染层与它自己的就绪态 */
          sceneMode: document.documentElement.hasAttribute('data-sao-wall-scene'),
          sceneReady: (() => {
            const el = document.getElementById(WALL_SCENE_ID)
            return el ? { ready: sceneReady, src: el.getAttribute('src') || '' } : null
          })(),
          /* v48：画面效果与播放状态（"为什么看着不对"先看这里） */
          fx: {
            brightness: store.prefs.wallBrightness,
            contrast: store.prefs.wallContrast,
            saturate: store.prefs.wallSaturate,
            hue: store.prefs.wallHue,
            blur: store.prefs.wallFxBlur,
            opacity: store.prefs.wallOpacity,
            scale: store.prefs.wallScale,
            position: [store.prefs.wallX, store.prefs.wallY],
            flip: store.prefs.wallFlip === true,
            playing: store.prefs.wallPlaying !== false,
          },
          playback: {
            rate: store.prefs.wallRate,
            muted: store.prefs.wallMuted !== false,
            volume: store.prefs.wallVolume,
            sceneFps: store.prefs.sceneFps,
          },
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
      scheme: 'native', // native|a|c（v50 删掉 b/d；老值自动迁移）
      /* v53：紫色「咏唱条」怎么用 —— replace=替换宿主的「深度求索中」行（默认）/ native=原生不动 */
      chant: 'replace',
      naming: 'dsh',    // dsh|game
      theme: 'light',   // dark|light（默认亮色）
      danger: 'auto',   // auto|off（危险态总开关；auto = 按剩余上下文渐显）
      sound: true,
      wallpaper: '',    // 本地图片壁纸的绝对路径；留空 = 不设置（与壁纸库互斥）
      weWall: '',       // v37：Wallpaper Engine 壁纸 id（创意工坊目录名）；非空时优先于 wallpaper
      weDir: '',        // v37：WP Engine 库根；留空 = Host 自动探测（含 Steam 库配置）
      wallFit: 'auto',  // v38：壁纸适配 —— auto|cover|contain|blur（auto：方图缩略图走模糊底）
      wallOn: true,     // 壁纸 + UI 透明开关
      /* v48：壁纸画面效果（对齐社区壁纸插件那套「亮度/对比度/饱和度/模糊/构图」） */
      wallBrightness: 100, // %
      wallContrast: 100,   // %
      wallSaturate: 100,   // %
      wallHue: 0,          // deg（-180~180）
      wallFxBlur: 0,       // px（只糊壁纸，不动 UI）
      wallOpacity: 100,    // %
      wallScale: 100,      // %
      wallX: 50,           // 取景水平 0~100
      wallY: 50,           // 取景垂直 0~100
      wallFlip: false,     // 水平翻转
      /* v48：播放控制 */
      wallRate: 1,         // 视频倍速 0.25~2
      wallMuted: true,     // 壁纸音轨（默认静音，和社区插件一致）
      wallVolume: 60,      // %
      wallPlaying: true,   // 暂停 / 播放（本次会话可随时切）
      /* v48：Scene 实时渲染 */
      sceneOn: true,       // 关掉 = 用作者预览图（省 GPU）
      sceneFps: 30,        // 15|30|60
      sceneAutoq: true,    // 帧率不足时自动降画质
      /* v48：省电 */
      pauseHidden: true,   // 页面切后台时暂停壁纸解码/渲染
      float: true,      // 浮窗模式：会话列 / 右栏做成窗口
      layoutRestore: true, // v54：下次启动恢复上次的窗口布局（打开/收起/主面板）
      ui: 'frost',      // 界面材质：frost=磨砂半透明 / clear=透明
      /* v43：形态开关（主菜单 / 浮窗切角）。只改 html 上的 data-sao-* 属性，
         样式全在样式表里；键缺失/写错都会回落到默认形态（不会白屏）。
         时钟按用户要求整段沿用 v42 的横版（不参与形态切换）。 */
      menu: 'bracket',  // 主菜单形态：sao|bracket|octa|rail（v44；strand/hex 走别名迁移）
      chamfer: 'notch', // 浮窗左下切角线条：clean|double|notch（用户选的是 C 刻度切）
      startup: true,    // v34：启动画面（Link Start）
      startupVoice: 'SAO.Kirito', // 启动语音：包内 assets/audio/Sounds/LinkStart.<id>.wav
      startupSfx: 'SAO.NerveGear', // v34.1：下潜／加载音效：包内 Sounds/Startup.<id>.wav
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

    /* ================================================================ *
     * v54：启动脚本的客户端兜底加载
     *
     * DSH 0.3 桌面版用 dsh-app:// 协议直接从磁盘读 index.html，再经
     * dsh-desktop:boot 把 webserver/index-inject 的行送进页面。桌面 Host
     * 只在收到启动凭据后立刻采集一次注入表 —— 那时 SAO 的 Host 侧监听
     * 可能尚未挂上，于是页面里没有 window.__saoStartup，预览永远「不可用」。
     *
     * 这里在 apply 一开始就自己拉 /startup?script=1（同一份 startup.js、
     * 同一份配置）。桌面版会先在界面上盖一层白幕，等首屏挂载完再让
     * startup.js 的 startAuto() 开播，避免动画和 React 首屏抢主线程。
     * ================================================================ */
    const STARTUP_COVER_ID = 'sao-startup-cover'
    let startupFallback = null

    function startupLocalEnabled() {
      try {
        const raw = window.localStorage.getItem(STARTUP_KEY)
        const local = raw ? JSON.parse(raw) : null
        if (local && typeof local.enabled === 'boolean') return local.enabled
      } catch { /* localStorage 不可用 */ }
      return store.prefs.startup !== false
    }

    function showStartupCover() {
      try {
        if (document.getElementById(STARTUP_COVER_ID)) return
        if (!document.body) return
        const cover = document.createElement('div')
        cover.id = STARTUP_COVER_ID
        cover.setAttribute('aria-hidden', 'true')
        cover.style.cssText = 'position:fixed;inset:0;z-index:2147482999;background:#fff;pointer-events:auto;'
        document.body.appendChild(cover)
      } catch { /* 非浏览器 / 桩环境 */ }
    }

    function clearStartupCover() {
      try {
        const cover = document.getElementById(STARTUP_COVER_ID)
        if (cover) cover.remove()
      } catch { /* 已经被清掉 */ }
    }

    function ensureStartupFallback() {
      try {
        if (window.__saoStartup && typeof window.__saoStartup.play === 'function') {
          return Promise.resolve(window.__saoStartup)
        }
      } catch { /* 继续尝试兜底 */ }
      if (startupFallback) return startupFallback
      const wanted = startupLocalEnabled()
      if (wanted) showStartupCover()
      startupFallback = (async () => {
        let abortTimer = 0
        try {
          const controller = typeof AbortController === 'function' ? new AbortController() : null
          if (controller) abortTimer = window.setTimeout(() => controller.abort(), 4000)
          const res = await fetch(ROUTE + '/startup?script=1', {
            credentials: 'same-origin',
            cache: 'no-store',
            ...(controller ? { signal: controller.signal } : {}),
          })
          if (!res || res.ok === false) throw new Error('startup endpoint unavailable')
          const type = res.headers && typeof res.headers.get === 'function'
            ? String(res.headers.get('content-type') || '') : ''
          if (!/javascript|ecmascript/i.test(type)) throw new Error('startup endpoint returned no script')
          const script = typeof res.text === 'function' ? await res.text() : ''
          if (typeof script !== 'string' || script.trim() === '') throw new Error('startup script empty')
          if (window.__saoStartup && typeof window.__saoStartup.play === 'function') return window.__saoStartup
          /* 先别自动播：等 SaoLayer 的 effect 调 startAuto，让动画从已挂载的
             首屏上开播，而不是和模块加载、首帧挂载一起挤主线程。 */
          window.__saoStartupNoAuto = true
          const el = document.createElement('script')
          el.setAttribute('data-sao-startup-fallback', '')
          el.textContent = script
          ;(document.head || document.documentElement).appendChild(el)
          try { el.remove() } catch { /* 匿名 script 已执行 */ }
          if (!window.__saoStartup || typeof window.__saoStartup.play !== 'function') {
            throw new Error('startup script did not install')
          }
          try { document.documentElement.setAttribute('data-sao-startup', 'pending') } catch { /* 忽略 */ }
          return window.__saoStartup
        } catch {
          if (wanted) clearStartupCover()
          try { document.documentElement.removeAttribute('data-sao-startup') } catch { /* 忽略 */ }
          return null
        } finally {
          if (abortTimer) window.clearTimeout(abortTimer)
        }
      })()
      return startupFallback
    }

    /**
     * 首屏挂载完成、主线程闲下来之后才真正启动动画。服务端 <head> 已自动
     * 播过的场景，startAuto() 里的 started 守卫会直接返回，不会重播。
     */
    let startupAutoQueued = false
    function queueStartupAuto() {
      if (startupAutoQueued) return
      startupAutoQueued = true
      const run = () => {
        const api = window.__saoStartup
        if (!api || typeof api.startAuto !== 'function') return
        if (typeof window.requestAnimationFrame === 'function') {
          try {
            window.requestAnimationFrame(() => {
              window.setTimeout(() => {
                try { api.startAuto() } catch { /* 启动画面失败不阻塞界面 */ }
              }, 50)
            })
            return
          } catch { /* 退回直接启动 */ }
        }
        try { api.startAuto() } catch { /* 启动画面失败不阻塞界面 */ }
      }
      const idle = () => {
        try {
          if (typeof window.requestIdleCallback === 'function') {
            window.requestIdleCallback(run, { timeout: 350 })
          } else {
            window.setTimeout(run, 90)
          }
        } catch {
          run()
        }
      }
      try { window.setTimeout(idle, 40) } catch { idle() }
    }

    window.__saoStartupClearCover = clearStartupCover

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

    function assetUrl(rel) {
      /* v51：贴图与音频全部随包，统一走 src=bundled。 */
      const q = new URLSearchParams({ p: rel, src: 'bundled' })
      return ROUTE + '/asset?' + q.toString()
    }

    async function loadAssets() {
      const need = Object.values(ASSET_MAP).join(',')
      const q = new URLSearchParams({ need })
      let state
      try {
        const res = await fetch(ROUTE + '/state?' + q.toString(), { credentials: 'same-origin' })
        state = await res.json()
      } catch (error) {
        assets = { found: false, root: null, urls: {}, available: [], error: String(error) }
        notifyAssets()
        return assets
      }
      if (!state || !state.ok) {
        assets = { found: false, root: null, urls: {}, available: [], error: state && state.reason }
        notifyAssets()
        return assets
      }
      const available = Array.isArray(state.available) ? state.available : []
      const urls = {}
      for (const [key, rel] of Object.entries(ASSET_MAP)) {
        if (available.includes(rel)) urls[key] = assetUrl(rel)
      }
      assets = {
        found: Boolean(state.found),
        root: state.root ?? null,
        urls,
        available,
        images: state.images || null,
        audio: state.audio || null,
        limits: state.limits,
      }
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
     * 音效 key → URL；
     * 主题音效表里的走 `/asset`（URL 缓存在 assets.urls，加载时已带 src=bundled）；
     * 额外两段（PopupPanel / ProgramStart）不在表里，现拼、按 key 缓存。
     * @param {string} key
     * @returns {string | undefined}
     */
    const extraUrls = new Map()
    function soundUrlOf(key) {
      const ext = EXTRA_SOUNDS[key]
      if (!ext) return assets.urls[key]
      if (!extraUrls.has(key)) {
        extraUrls.set(key, ROUTE + '/asset?src=' + encodeURIComponent(ext[0])
          + '&p=' + encodeURIComponent(ext[1]))
      }
      return extraUrls.get(key)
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
     *   - 面板透明度由「界面材质（磨砂 / 透明）」控制
     * 关掉开关或找不到壁纸 → 移除属性与 <video>，宿主外观完全复原。
     * ================================================================ */
    const WALL_VIDEO_ID = 'sao-wall-video'
    const WALL_IMAGE_ID = 'sao-wall-image'
    const WALL_BLUR_ID = 'sao-wall-blur'
    const WALL_WEB_ID = 'sao-wall-web'
    /* v48：Scene 实时渲染（WebWallGL iframe）与幻灯片交叉淡化层 */
    const WALL_SCENE_ID = 'sao-wall-scene'
    const WALL_SLIDE_A = 'sao-wall-slide-a'
    const WALL_SLIDE_B = 'sao-wall-slide-b'
    const WE_ROUTE = ROUTE + '/we'

    let wallpaper = {
      found: false,
      kind: 'image',   // image | video | web | scene | picture
      path: null,
      url: null,       // 当前上屏的地址（scene = 渲染页 URL）
      poster: null,
      fallbackUrl: null, // v48：预览图（任何一类失败都退回它，绝不留黑屏）
      scene: null,     // v48：{ id, url } 场景渲染页
      slides: [],      // v48：图片项目 / 幻灯片
      slideMs: null,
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
          : { total: items.length, video: items.filter((i) => i.kind === 'video').length, image: 0, scene: 0, web: 0, picture: 0 },
        dir: dir || '',
        error: failed ? 'fetch' : null,
      }
      notifyWe()
      return weCatalog
    }

    /**
     * 把库里的一项变成当前壁纸（v48：video / web / scene / picture / image 五条路）。
     *
     * 每一条都必须带 `fallbackUrl`：Scene 引擎挂了、视频解不出来、网页白屏，
     * 最终都退回作者预览图 —— 而不是留一块黑屏。
     */
    async function loadWeWallpaper(item) {
      if (!item || !item.id) {
        wallpaper = {
          found: false, kind: 'image', path: null, url: null, poster: null, fallbackUrl: null,
          scene: null, slides: [], slideMs: null, size: 0, weId: null, title: '', error: 'missing',
        }
        notifyWallpaper()
        return wallpaper
      }
      const id = String(item.id)
      const fallback = typeof item.previewUrl === 'string' ? item.previewUrl : null
      const video = item.kind === 'video' && item.hasVideo !== false
      const web = typeof item.webUrl === 'string' && item.webUrl !== ''
      const scene = !video && !web && item.kind === 'scene' && typeof item.sceneUrl === 'string'
      const slides = Array.isArray(item.slides) ? item.slides : []
      const picture = !video && !web && !scene && slides.length > 1
      const imageUrl = typeof item.imageUrl === 'string' && item.imageUrl !== '' ? item.imageUrl : null

      let kind = 'image'
      if (video) kind = 'video'
      else if (web) kind = 'web'
      else if (scene) kind = 'scene'
      else if (picture) kind = 'picture'

      let url = fallback
      if (video) url = item.videoUrl
      else if (web) url = item.webUrl
      else if (scene) url = item.sceneUrl
      else if (picture) url = imageUrl || slides[0].url
      else if (imageUrl) url = imageUrl

      wallpaper = {
        found: Boolean(url || fallback),
        kind,
        path: video ? item.videoPath || null : item.previewPath || null,
        url: url || fallback || null,
        poster: fallback,
        fallbackUrl: fallback,
        scene: scene ? { id, url: item.sceneUrl } : null,
        slides: picture ? slides : [],
        slideMs: Number(item.slideIntervalMs) || null,
        size: video
          ? (Number(item.size) || 0)
          : (Number(item.sceneBytes) || Number(item.size) || 0),
        width: video ? Number(item.videoWidth) || null : Number(item.previewWidth) || null,
        height: video ? Number(item.videoHeight) || null : Number(item.previewHeight) || null,
        weId: id,
        title: item.title || id,
        error: url ? null : (fallback ? null : 'no-media'),
      }
      notifyWallpaper()
      return wallpaper
    }

    /** 向 Host 要壁纸元信息（path 为空 = 没有本地壁纸）。*/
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

    /** 只问「这张图 Host 读不读得到」，不改当前壁纸状态（避免路径写错就把屏上那张弄没）。*/
    async function probeWallpaper(path) {
      try {
        const q = new URLSearchParams({ meta: '1' })
        if (path) q.set('path', path)
        const res = await fetch(ROUTE + '/wallpaper?' + q.toString(), { credentials: 'same-origin' })
        const meta = await res.json()
        return Boolean(meta && meta.ok && meta.found)
      } catch {
        return false
      }
    }

    /* ---------------- 视频背景层 ---------------- */

    /** 壁纸音轨的期望音量（0 = 静音）。总开关关掉时保留数值但不发声。 */
    function wallAudioVolume() {
      const prefs = store.prefs
      if (prefs.wallMuted !== false) return 0
      const value = Number(prefs.wallVolume)
      return Number.isFinite(value) ? Math.max(0, Math.min(1, value / 100)) : 0
    }

    /** 音量与 muted 必须成对写：只写一个时，换源/seek 后仍可能出声或看起来失效。 */
    function applyWallAudio(el) {
      if (!el) return
      const volume = wallAudioVolume()
      try {
        el.volume = volume
        el.muted = volume <= 0
      } catch { /* 元素已销毁 */ }
    }

    function applyWallRate(el) {
      if (!el) return
      const rate = Number(store.prefs.wallRate)
      const safe = Number.isFinite(rate) ? Math.max(0.25, Math.min(4, rate)) : 1
      try { el.playbackRate = safe } catch { /* 浏览器拒绝就保持原速 */ }
    }

    /** 视频解不出来时退回预览图（不黑屏）。 */
    function wallFallback(reason) {
      if (!wallpaper.fallbackUrl) return
      if (wallpaper.kind === 'image') return
      wallpaper = {
        ...wallpaper,
        kind: 'image',
        url: wallpaper.fallbackUrl,
        scene: null,
        slides: [],
        error: reason,
      }
      notifyWallpaper()
      applyWallpaper()
    }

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
        el.addEventListener('error', () => wallFallback('video-error'))
        document.body.appendChild(el)
      }
      if (poster && el.getAttribute('poster') !== poster) el.setAttribute('poster', poster)
      if (el.getAttribute('data-src') !== url) {
        el.setAttribute('data-src', url)
        el.src = url
      }
      applyWallAudio(el)
      applyWallRate(el)
      /* 页面在后台或用户按了暂停：不要偷偷出声/偷偷解码。 */
      if (store.prefs.wallPlaying === false || (store.prefs.pauseHidden !== false && document.hidden)) {
        try { el.pause() } catch { /* 元素已脱离文档 */ }
        return el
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
      /* Scene 关了实时渲染时，上屏的是方形预览图：按方图规则走，别硬切 */
      const sceneStill = wallpaper.kind === 'scene'
        && (store.prefs.sceneOn === false || !wallpaper.scene)
      /* 实时渲染的 Scene / 视频 / 网页 / 图片项目都是「正常画幅」：默认铺满 */
      if ((wallpaper.kind === 'scene' && !sceneStill)
        || wallpaper.kind === 'video' || wallpaper.kind === 'web'
        || wallpaper.kind === 'picture') return 'cover'
      const w = Number(wallpaper.width)
      const h = Number(wallpaper.height)
      if (Number.isFinite(w) && Number.isFinite(h) && w >= 16 && h >= 16) {
        const ratio = w / h
        if (ratio > 0.84 && ratio < 1.19) return 'blur'
      }
      return sceneStill ? 'blur' : 'cover'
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

    /* ---------------- Scene 实时渲染层（v48） ----------------
     * Wallpaper Engine 的 Scene 是私有场景（scene.pkg：LZ4 + .tex + 私有 shader），
     * 浏览器原生画不了。社区的做法是 WebWallGL：Host 起一个回环媒体源，
     * iframe 加载渲染页，页里 fetch 整包、WebGL2 出帧。
     *
     * 隔离：iframe 与 DSH 页面**跨源**（回环端口 ≠ 页面端口），沙箱只给
     * allow-scripts / allow-same-origin（跨源下 = 自己的源），碰不到父页面。
     * 失败：渲染页 postMessage 报错 → 退回作者预览图（wallFallback）。
     * ---------------------------------------------------------------- */
    let sceneReady = false
    let sceneWatchdog = 0
    let lastSceneFit = ''
    let lastSceneFps = 0

    function sceneFpsOf() {
      const value = Number(store.prefs.sceneFps)
      return value === 15 || value === 60 ? value : 30
    }

    function sceneFitOf() {
      const fit = effectiveFit()
      return fit === 'contain' || fit === 'blur' ? 'contain' : 'cover'
    }

    function sceneUrlFor(scene, prefs) {
      try {
        const url = new URL(scene.url)
        url.searchParams.set('fit', sceneFitOf())
        url.searchParams.set('fps', String(sceneFpsOf()))
        url.searchParams.set('muted', wallAudioVolume() > 0 ? '0' : '1')
        url.searchParams.set('autoq', prefs.sceneAutoq === false ? '0' : '1')
        return url.toString()
      } catch {
        return scene.url
      }
    }

    function postScene(cmd, value) {
      const el = document.getElementById(WALL_SCENE_ID)
      if (!el || !el.contentWindow) return
      try {
        el.contentWindow.postMessage({ source: 'sao-host', cmd, value }, '*')
      } catch { /* 窗口已销毁 */ }
    }

    function mountWallScene(scene) {
      let el = document.getElementById(WALL_SCENE_ID)
      const prefs = store.prefs
      if (!el) {
        el = document.createElement('iframe')
        el.id = WALL_SCENE_ID
        el.setAttribute('aria-hidden', 'true')
        el.setAttribute('sandbox', 'allow-scripts allow-same-origin')
        el.setAttribute('allow', 'autoplay')
        el.setAttribute('referrerpolicy', 'no-referrer')
        el.setAttribute('scrolling', 'no')
        el.setAttribute('tabindex', '-1')
        el.dataset.id = scene.id
        document.body.appendChild(el)
        sceneReady = false
        lastSceneFit = sceneFitOf()
        lastSceneFps = sceneFpsOf()
        /* 渲染页自己 60s 会报超时；这里再兜一层「iframe 根本没加载出来」。 */
        sceneWatchdog = window.setTimeout(() => {
          if (!sceneReady) wallFallback('scene-timeout')
        }, 75000)
      }
      const url = sceneUrlFor(scene, prefs)
      if (el.getAttribute('src') !== url) el.setAttribute('src', url)
      if (sceneReady) {
        postScene('setFit', sceneFitOf())
        postScene('setFps', sceneFpsOf())
        postScene(prefs.wallPlaying === false ? 'pause' : 'resume')
      }
      return el
    }

    function removeWallScene() {
      if (sceneWatchdog) { window.clearTimeout(sceneWatchdog); sceneWatchdog = 0 }
      sceneReady = false
      lastSceneFit = ''
      const el = document.getElementById(WALL_SCENE_ID)
      if (!el) return
      try { el.contentWindow && el.contentWindow.postMessage({ source: 'sao-host', cmd: 'release' }, '*') } catch { /* 已销毁 */ }
      el.remove()
    }

    /** 渲染页的回报：ready / error（error 一律退回预览图）。 */
    function handleSceneMessage(event) {
      const data = event && event.data
      if (!data || data.source !== 'sao-scene') return
      const el = document.getElementById(WALL_SCENE_ID)
      if (!el || event.source !== el.contentWindow) return
      if (data.state === 'ready') {
        sceneReady = true
        if (sceneWatchdog) { window.clearTimeout(sceneWatchdog); sceneWatchdog = 0 }
        /* 就绪前改过的适配/帧率/音量在这里补齐（否则要等下次重建层）。 */
        postScene('setFit', sceneFitOf())
        postScene('setFps', sceneFpsOf())
        postScene('setVolume', wallAudioVolume())
        /* 已经出帧：撤掉垫底的预览图（避免场景半透明处透出方图） */
        removeWallLayer(WALL_IMAGE_ID)
        notifyWallpaper()
        if (store.prefs.wallPlaying === false) postScene('pause')
        return
      }
      if (data.state === 'error') {
        wallFallback('scene-' + String(data.reason || 'error'))
      }
    }

    /* ---------------- 图片 / 幻灯片（v48） ----------------
     * WE 的图片项目（preset）可能是一整个目录：底层铺首图，上面两张
     * 绝对定位的 img 交叉淡化，周期取 WE 项目里的 imageswitchtimes。
     * ---------------------------------------------------------------- */
    let wallSlideTimer = 0
    let wallSlideIndex = 0

    function stopSlideshow() {
      if (wallSlideTimer) { window.clearInterval(wallSlideTimer); wallSlideTimer = 0 }
      wallSlideIndex = 0
      removeWallLayer(WALL_SLIDE_A)
      removeWallLayer(WALL_SLIDE_B)
    }

    function startSlideshow(state) {
      const slides = state.slides
      if (!Array.isArray(slides) || slides.length < 2) return
      if (wallSlideTimer) { window.clearInterval(wallSlideTimer); wallSlideTimer = 0 }
      const ms = Math.max(5000, Math.min(3600000, Number(state.slideMs) || 30000))
      const a = mountWallLayer(WALL_SLIDE_A, slides[0].url)
      const b = mountWallLayer(WALL_SLIDE_B, slides[1 % slides.length].url)
      a.style.opacity = '1'
      b.style.opacity = '0'
      wallSlideIndex = 0
      wallSlideTimer = window.setInterval(() => {
        if (document.hidden) return
        wallSlideIndex = (wallSlideIndex + 1) % slides.length
        const incoming = wallSlideIndex % 2 === 1 ? b : a
        const outgoing = incoming === a ? b : a
        incoming.style.backgroundImage = 'url("' + slides[wallSlideIndex].url + '")'
        incoming.style.opacity = '1'
        outgoing.style.opacity = '0'
      }, ms)
    }

    /* ---------------- 画面效果（v48） ----------------
     * 只作用在壁纸层自己身上：亮度 / 对比度 / 饱和度 / 色相 / 模糊 / 缩放 /
     * 翻转 / 取景偏移 / 不透明度。恒等值一律不写 —— 常驻的 filter/transform
     * 会把整屏 <video>/<iframe> 逼上合成层，反而更容易白闪。
     * filter 顺序固定：blur → brightness → contrast → saturate → hue-rotate。
     * ---------------------------------------------------------------- */
    function fxNumbers(prefs) {
      const num = (value, fallback, min, max) => {
        const n = Number(value)
        return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback
      }
      return {
        brightness: num(prefs.wallBrightness, 100, 20, 200),
        contrast: num(prefs.wallContrast, 100, 20, 220),
        saturate: num(prefs.wallSaturate, 100, 0, 250),
        hue: num(prefs.wallHue, 0, -180, 180),
        blur: num(prefs.wallFxBlur, 0, 0, 40),
        opacity: num(prefs.wallOpacity, 100, 10, 100) / 100,
        scale: num(prefs.wallScale, 100, 50, 200) / 100,
        x: num(prefs.wallX, 50, 0, 100),
        y: num(prefs.wallY, 50, 0, 100),
        flip: prefs.wallFlip === true,
      }
    }

    function wallFilterOf(fx) {
      const terms = []
      if (fx.blur > 0) terms.push('blur(' + fx.blur + 'px)')
      if (fx.brightness !== 100) terms.push('brightness(' + fx.brightness + '%)')
      if (fx.contrast !== 100) terms.push('contrast(' + fx.contrast + '%)')
      if (fx.saturate !== 100) terms.push('saturate(' + fx.saturate + '%)')
      if (fx.hue !== 0) terms.push('hue-rotate(' + fx.hue + 'deg)')
      return terms.length > 0 ? terms.join(' ') : 'none'
    }

    function wallTransformOf(fx, withPosition) {
      const zoom = fx.scale * (1 + fx.blur * 0.006)
      const parts = []
      if (withPosition && (fx.x !== 50 || fx.y !== 50)) {
        parts.push('translate(' + (-(fx.x - 50) / 2).toFixed(2) + '%, '
          + (-(fx.y - 50) / 2).toFixed(2) + '%)')
      }
      if (zoom !== 1) parts.push('scale(' + zoom.toFixed(4) + ')')
      if (fx.flip) parts.push('scaleX(-1)')
      return parts.length > 0 ? parts.join(' ') : 'none'
    }

    function applyWallpaperFx() {
      const prefs = store.prefs
      const fx = fxNumbers(prefs)
      const filter = wallFilterOf(fx)
      const fit = effectiveFit()

      const video = document.getElementById(WALL_VIDEO_ID)
      if (video) {
        video.style.filter = filter
        video.style.opacity = String(fx.opacity)
        video.style.objectFit = fit === 'contain' || fit === 'blur' ? 'contain' : 'cover'
        video.style.objectPosition = fx.x + '% ' + fx.y + '%'
        video.style.transform = wallTransformOf(fx, false)
        applyWallAudio(video)
        applyWallRate(video)
      }

      const scene = document.getElementById(WALL_SCENE_ID)
      if (scene) {
        scene.style.filter = filter
        scene.style.opacity = String(fx.opacity)
        scene.style.transform = wallTransformOf(fx, true)
        if (lastSceneFit !== sceneFitOf()) {
          lastSceneFit = sceneFitOf()
          postScene('setFit', lastSceneFit)
        }
        if (lastSceneFps !== sceneFpsOf()) {
          lastSceneFps = sceneFpsOf()
          postScene('setFps', lastSceneFps)
        }
        postScene('setVolume', wallAudioVolume())
      }

      const web = document.getElementById(WALL_WEB_ID)
      if (web) {
        web.style.filter = filter
        web.style.opacity = String(fx.opacity)
        web.style.transform = wallTransformOf(fx, true)
      }

      const image = document.getElementById(WALL_IMAGE_ID)
      if (image) {
        image.style.filter = filter
        image.style.opacity = String(fx.opacity)
        image.style.backgroundSize = fit === 'contain' || fit === 'blur' ? 'contain' : 'cover'
        image.style.backgroundPosition = fx.x + '% ' + fx.y + '%'
        image.style.transform = wallTransformOf(fx, false)
      }

      for (const id of [WALL_SLIDE_A, WALL_SLIDE_B]) {
        const el = document.getElementById(id)
        if (!el) continue
        el.style.filter = filter
        el.style.backgroundSize = fit === 'contain' || fit === 'blur' ? 'contain' : 'cover'
        el.style.backgroundPosition = fx.x + '% ' + fx.y + '%'
        el.style.transform = wallTransformOf(fx, false)
      }
    }

    /** 结构键：只有这些变了才需要重建层（其余偏好只改样式，不重载视频）。 */
    function wallStructureKey() {
      const p = store.prefs
      return [
        p.wallOn, p.wallFit, p.sceneOn === false ? 'off' : 'on',
        wallpaper.kind, wallpaper.url || '', wallpaper.weId || '',
      ].join('|')
    }

    /** 播放 / 暂停：视频与 Scene 渲染页走同一条判定。 */
    function syncWallPlayback() {
      const prefs = store.prefs
      const playing = prefs.wallPlaying !== false
        && !(prefs.pauseHidden !== false && document.hidden)
      const video = document.getElementById(WALL_VIDEO_ID)
      if (video) {
        if (playing) {
          if (video.paused) {
            try {
              const p = video.play()
              if (p && typeof p.catch === 'function') p.catch(() => { /* 自动播放被策略拦截 */ })
            } catch { /* 元素已销毁 */ }
          }
        } else if (!video.paused) {
          try { video.pause() } catch { /* 元素已销毁 */ }
        }
      }
      postScene(playing ? 'resume' : 'pause')
    }

    function applyWallpaper() {
      const root = document.documentElement
      const prefs = store.prefs
      const on = prefs.wallOn !== false && wallpaper.found && wallpaper.url
      if (!on) { clearWallpaper(); return }

      const fit = effectiveFit()
      root.setAttribute('data-sao-wall', '')
      root.setAttribute('data-sao-fit', fit)
      root.removeAttribute('data-sao-wall-video')
      root.removeAttribute('data-sao-wall-web')
      root.removeAttribute('data-sao-wall-scene')

      /* 先清上一轮的层，再按当前形态重新摆（切壁纸/切模式都不会留残影） */
      removeWallVideo()
      removeWallWeb()
      removeWallScene()
      stopSlideshow()
      removeWallLayer(WALL_IMAGE_ID)
      removeWallLayer(WALL_BLUR_ID)
      root.style.removeProperty('--sao-wallpaper')

      /* 1) 网页壁纸：整屏 iframe */
      if (wallpaper.kind === 'web') {
        root.setAttribute('data-sao-wall-web', '')
        mountWallWeb(wallpaper.url)
        applyWallpaperFx()
        return
      }

      /* 2) Scene：实时渲染（关掉或引擎缺失时用作者预览图） */
      if (wallpaper.kind === 'scene' && wallpaper.scene && prefs.sceneOn !== false) {
        root.setAttribute('data-sao-wall-scene', '')
        /* 垫一张作者预览图：Scene 首帧出来之前（大包要传几秒）不会是黑屏 */
        if (wallpaper.fallbackUrl) mountWallLayer(WALL_IMAGE_ID, wallpaper.fallbackUrl)
        mountWallScene(wallpaper.scene)
        applyWallpaperFx()
        return
      }

      /* 3) 视频 */
      if (wallpaper.kind === 'video') {
        root.setAttribute('data-sao-wall-video', '')
        mountWallVideo(wallpaper.url, wallpaper.poster)
        if (fit === 'blur' && wallpaper.poster) mountWallLayer(WALL_BLUR_ID, wallpaper.poster)
        applyWallpaperFx()
        return
      }

      /* 4) 静态图 / 图片项目（含 scene 的降级态） */
      const src = wallpaper.kind === 'scene'
        ? (wallpaper.fallbackUrl || wallpaper.poster || wallpaper.url)
        : wallpaper.url
      mountWallLayer(WALL_IMAGE_ID, src)
      if (wallpaper.kind === 'picture' && wallpaper.slides.length > 1) startSlideshow(wallpaper)
      if (fit === 'blur') mountWallLayer(WALL_BLUR_ID, src)
      applyWallpaperFx()
    }

    function clearWallpaper() {
      const root = document.documentElement
      root.removeAttribute('data-sao-wall')
      root.removeAttribute('data-sao-wall-video')
      root.removeAttribute('data-sao-wall-web')
      root.removeAttribute('data-sao-wall-scene')
      root.removeAttribute('data-sao-fit')
      root.style.removeProperty('--sao-wallpaper')
      removeWallVideo()
      removeWallWeb()
      removeWallScene()
      stopSlideshow()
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
     * 界面形态（v43）：主菜单 / 时钟 / 浮窗切角
     *
     * 每个键只有「合法值」才会写进 html 属性；写错或留空时属性被摘掉，
     * 样式回落到基础形态（圆钮 / 单环圆盘 / 净切角），不会出现半套样式。
     * 与 applyMaterial() 同一套路：只动 html 属性，样式表负责所有色值。
     * ================================================================ */
    const MENU_ATTR = 'data-sao-menu'
    const CHAMFER_ATTR = 'data-sao-chamfer'
    /** v44：strand → bracket（断框）、hex → octa（八边）。旧存档按别名迁过去。 */
    const MENU_FORM_ALIAS = { strand: 'bracket', hex: 'octa' }
    const MENU_FORMS = ['sao', 'bracket', 'octa', 'rail']
    const CHAMFER_FORMS = ['clean', 'double', 'notch']

    /** 旧值迁移：认不出的原样返回，交给 pickForm 兜底。 */
    function normalizeMenuForm(value) {
      const v = typeof value === 'string' ? value : ''
      return MENU_FORM_ALIAS[v] || v
    }

    function pickForm(value, forms, fallback) {
      const v = typeof value === 'string' ? value : ''
      return forms.includes(v) ? v : fallback
    }

    function applySkin(prefs) {
      const p = prefs || store.prefs
      const root = document.documentElement
      root.setAttribute(MENU_ATTR, pickForm(normalizeMenuForm(p.menu), MENU_FORMS, 'bracket'))
      root.setAttribute(CHAMFER_ATTR, pickForm(p.chamfer, CHAMFER_FORMS, 'clean'))
    }
    function clearSkin() {
      const root = document.documentElement
      root.removeAttribute(MENU_ATTR)
      root.removeAttribute(CHAMFER_ATTR)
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
    /** v43：侧栏收起成导轨（≈56px）时打这个标记，压暗带跟着收窄。 */
    const SIDEBAR_MIN_ATTR = 'data-sao-sidebar-min'
    const WIN_KEY = 'dsh-sao-ui.win.v2'
    /** v54：窗口布局（打开 / 最小化 / 主面板选择）—— 与几何分键保存，互不污染。 */
    const LAYOUT_KEY = 'dsh-sao-ui.layout.v1'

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
      const empty = { chat: null, settings: null, right: null, native: null, ws: null }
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
          /* v46：工作区窗口（原二级级联菜单） */
          ws: rect(parsed.ws),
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
    /* v46：工作区窗口（原二级级联菜单）的收起状态 */
    let wsWinMinimized = false
    let chatHeadH = WIN_HEAD_H
    let settingsWindowOpen = false
    let wsWindowOpen = false
    let nativeSetOpenNow = false
    /** v54：布局记忆用的「当前值」镜像（模块级，供 React 外的事件回调读取）。 */
    let activePanelIdNow = null
    let wsSelNow = -1
    let layoutHydrated = false
    let layoutStartup = undefined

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

    /* ================================================================ *
     * v54：窗口布局记忆（自动保存 / 下次启动自动恢复）
     *
     * 几何仍在 WIN_KEY；这里记轻量状态：
     *   主面板（插件 / 插件市场 / 上下文洞察…）、SAO 设置窗 / 工作区窗的
     *   打开与收起、会话窗隐藏、右栏收起、原生设置窗，以及工作区窗口选中项。
     * 右栏页签的打开与内部布局由宿主自己按会话保存在 localStorage 里
     * （dsh.sidebar-right.v1.*），这里只接管窗框几何与收起态。
     * ================================================================ */
    function readLayoutState() {
      try {
        const parsed = JSON.parse(window.localStorage.getItem(LAYOUT_KEY) || 'null')
        if (!parsed || typeof parsed !== 'object' || parsed.v !== 1) return null
        const open = parsed.open && typeof parsed.open === 'object' ? parsed.open : {}
        const min = parsed.min && typeof parsed.min === 'object' ? parsed.min : {}
        return {
          activePanel: typeof parsed.activePanel === 'string' && parsed.activePanel !== ''
            ? parsed.activePanel : null,
          open: {
            settings: open.settings === true,
            ws: open.ws === true,
            nativeSettings: open.nativeSettings === true,
          },
          min: {
            chat: min.chat === true,
            right: min.right === true,
            settings: min.settings === true,
            nativeSettings: min.nativeSettings === true,
            ws: min.ws === true,
          },
          chatHidden: parsed.chatHidden === true,
          wsSel: Number.isInteger(parsed.wsSel) ? parsed.wsSel : -1,
        }
      } catch {
        return null
      }
    }

    function saveLayoutState() {
      if (!layoutHydrated || store.prefs.layoutRestore === false) return
      try {
        window.localStorage.setItem(LAYOUT_KEY, JSON.stringify({
          v: 1,
          savedAt: Date.now(),
          activePanel: activePanelIdNow || null,
          open: {
            settings: Boolean(settingsWindowOpen),
            ws: Boolean(wsWindowOpen),
            nativeSettings: Boolean(nativeSetOpenNow),
          },
          min: {
            chat: Boolean(winMinimized),
            right: Boolean(rightMinimized),
            settings: Boolean(settingsMinimized),
            nativeSettings: Boolean(nativeSetMinimized),
            ws: Boolean(wsWinMinimized),
          },
          chatHidden: Boolean(chatHidden),
          wsSel: Number.isInteger(wsSelNow) ? wsSelNow : -1,
        }))
      } catch { /* localStorage 被禁：只影响下次启动恢复 */ }
    }

    function syncStartupMinAttrs() {
      const root = document.documentElement
      const put = (name, on) => {
        if (on) root.setAttribute(name, '')
        else root.removeAttribute(name)
      }
      put('data-sao-chat-min', winMinimized)
      put('data-sao-rw-min', rightMinimized)
      put('data-sao-nset-min', nativeSetMinimized)
    }

    /**
     * 首次渲染前消费上次保存的布局。返回快照（没有可恢复项时返回 null）。
     * 只执行一次：模块级的 layoutStartup 让重渲染拿到同一份快照。
     */
    function consumeStartupLayout() {
      if (layoutStartup !== undefined) return layoutStartup
      layoutStartup = null
      if (store.prefs.layoutRestore === false) return null
      const saved = readLayoutState()
      if (!saved) return null
      layoutStartup = saved
      activePanelIdNow = saved.activePanel
      /* v54.9：工作区选中项不再从旧快照恢复。旧值可能只是上次鼠标扫过时
         onMouseEnter 写下的临时行；恢复后会和当前会话真正所在的工作区同时高亮。
         现在恢复后从 -1（跟随 active 工作区）开始，点选/悬停仍照常更新。 */
      wsSelNow = -1
      if (store.prefs.float !== false) {
        winMinimized = saved.min.chat
        chatHidden = saved.chatHidden
        rightMinimized = saved.min.right
        settingsMinimized = saved.min.settings
        nativeSetMinimized = saved.min.nativeSettings
        wsWinMinimized = saved.min.ws
        settingsWindowOpen = saved.open.settings
        wsWindowOpen = saved.open.ws
        if (settingsWindowOpen) {
          if (!winGeom.settings) winGeom.settings = settingsDefaultRect()
          winGeom.settings = clampRect(winGeom.settings)
          writeSettingsVars(winGeom.settings)
          saveWinGeom()
        }
        if (wsWindowOpen) {
          if (!winGeom.ws) winGeom.ws = wsDefaultRect()
          winGeom.ws = clampRect(winGeom.ws)
          writeWsVars(winGeom.ws)
          saveWinGeom()
        }
        syncStartupMinAttrs()
      }
      return saved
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

    /** 工作区窗口几何 → CSS 变量（收起时高度压到标题条 28px，内容整块不渲染）。 */
    function writeWsVars(geom) {
      if (!geom) return
      const out = wsWinMinimized ? { ...geom, h: 28 } : geom
      const style = document.documentElement.style
      style.setProperty('--sao-ws-x', out.x + 'px')
      style.setProperty('--sao-ws-y', out.y + 'px')
      style.setProperty('--sao-ws-w', out.w + 'px')
      style.setProperty('--sao-ws-h', out.h + 'px')
    }

    /** 工作区窗口默认位置：视口正中偏上一点（点「工作区」按钮时会用二级面板的位置覆盖）。 */
    function wsDefaultRect() {
      const vp = viewportSize()
      const w = Math.min(460, Math.max(380, vp.w - 120))
      const h = Math.min(380, Math.max(260, vp.h - 200))
      return clampRect({ x: Math.round((vp.w - w) / 2), y: Math.round((vp.h - h) / 2 - 30), w, h })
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
      // v42：收起到只剩标题条时不做左下切角（40px 的条子上切 26px 会很怪）
      const root = document.documentElement
      if (winMinimized) root.setAttribute('data-sao-chat-min', '')
      else root.removeAttribute('data-sao-chat-min')
      if (winGeom.chat) writeChatVars(winGeom.chat, winMinimized)
      notifyWin()
      saveLayoutState()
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
      saveLayoutState()
    }

    /** SAO 设置窗：收起到只剩标题条（标题条上的按钮仍可点）。 */
    function toggleSettingsMin() {
      playUiSound('windowMin')
      settingsMinimized = !settingsMinimized
      if (winGeom.settings) writeSettingsVars(winGeom.settings)
      notifyWin()
      saveLayoutState()
    }

    /** v46：工作区窗口：收起到只剩标题条（标题条上的按钮仍可点）。 */
    function toggleWsMin() {
      playUiSound('windowMin')
      wsWinMinimized = !wsWinMinimized
      if (winGeom.ws) writeWsVars(winGeom.ws)
      notifyWin()
      saveLayoutState()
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
      saveLayoutState()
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
      saveLayoutState()
    }

    /** 把会话窗叫回来（点左栏会话 / 新建会话 / 从全局面板回来时调用）。 */
    function showChatWindow() {
      if (!chatHidden) return
      chatHidden = false
      applyChatHidden()
      notifyWin()
      saveLayoutState()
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
        '--sao-ws-x', '--sao-ws-y', '--sao-ws-w', '--sao-ws-h',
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

    /** 全部恢复默认位置（会话窗 / 设置窗 / 右栏 / 原生设置窗 / 工作区窗）。 */
    function resetFloat() {
      winGeom = { chat: null, settings: null, right: null, native: null, ws: null }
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
      /* v54.6：没挂过锚点（99% 的情况）就别在每次 pointerdown 上删五个 inline 属性了，
         否则每次按下浮窗标题条都会白白把整棵右栏样式标脏。 */
      if (!el || !el.style || !el.hasAttribute(FLOAT_ANCHOR_ATTR)) return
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

    /* ================================================================ *
     * v54.13：拖动预览层（只动被拖的窗口，不再每帧改根节点 CSS 变量）
     *
     * :root 上的自定义属性会被所有后代继承。以前拖会话窗 / 工作区窗 / 设置窗 /
     * 右栏时，每次 pointermove 都改 4 个 --sao-*，5~10 万节点整棵树都得重算样式
     * （v54.13 实测单次 170~330ms）。现在拖动期间只给被拖窗口写 transform，
     * 指针松开时才把最终几何写回 CSS 变量 / localStorage。
     *
     * 右栏是唯一的例外：它里面有 position:fixed 的 dockkit 浮签，给面板挂
     * transform 会把浮签钉进面板坐标系。所以右栏拖动时只直接改面板的 left/top
     * （不碰根变量），标题条覆盖层仍用 transform 跟着走。
     * ================================================================ */
    function startPreviewDrag(event, options) {
      const targets = (options.targets || []).filter(Boolean)
      const startX = event.clientX
      const startY = event.clientY
      const downPointerId = event.pointerId
      const saved = targets.map((el) => ({
        el,
        transform: [el.style.getPropertyValue('transform'), el.style.getPropertyPriority('transform')],
        willChange: [el.style.getPropertyValue('will-change'), el.style.getPropertyPriority('will-change')],
      }))
      let lastDx = null
      let lastDy = null
      let started = false
      let done = false

      const restore = () => {
        for (const item of saved) {
          const { el, transform, willChange } = item
          if (!el || !el.style) continue
          if (transform[0]) el.style.setProperty('transform', transform[0], transform[1])
          else el.style.removeProperty('transform')
          if (willChange[0]) el.style.setProperty('will-change', willChange[0], willChange[1])
          else el.style.removeProperty('will-change')
        }
      }
      const onMove = (ev) => {
        if (done) return
        if (typeof ev.pointerId === 'number' && typeof downPointerId === 'number'
          && ev.pointerId !== downPointerId) return
        const next = options.compute(ev.clientX - startX, ev.clientY - startY) || { dx: 0, dy: 0 }
        const dx = next.dx
        const dy = next.dy
        if (dx === lastDx && dy === lastDy) return
        if (!started) {
          started = true
          for (const item of saved) item.el.style.setProperty('will-change', 'transform', 'important')
        }
        lastDx = dx
        lastDy = dy
        const transform = 'translate3d(' + dx + 'px,' + dy + 'px,0)'
        for (const item of saved) item.el.style.setProperty('transform', transform, 'important')
        if (options.paint) options.paint({ dx, dy })
      }
      const finish = (cancelled) => {
        if (done) return
        done = true
        document.removeEventListener('pointermove', onMove)
        document.removeEventListener('pointerup', onUp)
        document.removeEventListener('pointercancel', onCancel)
        try {
          if (cancelled) {
            if (started && options.cancel) options.cancel({ dx: lastDx || 0, dy: lastDy || 0 })
          } else if (started) {
            options.commit({ dx: lastDx || 0, dy: lastDy || 0 })
          }
        } finally {
          restore()
        }
      }
      const samePointer = (ev) => typeof ev.pointerId !== 'number'
        || typeof downPointerId !== 'number' || ev.pointerId === downPointerId
      const onUp = (ev) => { if (samePointer(ev)) finish(false) }
      const onCancel = (ev) => { if (samePointer(ev)) finish(true) }
      document.addEventListener('pointermove', onMove)
      document.addEventListener('pointerup', onUp)
      document.addEventListener('pointercancel', onCancel)
    }

    /** dockkit 浮窗的视口边界：和宿主 FloatLayer 的 floatBounds() 保持一致。 */
    function dockkitFloatBounds() {
      const root = document.documentElement
      const windows = root.hasAttribute('data-windows-titlebar')
      let caption = 0
      if (windows && !root.hasAttribute('data-fullscreen')) {
        try {
          const px = parseFloat(window.getComputedStyle(root).getPropertyValue('--dsh-windows-titlebar-height'))
          caption = Number.isFinite(px) ? px : 0
        } catch { caption = 0 }
      }
      const width = Number(window.innerWidth) > 0 ? window.innerWidth : 1280
      const height = Number(window.innerHeight) > 0 ? window.innerHeight : 800
      return { top: windows ? caption + 20 : 0, width, height }
    }

    /**
     * 磁吸边缘前的绘制矩形：照着宿主 floatResistedRect 的公式（越界阻尼 120px）。
     * 拖动期间预览必须和宿主松手时算的 drawn 一致，否则松手会跳一下。
     */
    function dockkitDrawnRect(rect, bounds, reduceMotion) {
      const width = Math.min(rect.width, bounds.width)
      const height = Math.min(rect.height, bounds.height - bounds.top)
      const maxX = Math.max(0, bounds.width - width)
      const maxY = Math.max(bounds.top, bounds.height - height)
      const legalX = Math.min(maxX, Math.max(0, rect.x))
      const legalY = Math.min(maxY, Math.max(bounds.top, rect.y))
      if (reduceMotion) return { x: legalX, y: legalY, width, height }
      const resist = (overflow) => {
        const distance = Math.abs(overflow)
        return Math.sign(overflow) * 120 * distance / (120 + distance)
      }
      return {
        x: legalX + resist(rect.x - legalX),
        y: legalY + resist(rect.y - legalY),
        width,
        height,
      }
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

    /* ================================================================ *
     * 账户余额（v49.3）
     *
     * 照「小鲸鱼」挂件那套：**Host 主动去要余额**，前端只负责取数与展示。
     *   GET /sao-ui-assets/balance[?refresh=1]
     *   → { ok, source:'apikey'|'account', currency, total, recharge, bonus, at }
     * Host 侧先试 DSH 凭据里的 DEEPSEEK_API_KEY，失败/没有就退回 DSH 账号登录态；
     * 结果在 Host 缓存 25s。
     *
     * 这里 60s 轮询一次（与鲸鱼一致），点余额数字强制刷新（?refresh=1）。
     * 取不到时保留上一次的值，只在第一帧显示 `—` + 原因，不编数字。
     * ================================================================ */
    const BALANCE_ENDPOINT = '/sao-ui-assets/balance'
    const BALANCE_POLL_MS = 60 * 1000

    let accountBalance = { text: '—', title: '账户余额：正在读取…' }
    const balanceListeners = new Set()

    /** 12.3456 → ¥12.35；≥1000 → ¥1.23K（HUD 的格子很窄，不让金额撑破）。 */
    function formatMoney(amount, currency) {
      const value = Number(amount)
      if (!Number.isFinite(value)) return null
      const symbol = String(currency || 'CNY').toUpperCase() === 'CNY' ? '¥' : '$'
      if (Math.abs(value) >= 1000) {
        return symbol + (value / 1000).toFixed(2).replace(/\.?0+$/, '') + 'K'
      }
      return symbol + value.toFixed(2)
    }

    /** Host 余额响应 → 血条文案 + tooltip。 */
    function balanceFromApi(data) {
      if (!data || data.ok !== true) {
        const reason = data && data.reason ? String(data.reason) : '读取失败'
        return { text: '—', title: '账户余额：' + reason }
      }
      const text = formatMoney(data.total, data.currency) || '—'
      const bonus = Number(data.bonus) > 0
        ? '（含赠金 ' + formatMoney(data.bonus, data.currency) + '）'
        : ''
      const source = data.source === 'apikey' ? 'API key' : '账号登录'
      return { text, title: '账户余额 ' + text + bonus + ' · ' + source + ' · 点一下刷新（60 秒自动刷新）' }
    }

    function publishBalance(next) {
      if (!next) return
      if (next.text === accountBalance.text && next.title === accountBalance.title) return
      accountBalance = next
      for (const fn of [...balanceListeners]) fn()
    }

    /** 读一次余额；force=true 时穿透 Host 的 25s 缓存。失败时保留上一次的值。 */
    async function fetchBalance(force) {
      const failOnce = (reason) => {
        // 只在"从来没有成功过"时把原因显示出来；已有数值时失败就沿用旧值，不闪成 —
        if (accountBalance.text === '—' && accountBalance.title === '账户余额：正在读取…') {
          publishBalance({ text: '—', title: '账户余额：' + reason })
        }
      }
      /* Host 最多要 8s（key 路）+ 账号兜底，给 25s 上限，避免请求一直挂着、
         下一轮轮询又叠上来。 */
      const controller = typeof AbortController === 'function' ? new AbortController() : null
      const timer = controller ? window.setTimeout(() => controller.abort(), 25000) : 0
      try {
        const response = await fetch(BALANCE_ENDPOINT + (force ? '?refresh=1' : ''), {
          cache: 'no-store',
          signal: controller ? controller.signal : undefined,
        })
        if (!response || response.ok === false) {
          failOnce('余额接口不可用（Host 未更新？）')
          return null
        }
        let data
        try {
          data = await response.json()
        } catch {
          failOnce('余额接口返回不是合法 JSON')
          return null
        }
        publishBalance(balanceFromApi(data))
        return data
      } catch {
        failOnce('余额接口不可用（Host 未更新？）')
        return null
      } finally {
        if (timer) window.clearTimeout(timer)
      }
    }

    function useAccountBalance() {
      const [, bump] = React.useState(0)
      React.useEffect(() => {
        const fn = () => bump((v) => v + 1)
        balanceListeners.add(fn)
        return () => { balanceListeners.delete(fn) }
      }, [])
      return accountBalance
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
     * 用户拖过栏宽后就跟着变。
     *
     * v43 修 bug：以前「折叠成 56px 图标栏 / 关掉」时一律退回 280px，于是
     * 侧栏关掉后左边仍留着一条 280px 宽的压暗带 —— 看起来就是侧栏的残影/
     * 投影。现在按真实宽度收窄（最小 40px），并给 <html> 打 data-sao-sidebar-min，
     * 让 .sao-scrim 一起变淡。列节点整个消失（抽屉完全关闭）时也按 56px 处理。
     * @returns {number} 实际写进变量的像素值
     */
    function measureSidebarEdge() {
      const root = document.documentElement
      let width = 0
      let collapsed = false
      const column = sidebarColumnNode()
      if (column && column !== document.body && typeof column.getBoundingClientRect === 'function') {
        const rect = column.getBoundingClientRect()
        if (rect && Number.isFinite(rect.width) && rect.width >= 0) {
          width = rect.left > 8 ? Math.round(rect.right) : Math.round(rect.width)
          collapsed = width < 120
        }
      } else {
        // 列都不在 DOM 里了（抽屉式关闭）：按导轨宽度处理，不留宽暗带
        collapsed = true
        width = 56
      }
      const vp = viewportSize()
      if (width > vp.w) { width = 280; collapsed = false }
      if (width < 40) width = collapsed ? 56 : 280
      width = Math.min(Math.max(width, 40), 480)
      root.style.setProperty('--sao-left-fade', width + 'px')
      if (collapsed) root.setAttribute(SIDEBAR_MIN_ATTR, '')
      else root.removeAttribute(SIDEBAR_MIN_ATTR)
      return width
    }

    /**
     * v43：点开原生侧栏里的某个面板按钮（按 aria-label / 文本匹配）。
     *
     * 为什么需要它：`ctx.layout.selectPanel(id)` 的契约是「key 没注册就抛错、
     * 保持当前选择」。插件以前只接这一个入口，抛错后静默什么都不做 ——
     * 表现就是「点『自动化任务』没反应，屏幕上还是上一个设置窗」，看起来像
     * 两个菜单项打开了同一份内容。现在按三级兜底：layout 服务 → 点宿主自己的
     * 面板按钮 → 轻提示说明失败原因，不会再静默。
     *
     * @param {string} label 面板文案（槽位里的 label）
     * @returns {boolean} 是否真的点到了一个按钮
     */
    function clickSidebarPanelButton(label) {
      const root = findSidebarRoot()
      const want = String(label || '').trim()
      if (!root || want === '') return false
      for (const button of root.querySelectorAll(SEL.panelButton)) {
        if (button.getAttribute('aria-haspopup') === 'menu') continue
        const aria = String(button.getAttribute('aria-label') || '').trim()
        const text = String(button.textContent || '').trim()
        const pool = [aria, text].filter(Boolean)
        const hit = pool.some((s) => s === want || s.includes(want) || want.includes(s))
        if (!hit) continue
        try { button.click(); return true } catch { /* 元素已卸载 */ }
      }
      return false
    }

    /** 轻提示：看不到控制台时，用右下角一条短提示把失败原因说清楚。 */
    let saoToastTimer = 0
    function toastSao(text) {
      try {
        let el = document.getElementById('sao-ui-probe')
        if (!el) {
          el = document.createElement('div')
          el.id = 'sao-ui-probe'
          document.body.appendChild(el)
        }
        el.textContent = text
        el.style.cssText = 'position:fixed;right:12px;bottom:12px;z-index:2147483647;'
          + 'max-width:420px;padding:7px 11px;font:12px/1.55 system-ui;color:#dcecf8;'
          + 'background:rgba(8,16,26,.94);border:1px solid rgba(127,208,255,.55);'
          + 'border-radius:4px;pointer-events:none;white-space:pre-wrap'
        window.clearTimeout(saoToastTimer)
        saoToastTimer = window.setTimeout(() => { try { el.remove() } catch { /* 已移除 */ } }, 4200)
      } catch { /* 没有 body：忽略 */ }
    }

    let lastLogged = ''
    function readPanels() {
      const root = findSidebarRoot()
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

    /* ================================================================ *
     * v45：把「应用 / 编辑」两个原生弹窗换成 SAO 面板
     *
     * 原生弹窗是 Electron 主进程的 Menu.popup（Win32 菜单窗口，纯原生绘制），
     * 渲染进程既读不到条目也改不了样式。所以面板里的条目在这里重写一遍：
     *   编辑 7 项  → document.execCommand（见下）
     *   检查更新   → window.dshDesktop.updates.open()
     *   关于       → 自绘的 SAO 关于卡
     *   其余系统项（命令行工具 / 开发者工具 / 退出）只有主进程能调，
     *   收口成面板末尾的「系统菜单（原生）」一行，点了才弹原生菜单。
     * ================================================================ */

    /** 原生「编辑」菜单的 7 项（label / 快捷键只用于展示，动作走 execCommand）。 */
    const EDIT_ROWS = [
      { key: 'undo', icon: 'app/undo.png', label: '撤销', hint: 'Ctrl+Z' },
      { key: 'redo', icon: 'app/redo.png', label: '重做', hint: 'Ctrl+Y' },
      { key: 'cut', icon: 'app/cut.png', label: '剪切', hint: 'Ctrl+X' },
      { key: 'copy', icon: 'app/copy.png', label: '复制', hint: 'Ctrl+C' },
      { key: 'paste', icon: 'app/paste.png', label: '粘贴', hint: 'Ctrl+V' },
      { key: 'delete', icon: 'app/delete.png', label: '删除', hint: 'Del' },
      { key: 'selectAll', icon: 'app/select-all.png', label: '全选', hint: 'Ctrl+A' },
    ]

    const EXEC_COMMAND = {
      undo: 'undo', redo: 'redo', cut: 'cut', copy: 'copy',
      delete: 'delete', selectAll: 'selectAll',
    }

    /** 焦点在可编辑区里吗？（execCommand 只对焦点所在的编辑区生效） */
    function editableFocus() {
      const el = document.activeElement
      if (!el) return null
      if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable === true) return el
      const host = el.closest ? el.closest('[contenteditable="true"]') : null
      return host || null
    }

    /**
     * 粘贴：execCommand('paste') 会被 Chromium 的剪贴板策略拦掉（返回 false），
     * 退回 navigator.clipboard.readText() + insertText —— 后者会触发 beforeinput/input，
     * React 受控输入框照常收到 onChange。两条都失败才提示用 Ctrl+V。
     */
    function runPasteCommand() {
      try { if (document.execCommand('paste')) return true } catch { /* 被拦下 */ }
      const clip = typeof navigator === 'undefined' ? null : navigator.clipboard
      if (!clip || typeof clip.readText !== 'function') {
        toastSao('粘贴被系统拦下了：请按 Ctrl+V')
        return false
      }
      Promise.resolve()
        .then(() => clip.readText())
        .then((text) => {
          if (typeof text !== 'string' || text === '') return
          try {
            if (!document.execCommand('insertText', false, text)) throw new Error('insertText 失败')
          } catch {
            toastSao('粘贴被系统拦下了：请按 Ctrl+V')
          }
        })
        .catch(() => toastSao('粘贴被系统拦下了：请按 Ctrl+V'))
      return true
    }

    /** 执行一条编辑命令；返回是否真的发出去了。 */
    function runEditCommand(key) {
      const row = EDIT_ROWS.find((item) => item.key === key) || { label: key, hint: '' }
      if (!editableFocus()) {
        toastSao('先把光标放进输入框，再用「' + row.label + '」')
        return false
      }
      if (key === 'paste') return runPasteCommand()
      let ok = false
      try { ok = document.execCommand(EXEC_COMMAND[key] || key) } catch { ok = false }
      if (!ok) {
        // textarea / input 的撤销栈不受 execCommand 管：给个明确的退路，不要静默失败
        toastSao('「' + row.label + '」在这个输入框里用不了：请按 ' + row.hint)
      }
      return ok
    }

    /** 「检查更新」：桌面端由 preload 暴露的 updates.open() 直接拉起更新弹窗。 */
    function openUpdates() {
      const api = typeof window === 'undefined' ? null : window.dshDesktop
      const updates = api && api.updates
      if (updates && typeof updates.open === 'function') {
        Promise.resolve()
          .then(() => updates.open())
          .catch(() => toastSao('检查更新失败：主进程没有响应'))
        return true
      }
      toastSao('这个环境没有「检查更新」入口（只有桌面版有）')
      return false
    }

    /** 网页版 / 拿不到 deviceInfo 时的兜底环境串。 */
    function platformSummary() {
      try {
        const ua = navigator.userAgent || ''
        const bits = []
        if (navigator.platform) bits.push(navigator.platform)
        const electron = ua.match(/Electron\/([\d.]+)/)
        if (electron) bits.push('Electron ' + electron[1])
        const chrome = ua.match(/Chrome\/([\d.]+)/)
        if (chrome) bits.push('Chromium ' + chrome[1].split('.')[0])
        return bits.join(' · ')
      } catch {
        return ''
      }
    }

    /** deviceInfo 是 `platform=win32; os=10.0.22631; app_arch=x64` 这种键值串，拍平成一行。 */
    function formatDeviceInfo(text) {
      if (typeof text !== 'string' || text === '') return platformSummary()
      const map = Object.create(null)
      for (const part of text.split(';')) {
        const i = part.indexOf('=')
        if (i > 0) map[part.slice(0, i).trim()] = part.slice(i + 1).trim()
      }
      const bits = [map.platform, map.os, map.app_arch].filter(Boolean)
      return bits.length > 0 ? bits.join(' · ') : text
    }

    /** 关于卡最后一行：真正的渲染内核（Electron / Chromium 版本） */
    function engineSummary() {
      try {
        const ua = navigator.userAgent || ''
        const bits = []
        const electron = ua.match(/Electron\/([\d.]+)/)
        if (electron) bits.push('Electron ' + electron[1])
        const chrome = ua.match(/Chrome\/([\d.]+)/)
        if (chrome) bits.push('Chromium ' + chrome[1])
        return bits.join(' · ')
      } catch {
        return ''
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
    /** v49.2：会话重命名（宿主 sessions.using → binding.session.rename）；拿不到服务时返回 false。*/
    let renameSessionById = () => Promise.resolve(false)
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
            updatedAt: Number(row.updatedAt) || 0,
          })
        }
        /* 与 DSH 原生工作区默认排序一致（dsh-client-ui-workspace：orderBy 默认 updated →
           orderByRecency）：最近更新的会话排最前；正在运行的会话不断有新活动时间，自然浮到最前；
           当前空白会话仍排第一（pinCurrentBlank）；时间相同按 id 升序决胜。 */
        sessions.sort((a, b) => {
          if (a.blank !== b.blank) return a.blank ? -1 : 1
          if (b.updatedAt !== a.updatedAt) return b.updatedAt - a.updatedAt
          return a.id < b.id ? -1 : a.id > b.id ? 1 : 0
        })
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
   SAO UI 字体：v52 起随插件打包（assets/fonts）。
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
   圆角形状：宿主强制 superellipse（v43.2 修「时钟永远是圆角方框」）

   ui-theme 往页面里注入了一条全局规则（packages/client/ui-theme/src/styles/corner-shape.css）：
     @supports (corner-shape:superellipse(1.5)){
       :root{--dsw-corner-shape:superellipse(1.5)}
       *,:before,:after{corner-shape:var(--dsw-corner-shape)}
     }
   也就是说**所有元素和伪元素**的 border-radius 都按超椭圆（squircle）来画 ——    border-radius:50% 在它下面画出来的是一个圆角方框，不是圆。
   时钟表盘（.sao-clock::before）、主钮/一级圆钮（.sao-skin）、圆心、指示点
   全都中招。这里在插件自己的范围内把 corner-shape 复位成 round。
   （预览页原来没有这条宿主规则，所以一直没复现出来 —— v43.2 起预览页也照抄注入。）
   ================================================================ */
html[data-sao-ui] .sao-ui,
html[data-sao-ui] .sao-ui *,
html[data-sao-ui] .sao-ui *::before,
html[data-sao-ui] .sao-ui *::after,
html[data-sao-float] [data-sao-frame],
html[data-sao-float] [data-sao-frame]::before,
html[data-sao-float] [data-sidebar-right-panel],
html[data-sao-float] [data-sidebar-right-panel]::before,
html[data-sao-float] [data-sidebar-right-panel]::after,
html[data-sao-float] [data-dockkit-float],
html[data-sao-float] [data-sao-set-native]{
  corner-shape:round}

/* ================================================================ *
   壁纸 + UI 透明（html[data-sao-wall] 时生效，关掉即完全复原）
   - html：铺壁纸（fixed + cover）
   - body：只在**原生左栏那一条**压渐变压暗（v32）
     · 终点 = 原生左栏列的右边界（运行时量出来的 --sao-left-fade，
       默认 280px —— DSH 的 SIDEBAR_DEFAULT；用户拖过栏宽就跟着变）
     · 曲线是「先快后慢」：越靠近边界，每一像素减少的幅度越小，
       收尾是一条很长的柔和尾巴，不再在边界前突然掉光
   - 主题 token：大块底板改成半透明，卡片/菜单/输入框跟着透
   - 主要面板透明度：由「界面材质」切换半透明 / 透明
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
/* v48：Scene 壁纸（WebWallGL 渲染页）。与视频同层；iframe 不吃鼠标。
   transform-origin 居中：取景偏移与缩放都按画面中心算。 */
#sao-wall-scene{position:fixed;inset:0;width:100%;height:100%;border:0;z-index:-1;
  pointer-events:none;background:transparent;transform-origin:center center}
html[data-sao-wall-scene]{background-image:none !important}
/* v48：图片项目 / 幻灯片的交叉淡化层（叠加在 #sao-wall-image 之上） */
#sao-wall-slide-a,#sao-wall-slide-b{position:fixed;inset:0;pointer-events:none;user-select:none;
  z-index:-1;background-position:center center;background-repeat:no-repeat;background-size:cover;
  opacity:0;transition:opacity .6s ease}
@media (prefers-reduced-motion:reduce){
  #sao-wall-slide-a,#sao-wall-slide-b{transition:none}
}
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
/* 壁纸打开时左缘压暗可以轻一点（壁纸本身已经是视觉主角） */
html[data-sao-wall] .sao-ui .sao-scrim{opacity:.55}

/* ================================================================ *
   原生左栏的残留：列本身的底色与右边界去掉
   （[HIDE_ATTR] 只让子元素透明，列自己的 background/border 还在，
    看起来就是一条「DSH 原始边栏」的边界）

   v43：不止靠 JS 打标。宿主在「收起 / 展开 / 换布局」时会重挂列节点，
   标记跟着旧节点一起没了 —— 用户看到的就是「侧边栏关掉了，还留着一个
   边框/投影框」。:has() 直接按结构命中「装着 sidebar 槽位的那一列」，
   节点被换掉也照样命中，所以这条结构规则是主路径，JS 标记只是兜底。
   ================================================================ */
[data-sao-sidebar-col],
div:has(> [data-slot="sidebar"]){
  background:transparent !important;
  border-right:0 !important;
  box-shadow:none !important}
/* 收起成 56px 导轨时：左缘压暗带（.sao-scrim）与壁纸渐变压暗都跟着收窄，
   否则那条 280px 宽的暗带会一直留在界面上，看起来正好像侧栏的投影。 */
html[data-sao-sidebar-min] .sao-ui .sao-scrim{opacity:.72}
html[data-sao-sidebar-min] .sao-ui .sao-cap-blend{opacity:.5}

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
  --sao-ease:cubic-bezier(.165,.84,.44,1);
  /* ----------------------------------------------------------------
     v43：浮窗左下切角的「线条」三方案（只换装饰层，底板色/投影不变）

     旧做法是在 26×26 的方块里画一条 45° 粗线（42%~44.5%），落点比切边
     往内偏 2~3px，再加上一条 26px 的横向短线 —— 看上去就像"一道飘在
     切角里的多余笔画"。新版把线**压在切边本身**上（48.6%~51.4% 正好
     是 1px 的斜边描边），切角从此像真正的倒角边框。

       clean  净切：只有一条 1px 斜边线（默认）
       double 双斜线：外侧 1px 暗线 + 内侧 1px 亮线 + 20px 底边短线
       notch  刻度切：20px 切角，三条平行短斜线叠成"机加工切口"

     --sao-cut-len 同时驱动 clip-path 的切角大小；
     线条颜色用 currentColor（每块底板自己设 color），所以亮/暗主题
     不需要各写一套渐变。
     ---------------------------------------------------------------- */
  --sao-cut-len:34px;
  --sao-cut-a:linear-gradient(45deg,
      transparent 0 48.4%,currentColor 48.4% 51.6%,transparent 51.6%)
      left bottom/var(--sao-cut-len) var(--sao-cut-len) no-repeat;
  --sao-cut-b:none}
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
/* ---- 切角线条：三方案（只覆盖装饰层变量，不碰色板） ----
   45° 渐变的百分比按「装饰盒对角线长度」量：
     50%   = 切边本身（切角把盒子左下角切掉，切边就是 x+y=L 那条对角线）
     <50%  = 画到被 clip-path 裁掉的外面（看不见 / 只剩一点点余晖）
     >50%  = 画在板子内侧（每 1% ≈ 向内 L×1.414/100 px）
   v40~v42 用的是 42~44.5%，正好落在被裁掉的那一侧 —— 这就是那条
   「飘着的切角线条」的真正原因。下面三套全部落在板子内侧。

   v43.2（用户：切角不明显、可以多切掉一些）：
     切角从 26px 加到 34px（notch 30px），线条从 1px 加粗到 1.2~1.6px，亮度也提上来；
     notch 的三条线间距从 3px 加到 4px，远看也能看出是「三道切口」。 */
html[data-sao-chamfer="clean"]{
  --sao-cut-len:34px;
  /* 一条 1.4px 净线，正好压在切边上 */
  --sao-cut-a:linear-gradient(45deg,
      transparent 0 48.4%,currentColor 48.4% 51.6%,transparent 51.6%)
      left bottom/var(--sao-cut-len) var(--sao-cut-len) no-repeat;
  --sao-cut-b:none}
html[data-sao-chamfer="double"]{
  --sao-cut-len:34px;
  /* 切边暗线（55%）+ 内侧亮线（内退约 4.5px，58.1%~60.6%）+ 26px 底边短线 */
  --sao-cut-a:linear-gradient(45deg,
      transparent 0 48.4%,color-mix(in srgb,currentColor 55%,transparent) 48.4% 51.6%,
      transparent 51.6%) left bottom/var(--sao-cut-len) var(--sao-cut-len) no-repeat;
  --sao-cut-b:linear-gradient(45deg,
      transparent 0 58.1%,currentColor 58.1% 60.8%,transparent 60.8%)
      left bottom/var(--sao-cut-len) var(--sao-cut-len) no-repeat,
    linear-gradient(90deg,currentColor,transparent)
      var(--sao-cut-len) bottom/26px 1px no-repeat}
html[data-sao-chamfer="notch"]{
  --sao-cut-len:30px;
  /* 30px 切角：切边线（70%）+ 内退 4px 亮线 + 内退 8px 次亮线，叠成"机加工切口" */
  --sao-cut-a:linear-gradient(45deg,
      transparent 0 48.2%,color-mix(in srgb,currentColor 70%,transparent) 48.2% 51.8%,
      transparent 51.8%) left bottom/var(--sao-cut-len) var(--sao-cut-len) no-repeat;
  --sao-cut-b:linear-gradient(45deg,
      transparent 0 58.2%,currentColor 58.2% 60.8%,transparent 60.8%)
      left bottom/var(--sao-cut-len) var(--sao-cut-len) no-repeat,
    linear-gradient(45deg,
      transparent 0 67.4%,color-mix(in srgb,currentColor 62%,transparent) 67.4% 70%,
      transparent 70%) left bottom/var(--sao-cut-len) var(--sao-cut-len) no-repeat}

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
  border:0;
  border-radius:4px;
  background:none;
  /* v43.1：外投影**不能再挂在元素上**。box-shadow 是「矩形」的投影，而左下角被
     clip-path 切掉了 —— 在切角那个三角里就会露出一块直角的圆角阴影
     （用户说的「切角之后左下角还有一个直角的边框/阴影」）。
     改法：投影挪到底板层（::before 本身就是切角形状）用 filter:drop-shadow，
     投影自然跟着切边走。元素本身仍然不带 clip-path / filter（v42 的教训：会弄坏
     命中测试与拖动）。为了不让 overflow:hidden 把底板的投影裁掉，这里放开 overflow
     v43.3（用户：磨砂模式下切角那个直角里还是磨砂的，像 bug）：
   **backdrop-filter 不能挂在这个矩形元素上** —— 它模糊的是整个矩形，
   切角切掉的那块三角里就留一块"磨砂的直角"。现在玻璃搬到 ::after 这一层，
   跟底板一样带同样的 clip-path，磨砂只出现在切角里面；切角外面是干净的背景。
   元素本身仍然不带 clip-path / filter / backdrop-filter（v42 的教训：会弄坏命中测试与拖动）。 */
  overflow:visible;
  text-shadow:0 1px 3px rgba(0,0,0,.50)}
/* 玻璃层（毛玻璃）：同样是切角形状，磨砂不会漏到切角外面 */
html[data-sao-float] [data-sao-frame]::after{
  content:"";position:absolute;inset:0;z-index:-2;pointer-events:none;
  border-radius:4px;
  clip-path:polygon(0 0,100% 0,100% 100%,var(--sao-cut-len) 100%,0 calc(100% - var(--sao-cut-len)));
  -webkit-backdrop-filter:blur(var(--sao-win-blur)) saturate(112%);
  backdrop-filter:blur(var(--sao-win-blur)) saturate(112%)}
/* 底板层：玻璃底 + 左下切角（金属倒角线按 --sao-cut-* 三方案之一绘制）
   v43.1：窗口的外投影也画在这一层 —— 它已经是切角形状，drop-shadow 会顺着切边走，
   左下角不会再露出一个直角的矩形投影。 */
html[data-sao-float] [data-sao-frame]::before{
  content:"";position:absolute;inset:0;z-index:-1;pointer-events:none;
  color:rgba(127,208,255,.92);
  background:var(--sao-cut-a),var(--sao-cut-b),var(--sao-win-bg);
  border:1px solid var(--sao-win-line);
  border-radius:4px;
  box-shadow:inset 0 0 60px rgba(24,72,110,.14);
  clip-path:polygon(0 0,100% 0,100% 100%,var(--sao-cut-len) 100%,0 calc(100% - var(--sao-cut-len)));
  filter:drop-shadow(0 18px 30px rgba(0,0,0,.46))}
html[data-sao-float] body:not([data-ds-dark-theme]) [data-sao-frame]{
  text-shadow:none}
/* v42：收起到只剩标题条 / 最小化时不做切角（几十像素高的条子上切 26px 会很怪） */
html[data-sao-chat-min] [data-sao-frame]::before,
html[data-sao-rw-min] [data-sidebar-right-panel]::before,
html[data-sao-nset-min] [data-sao-set-native]{
  clip-path:none}
html[data-sao-chat-min] [data-sao-frame]::before,
html[data-sao-rw-min] [data-sidebar-right-panel]::before{
  background:var(--sao-win-bg)}
/* v43.3：收起成标题条时玻璃层也不做切角（跟底板一致） */
html[data-sao-chat-min] [data-sao-frame]::after,
html[data-sao-rw-min] [data-sidebar-right-panel]::after{
  clip-path:none}
/* v43.2：只裁底板还不够 —— 宿主自己的内层背景是**矩形**，
   切角那个三角里会露出它的填充，看上去就是「切了角，左下角还有个直角框」。
   这里把窗口内容一起裁到切角里（底板/投影是 ::before，不受影响）。
   dockkit 拖出来的浮签要能跑出窗口，有浮签时不裁。 */
html[data-sao-float] [data-sao-frame] > *,
html[data-sao-float] [data-sidebar-right-panel] > *{
  clip-path:polygon(0 0,100% 0,100% 100%,var(--sao-cut-len) 100%,0 calc(100% - var(--sao-cut-len)))}
html[data-sao-float] [data-sao-frame]:has([data-dockkit-float]) > *,
html[data-sao-float] [data-sidebar-right-panel]:has([data-dockkit-float]) > *,
html[data-sao-float] [data-dockkit-float]{
  clip-path:none}
/* 收起到只剩标题条时不做切角（几十像素高的条子上切 34px 会很怪） */
html[data-sao-chat-min] [data-sao-frame] > *,
html[data-sao-rw-min] [data-sidebar-right-panel] > *{clip-path:none}

/* v43.2（用户：关掉壁纸后主对话框和背景一个色，像透明的）：
   壁纸关掉后身下的宿主底色是不透明的深色，55% 的玻璃叠上去几乎看不出边界。
   这里在没有壁纸时给会话窗 / 右栏一块**更实、略亮**的深蓝面板（和用户觉得
   「没 bug」的 SAO 设置窗同一档），并加深描边 + 顶部高光。 */
html:not([data-sao-wall]) [data-sao-frame]::before,
html:not([data-sao-wall]) [data-sidebar-right-panel]::before{
  background:var(--sao-cut-a),var(--sao-cut-b),rgba(9,23,39,.97);
  border-color:rgba(127,208,255,.42);
  box-shadow:inset 0 0 0 1px rgba(127,208,255,.05),inset 0 1px 0 rgba(200,240,255,.10),
    inset 0 0 60px rgba(24,72,110,.16)}
html:not([data-sao-wall]) body:not([data-ds-dark-theme]) [data-sao-frame]::before,
html:not([data-sao-wall]) body:not([data-ds-dark-theme]) [data-sidebar-right-panel]::before{
  background:var(--sao-cut-a),var(--sao-cut-b),rgba(250,252,254,.98);
  border-color:rgba(43,127,184,.42);
  box-shadow:inset 0 0 0 1px rgba(255,255,255,.6),inset 0 1px 0 rgba(255,255,255,.9),
    inset 0 0 60px rgba(43,127,184,.06)}

html[data-sao-float] body:not([data-ds-dark-theme]) [data-sao-frame]::before{
  color:rgba(43,127,184,.88);
  box-shadow:inset 0 0 60px rgba(255,255,255,.35);
  filter:drop-shadow(0 14px 26px rgba(26,52,78,.30))}
/* 亮色主题：窗框顶线换成深青，否则浅底上看不见 */
body:not([data-ds-dark-theme]) .sao-ui .sao-win{
  background:linear-gradient(90deg,transparent,rgba(43,127,184,.45) 9%,rgba(43,127,184,.30) 58%,transparent) left top/100% 1px no-repeat}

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
/* 右栏收成标题条时，从里面拖出去的浮签不该跟着消失（它是视口上的独立窗口） */
html[data-sao-rw-min] [data-sidebar-right-panel] > *:has([data-dockkit-float]){
  visibility:visible !important}
html[data-sao-rw-min] [data-sidebar-right-panel] [data-dockkit-float]{
  visibility:visible !important;
  pointer-events:auto !important}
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
  border:0;
  border-radius:4px;
  /* v40：收起状态只藏「面板自己的窗框」，绝不能拿 opacity / visibility 藏整棵树 ——
     dockkit 拖出来的浮动页签（[data-dockkit-float]）是面板的后代，
     整棵树一藏，用户从右栏拉出来的「上下文」浮窗就会跟着一起消失（看起来像被关闭）。
     宿主本来就把 dock 主体（[data-dockkit-host] 等）在收起时设成 visibility:hidden，
     所以这里把面板设成透明 + 不吃事件就够了。
     v42：投影也留在元素上，切角改由下面 pointer-events:none 的底板层画 ——
     元素本身不带 clip-path / filter，浮签的命中测试与包含块都不受影响。

     v43.1 修 bug（用户：「右侧栏关掉之后，还有一个框在」）：
     投影原来无条件挂在元素上（box-shadow:0 24px 46px），面板关了、底板层和标题条
     都淡出了，**这个矩形投影还留着** —— 屏幕上就是一块 440×N 的软阴影框。
     现在元素本身不画投影，投影跟底板层一起淡出（底板是切角形状，drop-shadow 顺着切边走，
     左下角也不会再出现直角投影）。v39 那条「关掉 = 整个面板 opacity:0」的思路在这里
     不能直接用（会把 dockkit 浮签一起藏掉），所以只把「看得见的东西」逐个收掉。 */
  background:none;
  box-shadow:none;
  pointer-events:none;
  transition:none}
html[data-sao-float] [data-sidebar-right-panel][data-sidebar-right-open]{
  pointer-events:auto;
  animation:saoRightDrop .26s var(--sao-ease) both}
/* 底板层（玻璃 + 左下切角线 + 投影）：收起时整体淡出，浮签不受影响 */
html[data-sao-float] [data-sidebar-right-panel]::before{
  content:"";position:absolute;inset:0;z-index:-1;pointer-events:none;
  color:rgba(127,208,255,.92);
  background:var(--sao-cut-a),var(--sao-cut-b),var(--sao-win-bg);
  border:1px solid var(--sao-win-line);
  border-radius:4px;
  box-shadow:inset 0 0 40px rgba(24,72,110,.16);
  clip-path:polygon(0 0,100% 0,100% 100%,var(--sao-cut-len) 100%,0 calc(100% - var(--sao-cut-len)));
  filter:drop-shadow(0 18px 30px rgba(0,0,0,.46));
  opacity:0;transition:opacity .16s ease}
html[data-sao-float] [data-sidebar-right-panel][data-sidebar-right-open]::before{opacity:1}
html[data-sao-float] body:not([data-ds-dark-theme]) [data-sidebar-right-panel]::before{
  color:rgba(43,127,184,.88);
  box-shadow:inset 0 0 40px rgba(43,127,184,.10);
  filter:drop-shadow(0 14px 26px rgba(26,52,78,.30))}
/* 浮签不属于面板：面板收起 / 最小化时都得照常可见、可点 */
html[data-sao-float] [data-sidebar-right-panel] [data-dockkit-float]{
  visibility:visible !important;
  pointer-events:auto !important}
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
/* v43.3：玻璃（毛玻璃）层 —— 和底板一样的切角形状。
   以前 backdrop-filter 挂在面板元素上，它模糊的是**整个矩形**，切角切掉的那块
   三角里就留了一块"磨砂的直角"（用户：磨砂模式下那个角应该是透明的）。
   现在磨砂只出现在切角里面；面板关掉时跟底板一起淡出。 */
html[data-sao-float] [data-sidebar-right-panel]::after{
  content:"";position:absolute;inset:0;z-index:-2;pointer-events:none;
  border-radius:4px;
  clip-path:polygon(0 0,100% 0,100% 100%,var(--sao-cut-len) 100%,0 calc(100% - var(--sao-cut-len)));
  -webkit-backdrop-filter:blur(var(--sao-win-blur)) saturate(112%);
  backdrop-filter:blur(var(--sao-win-blur)) saturate(112%);
  opacity:0;transition:opacity .16s ease}
html[data-sao-float] [data-sidebar-right-panel][data-sidebar-right-open]::after{opacity:1}
/* v54.13：右栏拖动时临时把「整窗玻璃 + 投影 + 切角装饰」换成一层便宜的纯色底 ——
   带着大块毛玻璃 / drop-shadow / 渐变底每帧移动，实测多出 ~10~30ms 且偶发 60ms
   长帧（关掉单个滤镜仍不够，要少画整层伪元素）。窗口内容自带的切角裁剪还在，
   标题条、按钮、边框仍在移动；只在这段拖动里不再实时磨砂，松手 / 取消立刻恢复。 */
html[data-sao-float] [data-sidebar-right-panel].sao-rw-dragging{
  background:var(--sao-win-bg) !important;
  border-radius:4px;
  box-shadow:none}
html[data-sao-float] [data-sidebar-right-panel].sao-rw-dragging::before,
html[data-sao-float] [data-sidebar-right-panel].sao-rw-dragging::after{
  display:none !important}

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
/* v54.13：拖动 dockkit 浮窗时由插件做合成层预览；浮窗在拖动期间提到最前。
   transform 只挂在浮窗自身上（不能挂右栏祖先，那会把浮签钉进右栏坐标系），
   松手后由清理逻辑恢复，不影响停靠 / 再拖出。 */
html[data-sao-float] [data-dockkit-float].sao-dock-dragging{
  z-index:10000 !important;
  will-change:transform}
/* v54.5：右栏被拉成浮窗后，Git「变更」里的整棵文件树（2000+ 行、四万多节点）
   会一起参与排版与绘制，窗口拖得越多主线程越卡。滚动容器加 containment 隔离重排；
   行级 content-visibility:auto 让屏幕外的行跳过排版 / 绘制；contain-intrinsic-size
   用实测行高 28px 顶住滚动高度，滚到哪一行再实时补画（不减少 DOM、不改宿主交互）。 */
html[data-sao-float] [data-scm-changes]{
  contain:layout paint style;
}
html[data-sao-float] [data-scm-changes] [data-row]{
  content-visibility:auto;
  contain-intrinsic-size:auto 28px;
}


/* ---- 覆盖层里的窗口外壳：四角括号 + 缩放手柄 ---- */
.sao-ui .sao-win{position:fixed;z-index:6;pointer-events:none;box-sizing:border-box;
  left:var(--sao-win-x,48px);top:var(--sao-win-y,48px);
  width:var(--sao-win-w,900px);height:var(--sao-win-h,700px);
  border-radius:4px;
  /* v41：窗口描边的设计感 —— 顶边一条渐隐高光线（左下切角的倒角高光画在底板自己的
     ::after 上，跟着 clip-path 一起裁，贴着切边不会飘出去） */
  background:
    linear-gradient(90deg,transparent,rgba(127,208,255,.46) 9%,rgba(127,208,255,.34) 58%,transparent) left top/100% 1px no-repeat}
.sao-ui .sao-win.sao-win-right{z-index:7;
  left:var(--sao-rw-x,calc(100vw - 450px));top:var(--sao-rw-y,44px);
  width:var(--sao-rw-w,440px);height:var(--sao-rw-h,calc(100vh - 60px))}
.sao-ui .sao-win.sao-win-set{left:var(--sao-set-x,120px);top:var(--sao-set-y,90px);
  width:var(--sao-set-w,680px);height:var(--sao-set-h,580px);z-index:8}

/* ---- v47：工作区浮动窗口（v49.4 起：点一级「工作区」按钮激活）----
   外观就是 v45 的浅色面板：同一块 #eef3f7 板 + 同一套 .sao-item 行；
   头部条从 22px 加高到 28px，右边放 ⟲ — ✕。可拖、可缩放、可收起。 */
.sao-ui .sao-wswin{position:absolute;left:var(--sao-ws-x,140px);top:var(--sao-ws-y,110px);
  width:var(--sao-ws-w,460px);height:var(--sao-ws-h,380px);z-index:8;
  display:flex;flex-direction:column;overflow:hidden;pointer-events:auto;
  background:#eef3f7;border:1px solid rgba(255,255,255,.92);color:#1f2328;
  box-shadow:0 18px 40px rgba(0,0,0,.5),inset 0 0 0 1px rgba(120,150,175,.34)}
.sao-ui .sao-wswin-cap{flex:0 0 auto;height:28px;display:flex;align-items:center;gap:6px;
  padding:0 6px 0 10px;cursor:grab;user-select:none;white-space:nowrap;overflow:hidden;
  background:linear-gradient(90deg,rgba(43,127,184,.16),rgba(43,127,184,0) 72%);
  border-bottom:1px solid rgba(43,127,184,.20)}
.sao-ui .sao-wswin-cap:active{cursor:grabbing}
.sao-ui .sao-wswin-t{font-family:var(--latin);font-size:9.5px;letter-spacing:.20em;
  color:#2b7fb8;text-transform:uppercase}
.sao-ui .sao-wswin-sub{min-width:0;font-size:11px;color:#4c5560;overflow:hidden;text-overflow:ellipsis}
.sao-ui .sao-wswin-sp{flex:1}
.sao-ui .sao-wswin-btn{flex:0 0 auto;width:18px;height:18px;display:flex;align-items:center;
  justify-content:center;padding:0;border:1px solid transparent;border-radius:2px;background:none;
  color:#5b6b7a;font-family:"Segoe UI",system-ui,sans-serif;font-size:11px;line-height:1;cursor:pointer}
.sao-ui .sao-wswin-btn:hover{color:#2b7fb8;border-color:rgba(43,127,184,.45);background:rgba(43,127,184,.12)}
.sao-ui .sao-wswin-btn.close:hover{color:#c0392b;border-color:rgba(192,57,43,.45);background:rgba(192,57,43,.12)}
.sao-ui .sao-wswin-btn svg{width:12px;height:12px;display:block}
.sao-ui .sao-wswin-body{flex:1;min-height:0;display:flex}
.sao-ui .sao-wswin-col{min-width:0;min-height:0;display:flex;flex-direction:column}
.sao-ui .sao-wswin-col.list{flex:0 0 216px;border-right:1px solid rgba(43,80,110,.16)}
.sao-ui .sao-wswin-col.sess{flex:1}
.sao-ui .sao-wswin-col > .sao-lv2-cap{flex:0 0 auto}
.sao-ui .sao-wswin-rows{flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain}
.sao-ui .sao-wswin-rows::-webkit-scrollbar{width:6px}
.sao-ui .sao-wswin-rows::-webkit-scrollbar-thumb{background:rgba(43,127,184,.30)}
/* v54.10：工作区左列改成与会话区同一个「纯 CSS :hover 跟手」模型：
   - 鼠标进入任意行，浏览器立刻用 .sao-item:hover 把它涂黄，不再等 React
     onMouseEnter -> setWsSel 的异步渲染，所以不会慢半拍；
   - 任一 .sao-item 被 hover 时，:has(...) 把旧的 selected/active 黄底立即压回透明，
     任何时刻只有鼠标下这一行黄色（这也修掉了快速扫过时两行同时亮）；
   - 左列 .active（宿主当前工作区）只在没有 hover/selected 争抢时保持普通；
     左列关掉背景/图标过渡，不会出现旧行淡出时的第二块黄；
   - 点击工作区/已归档仍把 wsSel 记成显式选择；鼠标离开、或只是滑过不点击，
     不会改动选择（恢复 selected 行），与右侧会话区的 hover 行为一致。 */
.sao-ui .sao-wswin-col.list .sao-item,
.sao-ui .sao-wswin-col.list .sao-item .sao-item-ico{transition:none}
.sao-ui .sao-wswin-col.list .sao-item.active:not(.selected):not(:hover){
  background:transparent;color:#1f2328}
.sao-ui .sao-wswin-col.list .sao-item.active:not(.selected):not(:hover) .sao-item-ico{
  background:#3c4a56;border-color:#2f3b46;color:#eef3f7}
.sao-ui .sao-wswin-col.list .sao-item.active:not(.selected):not(:hover) .sao-item-txt{color:#1f2328}
.sao-ui .sao-wswin-col.list .sao-item.active:not(.selected):not(:hover) .sao-item-count{color:#7b858f}
.sao-ui .sao-wswin-col.list:has(.sao-item:hover) .sao-item.selected:not(:hover){
  background:transparent;color:#1f2328}
.sao-ui .sao-wswin-col.list:has(.sao-item:hover) .sao-item.selected:not(:hover) .sao-item-ico{
  background:#3c4a56;border-color:#2f3b46;color:#eef3f7}
.sao-ui .sao-wswin-col.list:has(.sao-item:hover) .sao-item.selected:not(:hover) .sao-item-txt{color:#1f2328}
.sao-ui .sao-wswin-col.list:has(.sao-item:hover) .sao-item.selected:not(:hover) .sao-item-count{color:#7b858f}
.sao-ui .sao-wswin-rh{position:absolute;background:transparent;transition:background .12s;z-index:2}
.sao-ui .sao-wswin-rh:hover{background:rgba(43,127,184,.18)}
.sao-ui .sao-wswin-rh.e{right:-4px;top:34px;bottom:8px;width:8px;cursor:ew-resize}
.sao-ui .sao-wswin-rh.s{bottom:-4px;left:8px;right:8px;height:8px;cursor:ns-resize}
.sao-ui .sao-wswin-rh.se{right:-4px;bottom:-4px;width:16px;height:16px;cursor:nwse-resize;
  border-right:2px solid rgba(43,127,184,.45);border-bottom:2px solid rgba(43,127,184,.45)}

/* ---- v49.2：会话右键菜单（重命名 / 归档）---- */
.sao-ui .sao-ctx{position:absolute;z-index:40;min-width:150px;padding:4px 0;pointer-events:auto;
  background:#eef3f7;border:1px solid rgba(255,255,255,.92);color:#1f2328;
  box-shadow:0 12px 28px rgba(0,0,0,.5),inset 0 0 0 1px rgba(120,150,175,.34)}
.sao-ui .sao-ctx-row{display:flex;align-items:center;gap:8px;width:100%;height:34px;margin:0;
  padding:0 12px;border:0;background:transparent;color:inherit;cursor:pointer;
  font-size:12.5px;text-align:left;white-space:nowrap}
.sao-ui .sao-ctx-row:hover,.sao-ui .sao-ctx-row:focus-visible{background:#e9a13a;color:#fff;outline:0}
.sao-ui .sao-ctx-row.danger:hover{background:#c0392b}
.sao-ui .sao-ctx-ico{flex:0 0 auto;width:16px;height:16px;display:flex;align-items:center;justify-content:center}
.sao-ui .sao-ctx-ico svg{width:14px;height:14px;display:block}
.sao-ui .sao-ctx-txt{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis}

/* ---- v49.2：重命名会话（浅色小卡）---- */
.sao-ui .sao-rename-scrim{position:absolute;inset:0;z-index:41;display:grid;place-items:center;
  background:rgba(3,9,16,.42)}
.sao-ui .sao-rename{width:300px;max-width:calc(100vw - 40px);background:#eef3f7;
  border:1px solid rgba(255,255,255,.92);color:#1f2328;
  box-shadow:0 22px 52px rgba(0,0,0,.55),inset 0 0 0 1px rgba(120,150,175,.34)}
.sao-ui .sao-rename-cap{height:28px;display:flex;align-items:center;padding:0 12px;
  font-size:11.5px;letter-spacing:.06em;color:#2b7fb8;
  background:linear-gradient(90deg,rgba(43,127,184,.16),rgba(43,127,184,0) 72%);
  border-bottom:1px solid rgba(43,127,184,.20)}
.sao-ui .sao-rename-input{display:block;width:calc(100% - 24px);margin:12px;padding:7px 9px;
  font-size:13px;color:#1f2328;background:#fff;border:1px solid rgba(43,127,184,.35);
  border-radius:2px;outline:0;box-sizing:border-box}
.sao-ui .sao-rename-input:focus{border-color:rgba(43,127,184,.75);box-shadow:0 0 0 1px rgba(43,127,184,.20)}
.sao-ui .sao-rename-foot{display:flex;justify-content:flex-end;gap:8px;padding:0 12px 12px}
.sao-ui .sao-rename-btn{height:28px;padding:0 16px;border:1px solid rgba(43,127,184,.35);
  background:rgba(43,127,184,.06);color:#1f2328;
  font:12px/1 "Microsoft YaHei UI",system-ui,sans-serif;cursor:pointer}
.sao-ui .sao-rename-btn:hover{background:rgba(43,127,184,.14)}
.sao-ui .sao-rename-btn.primary{background:#e9a13a;border-color:#e9a13a;color:#fff;font-weight:600}
.sao-ui .sao-rename-btn.primary:hover{background:#f0b04f}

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
  pointer-events:none;cursor:grab;user-select:none;border-radius:3px 3px 0 0;
  /* v43.3：右栏标题条的底板从宿主 ::after 挪到这一层（::after 让给「切角玻璃」） */
  background:var(--sao-plate-bg);
  border-bottom:1px solid var(--sao-plate-line)}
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
  /* v42：宿主 dialog 不做切角（它不是我们的 DOM，动背景/裁切风险太大），
     只保留外投影；切角留给会话窗 / 右栏 / SAO 设置窗 */
  box-shadow:0 24px 48px rgba(0,0,0,.52),inset 0 0 60px rgba(24,72,110,.16);
  overflow:hidden;
  pointer-events:auto !important}
body:not([data-ds-dark-theme]) [data-sao-set-native]{
  background:rgb(250,252,254) !important;
  box-shadow:0 20px 44px rgba(20,40,60,.26),inset 0 0 60px rgba(255,255,255,.35)}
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

/* 自绘窗口（SAO 设置）：底板 + 标题栏 + 可滚动内容
   v42：底板挪到 .sao-win-plate 这一层（pointer-events:none），窗口本身只留外投影 ——
   元素上的 clip-path / filter 会参与命中测试，把标题栏拖动和按钮一起弄坏 */
.sao-ui .sao-win.sao-win-shell{pointer-events:auto;display:flex;flex-direction:column;overflow:visible;
  color:var(--ink);
  background:none;
  border:0}
/* v43.3：毛玻璃挪到底板层（切角形状），切角外面不会再有磨砂的直角 */
.sao-ui .sao-win-shell > .sao-win-plate{position:absolute;inset:0;z-index:0;pointer-events:none;
  color:rgba(127,208,255,.92);
  background:var(--sao-cut-a),var(--sao-cut-b),rgba(8,20,34,.94);
  -webkit-backdrop-filter:blur(var(--sao-win-blur)) saturate(112%);
  backdrop-filter:blur(var(--sao-win-blur)) saturate(112%);
  border:1px solid rgba(127,208,255,.30);
  border-radius:4px;
  box-shadow:inset 0 0 60px rgba(24,72,110,.16);
  clip-path:polygon(0 0,100% 0,100% 100%,var(--sao-cut-len) 100%,0 calc(100% - var(--sao-cut-len)));
  filter:drop-shadow(0 18px 32px rgba(0,0,0,.55))}
.sao-ui .sao-win-shell > .sao-win-head,
.sao-ui .sao-win-shell > .sao-win-body{position:relative;z-index:1}
html[data-sao-ui="clear"] .sao-ui .sao-win-shell > .sao-win-plate{
  background:var(--sao-cut-a),var(--sao-cut-b),rgba(8,20,34,.62)}
body:not([data-ds-dark-theme]) .sao-ui .sao-win-shell > .sao-win-plate{
  color:rgba(43,127,184,.88);
  background:var(--sao-cut-a),var(--sao-cut-b),rgba(250,252,254,.96);
  border-color:rgba(43,127,184,.32);
  box-shadow:inset 0 0 60px rgba(255,255,255,.30);
  filter:drop-shadow(0 14px 28px rgba(26,52,78,.30))}
html[data-sao-ui="clear"] body:not([data-ds-dark-theme]) .sao-ui .sao-win-shell > .sao-win-plate{
  background:var(--sao-cut-a),var(--sao-cut-b),rgba(250,252,254,.66)}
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
  border-color:rgba(43,127,184,.42);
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

/* ---- 二级 / 三级级联（v44）：一整块浅色面板 + 一个楔形箭头 ----
   形态：216 宽 / 行 48 / 头部条 22 / 1px 描边 / 行间只有一道发丝分割线。
   选中行是整条 SAO 琥珀（#e9a13a）、字反白、图标徽章反色 —— 对应 SAO Utils 2。
   楔形箭头 11×22 贴左边缘，中心落在「面板第一行」的中线上，
   而第一行中线正好等于父钮中线（见 baseTop 的 -47），所以箭头正对父钮。

   v44.2：left 是 202，不是 176。176 是原型里**相对 .sao-left** 的值，
   而面板实际挂在 .sao-ui 下（和 .sao-left 平级），.sao-left 自己又 left:26
   → 少了这 26px，面板就贴着圆钮列（168 → 176 只剩 8px 缝），
   而箭头按「面板左边缘 - 11」算在 191，正好骑进面板里、压在第一行的图标上。
   补上 26px 之后：圆钮列右边缘 168 → 面板左边缘 202 留出 34px，
   191..202 的楔形箭头整根落在这段空隙里，根部贴住面板左边缘。 */
.sao-ui .sao-lv2,.sao-ui .sao-lv3{position:absolute;left:202px;display:flex;flex-direction:column;
  width:216px;z-index:12;opacity:0;visibility:hidden;pointer-events:none;
  max-height:calc(100vh - 120px);overflow-y:auto;overflow-x:hidden;overscroll-behavior:contain;
  background:#eef3f7;border:1px solid rgba(255,255,255,.92);
  box-shadow:0 18px 40px rgba(0,0,0,.5),inset 0 0 0 1px rgba(120,150,175,.34);
  transition:opacity .18s ease,visibility .18s}
.sao-ui .sao-lv3{left:431px}
.sao-ui .sao-lv2.on,.sao-ui .sao-lv3.on{opacity:1;visibility:visible;pointer-events:auto}

/* 楔形箭头：它是 .sao-ui 的直接子节点，**不是 .sao-left 的子节点** ——
   面板和 .sao-left 在 JSX 里是分开 push 的，箭头跟着 children 走，只能落在 .sao-ui 下。
   上一版写成 .sao-left> 导致规则一条都没命中：箭头没有宽高 → 落成 300×150 的默认 SVG；
   于是二级菜单没箭头、屏幕左下角多出一个大三角。
   left 直接写「面板左边缘 - 11」这个绝对量：二级 202-11=191、三级 431-11=420，
   根部严丝合缝贴在面板左边缘上，tip 指向父钮。
   三级那根之所以要 431：二级面板的**外沿**是 202+216+2=420，留 11px 缝正好塞下楔形，
   tip 顶在二级面板右边缘上（不骑进去、也不悬空）—— 原来写 426 只留 6px，
   11px 的楔形必然压进二级的选中行里。
   top 上的 50% 也对得上：.sao-ui 是 fixed inset:0，.sao-left 是 absolute top:0/bottom:0，两者高度一样。
   z-index 要比面板高一档：面板的 40px 投影会把箭头压灰。 */
.sao-ui>.sao-lv2-wedge{position:absolute;left:191px;width:11px;height:22px;z-index:13;
  pointer-events:none;opacity:0;visibility:hidden;
  transition:opacity .18s ease,visibility .18s}
.sao-ui>.sao-lv2-wedge.sao-lv3-wedge{left:420px}
.sao-ui>.sao-lv2-wedge.on{opacity:1;visibility:visible}
.sao-ui .sao-lv2-wedge .sao-wf{fill:#eef3f7}
.sao-ui .sao-lv2-wedge .sao-whi{stroke:rgba(255,255,255,.95);stroke-width:1;fill:none}
.sao-ui .sao-lv2-wedge .sao-wlo{stroke:rgba(120,150,175,.55);stroke-width:1;fill:none}
.sao-ui .sao-lv2-wedge .sao-wdot{fill:#0d1b26;stroke:rgba(120,150,175,.85);stroke-width:.7}

.sao-ui .sao-lv2-cap{height:22px;display:flex;align-items:center;padding:0 10px;overflow:hidden;
  font-family:var(--latin);font-size:9.5px;letter-spacing:.20em;color:#2b7fb8;text-transform:uppercase;
  white-space:nowrap;text-overflow:ellipsis;flex:0 0 auto;
  background:linear-gradient(90deg,rgba(43,127,184,.14),rgba(43,127,184,0) 72%);
  border-bottom:1px solid rgba(43,127,184,.20)}

/* ---- v45：SAO「关于」卡（原生 关于 对话框的自绘版）----
   和二级面板同一套浅色板；背后压一层暗幕，点幕布 / Esc 关闭。 */
.sao-ui .sao-about-scrim{position:absolute;inset:0;z-index:30;display:grid;place-items:center;
  background:rgba(3,9,16,.46)}
.sao-ui .sao-about{width:326px;max-width:calc(100vw - 48px);background:#eef3f7;
  border:1px solid rgba(255,255,255,.92);color:#1f2328;font-size:12.5px;line-height:1.5;
  box-shadow:0 24px 60px rgba(0,0,0,.55),inset 0 0 0 1px rgba(120,150,175,.34);overflow:hidden}
.sao-ui .sao-about-cap{height:26px;display:flex;align-items:center;gap:8px;padding:0 12px;
  font-family:var(--latin);font-size:10px;letter-spacing:.20em;color:#2b7fb8;text-transform:uppercase;
  background:linear-gradient(90deg,rgba(43,127,184,.16),rgba(43,127,184,0) 72%);
  border-bottom:1px solid rgba(43,127,184,.20)}
.sao-ui .sao-about-cap b{font-weight:600;letter-spacing:.10em;color:#1f2328;font-family:inherit}
.sao-ui .sao-about-body{padding:4px 12px 0}
.sao-ui .sao-about-row{display:flex;align-items:baseline;justify-content:space-between;gap:14px;
  padding:8px 0;border-bottom:1px solid rgba(43,80,110,.13)}
.sao-ui .sao-about-row:last-child{border-bottom:0}
.sao-ui .sao-about-k{flex:0 0 auto;color:#4c5560;letter-spacing:.04em}
.sao-ui .sao-about-v{min-width:0;text-align:right;word-break:break-word;
  font-family:var(--latin);color:#1f2328}
.sao-ui .sao-about-foot{display:flex;justify-content:flex-end;padding:8px 12px 12px}
.sao-ui .sao-about-close{height:28px;padding:0 18px;border:0;cursor:pointer;color:#fff;
  background:#e9a13a;font:600 12px/1 "Microsoft YaHei UI","PingFang SC",system-ui,sans-serif;
  letter-spacing:.08em;transition:background .14s}
.sao-ui .sao-about-close:hover{background:#f0b04f}
.sao-ui .sao-about-close:focus-visible{outline:2px solid #2b7fb8;outline-offset:2px}

.sao-ui .sao-item{position:relative;flex:0 0 auto;display:flex;align-items:center;gap:10px;
  width:100%;height:48px;margin:0;padding:0 11px 0 13px;border:0;border-bottom:1px solid rgba(43,80,110,.13);
  text-align:left;cursor:pointer;color:#1f2328;background:transparent;box-shadow:none;
  font-size:13.5px;transition:background .14s,color .14s}
.sao-ui .sao-item:last-child{border-bottom:0}
.sao-ui .sao-item.has-sub{padding-right:24px}
.sao-ui .sao-item:hover,.sao-ui .sao-item.selected,.sao-ui .sao-item.active{
  background:#e9a13a;color:#fff}
.sao-ui .sao-item-ico{width:28px;height:28px;flex:0 0 auto;display:flex;align-items:center;
  justify-content:center;color:#eef3f7;background:#3c4a56;border:1px solid #2f3b46;border-radius:50%;
  transition:background .14s,color .14s,border-color .14s}
.sao-ui .sao-item-ico svg{width:15px;height:15px;display:block}
.sao-ui .sao-item:hover .sao-item-ico,.sao-ui .sao-item.selected .sao-item-ico,
.sao-ui .sao-item.active .sao-item-ico{background:#fff;border-color:#fff;color:#c07a10}
.sao-ui .sao-item-txt{flex:1;min-width:0;font-size:13.5px;line-height:1.15;
  white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.sao-ui .sao-item:hover .sao-item-txt,.sao-ui .sao-item.selected .sao-item-txt,
.sao-ui .sao-item.active .sao-item-txt{color:#fff}
.sao-ui .sao-item-count{font-family:var(--latin);font-size:9.5px;letter-spacing:.08em;
  color:#7b858f;flex:0 0 auto}
.sao-ui .sao-item:hover .sao-item-count,.sao-ui .sao-item.selected .sao-item-count,
.sao-ui .sao-item.active .sao-item-count{color:#fff6e2}
.sao-ui .sao-item-arrow{position:absolute;right:9px;top:50%;margin-top:-4px;width:0;height:0;
  border-left:4px solid #8fa3b4;border-top:4px solid transparent;border-bottom:4px solid transparent;
  opacity:.9}
.sao-ui .sao-item:hover .sao-item-arrow,.sao-ui .sao-item.selected .sao-item-arrow,
.sao-ui .sao-item.active .sao-item-arrow{border-left-color:#fff}
.sao-ui .sao-item-run{width:6px;height:6px;border-radius:50%;flex:0 0 auto;background:#2fa35f;
  box-shadow:0 0 6px rgba(47,163,95,.8);animation:saoRunPulse 1.6s ease-in-out infinite}
@keyframes saoRunPulse{50%{opacity:.35}}
.sao-ui .sao-item-now{flex:0 0 auto;font-family:var(--latin);font-size:8.5px;letter-spacing:.14em;
  color:#2b7fb8;border:1px solid rgba(43,127,184,.45);padding:1px 4px;border-radius:1px}
.sao-ui .sao-item:hover .sao-item-now,.sao-ui .sao-item.active .sao-item-now{color:#fff;
  border-color:rgba(255,255,255,.8)}
.sao-ui .sao-item-empty{pointer-events:none;color:#7b858f;font-size:12px;justify-content:center;
  padding:0 12px;letter-spacing:.06em}
.sao-ui .sao-item-new{color:#2b7fb8}
.sao-ui .sao-item-new .sao-item-ico{background:#2b7fb8;border-color:#2b7fb8;color:#fff}
.sao-ui .sao-item-new:hover,.sao-ui .sao-item-new:focus-visible{color:#fff}

/* 搜索模式：二级加宽成「输入框 + 命中列表」 */
.sao-ui .sao-lv2.sao-search{width:300px}
/* 设置二级菜单：条目带「DSH / 插件」尾注 */
.sao-ui .sao-lv2.sao-lv2-settings{width:222px}
.sao-ui .sao-search-input{width:calc(100% - 20px);margin:10px 10px 4px;padding:7px 9px;font-size:12px;
  color:#1f2328;background:#fff;border:1px solid rgba(43,127,184,.30);border-radius:2px;
  outline:0;transition:border-color .15s,box-shadow .15s}
.sao-ui .sao-search-input:focus{border-color:rgba(43,127,184,.70);box-shadow:0 0 0 1px rgba(43,127,184,.18)}
.sao-ui .sao-search-input::placeholder{color:#9aa8b4}
.sao-ui .sao-search-item{display:flex;flex-direction:column;align-items:flex-start;justify-content:center;
  gap:2px;height:auto;min-height:48px;padding:6px 10px 6px 13px}
.sao-ui .sao-search-main{max-width:100%;font-size:13px;color:#1f2328;
  white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.sao-ui .sao-search-sub{max-width:100%;font-size:11px;line-height:1.4;color:#6b7a87;
  white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.sao-ui .sao-search-item:hover .sao-search-main{color:#fff}
.sao-ui .sao-search-item:hover .sao-search-sub{color:#fff6e2}
.sao-ui .sao-search-note{font-size:10px;line-height:1.5;color:#2b7fb8;padding:6px 12px 8px;letter-spacing:.01em}
/* 有子菜单的一级圆钮：右侧小三角提示 */
.sao-ui .sao-btn.has-sub::before{content:"";position:absolute;right:-5px;top:50%;margin-top:-3px;
  width:0;height:0;border-left:4px solid var(--menu);border-top:3px solid transparent;
  border-bottom:3px solid transparent;opacity:.7}

/* ================================================================
   v44：主菜单形态（html[data-sao-menu]）—— 四套，同一套青蓝色相

     sao     罗盘环   圆钮 + 双环描边 + 青色弧光（刀剑神域）
     bracket 断框     4 个角括号、中间断开 + 左上亮边 + 核心光（赛博 HUD）—— 默认
     octa    八边     切 17% 角 + 内层凹板 + 顶边亮线
     rail    数据导轨 方钮 rx8 + 左侧 2px 强调条（终端风）

   按钮外盒**始终 64×64**：一级列的定位、级联菜单的 70px 步长、
   命中区都按 64 算，所以这里只换「皮肤」这一层（.sao-skin），
   不动按钮盒子本身 —— 换形态不会让菜单错位。
   描边做法：外皮下 1px 亮色 + ::before 内缩 1.2px 的暗色填充，
   这样切角/八边形的边也有一圈实线（clip-path 会吃掉 border）。
   断框不用 clip-path：8 条 background 渐变就是 4 个角括号，
   「断」是它自己的形状，没必要再裁一次。
   ================================================================ */
html[data-sao-menu] .sao-ui .sao-main .sao-skin,
html[data-sao-menu] .sao-ui .sao-btn .sao-skin{transition:border-color .16s,background .16s,box-shadow .16s,filter .16s}

/* ---- sao：罗盘环（双环 + 弧光）
   v44：色相跟另外几套统一 —— 原来是近白描边，在青蓝的四套里显得「不是一套」 */
html[data-sao-menu="sao"] .sao-ui .sao-main .sao-skin,
html[data-sao-menu="sao"] .sao-ui .sao-btn .sao-skin{
  inset:2px;border-radius:50%;
  border:1px solid rgba(127,208,255,.55);
  background:
    radial-gradient(circle at 50% 32%,rgba(127,208,255,.16),transparent 62%),
    linear-gradient(180deg,rgba(18,38,56,.94),rgba(6,14,24,.97));
  box-shadow:
    inset 0 0 0 3px rgba(4,10,18,.55),
    inset 0 0 16px rgba(127,208,255,.10),
    0 0 12px rgba(127,208,255,.10)}
html[data-sao-menu="sao"] .sao-ui .sao-main .sao-skin::before,
html[data-sao-menu="sao"] .sao-ui .sao-btn .sao-skin::before{
  content:"";position:absolute;inset:6px;border-radius:50%;pointer-events:none;
  background:conic-gradient(from -90deg,
    rgba(127,208,255,.95) 0 46deg,transparent 46deg 360deg);
  -webkit-mask:radial-gradient(circle,transparent 0 calc(50% - 2px),#000 calc(50% - 2px) 50%);
  mask:radial-gradient(circle,transparent 0 calc(50% - 2px),#000 calc(50% - 2px) 50%);
  opacity:0;transition:opacity .2s}
html[data-sao-menu="sao"] .sao-ui .sao-main:hover .sao-skin,
html[data-sao-menu="sao"] .sao-ui .sao-main.open .sao-skin,
html[data-sao-menu="sao"] .sao-ui .sao-btn:hover .sao-skin,
html[data-sao-menu="sao"] .sao-ui .sao-btn.active .sao-skin{
  border-color:rgba(127,208,255,.88);
  background:linear-gradient(160deg,rgba(62,132,186,.94),rgba(12,40,66,.97));
  box-shadow:inset 0 0 0 3px rgba(6,20,34,.5),0 0 24px rgba(127,208,255,.42),
    inset 0 0 24px rgba(110,200,255,.40)}
html[data-sao-menu="sao"] .sao-ui .sao-main:hover .sao-skin::before,
html[data-sao-menu="sao"] .sao-ui .sao-main.open .sao-skin::before,
html[data-sao-menu="sao"] .sao-ui .sao-btn:hover .sao-skin::before,
html[data-sao-menu="sao"] .sao-ui .sao-btn.active .sao-skin::before{opacity:1}

/* ---- bracket：HUD 断框（v44，替换原「切角块」）
   四个角括号、中间断开。闭合轮廓 = 一个静止的图标；开口才有「正在瞄准 / 锁定」的动势。
   8 个 background 层 = 4 个角 × (横 1px + 竖 1px)，左上那一对用亮色（光从左上）；
   最后一层是底板（background 先写的画在上面，底板必须放最后）。
   颜色走三个自定义属性，hover 只换属性值，不用把 9 层重写一遍。 */
html[data-sao-menu="bracket"] .sao-ui .sao-main .sao-skin,
html[data-sao-menu="bracket"] .sao-ui .sao-btn .sao-skin{
  --sao-brk-hi:#c8ecff;
  --sao-brk:rgba(127,208,255,.42);
  --sao-brk-fill:linear-gradient(180deg,rgba(9,24,38,.55),rgba(6,15,25,.68));
  inset:5px;border:0;border-radius:0;
  background:
    linear-gradient(var(--sao-brk-hi),var(--sao-brk-hi)) 0 0/12px 1px no-repeat,
    linear-gradient(var(--sao-brk-hi),var(--sao-brk-hi)) 0 0/1px 12px no-repeat,
    linear-gradient(var(--sao-brk),var(--sao-brk)) 100% 0/12px 1px no-repeat,
    linear-gradient(var(--sao-brk),var(--sao-brk)) 100% 0/1px 12px no-repeat,
    linear-gradient(var(--sao-brk),var(--sao-brk)) 0 100%/12px 1px no-repeat,
    linear-gradient(var(--sao-brk),var(--sao-brk)) 0 100%/1px 12px no-repeat,
    linear-gradient(var(--sao-brk),var(--sao-brk)) 100% 100%/12px 1px no-repeat,
    linear-gradient(var(--sao-brk),var(--sao-brk)) 100% 100%/1px 12px no-repeat,
    var(--sao-brk-fill);
  box-shadow:none}
/* 框里再垫一层很淡的核心光，让「断框」里面有东西，不是空的 */
html[data-sao-menu="bracket"] .sao-ui .sao-main .sao-skin::before,
html[data-sao-menu="bracket"] .sao-ui .sao-btn .sao-skin::before{
  content:"";position:absolute;inset:8px;pointer-events:none;
  background:radial-gradient(circle at 50% 42%,rgba(58,130,186,.24),transparent 72%);
  opacity:.9}
html[data-sao-menu="bracket"] .sao-ui .sao-main:hover .sao-skin,
html[data-sao-menu="bracket"] .sao-ui .sao-main.open .sao-skin,
html[data-sao-menu="bracket"] .sao-ui .sao-btn:hover .sao-skin,
html[data-sao-menu="bracket"] .sao-ui .sao-btn.active .sao-skin{
  --sao-brk-hi:#f2fbff;
  --sao-brk:rgba(190,235,255,.85);
  --sao-brk-fill:linear-gradient(180deg,rgba(30,74,110,.72),rgba(8,28,46,.86));
  filter:drop-shadow(0 0 10px rgba(127,208,255,.45))}

/* ---- octa：八边（v44，替换原「六角核」）
   六边形在 64 的方盒里必然被压扁（内角 53°/116° 交替），八边形没有这个问题：
   横竖两条轴是直的，「有上下」的感觉比六边形强。切 17% 角 + 顶边一道亮线。 */
html[data-sao-menu="octa"] .sao-ui .sao-main .sao-skin,
html[data-sao-menu="octa"] .sao-ui .sao-btn .sao-skin{
  inset:4px;border:0;border-radius:0;
  background:rgba(127,208,255,.48);
  clip-path:polygon(17% 0,83% 0,100% 17%,100% 83%,83% 100%,17% 100%,0 83%,0 17%);
  box-shadow:none}
html[data-sao-menu="octa"] .sao-ui .sao-main .sao-skin::before,
html[data-sao-menu="octa"] .sao-ui .sao-btn .sao-skin::before{
  content:"";position:absolute;inset:1.2px;pointer-events:none;
  background:
    radial-gradient(circle at 50% 36%,rgba(150,225,255,.16),transparent 68%),
    linear-gradient(170deg,rgba(19,44,68,.96),rgba(6,14,24,.99));
  clip-path:polygon(17% 0,83% 0,100% 17%,100% 83%,83% 100%,17% 100%,0 83%,0 17%);
  box-shadow:inset 0 0 22px rgba(70,170,230,.12)}
/* 顶边那道亮线：正好落在八边形唯一水平的那条边上（光从上方来） */
html[data-sao-menu="octa"] .sao-ui .sao-main .sao-skin::after,
html[data-sao-menu="octa"] .sao-ui .sao-btn .sao-skin::after{
  content:"";position:absolute;left:17%;right:17%;top:0;height:2px;pointer-events:none;
  background:linear-gradient(90deg,transparent,rgba(210,242,255,.8) 22% 78%,transparent);
  opacity:.9}
html[data-sao-menu="octa"] .sao-ui .sao-main:hover .sao-skin,
html[data-sao-menu="octa"] .sao-ui .sao-main.open .sao-skin,
html[data-sao-menu="octa"] .sao-ui .sao-btn:hover .sao-skin,
html[data-sao-menu="octa"] .sao-ui .sao-btn.active .sao-skin{
  background:rgba(175,230,255,.98);
  filter:drop-shadow(0 0 10px rgba(127,208,255,.6))}
html[data-sao-menu="octa"] .sao-ui .sao-main:hover .sao-skin::before,
html[data-sao-menu="octa"] .sao-ui .sao-main.open .sao-skin::before,
html[data-sao-menu="octa"] .sao-ui .sao-btn:hover .sao-skin::before,
html[data-sao-menu="octa"] .sao-ui .sao-btn.active .sao-skin::before{
  background:linear-gradient(170deg,rgba(58,130,182,.96),rgba(10,36,58,.98));
  box-shadow:inset 0 0 24px rgba(120,205,255,.42)}
html[data-sao-menu="octa"] .sao-ui .sao-main:hover .sao-skin::after,
html[data-sao-menu="octa"] .sao-ui .sao-main.open .sao-skin::after,
html[data-sao-menu="octa"] .sao-ui .sao-btn:hover .sao-skin::after,
html[data-sao-menu="octa"] .sao-ui .sao-btn.active .sao-skin::after{
  background:linear-gradient(90deg,transparent,#f2fbff 18% 82%,transparent);opacity:1}

/* ---- rail：数据导轨（终端风） ---- */
html[data-sao-menu="rail"] .sao-ui .sao-main .sao-skin,
html[data-sao-menu="rail"] .sao-ui .sao-btn .sao-skin{
  inset:2px;border-radius:8px;
  border:1px solid rgba(127,208,255,.45);
  background:linear-gradient(180deg,rgba(16,32,50,.94),rgba(6,14,24,.97));
  box-shadow:inset 0 0 0 1px rgba(3,8,14,.55),0 0 12px rgba(127,208,255,.08)}
html[data-sao-menu="rail"] .sao-ui .sao-main .sao-skin::before,
html[data-sao-menu="rail"] .sao-ui .sao-btn .sao-skin::before{
  content:"";position:absolute;left:4px;top:13px;bottom:13px;width:2px;pointer-events:none;
  background:rgba(127,208,255,.55);
  box-shadow:0 0 8px rgba(127,208,255,.5)}
html[data-sao-menu="rail"] .sao-ui .sao-main:hover .sao-skin,
html[data-sao-menu="rail"] .sao-ui .sao-main.open .sao-skin,
html[data-sao-menu="rail"] .sao-ui .sao-btn:hover .sao-skin,
html[data-sao-menu="rail"] .sao-ui .sao-btn.active .sao-skin{
  border-color:rgba(127,208,255,.92);
  background:linear-gradient(180deg,rgba(34,80,124,.96),rgba(8,26,44,.98));
  box-shadow:inset 0 0 0 1px rgba(8,26,44,.9),0 0 20px rgba(127,208,255,.35)}
html[data-sao-menu="rail"] .sao-ui .sao-main:hover .sao-skin::before,
html[data-sao-menu="rail"] .sao-ui .sao-main.open .sao-skin::before,
html[data-sao-menu="rail"] .sao-ui .sao-btn:hover .sao-skin::before,
html[data-sao-menu="rail"] .sao-ui .sao-btn.active .sao-skin::before{
  background:#dff4ff;box-shadow:0 0 10px rgba(223,244,255,.9)}

/* 非圆形态：有子菜单的三角提示挪进按钮内侧，否则会被切角裁掉 */
html[data-sao-menu="bracket"] .sao-ui .sao-btn.has-sub::before,
html[data-sao-menu="octa"] .sao-ui .sao-btn.has-sub::before,
html[data-sao-menu="rail"] .sao-ui .sao-btn.has-sub::before{right:4px;opacity:.9}
/* 非圆形态：主钮开启时不再旋转 90°（方/八边形图形转起来会歪） */
html[data-sao-menu="bracket"] .sao-ui .sao-main.open .sao-glyph,
html[data-sao-menu="octa"] .sao-ui .sao-main.open .sao-glyph,
html[data-sao-menu="rail"] .sao-ui .sao-main.open .sao-glyph{transform:scale(1.06)}
/* 非圆形态：图标略小一点，框里留出呼吸位 */
html[data-sao-menu="bracket"] .sao-ui .sao-glyph,
html[data-sao-menu="bracket"] .sao-ui .sao-ico,
html[data-sao-menu="octa"] .sao-ui .sao-glyph,
html[data-sao-menu="octa"] .sao-ui .sao-ico{width:25px;height:25px}
html[data-sao-menu="bracket"] .sao-ui .sao-glyph svg,
html[data-sao-menu="bracket"] .sao-ui .sao-ico svg,
html[data-sao-menu="octa"] .sao-ui .sao-glyph svg,
html[data-sao-menu="octa"] .sao-ui .sao-ico svg{width:22px;height:22px}
/* 亮色主题：四套形态的内描边都要压深 */
html[data-sao-menu] body:not([data-ds-dark-theme]) .sao-ui .sao-main .sao-skin,
html[data-sao-menu] body:not([data-ds-dark-theme]) .sao-ui .sao-btn .sao-skin{
  border-color:rgba(43,127,184,.42)}
html[data-sao-menu="bracket"] body:not([data-ds-dark-theme]) .sao-ui .sao-main .sao-skin,
html[data-sao-menu="bracket"] body:not([data-ds-dark-theme]) .sao-ui .sao-btn .sao-skin{
  --sao-brk:rgba(43,127,184,.62);
  --sao-brk-hi:#1d5d88;
  --sao-brk-fill:linear-gradient(180deg,rgba(252,254,255,.97),rgba(226,236,245,.98))}
html[data-sao-menu="octa"] body:not([data-ds-dark-theme]) .sao-ui .sao-main .sao-skin,
html[data-sao-menu="octa"] body:not([data-ds-dark-theme]) .sao-ui .sao-btn .sao-skin{
  background:rgba(43,127,184,.50)}
html[data-sao-menu="octa"] body:not([data-ds-dark-theme]) .sao-ui .sao-main .sao-skin::before,
html[data-sao-menu="octa"] body:not([data-ds-dark-theme]) .sao-ui .sao-btn .sao-skin::before{
  background:linear-gradient(170deg,rgba(252,254,255,.97),rgba(224,234,243,.98));
  box-shadow:inset 0 0 18px rgba(255,255,255,.4)}
html[data-sao-menu="rail"] body:not([data-ds-dark-theme]) .sao-ui .sao-main .sao-skin,
html[data-sao-menu="rail"] body:not([data-ds-dark-theme]) .sao-ui .sao-btn .sao-skin{
  background:linear-gradient(180deg,rgba(252,254,255,.97),rgba(226,236,245,.98));
  border-color:rgba(43,127,184,.45)}
html[data-sao-menu="sao"] body:not([data-ds-dark-theme]) .sao-ui .sao-main .sao-skin,
html[data-sao-menu="sao"] body:not([data-ds-dark-theme]) .sao-ui .sao-btn .sao-skin{
  background:radial-gradient(circle at 50% 32%,rgba(255,255,255,.92),transparent 62%),
    linear-gradient(180deg,rgba(253,253,252,.96),rgba(226,229,233,.96))}
/* v54.4：亮色下 sao 罗盘环的 1px 边框 + 3px 内圈原本是深灰/近黑
   （rgba(60,70,80,.42) + inset rgba(4,10,18,.55)），在白按钮上像一圈黑边。
   改成同一蓝系的浅蓝外圈 + 很淡的内环，外部投影也从黑换成蓝灰。 */
html[data-sao-menu="sao"] body .sao-ui[data-theme="light"] .sao-main .sao-skin,
html[data-sao-menu="sao"] body .sao-ui[data-theme="light"] .sao-btn .sao-skin,
html[data-sao-menu="sao"] body:not([data-ds-dark-theme]) .sao-ui .sao-main .sao-skin,
html[data-sao-menu="sao"] body:not([data-ds-dark-theme]) .sao-ui .sao-btn .sao-skin{
  border-color:rgba(43,127,184,.50);
  box-shadow:
    inset 0 0 0 3px rgba(43,127,184,.15),
    inset 0 0 16px rgba(255,255,255,.42),
    0 0 14px rgba(43,127,184,.15)}
.sao-ui[data-theme="light"] .sao-main,
.sao-ui[data-theme="light"] .sao-btn{filter:drop-shadow(0 5px 12px rgba(24,62,90,.20))}

/* ================================================================
   血条：两种形态（贴图 / 纯 CSS），由 data-hp 切换
   v41 版式：
   - 两条底板同宽（358），左右列对齐：标签 37 / 槽 78..336 / 数值列 205..297 / 右列 305..
   - 第一行 = 剩余上下文 + 已用/窗口 + 轮次
   - 第二行 = 缓存命中率 + 账户余额（余额跟 LV 同一列，命中率跟 token 数同一列）
   - 原来第二条是 218 宽的 hp-extra 底板，放不下余额、数值也只能挤在左边
   ================================================================ */
.sao-ui .sao-hp{position:absolute;left:26px;bottom:22px;filter:drop-shadow(0 6px 18px var(--shadow))}
.sao-ui .sao-hp-main{position:relative;width:358px;height:62px}
.sao-ui .sao-hp-extra{position:relative;width:358px;height:62px;margin-top:-8px}
.sao-ui .sao-hp-label{position:absolute;font-family:var(--latin);letter-spacing:.10em;color:var(--ink)}

/* --- 形态一：贴图（mask 上色，与原版 ColorOverlay 等价） --- */
.sao-ui[data-hp="mask"] .sao-hp-main::before,
.sao-ui[data-hp="mask"] .sao-hp-extra::before{content:"";position:absolute;inset:0;pointer-events:none;
  -webkit-mask:var(--sao-mask-hp-main,none) center/100% 100% no-repeat;
  mask:var(--sao-mask-hp-main,none) center/100% 100% no-repeat;
  background:linear-gradient(120deg,rgba(26,56,88,.95),rgba(5,13,23,.97));
  box-shadow:inset 0 0 0 1px rgba(127,208,255,.24),
    inset 0 0 0 1000px rgba(170,22,32,var(--sao-danger,0));
  transition:box-shadow .45s linear}
.sao-ui[data-hp="mask"] .sao-hp-extra::before{
  background:linear-gradient(120deg,rgba(26,56,88,.92),rgba(5,13,23,.95));
  box-shadow:inset 0 0 0 1px rgba(127,208,255,.20),
    inset 0 0 0 1000px rgba(170,22,32,var(--sao-danger,0))}
.sao-ui[data-theme="light"][data-hp="mask"] .sao-hp-main::before{
  background:linear-gradient(120deg,rgba(250,252,254,.96),rgba(222,233,243,.97))}
.sao-ui[data-theme="light"][data-hp="mask"] .sao-hp-extra::before{
  background:linear-gradient(120deg,rgba(248,251,254,.94),rgba(222,233,243,.96))}
.sao-ui[data-hp="mask"] .sao-hp-track{position:absolute;left:78px;top:12px;width:258px;height:24px;
  overflow:hidden;-webkit-mask:var(--sao-mask-hp-track,none) center/100% 100% no-repeat;
  mask:var(--sao-mask-hp-track,none) center/100% 100% no-repeat}
.sao-ui[data-hp="mask"] .sao-hp-track img{width:258px;height:24px;
  transition:transform .5s var(--ease-out-quart)}
.sao-ui[data-hp="mask"] .sao-hp-name{left:37px;top:16px;color:var(--accent);
  font-size:12px;letter-spacing:.02em;white-space:nowrap}
.sao-ui[data-hp="mask"] .sao-hp-val{left:205px;top:37px;width:92px;text-align:right;font-size:13px}
.sao-ui[data-hp="mask"] .sao-hp-lv{left:305px;top:37px;font-size:13px;color:var(--ink-dim)}
/* 第二行：缓存命中率的标签贴在槽左边，命中率 / 余额落在跟上面同一组列上 */
.sao-ui[data-hp="mask"] .sao-hp-extra .sao-hp-label{font-size:11px;top:16px;left:37px;
  color:var(--accent);letter-spacing:.02em;white-space:nowrap}
.sao-ui[data-hp="mask"] .sao-hp-extra .sao-mp-val{top:37px;left:205px;width:92px;text-align:right;
  font-size:12px;color:var(--ink);letter-spacing:.02em;white-space:nowrap}
.sao-ui[data-hp="mask"] .sao-hp-extra .sao-bal{top:37px;left:305px;font-size:11px;
  color:var(--accent);letter-spacing:.02em;white-space:nowrap;cursor:pointer}
.sao-ui[data-hp="mask"] .sao-hp-extra .sao-bal:hover{text-decoration:underline}

/* --- 形态二：纯 CSS（切角底板 + 斜头填充），素材缺失时启用 --- */
.sao-ui[data-hp="css"] .sao-hp-main::before,.sao-ui[data-hp="css"] .sao-hp-extra::before{
  content:"";position:absolute;inset:0;pointer-events:none;
  background:linear-gradient(120deg,rgba(16,38,62,.93),rgba(5,12,22,.96));
  box-shadow:inset 0 0 0 1px rgba(127,208,255,.26),
    inset 0 0 0 1000px rgba(170,22,32,var(--sao-danger,0));
  transition:box-shadow .45s linear;
  clip-path:polygon(0 0,100% 0,100% calc(100% - 10px),calc(100% - 10px) 100%,0 100%)}
.sao-ui[data-theme="light"][data-hp="css"] .sao-hp-main::before,
.sao-ui[data-theme="light"][data-hp="css"] .sao-hp-extra::before{
  background:linear-gradient(120deg,rgba(252,254,255,.96),rgba(226,236,245,.97));
  box-shadow:inset 0 0 0 1px rgba(43,127,184,.28),
    inset 0 0 0 1000px rgba(170,22,32,var(--sao-danger,0))}
.sao-ui[data-hp="css"] .sao-hp-track{position:absolute;left:78px;top:14px;width:258px;height:18px;
  overflow:hidden}
.sao-ui[data-hp="css"] .sao-hp-fill{position:absolute;left:0;top:0;height:100%;
  width:calc(var(--fill,.58) * 100%);
  clip-path:polygon(0 0,100% 0,calc(100% - 6px) 100%,0 100%);
  background:linear-gradient(180deg,#9ef389,#4fc23a);
  transition:width .5s var(--ease-out-quart),background .3s}
.sao-ui[data-hp="css"] .sao-hp-fill[data-tone="warn"]{background:linear-gradient(180deg,#ffe89a,#e0a92a)}
.sao-ui[data-hp="css"] .sao-hp-fill[data-tone="danger"]{background:linear-gradient(180deg,#ff9c8a,#d43a2a)}
.sao-ui[data-hp="css"] .sao-hp-name{left:37px;top:16px;font-size:12px;letter-spacing:.02em;color:var(--accent)}
.sao-ui[data-hp="css"] .sao-hp-val{left:205px;top:37px;width:92px;text-align:right;font-size:13px;color:var(--ink)}
.sao-ui[data-hp="css"] .sao-hp-lv{left:305px;top:37px;font-size:13px;color:var(--ink-dim)}
.sao-ui[data-hp="css"] .sao-hp-extra .sao-hp-label{left:37px;top:16px;font-size:11px;
  letter-spacing:.02em;color:var(--accent);white-space:nowrap}
.sao-ui[data-hp="css"] .sao-hp-extra .sao-mp-val{left:205px;top:37px;width:92px;text-align:right;
  font-size:12px;color:var(--ink);letter-spacing:.02em;white-space:nowrap}
.sao-ui[data-hp="css"] .sao-hp-extra .sao-bal{left:305px;top:37px;font-size:11px;
  color:var(--accent);letter-spacing:.02em;white-space:nowrap;cursor:pointer}
.sao-ui[data-hp="css"] .sao-hp-extra .sao-bal:hover{text-decoration:underline}

/* ================================================================
   时钟（v40）
   - 底板改成一整块 CSS 面板，不再拿 clock-bg.png 当 mask：
     那张素材是 304x80 的「46px 小方板 + 3px 全透明断缝 + 向右渐隐的长条」，
     直接铺满当 mask 时，小方板的左边缘正好落在表盘圆心（x=29 ≈ 12→6 竖轴），
     右边缘和断缝又在 x=74/77 处留一条硬边 —— 看上去就是「底板被截断在竖轴上」。
   - 现在底板连续：渐变面板 + 右下切角 + 右端柔和渐隐；表盘圆环/刻度/指针全用 CSS，
     圆心仍是实测的 (30, 40)、半径 28（见 docs/DOM-NOTES.md 9.4）。
   - 不再有穿过表盘 8~10 点位置的装饰竖线（旧 .sao-clock-rail）。
   - SYSTEM TIME / 日期 / 右侧 LINK:ON·NODE.07 整体放大一档（原来 8px 太小）。
   ================================================================ */
/* v41：底板整体往左多留 12px（左边界不再贴着表盘 9 点位置），左下角切角 + 斜边高光 */
.sao-ui .sao-clock{position:absolute;left:14px;top:22px;width:316px;height:80px;
  filter:drop-shadow(0 6px 18px var(--shadow))}
.sao-ui .sao-clock-skin{position:absolute;inset:0;
  -webkit-mask:linear-gradient(90deg,#000 0 46%,rgba(0,0,0,.86) 62%,rgba(0,0,0,.44) 80%,
    rgba(0,0,0,.12) 92%,transparent 100%);
  mask:linear-gradient(90deg,#000 0 46%,rgba(0,0,0,.86) 62%,rgba(0,0,0,.44) 80%,
    rgba(0,0,0,.12) 92%,transparent 100%);
  background:
    radial-gradient(circle at 42px 40px,
      rgba(112,194,248,.22) 0 25px,
      rgba(70,150,212,.12) 30px,
      rgba(30,82,132,.05) 37px,
      transparent 46px),
    linear-gradient(100deg,
      rgba(24,54,88,.82) 0%,
      rgba(16,40,66,.74) 34%,
      rgba(11,28,48,.58) 62%,
      rgba(9,22,38,.30) 84%,
      rgba(8,18,32,.06) 100%);
  box-shadow:inset 0 0 0 1px rgba(127,208,255,.18),inset 0 0 24px rgba(70,170,230,.10);
  /* 左下角切角（10px）+ 右下角切角，和血条 / 窗口底板同一套语言 */
  clip-path:polygon(0 0,100% 0,100% calc(100% - 10px),calc(100% - 10px) 100%,10px 100%,0 calc(100% - 10px))}
.sao-ui[data-theme="light"] .sao-clock-skin{
  background:
    radial-gradient(circle at 42px 40px,
      rgba(43,127,184,.16) 0 25px,
      rgba(43,127,184,.08) 30px,
      rgba(43,127,184,.03) 37px,
      transparent 46px),
    linear-gradient(100deg,
      rgba(250,252,254,.94) 0%,
      rgba(236,243,249,.90) 34%,
      rgba(226,236,245,.72) 62%,
      rgba(224,234,243,.36) 84%,
      rgba(224,234,243,.06) 100%);
  box-shadow:inset 0 0 0 1px rgba(43,127,184,.26),inset 0 0 24px rgba(43,127,184,.08)}
/* 左下切角上的斜边高光：一条 45° 的短亮线正好压在切边上（切成 2px 粗，外面那一半被
   skin 的 clip-path 剪掉，留在板子里的正好 1px，看起来像切边的倒角高光） */
.sao-ui .sao-clock-skin::before{content:"";position:absolute;left:0;bottom:10px;
  width:18px;height:2px;transform-origin:left center;transform:rotate(45deg);
  pointer-events:none;z-index:2;
  background:linear-gradient(90deg,transparent,rgba(127,208,255,.75) 18% 82%,transparent)}
.sao-ui[data-theme="light"] .sao-clock-skin::before{
  background:linear-gradient(90deg,transparent,rgba(43,127,184,.65) 18% 82%,transparent)}
/* 表盘外圈：实心圆面 + 亮边（v42：恢复成一眼能看出「圆形」的玻璃盘） */
.sao-ui .sao-clock::before{content:"";position:absolute;left:13px;top:11px;width:58px;height:58px;
  border-radius:50%;
  border:1px solid rgba(140,215,255,.58);
  background:
    radial-gradient(circle at 50% 38%,rgba(170,232,255,.20) 0%,transparent 54%),
    radial-gradient(circle at 50% 50%,
      rgba(34,96,150,.60) 0 56%,
      rgba(20,58,94,.52) 72%,
      rgba(10,28,48,.40) 86%,
      rgba(8,20,34,.16) 95%);
  box-shadow:0 0 22px rgba(70,170,230,.30),inset 0 0 24px rgba(70,170,230,.24);
  z-index:1;pointer-events:none}
.sao-ui[data-theme="light"] .sao-clock::before{
  border-color:rgba(43,127,184,.55);
  background:
    radial-gradient(circle at 50% 38%,rgba(255,255,255,.85) 0%,transparent 54%),
    radial-gradient(circle at 50% 50%,
      rgba(214,234,247,.85) 0 56%,
      rgba(198,222,240,.72) 72%,
      rgba(226,238,248,.42) 86%,
      rgba(240,246,252,.18) 95%);
  box-shadow:0 0 18px rgba(43,127,184,.18),inset 0 0 16px rgba(43,127,184,.14)}
/* 表盘刻度：12 根 DOM 刻度（圆心同 (30,40)）。
   v54.2：原来用 repeating-conic-gradient + 环形 mask 画 12 根 1.4° 宽的刻度，
   径向长度在 160Hz / 缩放下不到 1px，12/3/6/9 这四个正好压在整数像素/象限边界上的
   刻度会被抗锯齿抹掉。改成独立元素后每根都有明确宽高，整点再加粗加长。 */
.sao-ui .sao-clock-ticks{position:absolute;left:12px;top:10px;width:60px;height:60px;pointer-events:none;
  /* 刻度/指针必须压在表盘面（::before z-index:1）之上。 */
  z-index:2}
.sao-ui .sao-tick{position:absolute;left:50%;top:50%;width:1.4px;height:5px;
  margin:-2.5px 0 0 -.7px;border-radius:1px;background:var(--accent);opacity:.72;
  box-shadow:0 0 3px rgba(127,208,255,.35)}
.sao-ui .sao-tick.major{width:2.4px;height:8px;margin:-4px 0 0 -1.2px;border-radius:1.2px;
  opacity:1;box-shadow:0 0 5px rgba(127,208,255,.55)}
/* 表盘与文字之间的分隔线 */
.sao-ui .sao-clock-div{position:absolute;left:108px;top:15px;bottom:15px;width:1px;
  background:linear-gradient(180deg,transparent,rgba(127,208,255,.46) 22%,rgba(127,208,255,.46) 78%,transparent)}
.sao-ui .sao-clock-scan{position:absolute;inset:0;pointer-events:none;opacity:0;border-radius:2px;
  background:linear-gradient(105deg,transparent 38%,rgba(127,208,255,.10) 47%,rgba(190,240,255,.18) 50%,transparent 60%);
  animation:saoClockScan 9s linear infinite}
@keyframes saoClockScan{
  0%,72%{opacity:0;transform:translateX(-26%)}
  80%{opacity:1}
  100%{opacity:0;transform:translateX(26%)}}
.sao-ui .sao-clock-ct{position:absolute;left:124px;top:50%;transform:translateY(-50%);
  display:flex;flex-direction:column;gap:2px}
.sao-ui .sao-clock-cap{font-family:var(--latin);font-size:9.5px;line-height:1;letter-spacing:.26em;
  color:var(--accent);opacity:.82;text-transform:uppercase}
.sao-ui .sao-clock-t{font-family:var(--latin);font-size:31px;font-weight:400;letter-spacing:.10em;
  color:var(--ink);line-height:1.05;font-variant-numeric:tabular-nums;
  text-shadow:0 0 14px rgba(127,208,255,.38),0 1px 2px rgba(0,0,0,.55)}
.sao-ui .sao-clock-d{font-family:var(--latin);font-size:10.5px;letter-spacing:.18em;
  color:var(--ink-dim);line-height:1.1}
.sao-ui .sao-clock-d em{font-style:normal;color:var(--accent);opacity:.9;margin-left:6px;font-size:9.5px;
  letter-spacing:.16em}
/* 右侧节点标记：把底板右半边的空档补成 SAO 终端的「在线状态」框 */
.sao-ui .sao-clock-code{position:absolute;right:12px;top:50%;transform:translateY(-50%);
  font-family:var(--latin);font-size:11px;line-height:1.55;letter-spacing:.12em;
  color:var(--accent);opacity:.88;text-align:right;white-space:nowrap;pointer-events:none}
.sao-ui .sao-clock-code b{font-weight:400;font-size:10px;letter-spacing:.14em;
  color:var(--ink-dim);opacity:.95}
.sao-ui .sao-hand{position:absolute;z-index:3;transform-origin:50% 100%;background:var(--accent);border-radius:1px;
  box-shadow:0 0 6px var(--accent);opacity:.9}
/* 表盘圆心：clock-bg.png 的圆面中心在 (30,40)（实测亮环 x 2..57 / y 12..67）。
   原型注释写的 (55,38) 偏右 25px —— 按实测值放，指针才不会跑到圆外。 */
.sao-ui .sao-hand.h{width:2px;height:16px;margin-left:-1px;left:42px;bottom:40px}
.sao-ui .sao-hand.m{width:1.5px;height:22px;margin-left:-.75px;left:42px;bottom:40px;opacity:.75}
.sao-ui .sao-pivot{position:absolute;z-index:4;left:40px;top:38px;width:4px;height:4px;border-radius:50%;
  background:var(--accent);box-shadow:0 0 8px var(--accent)}
/* 亮色主题：刻度/竖线加深，扫描更淡 */
.sao-ui[data-theme="light"] .sao-tick{background:#2b7fb8;opacity:.48;box-shadow:none}
.sao-ui[data-theme="light"] .sao-tick.major{
  background:#2b7fb8;opacity:.92;
  box-shadow:0 0 0 .4px rgba(255,255,255,.65)}
.sao-ui[data-theme="light"] .sao-clock-div{
  background:linear-gradient(180deg,transparent,rgba(43,127,184,.42) 22%,rgba(43,127,184,.42) 78%,transparent)}
/* v54.1：亮色表盘是近白蓝底，青蓝指针 + 2px/1.5px 太细。加粗、完全不透明，
   并加一圈很细的亮边，隔着玻璃面也一眼能分清。
   v54.3：v54.1 的 #0d3a5c 在近白盘面上像纯黑，和蓝色表盘/边线不搭；改成同一套
   蓝系的深钢蓝 #1c5f8a（往 --accent #2b7fb8 压暗一档），整点刻度直接用 accent。 */
.sao-ui[data-theme="light"] .sao-hand{
  background:#1c5f8a;opacity:1;
  box-shadow:0 0 0 .5px rgba(255,255,255,.66),0 0 4px rgba(28,95,138,.22)}
.sao-ui[data-theme="light"] .sao-hand.h{width:3px;height:16px;margin-left:-1.5px;border-radius:2px}
.sao-ui[data-theme="light"] .sao-hand.m{width:2px;height:22px;margin-left:-1px;border-radius:2px;opacity:1}
.sao-ui[data-theme="light"] .sao-pivot{
  background:#1c5f8a;
  box-shadow:0 0 0 1px rgba(255,255,255,.72),0 0 5px rgba(28,95,138,.22)}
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

/* HP 危险态：底板红色由 ::before 的 inset 阴影随 --sao-danger 渐显；
   屏幕红光同样读该变量。两块都只改颜色/透明度，不改变原有层叠关系。 */
.sao-ui .sao-danger-vignette{position:fixed;inset:0;pointer-events:none;z-index:14;
  opacity:var(--sao-danger,0);transition:opacity .45s linear}
.sao-ui .sao-danger-vignette::before{content:"";position:absolute;inset:0;
  background:radial-gradient(118% 90% at 50% 50%,transparent 46%,rgba(200,25,35,.55) 100%);
  animation:saoDangerPulse 2.4s ease-in-out infinite}
@keyframes saoDangerPulse{
  0%,100%{opacity:1}
  50%{opacity:.55}}

/* 两套对话外观（A / C）的样式全部在下面的 SCHEME_CSS；这里不再有自有浮窗 */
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
.sao-we-badge.scene{color:#c9a6ff;border-color:rgba(201,166,255,.5)}
.sao-we-dims{position:absolute;right:4px;bottom:4px;font-size:10px;line-height:1.5;padding:0 4px;
  border-radius:2px;background:rgba(6,14,24,.82);border:1px solid rgba(127,208,255,.28);color:#bfe4ff}
.sao-we-dims.low{color:#ffd479;border-color:rgba(255,212,121,.48)}
.sao-we-name{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;
  padding:5px 6px 6px;font-size:11px;line-height:1.35}

/* ---- v48：壁纸画面效果（滑块 + 折叠块） ---- */
.sao-fx{margin:8px 0 2px;padding:2px 10px 8px;border:1px solid rgba(127,208,255,.22);
  border-radius:2px;background:rgba(127,208,255,.035)}
.sao-fx>summary{cursor:pointer;padding:9px 2px;font-size:12.5px;color:#9fd8ff;list-style:none}
.sao-fx>summary::-webkit-details-marker{display:none}
.sao-fx>summary::before{content:'▸';display:inline-block;width:14px;color:#7fd0ff;
  transition:transform .15s}
.sao-fx[open]>summary::before{transform:rotate(90deg)}
.sao-fx .sao-set-row{padding:8px 0}
.sao-fx .sao-set-label{width:96px;font-size:12px}
.sao-range{display:flex;align-items:center;gap:10px;flex:1;min-width:0}
.sao-range input[type=range]{-webkit-appearance:none;appearance:none;flex:1;min-width:80px;height:3px;
  border-radius:2px;background:linear-gradient(90deg,rgba(127,208,255,.7),rgba(127,208,255,.18));
  outline:none;cursor:pointer}
.sao-range input[type=range]::-webkit-slider-thumb{-webkit-appearance:none;width:12px;height:12px;
  border-radius:50%;background:#7fd0ff;border:1px solid #cdeeff;
  box-shadow:0 0 8px rgba(127,208,255,.65)}
.sao-range input[type=range]:disabled{opacity:.35;cursor:not-allowed}
.sao-range-val{flex:0 0 48px;text-align:right;font-size:11.5px;color:#9fd8ff;
  font-variant-numeric:tabular-nums}
.sao-fx-actions{display:flex;gap:6px;flex-wrap:wrap;padding-top:6px}

@media (prefers-reduced-motion:reduce){
  .sao-lv1.on .sao-btn{animation:none;opacity:1;transform:none}
  .sao-lv1,.sao-glyph,.sao-ico,.sao-skin{transition:none}
  .sao-ui .sao-danger-vignette::before{animation:none}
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

    /**
     * 危险态强度：跟着「剩余上下文」连续变化，而不是一个开关。
     * 剩余 ≥50% 不显示；50% → 0% 用 smoothstep 平滑升到 1。
     * @param {number} hpValue 0..1（1 = 上下文全空）
     * @returns {number} 0..1
     */
    function dangerLevelOf(hpValue) {
      const t = Math.max(0, Math.min(1, (0.5 - hpValue) / 0.5))
      return t * t * (3 - 2 * t)
    }

    /* ================================================================ *
     * 对话外观（v50：只保留 A / C 两套 + 原生）
     *
     * B 任务日志与 A 太接近（都靠左侧类型徽章，B 只是多一个等宽字体和轮次号），
     * D 双栏实际只是把消息列收窄 + 加一条竖线，用户反馈「看起来没啥区别」——
     * 两套都删掉，减少设置项与选择成本。老的 `b` 回落到 A，`d` 回落到原生。
     *
     * 纯 CSS 变换真实 DOM（不接管 conversation.chat.node）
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
  /* v53.3：THINK 只留给咏唱条（运行行），思考过程行改叫 STEP */
  content:"STEP";color:#b39ddb;background:rgba(179,157,219,.12);border-color:rgba(179,157,219,.45)}
/* ============ 咏唱条（v53 / v55）：紫色流光 + 宿主动态用时 ============
   宿主 RunningStatus 的根节点带稳定属性 [data-chat-running]（见 docs/DOM-NOTES.md §7.1）。
   两个模式由 html[data-sao-chant] 决定：
     replace = 本插件画的 SAO 咏唱条（THINK 徽章 + 宿主实时用时 + 流动流光），默认
     属性不存在 = native（原生行不动，零残留）
   v55 起不再整段隐藏宿主的「深度求索中，用时 …」：只摘鲸鱼图标与分隔线，
   文字跟随宿主每秒更新，保留读屏状态文本。 */
html[${CHANT_ATTR}="replace"] [data-chat-running]{
  position:relative;flex-direction:row;align-items:center;gap:9px;min-height:24px;
  --dsw-alias-label-shimmer:#e9dcff}
/* v55/v56：宿主导出「深度求索中，用时 23秒 ···」；v56 的 THINK 已说明前半句，
   所以隐藏原生文字节点，用同步写入的 data-sao-run 只显示「用时 23秒 ···」。
   保留读屏状态文本、鲸鱼以外的结构；原生 data-shimmer-text 不改，切回原生即恢复。 */
html[${CHANT_ATTR}="replace"] [data-chat-running] > span:not(:first-child):not(:last-child){display:none}
html[${CHANT_ATTR}="replace"] [data-chat-running] > span:last-child{
  display:inline-flex;align-items:center;flex:0 1 auto;min-width:0;height:auto;
  margin-top:0;gap:0;color:#c9baea;font-size:11px;line-height:18px;
  letter-spacing:.03em;font-variant-numeric:tabular-nums;white-space:nowrap;
  text-shadow:0 0 10px rgba(179,157,219,.28)}
html[${CHANT_ATTR}="replace"] [data-chat-running] > span:last-child > span[aria-hidden="true"]{display:none}
html[${CHANT_ATTR}="replace"] [data-chat-running] > span:last-child > span:last-child{
  display:none}
html[${CHANT_ATTR}="replace"] [data-chat-running] > span:last-child::after{
  content:attr(data-sao-run);min-width:0;overflow:hidden;text-overflow:ellipsis}
html[${CHANT_ATTR}="replace"] [data-chat-running]::before{
  content:"THINK";flex:none;padding:1px 6px;border-radius:1px;
  font-family:"Segoe UI",system-ui,sans-serif;font-size:9px;letter-spacing:.14em;
  color:#b39ddb;background:rgba(179,157,219,.12);border:1px solid rgba(179,157,219,.45)}
html[${CHANT_ATTR}="replace"] [data-chat-running]::after{
  content:"";flex:1;min-width:24px;height:3px;border-radius:2px;
  background-color:rgba(179,157,219,.14);
  background-image:linear-gradient(90deg,transparent,rgba(179,157,219,.9),transparent);
  background-size:38% 100%;background-repeat:no-repeat;
  box-shadow:0 0 9px rgba(179,157,219,.32);
  animation:saoChant 2s linear infinite}
@keyframes saoChant{0%{background-position:-40% 0}100%{background-position:140% 0}}
@media (prefers-reduced-motion:reduce){
  html[${CHANT_ATTR}] [data-chat-running]::after{animation:none}
}
html[${CHANT_ATTR}="replace"] body:not([data-ds-dark-theme]) [data-chat-running]{
  --dsw-alias-label-shimmer:#6b4ea8}
html[${CHANT_ATTR}="replace"] body:not([data-ds-dark-theme]) [data-chat-running] > span:last-child{
  color:#6a509f;text-shadow:none}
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

/* ================================================================ *
 * v55 / v56 / v57 对话收尾：动作栏 + 运行用时
 *
 * 按反馈重做：不再给操作栏 / 完成用时加底框、切角或英文状态标签，只用 DSH 的
 * 一条 0.5px 细线把收尾区与正文分开；按钮完全沿用宿主原生动作行（顺序、间距、
 * aria、Tooltip、点击、hover 显隐都不动），第三方 assistant-actions 也自动入列。
 *
 * 对话方案适配（保留原有三种模式：原生 / 任务HUD / NPC对话框）：
 *   A 任务HUD：收尾行留在 64px 正文缩进内，取消 turn-tail 类型徽章；
 *   C NPC对话框：完成用时 + 输出内容 + 收尾操作栏拼成同一个连续 NPC 卡片
 *   （v57，卡片分段由 syncCgroups 写成 data-sao-cgroup，不移动 React 节点）；
 *   原生：不加壳，只在动作行上方加一条细线。
 * 不再新增独立的收尾设置；外观跟着主题走，深度思考显示仍只控制运行行。
 * ================================================================ */
html[${SCHEME_ATTR}="a"] [data-chat-flow-kind="turn-tail"]::before{content:none;display:none}
html[${SCHEME_ATTR}="c"] [data-chat-flow-kind="turn-process"],
html[${SCHEME_ATTR}="c"] [data-chat-flow-kind="turn-tail"]{
  margin:0;padding:0 18px;border:0;border-radius:0;background:none;box-shadow:none}
/* v57：C / NPC 模式 —— 把同一回合的 turn-process（完成用时）、中间输出、turn-tail
   （收尾操作栏）缝成一张连续的卡片。syncCgroups 只给这些现有 seat 打 data-sao-cgroup
   标记：start 画顶边+上圆角，mid 只留左右边，end 画底边+下圆角；背景用同一块
   半透明纯色，避免逐段渐变产生接缝。不改 DOM、不移动宿主节点。 */
html[${SCHEME_ATTR}="c"] [data-sao-cgroup]{
  margin-top:0 !important;margin-bottom:0 !important;padding:12px 18px;
  border:1px solid rgba(127,208,255,.22);border-left:3px solid rgba(127,208,255,.65);
  border-top:0;border-bottom:0;border-radius:0;
  background:rgba(18,42,66,.34);box-shadow:none}
html[${SCHEME_ATTR}="c"] [data-sao-cgroup="start"]{
  margin-top:16px !important;margin-bottom:0 !important;padding:10px 18px 0;
  border-top:1px solid rgba(127,208,255,.22);border-radius:10px 10px 0 0}
html[${SCHEME_ATTR}="c"] [data-sao-cgroup="mid"]{
  margin-top:0 !important;margin-bottom:0 !important;padding:12px 18px}
html[${SCHEME_ATTR}="c"] [data-sao-cgroup="end"]{
  margin-top:0 !important;margin-bottom:10px !important;padding:0 18px 10px;
  border-bottom:1px solid rgba(127,208,255,.22);border-radius:0 0 10px 10px}
/* v58：NPC卡片是灰蓝半透明底，原生 tertiary 的图标 / 用量 / 时钟在上面发灰。
   只在 C 方案里把文字色提高对比：亮色用深海军蓝，暗色用冰蓝；星期/时间用琥珀。
   不改尺寸、边框、背景或按钮本身的原生交互样式。 */
html[${SCHEME_ATTR}="c"]{
  --sao-c-act-ink:#d6efff;--sao-c-act-hover:#ffe4ac;--sao-c-act-amber:#ffd479}
html[${SCHEME_ATTR}="c"] body:not([data-ds-dark-theme]){
  --sao-c-act-ink:#103d58;--sao-c-act-hover:#7d4600;--sao-c-act-amber:#7d4600}
html[${SCHEME_ATTR}="c"] [data-turn-tail] [data-clock="end"],
html[${SCHEME_ATTR}="c"] [data-turn-tail] [data-clock="end"] button,
html[${SCHEME_ATTR}="c"] [data-turn-tail] [data-clock="end"] > span:last-child{
  color:var(--sao-c-act-ink)}
html[${SCHEME_ATTR}="c"] [data-turn-tail] [data-clock="end"] > span:last-child > span:last-child{
  color:var(--sao-c-act-amber)}
@media (hover:hover){
  html[${SCHEME_ATTR}="c"] [data-turn-tail] [data-clock="end"] button:not(:disabled):hover,
  html[${SCHEME_ATTR}="c"] [data-turn-tail] [data-clock="end"] button[aria-haspopup="dialog"]:hover{
    color:var(--sao-c-act-hover)}
}
html[${SCHEME_ATTR}="c"] [data-turn-tail] [data-clock="end"] button:focus-visible{
  color:var(--sao-c-act-hover)}
html[${SCHEME_ATTR}="c"] [data-turn-tail] [data-clock="end"] button:is([aria-pressed="true"],[data-active]),
html[${SCHEME_ATTR}="c"] [data-turn-tail] [data-clock="end"] button:is([data-read-aloud="loading"],[data-read-aloud="playing"]){
  color:var(--sao-c-act-amber)}
/* C 的完成用时行也在卡内；原生 tertiary 同样提高一档。 */
html[${SCHEME_ATTR}="c"] [data-chat-flow-kind="turn-process"] [data-turn-process]{
  color:var(--sao-c-act-ink)}
@media (hover:hover){
  html[${SCHEME_ATTR}="c"] [data-chat-flow-kind="turn-process"] [data-turn-process]:hover:not(:disabled){
    color:var(--sao-c-act-hover)}
}
/* 用户消息的复制/时间行同样在 C 卡片里，使用同一档对比色。 */
html[${SCHEME_ATTR}="c"] [data-chat-flow-kind="user"] [data-clock="start"],
html[${SCHEME_ATTR}="c"] [data-chat-flow-kind="user"] [data-clock="start"] button,
html[${SCHEME_ATTR}="c"] [data-chat-flow-kind="user"] [data-clock="start"] > span:first-child{
  color:var(--sao-c-act-ink)}
@media (hover:hover){
  html[${SCHEME_ATTR}="c"] [data-chat-flow-kind="user"] [data-clock="start"] button:not(:disabled):hover{
    color:var(--sao-c-act-hover)}
}
/* 动作栏：沿用宿主完整原生样式，只补一条与正文分隔的细线（DSH 同款 0.5px token）。
   不再有外框 / 填充 / 切角 / 重画按钮；native 的 Tooltip 气泡也不会被裁剪。 */
html[data-sao-ui] [data-turn-tail] [data-clock="end"]{
  box-sizing:border-box;height:auto;min-height:calc(28px + var(--dsh-content-font-delta,0px));
  margin-top:4px;padding-top:5px;
  border-top:0.5px solid var(--dsw-alias-border-l2);
  background:none;box-shadow:none}
/* v59：重启后宿主会把已完成回合的 [data-actions-reveal] 落回 "hover"，收尾栏就默认
   opacity:0、要鼠标移上去才出现。主题不再等这个状态：最后一个已完成的助手回合
   收尾操作栏常显（不把它前面的历史回合也一起改成常显）；用户消息的复制行仍照 DSH 原样。 */
html[data-sao-ui] [data-turn-tail]:not(:has(~ [data-turn-tail])) [data-clock="end"]{opacity:1 !important}
/* 完成用时：去掉 v55 的英文时间标签 / 紫框，恢复宿主 [data-turn-process] 原按钮；
   它自带 border-bottom 细线与折叠箭头，A 方案里仍有既有的 STEP 徽章。 */`

    /** 合法取值（v50 删掉 b / d）。 */
    const SCHEME_VALUES = ['native', 'a', 'c']

    /**
     * 规范化对话外观：老配置里的 `b` 回落到 A、`d` 与任何未知值回落到原生。
     * @param {unknown} value
     * @returns {'native'|'a'|'c'}
     */
    function normalizeScheme(value) {
      const next = value === undefined || value === null || value === '' ? 'native' : String(value)
      if (next === 'b') return 'a'
      return SCHEME_VALUES.includes(next) ? next : 'native'
    }

    /**
     * 套用对话外观。选「原生」时移除属性 —— 一条样式都不留。
     * @param {string} value native|a|c
     */
    function applyScheme(value) {
      const root = document.documentElement
      const next = normalizeScheme(value)
      if (next === 'native') root.removeAttribute(SCHEME_ATTR)
      else root.setAttribute(SCHEME_ATTR, next)
    }

    /**
     * 规范化咏唱条用法：认不出 / 没设过 / 老值（如已删掉的 overlay）→ replace。
     * @param {unknown} value
     * @returns {'replace'|'native'}
     */
    function normalizeChant(value) {
      const next = typeof value === 'string' ? value : ''
      return CHANT_FORMS.includes(next) ? next : 'replace'
    }

    /**
     * 套用咏唱条用法：只加/删 html 属性，样式由 SCHEME_CSS 的 saoChant 段负责。
     * 选「原生」时移除属性（零残留）。
     * @param {string} value replace|native
     */
    function applyChant(value) {
      const root = document.documentElement
      const next = normalizeChant(value)
      if (next === 'native') root.removeAttribute(CHANT_ATTR)
      else root.setAttribute(CHANT_ATTR, next)
    }

    /**
     * v56：咏唱条只保留实时用时。THINK 徽章已经说明「深度求索中」，
     * 因此把「深度求索中，用时 …」裁成「用时 …」；未出现「用时」时退回去掉前缀；
     * 英文等其它语言先原样保留（不猜文案）。
     * @param {unknown} raw 宿主 data-shimmer-text 的原始文本
     * @returns {string}
     */
    function runClockText(raw) {
      const text = typeof raw === 'string' ? raw : ''
      const i = text.indexOf('用时')
      if (i >= 0) return text.slice(i)
      if (text.indexOf('深度求索中') === 0) return text.replace(/^深度求索中[，,·\s]*/u, '')
      return text
    }

    /**
     * v57：C（NPC 对话框）模式下，把同一回合的
     * 「turn-process 完成用时 → 中间输出 → turn-tail 收尾操作栏」标成一张连续卡片。
     * 只给宿主原本就有的 seat 写 data-sao-cgroup = start|mid|end，不移动节点、不改结构；
     * 其他方案下这些属性不匹配任何样式。由下游的 rAF 同步效果调用。
     */
    function syncCgroups() {
      const flows = document.querySelectorAll('[data-slot="conversation.chat.flow"]')
      for (const flow of flows) {
        for (const stale of flow.querySelectorAll('[data-sao-cgroup]')) stale.removeAttribute('data-sao-cgroup')
        const kids = Array.from(flow.children)
        let group = []
        for (const child of kids) {
          const kind = child.getAttribute('data-chat-flow-kind')
          if (kind === 'turn-process') { group = [child]; continue }
          if (group.length === 0) continue
          if (kind || child.hasAttribute('data-chat-turn') || child.hasAttribute('data-chat-group-key')) group.push(child)
          if (kind !== 'turn-tail') continue
          if (group.length >= 2) {
            group[0].setAttribute('data-sao-cgroup', 'start')
            for (let i = 1; i < group.length - 1; i += 1) group[i].setAttribute('data-sao-cgroup', 'mid')
            group[group.length - 1].setAttribute('data-sao-cgroup', 'end')
          }
          group = []
        }
      }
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
      /* v54：先消费上次保存的布局快照，再初始化各窗口 state（首帧即恢复）。 */
      const startupLayout = consumeStartupLayout()
      const [domPanels, setDomPanels] = React.useState(() => readPanels())
      const registryPanels = useSlotPanels()
      const [open, setOpen] = React.useState(false)
      const [hover, setHover] = React.useState(-1)
      /* v47：工作区级联里选中的那一行（-1 = 没选、-2 = 已归档会话） */
      const [sub, setSub] = React.useState(-1)
      const [search, setSearch] = React.useState({ q: '', loading: false, items: [], error: '', notice: '' })
      const searchAbortRef = React.useRef(null)
      const layerRef = React.useRef(null)
      const now = useClock()
      const pressure = usePressure()
      const balance = useAccountBalance()
      const [frameRect, setFrameRect] = React.useState(() => winGeom.chat)
      const [rightOpen, setRightOpen] = React.useState(false)
      const [rightFullscreen, setRightFullscreen] = React.useState(false)
      const [setWin, setSetWin] = React.useState(() => settingsWindowOpen)
      const [nativeSetOpen, setNativeSetOpen] = React.useState(false)
      const [captionReady, setCaptionReady] = React.useState(() => Boolean(captionMenuHost()))
      const [aboutOpen, setAboutOpen] = React.useState(false)
      const [aboutEnv, setAboutEnv] = React.useState('')
      /* v46：工作区浮动窗口（原二级级联菜单）。wsSel = 选中的工作区下标，
         ARCHIVED_ROW 表示左栏的「已归档会话」；-1 = 跟随当前会话所在的工作区。 */
      const [wsWin, setWsWin] = React.useState(() => wsWindowOpen)
      const [wsSel, setWsSel] = React.useState(() => (Number.isInteger(wsSelNow) ? wsSelNow : -1))
      /* v54.11：wsSel 现在同时承担「鼠标悬停预览」+「点击后的正式选择」。
         wsCommitRef 单独记住正式选择（点击工作区 / 会话、或从菜单打开时带入），
         鼠标离开整个工作区浮窗时用它把预览还原 —— 这样悬停可即时预看会话列表，
         但离开/没点击不会把临时行留下当选中项。 */
      const wsCommitRef = React.useRef(wsSelNow)
      /* v54.12：悬停高亮由 CSS :hover 立即给；右侧列表的 setState 预览等指针在
         同一行停稳 120ms 才触发（期间每进一行就重置计时）。原来 onMouseEnter 里
         同步 setWsSel 会立刻触发整层 React 重渲染，把 hover 的首次绘制堵在后面；
         加长防抖后快速扫过工作区时完全不会触发 React 渲染，高亮就纯 CSS 即时。 */
      const wsPreviewTimer = React.useRef(0)
      const cancelWsPreview = () => {
        if (wsPreviewTimer.current) {
          window.clearTimeout(wsPreviewTimer.current)
          wsPreviewTimer.current = 0
        }
      }
      const previewWsSel = (value) => {
        window.clearTimeout(wsPreviewTimer.current)
        wsPreviewTimer.current = window.setTimeout(() => {
          wsPreviewTimer.current = 0
          setWsSel(value)
        }, 120)
      }
      /* v49.2：会话（工作区里的对话任务）右键菜单 / 重命名对话框 */
      const [wsMenu, setWsMenu] = React.useState(null)
      const [wsRename, setWsRename] = React.useState(null)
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
        /* v54.7：不再自动抓 / POST 诊断。DSH 0.3 的前缀路由对 POST 返回 405，启动时
           这笔「诊断」只会留下失败请求，还会对几万节点的 DOM 做一次强制布局快照。
           reportDiagnostics 保留给手动排查用。 */
        return undefined
      }, [])

      /* v54：模块级镜像（真实值写在 React 外，供事件回调保存）。必须放在
         下面的「恢复布局」effect 之前：挂载那一轮 layoutHydrated 还是 false，
         它们会跳过，避免把还没恢复的默认值写回去。 */
      React.useEffect(() => {
        if (!layoutHydrated) return
        activePanelIdNow = activePanelId === undefined || activePanelId === null
          ? null : String(activePanelId)
        saveLayoutState()
      }, [activePanelId])

      React.useEffect(() => {
        if (!layoutHydrated) return
        wsSelNow = Number.isInteger(wsCommitRef.current) ? wsCommitRef.current : -1
        saveLayoutState()
      }, [wsWin])

      /* v54：恢复上次布局。主面板可能要等它的 main 注册就绪；原生设置页
         要先点开宿主触发器再等 DOM 出现。恢复完成前不写布局快照，避免
         「默认的未打开状态」覆盖上次保存的状态。 */
      const layoutRestoreRef = React.useRef(false)
      React.useEffect(() => {
        if (layoutRestoreRef.current) return undefined
        layoutRestoreRef.current = true
        let alive = true
        let panelTimer = 0
        let nativeTimer = 0
        const finish = () => {
          if (!alive || layoutHydrated) return
          layoutHydrated = true
          /* 关闭「记住窗口布局」时保留旧快照不动，重新打开后还能接着用。 */
          saveLayoutState()
        }

        if (startupLayout && startupLayout.activePanel) {
          let tries = 0
          const tick = () => {
            if (!alive) return
            if (selectPanelById(startupLayout.activePanel)) return
            tries += 1
            if (tries < 30) panelTimer = window.setTimeout(tick, 100)
          }
          tick()
        }

        const wantNative = Boolean(
          startupLayout && startupLayout.open.nativeSettings && prefs.float !== false)
        if (!wantNative) {
          finish()
          return () => {
            alive = false
            if (panelTimer) window.clearTimeout(panelTimer)
          }
        }

        let tries = 0
        const tickNative = () => {
          if (!alive) return
          if (findNativeSettingsDialog()) {
            nativeSetOpenNow = true
            if (startupLayout && startupLayout.min.nativeSettings && !nativeSetMinimized) {
              nativeSetMinimized = true
              document.documentElement.setAttribute('data-sao-nset-min', '')
              if (winGeom.native) writeNativeSettingsVars(winGeom.native)
              notifyWin()
            }
            setNativeSetOpen(true)
            finish()
            return
          }
          if (tries === 0) openNativeSettings()
          tries += 1
          if (tries < 30) nativeTimer = window.setTimeout(tickNative, 100)
          else finish()
        }
        tickNative()
        return () => {
          alive = false
          if (panelTimer) window.clearTimeout(panelTimer)
          if (nativeTimer) window.clearTimeout(nativeTimer)
        }
      }, [])

      /* v54：打开状态 / 选中项变化后自动保存（最小化与开关的即时保存见
         toggle* / open* / close* 函数）。 */
      React.useEffect(() => {
        if (!layoutHydrated) return
        saveLayoutState()
      }, [setWin, wsWin, nativeSetOpen, activePanelId, wsSel, prefs.layoutRestore])

      /* v54：等首屏和恢复的窗口都挂载、主线程闲下来后，才启动 Link Start。
         桌面版兜底加载把脚本设成 NoAuto，这里显式调 startAuto()；服务端
         注入已自动播过的场景，startup.js 的 started 守卫会让调用变成空操作。 */
      React.useEffect(() => {
        let alive = true
        ensureStartupFallback().then((api) => {
          if (alive && api) queueStartupAuto()
        })
        return () => { alive = false }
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

      /* v45：关于卡的运行环境 —— 桌面版由 preload 的 deviceInfo() 给（win32 · 10.0.x · x64），
         网页版退回 navigator。打开时读一次就行，不挂常驻轮询。 */
      React.useEffect(() => {
        if (!aboutOpen) return undefined
        let alive = true
        const api = typeof window === 'undefined' ? null : window.dshDesktop
        const read = api && typeof api.deviceInfo === 'function'
          ? Promise.resolve().then(() => api.deviceInfo())
          : Promise.resolve('')
        read
          .then((text) => {
            if (!alive) return
            setAboutEnv(formatDeviceInfo(typeof text === 'string' ? text : ''))
          })
          .catch(() => { if (alive) setAboutEnv(platformSummary()) })
        return () => { alive = false }
      }, [aboutOpen])

      React.useEffect(() => {
        if (!aboutOpen) return undefined
        const onKey = (e) => { if (e.key === 'Escape') setAboutOpen(false) }
        document.addEventListener('keydown', onKey)
        return () => document.removeEventListener('keydown', onKey)
      }, [aboutOpen])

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
        let retryTimer = 0
        let retryCount = 0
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
        }
        sync()
        /* v54.7：右栏可能比 SaoLayer 晚挂载。原监听只 observe attributes，而 React
           是在插入前就写好了 data-sidebar-right-open —— 新子树挂上不会触发 attribute
           回调，刷新后 RIGHTBAR 标题层就一直不出现，直到手动收起再展开。这里在
           挂载后的前几秒做少量有限重试，看到面板即停。 */
        const retryUntilPanel = () => {
          if (!alive || findRightPanel() || retryCount >= 12) return
          retryCount += 1
          retryTimer = window.setTimeout(() => {
            if (!alive) return
            sync()
            if (!findRightPanel()) retryUntilPanel()
          }, retryCount <= 4 ? 120 : 300)
        }
        retryUntilPanel()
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
          window.clearTimeout(retryTimer)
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
          nativeSetOpenNow = false
          setNativeSetOpen(false)
          return undefined
        }
        let alive = true
        let timer = 0
        const sync = () => {
          if (!alive) return
          const dialog = findNativeSettingsDialog()
          if (!dialog) {
            const wasOpen = nativeSetOpenNow
            nativeSetOpenNow = false
            setNativeSetOpen(false)
            if (nativeSetMinimized) {
              nativeSetMinimized = false
              document.documentElement.removeAttribute('data-sao-nset-min')
            }
            if (wasOpen) saveLayoutState()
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
          nativeSetOpenNow = true
          setNativeSetOpen(true)
          saveLayoutState()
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
          label: prefs.naming === 'game' ? gameNameOf(panel.label, panel.id) : panel.label,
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
        { key: 'native', icon: 'symbol/sliders.png', hint: 'DSH', label: '设置', labelGame: '选项',
          run: () => openNativeAccountItem('settings') },
        { key: 'contact', icon: 'item/help.png', hint: 'DSH', label: '意见反馈', labelGame: '求援',
          run: () => openNativeAccountItem('contact') },
        { key: 'signout', icon: 'item/logout.png', hint: 'DSH', label: '退出登录', labelGame: '登出',
          run: () => openNativeAccountItem('signout') },
        { key: 'sao', icon: 'item/theme.png', hint: '插件', label: 'SAO 界面皮肤', labelGame: '皮肤',
          run: () => openSettingsWin() },
      ]

      /**
       * v45：「应用」面板。
       * 原生那份菜单是 about / 检查更新 / 命令行工具 / 开发者工具 / 退出。
       * 前两项渲染进程能自己办（自绘关于卡 / dshDesktop.updates.open）；
       * 后三项（以及 macOS 的隐藏/显示）只有主进程能调，收口成最后一行「系统菜单（原生）」，
       * 点它才把原生弹窗按这一行的位置弹出来 —— 面板本身保持 SAO 样式。
       */
      const CAPTION_APP_ROWS = [
        { key: 'about', icon: 'symbol/info.png', hint: 'DSH', label: '关于',
          run: () => setAboutOpen(true) },
        { key: 'update', icon: 'app/update.png', hint: 'DSH', label: '检查更新',
          run: () => { openUpdates() } },
        { key: 'native', icon: 'app/terminal.png', hint: '原生', label: '系统菜单',
          run: (rect) => { openCaptionMenu('application', rect) } },
      ]

      const columnHeight = entries.length * 64 + Math.max(0, entries.length - 1) * 6
      const hoverEntry = hover >= 0 && hover < entries.length ? entries[hover] : null
      /* v47：工作区恢复成 v45 的悬浮级联（二级工作区列表 + 三级会话）；
         点一级「工作区」按钮才「激活」成浮动窗口（见 wsWin 渲染块）。 */
      const showWorkspaces = open && hoverEntry !== null && hoverEntry.kind === 'workspaces'
      const showSettingsMenu = open && hoverEntry !== null && hoverEntry.kind === 'settings'
      const searchVisible = open && hoverEntry !== null && hoverEntry.kind === 'search'
      /* v45：应用 / 编辑 —— 原生弹窗换成同款 SAO 面板 */
      const showCaptionMenu = open && hoverEntry !== null && hoverEntry.kind === 'caption'
      /** 级联里「已归档会话」那一行的哨兵下标（真实工作区从 0 开始）。 */
      const ARCHIVED_ROW = -2
      const showArchived = showWorkspaces && sub === ARCHIVED_ROW
      const subWorkspace = showWorkspaces && sub >= 0 ? cascade.workspaces[sub] : null
      const subRowIndex = sub === ARCHIVED_ROW ? cascade.workspaces.length : sub
      /* v44：面板顶边 = 父钮中线 - 47（1px 描边 + 22 头部条 + 48 行高的一半），
         这样「面板第一行」的中线正好落在父钮中线上，左侧楔形箭头也就对准了父钮。
         三级同理：三级顶边 = 二级顶边 + 选中行 × 48。 */
      const baseTop = '50% - ' + (columnHeight / 2) + 'px + ' + (hover * 70 + 32) + 'px - 47px'
      const lv2Top = 'calc(' + baseTop + ')'
      const lv3Top = 'calc(' + baseTop + ' + ' + (subRowIndex * 48) + 'px)'
      const lv2ArrowTop = 'calc(' + baseTop + ' + 36px)'
      const lv3ArrowTop = 'calc(' + baseTop + ' + ' + (subRowIndex * 48) + 'px + 36px)'

      /**
       * 面板左侧的楔形箭头（v44）。
       * 必须挂在 .sao-left 下当**兄弟节点**：面板自己 overflow-y:auto，
       * 箭头做成面板的子元素会被直接裁掉。三条边分开画，上面那条亮、
       * 下面那条暗（光从左上），根部一颗锁点遮住箭头与面板描边的接缝。
       */
      const panelArrow = (variant, top) => h('svg', {
        key: 'arrow-' + variant,
        className: 'sao-lv2-wedge' + (variant === 'lv3' ? ' sao-lv3-wedge' : '') + ' on',
        viewBox: '0 0 11 22',
        width: '11',
        height: '22',
        style: { top },
        'aria-hidden': 'true',
        focusable: 'false',
      },
      h('path', { className: 'sao-wf', d: 'M0 11 11 0v22z' }),
      h('path', { className: 'sao-whi', d: 'M0 11 11 0' }),
      h('path', { className: 'sao-wlo', d: 'M0 11 11 22' }),
      h('circle', { className: 'sao-wdot', cx: '6.5', cy: '11', r: '2.4' }))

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
      }

      const setStyleVar = (name, value) => document.documentElement.style.setProperty(name, value)

      /* 拖动会话窗口：只给窗口 / 括号写 transform（同一帧移动），松手才落 CSS 变量 */
      const startDrag = React.useCallback((event) => {
        if (typeof event.button === 'number' && event.button !== 0) return
        const base = winGeom.chat
        if (!base) return
        event.preventDefault()
        const vp = viewportSize()
        const top = chromeTop()
        const targets = [document.querySelector('[data-sao-frame]')]
          .concat(Array.from(document.querySelectorAll('.sao-ui .sao-win.sao-win-chat')))
        startPreviewDrag(event, {
          targets,
          compute: (mx, my) => {
            const x = Math.round(clampNum(base.x + mx, -base.w + 160, vp.w - 120))
            const y = Math.round(clampNum(base.y + my, top, vp.h - WIN_HEAD_H - 4))
            return { dx: x - base.x, dy: y - base.y }
          },
          commit: (delta) => {
            winGeom.chat = { ...base, x: base.x + delta.dx, y: base.y + delta.dy }
            writeChatVars(winGeom.chat, winMinimized)
            saveWinGeom()
          },
        })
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
        const panel = document.querySelector('[' + RIGHT_ATTR + ']') || findRightPanel()
        if (!panel) return
        event.preventDefault()
        const vp = viewportSize()
        const top = chromeTop()
        const overlay = document.querySelector('.sao-ui .sao-win.sao-win-right')
        const box = { x: base.x, y: base.y }
        let styled = false
        const stopGlass = () => { panel.classList.remove('sao-rw-dragging') }
        /* 右栏面板里挂着 position:fixed 的 dockkit 浮签，面板本身不能挂 transform
           （那会让浮签变成相对面板定位、被拽回右栏）。拖动中只改它的 left/top；
           根节点 CSS 变量和其余五个行内属性留到松手时一次性写。 */
        startPreviewDrag(event, {
          targets: overlay ? [overlay] : [],
          compute: (mx, my) => {
            box.x = Math.round(clampNum(base.x + mx, -base.w + 140, vp.w - 120))
            box.y = Math.round(clampNum(base.y + my, top, vp.h - 60))
            return { dx: box.x - base.x, dy: box.y - base.y }
          },
          paint: () => {
            /* 真正开始移动后才关掉大块玻璃滤镜，避免单击也闪一下。 */
            if (!styled) { styled = true; panel.classList.add('sao-rw-dragging') }
            panel.style.setProperty('left', box.x + 'px', 'important')
            panel.style.setProperty('top', box.y + 'px', 'important')
          },
          commit: () => {
            stopGlass()
            winGeom.right = { ...base, x: box.x, y: box.y }
            writeRightVars(winGeom.right)
            saveWinGeom()
          },
          cancel: () => {
            stopGlass()
            writeRightVars(base)
          },
        })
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
        const vp = viewportSize()
        const top = chromeTop()
        startPreviewDrag(event, {
          targets: [document.querySelector('[' + NATIVE_SET_ATTR + ']'),
            document.querySelector('.sao-ui .sao-win.sao-win-setn')],
          compute: (mx, my) => {
            const x = Math.round(clampNum(base.x + mx, -base.w + 160, vp.w - 120))
            const y = Math.round(clampNum(base.y + my, top, vp.h - 60))
            return { dx: x - base.x, dy: y - base.y }
          },
          commit: (delta) => {
            winGeom.native = { ...base, x: base.x + delta.dx, y: base.y + delta.dy }
            writeNativeSettingsVars(winGeom.native)
            saveWinGeom()
          },
        })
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
        const vp = viewportSize()
        const top = chromeTop()
        startPreviewDrag(event, {
          targets: [document.querySelector('.sao-ui .sao-win.sao-win-set')],
          compute: (mx, my) => {
            const x = Math.round(clampNum(base.x + mx, -base.w + 160, vp.w - 120))
            const y = Math.round(clampNum(base.y + my, top, vp.h - WIN_HEAD_H - 4))
            return { dx: x - base.x, dy: y - base.y }
          },
          commit: (delta) => {
            winGeom.settings = { ...base, x: base.x + delta.dx, y: base.y + delta.dy }
            writeSettingsVars(winGeom.settings)
            saveWinGeom()
          },
        })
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
          /* v54.6：拖动中（buttons 非 0）不要动光标。原先每次 pointermove 都对整块右栏
             getBoundingClientRect 并无条件写 panel.style.cursor —— 右栏里浮窗一多，
             这一个光标维护动作就会在每一帧把几万节点重新排队样式，拖起来自然不跟手。 */
          if (event.buttons) return
          const target = event.target
          if (!target || typeof target.closest !== 'function') return
          const panel = target.closest('[data-sidebar-right-panel][data-sidebar-right-open]')
          if (!panel) return
          if (target.closest('[data-dockkit-float]')) {
            if (panel.style.cursor) panel.style.cursor = ''
            return
          }
          const rect = panel.getBoundingClientRect()
          const inStrip = event.clientY - rect.top <= 34
          const overInteractive = target.closest(interactive)
          const want = inStrip && !overInteractive ? 'grab' : ''
          if (panel.style.cursor !== want) panel.style.cursor = want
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
          if (event.buttons) return
          const target = event.target
          const dialog = dialogAt(target)
          if (!dialog) return
          const rect = dialog.getBoundingClientRect()
          const strip = event.clientY - rect.top <= 56
          const want = strip && !target.closest(interactive) ? 'grab' : ''
          if (dialog.style.cursor !== want) dialog.style.cursor = want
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
        saveLayoutState()
      }

      const closeSettingsWin = () => {
        playUiSound('panelClose')
        settingsWindowOpen = false
        settingsMinimized = false
        setSetWin(false)
        saveLayoutState()
      }

      /* ================================================================ *
       * v49.4：工作区浮动窗口（点一下一级「工作区」按钮打开）
       *
       * 主交互仍是 v45 的悬浮级联（工作区 → 会话）；点一级「工作区」按钮就把
       * 二级面板的位置交给这个窗口 —— 窗口开在面板原位，样式沿用同一套浅色
       * 面板/行（.sao-item），顶部是带 — ✕ 的标题条，可拖、可缩放、可收起。
       * （v47 的「长按二级面板」在 v49.4 按反馈改成了点击。）
       * ================================================================ */
      const lv2Ref = React.useRef(null)

      /** 把当前二级面板的位置交给浮动窗口，然后收起菜单 */
      const openWsWindowFromPanel = () => {
        let rect = null
        try {
          const panel = lv2Ref.current
          rect = panel && typeof panel.getBoundingClientRect === 'function'
            ? panel.getBoundingClientRect() : null
        } catch { rect = null }
        const picked = sub
        closeMenu()
        openWsWin({ rect, sel: picked })
      }

      /* ================================================================ *
       * v49.2：会话（工作区里的「对话任务」）右键菜单：重命名 / 归档
       *
       * 目标改成**会话**（三级面板 / 窗口右栏 / 已归档会话面板）。
       *   重命名 → 宿主 sessions.using(...).binding.session.rename(title)
       *            （和宿主自己的「重命名会话」同一条通道；拿不到就 toast）。
       *   归档 / 恢复 → 已有的 uiWorkspace.archiveSession / unarchiveSession
       * 工作区行不再挂这个菜单（上一版挂错了对象）
       * ================================================================ */
      const openSessionMenu = (event, session, archived) => {
        try {
          event.preventDefault()
          event.stopPropagation()
        } catch { /* 合成事件 */ }
        const vp = viewportSize()
        const x = Math.max(8, Math.min(Number(event.clientX) || 0, vp.w - 176))
        const y = Math.max(8, Math.min(Number(event.clientY) || 0, vp.h - 104))
        setWsMenu({ id: session.id, title: session.title, archived: Boolean(archived), x, y })
      }

      const archiveSession = (id) => {
        setWsMenu(null)
        playUiSound('archive')
        archiveSessionById(id)
      }

      const restoreSession = (id) => {
        setWsMenu(null)
        playUiSound('unarchive')
        unarchiveSessionById(id)
      }

      const startSessionRename = (session) => {
        setWsMenu(null)
        setWsRename({ id: session.id, title: session.title, value: session.title })
      }

      const submitWsRename = () => {
        const target = wsRename
        if (!target) return
        const title = String(target.value || '').trim()
        setWsRename(null)
        if (title === '' || title === target.title) return
        Promise.resolve()
          .then(() => renameSessionById(target.id, title))
          .then((ok) => {
            if (ok) playUiSound('tap')
            else toastSao('重命名失败：宿主没有提供会话改名通道（名字没改）')
          })
          .catch(() => toastSao('重命名失败：宿主没有响应'))
      }

      /* 右键菜单 / 重命名框：点外面或 Esc 都关闭。*/
      React.useEffect(() => {
        if (!wsMenu && !wsRename) return undefined
        const onKey = (event) => {
          if (event.key !== 'Escape') return
          setWsMenu(null)
          setWsRename(null)
        }
        const onDown = (event) => {
          const target = event.target
          if (target && typeof target.closest === 'function'
            && (target.closest('.sao-ctx') || target.closest('.sao-rename'))) return
          setWsMenu(null)
          setWsRename(null)
        }
        document.addEventListener('keydown', onKey)
        document.addEventListener('pointerdown', onDown, true)
        return () => {
          document.removeEventListener('keydown', onKey)
          document.removeEventListener('pointerdown', onDown, true)
        }
      }, [wsMenu, wsRename])

      /**
       * 打开工作区窗口。
       * @param {{rect?:{left:number,top:number}, sel?:number}} [options]
       *   rect = 点按钮那一刻面板的位置（窗口开在原地）；sel = 顺带选中的工作区
       */
      const openWsWin = (options) => {
        playUiSound('panelOpen')
        cancelWsPreview()
        wsWinMinimized = false
        const rect = options && options.rect
        if (rect) {
          const size = winGeom.ws || { w: 460, h: 380 }
          winGeom.ws = clampRect({
            x: Math.round(rect.left),
            y: Math.round(rect.top),
            w: size.w,
            h: size.h,
          })
        } else {
          winGeom.ws = winGeom.ws ? clampRect(winGeom.ws) : wsDefaultRect()
        }
        if (options && typeof options.sel === 'number') {
          wsCommitRef.current = options.sel
          setWsSel(options.sel)
        }
        saveWinGeom()
        writeWsVars(winGeom.ws)
        wsWindowOpen = true
        setWsWin(true)
        saveLayoutState()
      }

      const closeWsWin = () => {
        playUiSound('panelClose')
        cancelWsPreview()
        wsWinMinimized = false
        wsWindowOpen = false
        setWsWin(false)
        saveLayoutState()
      }

      /* 拖动工作区窗口 */
      const startWsDrag = (event) => {
        if (typeof event.button === 'number' && event.button !== 0) return
        const base = winGeom.ws
        if (!base) return
        event.preventDefault()
        const vp = viewportSize()
        const top = chromeTop()
        startPreviewDrag(event, {
          targets: [document.querySelector('.sao-ui .sao-wswin')],
          compute: (mx, my) => {
            const x = Math.round(clampNum(base.x + mx, -base.w + 160, vp.w - 120))
            const y = Math.round(clampNum(base.y + my, top, vp.h - WIN_HEAD_H - 4))
            return { dx: x - base.x, dy: y - base.y }
          },
          commit: (delta) => {
            winGeom.ws = { ...base, x: base.x + delta.dx, y: base.y + delta.dy }
            writeWsVars(winGeom.ws)
            saveWinGeom()
          },
        })
      }

      /* 工作区窗口缩放：右边 / 下边 / 右下角 */
      const startWsResize = (edge, event) => {
        if (typeof event.button === 'number' && event.button !== 0) return
        const base = winGeom.ws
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
          if (edge.includes('e')) w = clampNum(base.w + deltaX, 420, Math.max(420, vp.w - base.x - 8))
          if (edge.includes('s')) h = clampNum(base.h + deltaY, 260, Math.max(260, vp.h - base.y - 8))
          winGeom.ws = { x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) }
          writeWsVars(winGeom.ws)
        }
        const up = () => {
          document.removeEventListener('pointermove', move)
          document.removeEventListener('pointerup', up)
          saveWinGeom()
        }
        document.addEventListener('pointermove', move)
        document.addEventListener('pointerup', up)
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
        const observer = new MutationObserver((records) => {
          for (const record of records) {
            for (const node of record.addedNodes) {
              if (node.nodeType !== 1) continue
              if (node.matches && node.matches('[data-dockkit-float]')) {
                clearFloatContainingBlocks(node)
                window.requestAnimationFrame(() => clearFloatContainingBlocks(node))
                window.setTimeout(() => reanchorFloat(node), 120)
              } else if (node.closest && node.closest('[data-dockkit-float]')) {
                /* v54.5：已位于浮窗内部的新增节点不可能再包住另一个浮窗。Git 文件树
                   一次插入两千行时，原来逐块 querySelector 扫整棵子树会拖住主线程。 */
                continue
              } else if (node.querySelector && node.querySelector('[data-dockkit-float]')) {
                sweep(node)
                window.setTimeout(reanchorAllFloats, 120)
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
          /* v54.13：已经显示在屏幕上的浮窗，按自己的标题条 / 缩放手柄拖动时不需要
             每次 pointerdown 再沿祖先链 getComputedStyle 清一遍包含块（两次强制样式
             读取在 5 万节点页面上会给起手第一帧拖出 100ms+ 的停顿）。清理仍在浮窗
             第一次出现、从页签拖出、右栏打开、窗口尺寸变化时执行；点在浮窗内容区
             时也照旧。 */
          if (target.closest('[data-dockkit-float-grip], [data-dockkit-float-resize]')) return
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
          document.removeEventListener('pointerdown', onDown, true)
          document.removeEventListener('pointerup', onUp, true)
          window.removeEventListener('resize', onResize)
        }
      }, [prefs.float])

      /* ================================================================ *
       * v54.13：dockkit 浮窗拖动预览（宿主 FloatLayer 每帧 setPreview 的替代）
       *
       * 宿主 drag() 的 pointermove → setPreview({rect}) 会让 FloatLayer 每帧重渲染、
       * 给被拖的浮窗改 inline left/top/top，并让页面参与布局 / 合成；在多浮窗 +
       * Git 树（几万节点）的页面上实测每帧 230ms 起。插件现在只在 window 的捕获
       * 阶段截住指针移动：自己用 transform 给被拖浮窗做合成层预览，完全不让
       * 宿主的 setPreview 链跑到；pointerup 仍然放行给宿主，由它照常提交
       * moveFloat / 边缘回弹 / raise，所以持久化、停靠与前后行为都保持原样。
       * 预览几何照抄宿主 resistedRect / legalFloatRect，松手时不会跳位。
       * ================================================================ */
      React.useEffect(() => {
        if (prefs.float === false) return undefined
        const DRAG_CLASS = 'sao-dock-dragging'
        let active = null

        const restoreVisual = (a) => {
          const el = a && a.el
          if (!el || !el.style) return
          el.classList.remove(DRAG_CLASS)
          if (a.origTransform[0]) el.style.setProperty('transform', a.origTransform[0], a.origTransform[1])
          else el.style.removeProperty('transform')
        }

        const applyMove = () => {
          const a = active
          if (!a || a.phase !== 'dragging') return
          a.rafId = 0
          const desired = {
            x: a.rect.x + (a.lastX - a.startX),
            y: a.rect.y + (a.lastY - a.startY),
            width: a.rect.width,
            height: a.rect.height,
          }
          const drawn = dockkitDrawnRect(desired, a.bounds, a.reduceMotion)
          const dx = drawn.x - a.rect.x
          const dy = drawn.y - a.rect.y
          if (Math.abs(dx) < 0.01 && Math.abs(dy) < 0.01) return
          if (!a.started) {
            a.started = true
            a.el.classList.add(DRAG_CLASS)
          }
          a.el.style.setProperty('transform',
            'translate3d(' + dx.toFixed(2) + 'px,' + dy.toFixed(2) + 'px,0)', 'important')
        }

        const onDownCapture = (event) => {
          if (event.button !== 0) return
          const target = event.target
          if (!target || typeof target.closest !== 'function') return
          const grip = target.closest('[data-dockkit-float-grip]')
          if (!grip) return
          if (target.closest('button, a, input, textarea, select, [role="tab"], [role="menuitem"], [contenteditable="true"]')) return
          const el = grip.closest('[data-dockkit-float]')
          if (!el || !el.style || typeof el.getBoundingClientRect !== 'function') return
          const rect = el.getBoundingClientRect()
          if (!(rect.width > 20 && rect.height > 20)) return
          /* 上一次拖动收尾的 rAF 还没跑（极快的连续点击）：先把旧预览清掉。 */
          if (active) {
            if (active.rafId) cancelAnimationFrame(active.rafId)
            if (active.cleanupRaf) cancelAnimationFrame(active.cleanupRaf)
            restoreVisual(active)
            active = null
          }
          let width = parseFloat(el.style.getPropertyValue('--dsh-dockkit-float-width'))
          let height = parseFloat(el.style.getPropertyValue('--dsh-dockkit-float-height'))
          if (!(width > 0)) width = parseFloat(el.style.width)
          if (!(height > 0)) height = parseFloat(el.style.height)
          if (!(width > 0) || !(height > 0)) {
            try {
              const cs = window.getComputedStyle(el)
              if (!(width > 0)) width = parseFloat(cs.width)
              if (!(height > 0)) height = parseFloat(cs.height)
            } catch { /* 读不到就用实际矩形 */ }
          }
          if (!(width > 0)) width = rect.width
          if (!(height > 0)) height = rect.height
          let reduceMotion = false
          try {
            reduceMotion = typeof window.matchMedia === 'function'
              && window.matchMedia('(prefers-reduced-motion: reduce)').matches
          } catch { /* 没有 matchMedia 就按正常阻尼 */ }
          active = {
            el,
            pointerId: event.pointerId,
            startX: event.clientX,
            startY: event.clientY,
            lastX: event.clientX,
            lastY: event.clientY,
            rect: { x: rect.left, y: rect.top, width, height },
            bounds: dockkitFloatBounds(),
            reduceMotion,
            phase: 'dragging',
            rafId: 0,
            cleanupRaf: 0,
            started: false,
            origTransform: [el.style.getPropertyValue('transform'), el.style.getPropertyPriority('transform')],
          }
        }

        const onMoveCapture = (event) => {
          const a = active
          if (!a || a.phase !== 'dragging') return
          if (typeof event.pointerId === 'number' && typeof a.pointerId === 'number'
            && event.pointerId !== a.pointerId) return
          /* 只截住宿主的 window pointermove，不 intercept pointerup：松手仍由宿主提交。 */
          event.stopPropagation()
          a.lastX = event.clientX
          a.lastY = event.clientY
          if (!a.rafId) a.rafId = requestAnimationFrame(applyMove)
        }

        const finish = (event, cancelled) => {
          const a = active
          if (!a || a.phase !== 'dragging') return
          if (typeof event.pointerId === 'number' && typeof a.pointerId === 'number'
            && event.pointerId !== a.pointerId) return
          if (a.rafId) { cancelAnimationFrame(a.rafId); a.rafId = 0 }
          a.phase = 'done'
          /* pointerup 在本监听（window 捕获）之后还会冒泡到宿主的 window 监听。
             等宿主 commit 的那一帧渲染完再摘掉 transform，避免松手闪回。 */
          a.cleanupRaf = requestAnimationFrame(() => {
            a.cleanupRaf = 0
            if (active === a) active = null
            restoreVisual(a)
          })
          void cancelled
        }

        const onUpCapture = (event) => finish(event, false)
        const onCancelCapture = (event) => finish(event, true)
        window.addEventListener('pointerdown', onDownCapture, true)
        window.addEventListener('pointermove', onMoveCapture, true)
        window.addEventListener('pointerup', onUpCapture, true)
        window.addEventListener('pointercancel', onCancelCapture, true)
        return () => {
          window.removeEventListener('pointerdown', onDownCapture, true)
          window.removeEventListener('pointermove', onMoveCapture, true)
          window.removeEventListener('pointerup', onUpCapture, true)
          window.removeEventListener('pointercancel', onCancelCapture, true)
          if (active) {
            if (active.rafId) cancelAnimationFrame(active.rafId)
            if (active.cleanupRaf) cancelAnimationFrame(active.cleanupRaf)
            restoreVisual(active)
            active = null
          }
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

      // 时钟（v42：横版底板 + 左边圆形表盘；v43.1 按要求整段退回，只保留圆形表盘）
      const WEEK = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT']
      children.push(h('div', { className: 'sao-clock', key: 'clock' },
        h('div', { className: 'sao-clock-skin' }),
        h('div', { className: 'sao-clock-scan' }),
        h('div', { className: 'sao-clock-ticks', 'aria-hidden': 'true' },
          [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((i) => h('i', {
            key: 'tick-' + i,
            className: 'sao-tick' + (i % 3 === 0 ? ' major' : ''),
            style: { transform: 'rotate(' + (i * 30) + 'deg) translateY(-24px)' },
          }))),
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

      // 血条：HP = 剩余上下文 / LV = 对话次数 / 第二行 = 缓存命中率 + 账户余额
      const hasPressure = pressure.percent !== null
      const hpValue = hasPressure ? Math.max(0, Math.min(1, 1 - pressure.percent / 100)) : DEMO.hpFill
      const hpValText = hasPressure
        ? formatTokens(pressure.usedTokens) + '/' + formatTokens(pressure.contextWindow)
        : DEMO.hpVal
      const hpTone = toneOf(hpValue)
      /* 危险态总开关：auto = 按剩余上下文渐显；off = 完全关闭 */
      const dangerLevel = prefs.danger === 'off' ? 0 : dangerLevelOf(hpValue)
      children.push(h('div', { className: 'sao-danger-vignette', key: 'danger' }))
      const turns = Number.isFinite(pressure.turns) ? pressure.turns : domTurnCount()
      const lvText = 'LV:' + (turns === null ? '—' : String(turns))
      const cacheHit = Number.isFinite(pressure.cacheHit) ? pressure.cacheHit : null
      const mpValue = cacheHit === null ? 0 : cacheHit
      const mpText = cacheHit === null ? '—' : Math.round(cacheHit * 100) + '%'
      const mpTone = toneOf(mpValue)
      /* 两条槽同宽（258），所以都用 258 宽的 hp 系列填充图；命中率用同一套 tone 上色 */
      const hpFillSrc = assets.urls[hpTone === 'danger' ? 'hpRed' : hpTone === 'warn' ? 'hpYellow' : 'hpGreen']
      const mpFillSrc = assets.urls[mpTone === 'danger' ? 'hpRed' : mpTone === 'warn' ? 'hpYellow' : 'hpGreen']
      children.push(h('div', { className: 'sao-hp', key: 'hp' },
        h('div', {
          className: 'sao-hp-main',
          title: hasPressure
            ? '剩余上下文：' + hpValText + '（已用 ' + pressure.percent + '%）'
            : '剩余上下文：暂无用量数据',
        },
          h('div', { className: 'sao-hp-track' },
            hpMode === 'mask'
              ? h('img', {
                alt: '',
                src: hpFillSrc,
                style: { transform: 'translateX(' + Math.round((hpValue - 1) * 258) + 'px)' },
              })
              : h('i', { className: 'sao-hp-fill', 'data-tone': hpTone, style: { '--fill': hpValue } })),
          h('span', { className: 'sao-hp-label sao-hp-name' }, '上下文'),
          h('span', { className: 'sao-hp-label sao-hp-val' }, hpValText),
          h('span', { className: 'sao-hp-label sao-hp-lv' }, lvText)),
        h('div', {
          className: 'sao-hp-extra',
          title: '缓存命中率 ' + mpText + ' · ' + balance.title,
        },
          h('div', { className: 'sao-hp-track' },
            hpMode === 'mask'
              ? h('img', {
                alt: '',
                src: mpFillSrc,
                style: { transform: 'translateX(' + Math.round((mpValue - 1) * 258) + 'px)' },
              })
              : h('i', { className: 'sao-hp-fill', 'data-tone': mpTone, style: { '--fill': mpValue } })),
          h('span', { className: 'sao-hp-label' }, '缓存命中'),
          h('span', { className: 'sao-hp-label sao-mp-val' }, mpText),
          h('span', {
            className: 'sao-hp-label sao-bal',
            title: balance.title,
            onClick: () => { playUiSound('tap'); fetchBalance(true) },
          }, balance.text))))


      // 左栏菜单
      if (missing) {
        children.push(h('div', { className: 'sao-hint', key: 'hint' },
          '没有找到原生边栏，SAO 菜单暂时无法生成。请查看 docs/DOM-NOTES.md。'))
        children.push(h('div', { className: 'sao-left', key: 'left' },
          h('button', { className: 'sao-main', type: 'button', 'aria-label': 'SAO 主菜单（不可用）', 'aria-disabled': 'true' },
            h('span', { className: 'sao-skin' }),
            h('span', { className: 'sao-glyph', dangerouslySetInnerHTML: { __html: mainGlyphFor(prefs.menu) } }))))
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
          h('span', { className: 'sao-glyph', dangerouslySetInnerHTML: { __html: mainGlyphFor(prefs.menu) } })),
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
                  title: entry.label + ' · ' + cascade.workspaces.length + ' 个工作区（点一下变浮动窗口）',
                  'aria-label': entry.label,
                  'aria-haspopup': 'menu',
                  'aria-expanded': showWorkspaces,
                  onMouseEnter: () => { setHover(index) },
                  onFocus: () => { setHover(index) },
                  /* v49.4：点一下 = 把二级面板换成浮动窗口（长按激活已去掉） */
                  onClick: () => { playUiSound('panelOpen'); setHover(index); openWsWindowFromPanel() },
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
                  onMouseEnter: () => { setHover(index) },
                  onFocus: () => { setHover(index) },
                  onClick: () => { playUiSound('tap'); setHover(index) },
                },
                h('span', { className: 'sao-skin' }),
                ico('item/search.png'))
              }

              if (entry.kind === 'caption') {
                const captionOpen = showCaptionMenu && hover === index
                return h('button', {
                  key: entry.key,
                  type: 'button',
                  role: 'menuitem',
                  className: 'sao-btn has-sub' + (captionOpen ? ' active' : ''),
                  style: { '--sao-delay': delay },
                  title: entry.label + (entry.menuName === 'edit'
                    ? ' · ' + EDIT_ROWS.length + ' 项' : ' · ' + CAPTION_APP_ROWS.length + ' 项'),
                  'aria-label': entry.label,
                  'aria-haspopup': 'menu',
                  'aria-expanded': captionOpen,
                  onMouseEnter: () => { setHover(index) },
                  onFocus: () => { setHover(index) },
                  /* 编辑面板的 撤销/复制/粘贴 作用在「当前焦点」上，按下按钮不能把焦点抢走 */
                  onMouseDown: (event) => { event.preventDefault() },
                  onClick: () => { playUiSound('tap'); setHover(index) },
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
                  onMouseEnter: () => { setHover(index) },
                  onFocus: () => { setHover(index) },
                  onClick: () => { playUiSound('tap'); setHover(index) },
                },
                h('span', { className: 'sao-skin' }),
                ico('symbol/sliders.png'))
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
                onMouseEnter: () => { setHover(index) },
                onFocus: () => { setHover(index) },
                onClick: () => {
                  playUiSound('tap')
                  closeMenu()
                  // v43：三级兜底（以前只走第一条，失败时静默 = 看起来「没反应／打开了同一个页面」）
                  if (panel.id && selectPanelById(panel.id)) return
                  if (clickSidebarPanelButton(panel.label)) return
                  toastSao('打不开「' + panel.label + '」面板：宿主没有注册这个面板'
                    + (panel.id ? '（id = ' + panel.id + '）' : '') + '。')
                },
              },
              h('span', { className: 'sao-skin' }),
              ico(iconKeyFor(panel.label, panel.id)))
            }))))

        /* 悬停标题气泡：只给没有子菜单的面板按钮（工作区由二级标题条代替） */
        if (open && hoverEntry && hoverEntry.kind === 'panel') {
          children.push(h('div', {
            className: 'sao-cap',
            key: 'cap',
            style: { top: 'calc(50% - ' + columnHeight / 2 + 'px + ' + (hover * 70 + 32) + 'px - 12px)' },
          }, hoverEntry.label))
        }

        /* 二级：工作区（点一级「工作区」按钮 → 换成浮动窗口，见 openWsWindowFromPanel） */
        if (showWorkspaces) {
          children.push(panelArrow('lv2', lv2ArrowTop))
          children.push(h('div', {
            className: 'sao-lv2 on',
            key: 'lv2',
            role: 'menu',
            'aria-label': '工作区',
            title: '点一级「工作区」按钮可变成浮动窗口',
            ref: lv2Ref,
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
          children.push(panelArrow('lv3', lv3ArrowTop))
          children.push(h('div', {
            className: 'sao-lv3 on',
            key: 'lv3',
            role: 'menu',
            'aria-label': subWorkspace.title,
            style: { top: lv3Top },
          },
          /* v44.2：三级补回 22px 头部条。lv3Top 的公式（= baseTop + 选中行 × 48）
             本来就是按「上面有一条 22px 头」推的 —— 缺了它，三级的每一行都比
             二级的选中行高 22px，楔形箭头（面板顶 + 47）就落在两行之间的分割线上。 */
          h('div', { className: 'sao-lv2-cap' }, '会话 ／ ' + subWorkspace.sessions.length + ' 个'),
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
              title: session.title + '（右键：重命名 / 归档）',
              'aria-haspopup': 'menu',
              onClick: () => { playUiSound('tap'); openSessionById(session.id); closeMenu() },
              onContextMenu: (event) => openSessionMenu(event, session, false),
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
          children.push(panelArrow('lv2', lv2ArrowTop))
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

        /* 二级：应用 / 编辑（v45）—— 原生弹窗换成同款 SAO 面板。
           编辑 7 项走 document.execCommand，动作作用在当前焦点的输入区上：
           所以面板行要 preventDefault 掉 mousedown，别把焦点从输入框抢走。

           高度是确定的（1px 描边 + 22 头部条 + 行×48 + 1px 描边），而这两颗钮往往排在
           一级列的下半段 —— 直接沿用 baseTop 的话，7 行的编辑面板会有两行掉出视口。
           所以按 innerHeight 算一遍：放不下就整块上移，箭头跟着夹在面板可见范围内。 */
        if (showCaptionMenu) {
          const editing = hoverEntry.menuName === 'edit'
          const rows = editing ? EDIT_ROWS : CAPTION_APP_ROWS
          const viewportH = (typeof window !== 'undefined' && window.innerHeight) || 800
          const panelH = 24 + rows.length * 48
          const parentCenterY = viewportH / 2 - columnHeight / 2 + (hover * 70 + 32)
          const captionTop = Math.max(12, Math.min(parentCenterY - 47, viewportH - panelH - 12))
          const captionArrowTop = Math.max(
            captionTop + 13,
            Math.min(parentCenterY - 11, captionTop + panelH - 35),
          )
          children.push(panelArrow('lv2', captionArrowTop + 'px'))
          children.push(h('div', {
            className: 'sao-lv2 sao-lv2-caption on',
            key: 'lv2-caption',
            role: 'menu',
            'aria-label': hoverEntry.label,
            style: { top: captionTop + 'px' },
          },
          h('div', { className: 'sao-lv2-cap' },
            editing ? '编辑 ／ 剪贴板与撤销' : '应用 ／ 系统与更新'),
          rows.map((row) => h('button', {
            key: row.key,
            type: 'button',
            role: 'menuitem',
            className: 'sao-item',
            title: row.label + (row.hint ? '（' + row.hint + '）' : ''),
            'aria-label': row.label,
            onMouseDown: (event) => { event.preventDefault() },
            onClick: (event) => {
              playUiSound('tap')
              const rect = event.currentTarget.getBoundingClientRect()
              closeMenu()
              if (editing) runEditCommand(row.key)
              else row.run(rect)
            },
          },
          itemIco(row.icon),
          h('span', { className: 'sao-item-txt' }, row.label),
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
          children.push(panelArrow('lv2', lv2ArrowTop))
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
          children.push(panelArrow('lv3', lv3ArrowTop))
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
              'aria-haspopup': 'menu',
              onClick: () => { playUiSound('unarchive'); unarchiveSessionById(session.id); closeMenu() },
              onContextMenu: (event) => openSessionMenu(event, session, true),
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
        const rightTitle = prefs.naming === 'game' ? '情报面板' : 'RIGHTBAR'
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
        h('i', { className: 'sao-win-plate', key: 'plate' }),
        h('div', {
          className: 'sao-win-head',
          title: '拖动移动设置窗口',
          onPointerDown: startSettingsDrag,
        },
        h('span', { className: 'sao-win-grip' }),
        h('span', { className: 'sao-win-dot' }),
        h('span', { className: 'sao-win-title' }, 'SAO SYSTEM'),
        h('span', { className: 'sao-win-sub' }, prefs.naming === 'game' ? '系统 ／ 选项' : '设置 ／ 外观与皮肤'),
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

      /* v47：工作区浮动窗口 —— 点一级「工作区」按钮才激活。
         外观沿用 v45 的浅色面板 + .sao-item 行（不是另起一套窗口皮肤）：
         顶条就是原来的头部条（加高到 28px），右边放 ⟲ — ✕；下面两栏是
         v49.2：右栏的会话行右键 = 重命名 / 归档。*/
      if (wsWin) {
        const game = prefs.naming === 'game'
        const activeIndex = cascade.workspaces.findIndex((ws) => ws.active)
        const archivedOn = wsSel === ARCHIVED_ROW
        const selected = archivedOn
          ? ARCHIVED_ROW
          : (wsSel >= 0 && wsSel < cascade.workspaces.length
            ? wsSel
            : (activeIndex >= 0 ? activeIndex : 0))
        const picked = selected >= 0 ? cascade.workspaces[selected] : null
        /* 窗口在 .sao-left 分支之外，itemIco 取不到，这里自己造一个同款图标徽章 */
        const wsIco = (key) => h('span', {
          className: 'sao-item-ico',
          dangerouslySetInnerHTML: { __html: iconMarkup(key) },
        })
        const wsList = cascade.workspaces.length === 0
          ? [h('div', { className: 'sao-item sao-item-empty', key: 'ws-none' }, '暂无工作区')]
          : cascade.workspaces.map((ws, index) => h('button', {
            key: ws.id,
            type: 'button',
            className: 'sao-item' + (index === selected ? ' selected' : '') + (ws.active ? ' active' : ''),
            title: ws.title,
            onMouseEnter: () => previewWsSel(index),
            onFocus: () => { cancelWsPreview(); setWsSel(index) },
            onClick: () => { cancelWsPreview(); wsCommitRef.current = index; setWsSel(index) },
          },
          wsIco('item/folder.png'),
          h('span', { className: 'sao-item-txt' }, ws.title),
          h('span', { className: 'sao-item-count' }, String(ws.sessions.length))))
        const archivedEntry = cascade.archivedSessions.length === 0 ? null : h('button', {
          key: '__archived__',
          type: 'button',
          className: 'sao-item sao-item-archived' + (archivedOn ? ' selected' : ''),
          title: '已归档会话（点开可恢复）',
          onMouseEnter: () => previewWsSel(ARCHIVED_ROW),
          onFocus: () => { cancelWsPreview(); setWsSel(ARCHIVED_ROW) },
          onClick: () => { cancelWsPreview(); wsCommitRef.current = ARCHIVED_ROW; setWsSel(ARCHIVED_ROW) },
        },
        wsIco('item/items.png'),
        h('span', { className: 'sao-item-txt' }, '已归档会话'),
        h('span', { className: 'sao-item-count' }, String(cascade.archivedSessions.length)))
        const sessionList = archivedOn
          ? (cascade.archivedSessions.length === 0
            ? [h('div', { className: 'sao-item sao-item-empty', key: 'arch-none' }, '暂无归档')]
            : cascade.archivedSessions.map((session) => h('button', {
              key: session.id,
              type: 'button',
              className: 'sao-item',
              title: '恢复：' + session.title,
              'aria-haspopup': 'menu',
              onClick: () => { playUiSound('unarchive'); unarchiveSessionById(session.id) },
              onContextMenu: (event) => openSessionMenu(event, session, true),
            },
            wsIco('item/items.png'),
            h('span', { className: 'sao-item-txt' }, session.title),
            h('span', { className: 'sao-item-now' }, '恢复'))))
          : picked
            ? [
              h('button', {
                key: '__new__',
                type: 'button',
                className: 'sao-item sao-item-new',
                title: '在「' + picked.title + '」新建会话',
                /* v49.4：窗口留着不关，新会话会直接出现在右栏 */
                onClick: () => {
                  playUiSound('newSession')
                  cancelWsPreview()
                  wsCommitRef.current = selected
                  startSessionFor(picked.id)
                },
              },
              wsIco('item/add.png'),
              h('span', { className: 'sao-item-txt' }, '新建会话')),
              picked.sessions.length === 0
                ? h('div', { className: 'sao-item sao-item-empty', key: 'ses-none' }, '暂无会话')
                : picked.sessions.map((session) => h('button', {
                  key: session.id,
                  type: 'button',
                  className: 'sao-item' + (session.active ? ' active' : '') + (session.running ? ' running' : ''),
                  title: session.title + '（右键：重命名 / 归档）',
                  'aria-haspopup': 'menu',
                  /* v49.4：点会话只切换主视图，窗口不自动关（用户要它常驻） */
                  onClick: () => {
                    playUiSound('tap')
                    cancelWsPreview()
                    wsCommitRef.current = selected
                    openSessionById(session.id)
                  },
                  onContextMenu: (event) => openSessionMenu(event, session, false),
                },
                wsIco('symbol/msg.png'),
                h('span', { className: 'sao-item-txt' }, session.title),
                session.running
                  ? h('span', { className: 'sao-item-run', title: '进行中' })
                  : (session.active ? h('span', { className: 'sao-item-now' }, '当前') : null))),
            ]
            : []

        children.push(h('div', {
          className: 'sao-wswin',
          key: 'wswin',
          /* v54.11：鼠标只是在左列滑过时右侧列表会预览；只有离开整个工作区窗口
             （或离开后又没点任何工作区/会话）才把 wsSel 还原到上次正式选择。 */
          onPointerLeave: () => { cancelWsPreview(); setWsSel(wsCommitRef.current) },
        },
        h('div', {
          className: 'sao-wswin-cap',
          title: '拖动移动工作区窗口',
          onPointerDown: startWsDrag,
        },
        h('span', { className: 'sao-wswin-t' }, '工作区'),
        h('span', { className: 'sao-wswin-sub' },
          (game ? '／ 好友与队伍' : '／ 工作区与会话') + ' · ' + cascade.workspaces.length + ' 个'),
        h('span', { className: 'sao-wswin-sp' }),
        /* v47.1：按用户要求去掉「还原窗口尺寸与位置」那颗 ⟲，只留 收起 / 关闭 */
        h('button', {
          type: 'button',
          className: 'sao-wswin-btn',
          title: wsWinMinimized ? '展开工作区窗口' : '收起工作区窗口（只留标题条）',
          'aria-label': wsWinMinimized ? '展开工作区窗口' : '收起工作区窗口',
          onPointerDown: (e) => { e.stopPropagation() },
          onClick: (e) => { e.stopPropagation(); toggleWsMin() },
        }, wsWinMinimized ? '▢' : '—'),
        h('button', {
          type: 'button',
          className: 'sao-wswin-btn close',
          title: '关闭工作区窗口（再点一级「工作区」按钮可打开）',
          'aria-label': '关闭工作区窗口',
          onPointerDown: (e) => { e.stopPropagation() },
          onClick: closeWsWin,
        }, '✕')),
        wsWinMinimized ? null : h('div', { className: 'sao-wswin-body' },
          h('div', { className: 'sao-wswin-col list' },
            h('div', { className: 'sao-lv2-cap' },
              '工作区 ／ ' + cascade.workspaces.length + ' 个'),
            h('div', { className: 'sao-wswin-rows' }, wsList, archivedEntry)),
          h('div', { className: 'sao-wswin-col sess' },
            h('div', { className: 'sao-lv2-cap' },
              (archivedOn ? '已归档 ／ ' : '会话 ／ ')
              + String(archivedOn ? cascade.archivedSessions.length : (picked ? picked.sessions.length : 0))
              + ' 个'),
            h('div', { className: 'sao-wswin-rows' }, sessionList))),
        [
          h('div', { key: 'wse', className: 'sao-wswin-rh e', title: '拖动调整宽度',
            onPointerDown: (e) => startWsResize('e', e) }),
          h('div', { key: 'wss', className: 'sao-wswin-rh s', title: '拖动调整高度',
            onPointerDown: (e) => startWsResize('s', e) }),
          h('div', { key: 'wsse', className: 'sao-wswin-rh se', title: '拖动调整大小',
            onPointerDown: (e) => startWsResize('se', e) }),
        ]))
      }

      /* v49.2：会话右键菜单（重命名 / 归档；已归档的会话显示「恢复」） */
      if (wsMenu) {
        const archived = Boolean(wsMenu.archived)
        children.push(h('div', {
          className: 'sao-ctx',
          key: 'ses-ctx',
          role: 'menu',
          'aria-label': '会话操作',
          style: { left: wsMenu.x + 'px', top: wsMenu.y + 'px' },
        },
        h('button', {
          type: 'button',
          role: 'menuitem',
          className: 'sao-ctx-row',
          title: '重命名这个会话',
          onClick: () => startSessionRename({ id: wsMenu.id, title: wsMenu.title }),
        },
        h('span', { className: 'sao-ctx-ico', dangerouslySetInnerHTML: { __html: iconMarkup('app/edit.png') } }),
        h('span', { className: 'sao-ctx-txt' }, '重命名')),
        h('button', {
          type: 'button',
          role: 'menuitem',
          className: 'sao-ctx-row' + (archived ? '' : ' danger'),
          title: archived ? '把这条会话恢复到列表」' : '归档这条会话（可在「已归档会话」里恢复」',
          onClick: () => {
            if (archived) restoreSession(wsMenu.id)
            else archiveSession(wsMenu.id)
          },
        },
        h('span', { className: 'sao-ctx-ico', dangerouslySetInnerHTML: { __html: iconMarkup('item/archive.png') } }),
        h('span', { className: 'sao-ctx-txt' }, archived ? '恢复' : '归档'))))
      }

      /* v49.2：重命名会话（SAO 浅色小卡 + 输入框，Enter 确定 / Esc 取消） */
      if (wsRename) {
        children.push(h('div', {
          className: 'sao-rename-scrim',
          key: 'ws-rename',
          role: 'presentation',
          onClick: () => setWsRename(null),
        },
        h('div', {
          className: 'sao-rename',
          role: 'dialog',
          'aria-modal': 'true',
          'aria-label': '重命名会话',
          onClick: (event) => { event.stopPropagation() },
        },
        h('div', { className: 'sao-rename-cap' }, '重命名会话'),
        h('input', {
          className: 'sao-rename-input',
          value: wsRename.value,
          autoFocus: true,
          spellCheck: false,
          'aria-label': '会话名称',
          onChange: (event) => setWsRename({ ...wsRename, value: event.target.value }),
          onKeyDown: (event) => {
            if (event.key === 'Enter') { event.preventDefault(); submitWsRename() }
            else if (event.key === 'Escape') { event.preventDefault(); setWsRename(null) }
          },
        }),
        h('div', { className: 'sao-rename-foot' },
          h('button', {
            type: 'button',
            className: 'sao-rename-btn',
            onClick: () => setWsRename(null),
          }, '取消'),
          h('button', {
            type: 'button',
            className: 'sao-rename-btn primary',
            onClick: submitWsRename,
          }, '确定')))))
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

      /* v45：SAO「关于」卡（原生 关于 对话框的自绘版）。压在最上面一层，
         点幕布 / Esc / 关闭按钮都退出；不含任何需要主进程的信息。 */
      if (aboutOpen) {
        const engine = engineSummary()
        const aboutRow = (k, v) => h('div', { className: 'sao-about-row', key: k },
          h('span', { className: 'sao-about-k' }, k),
          h('span', { className: 'sao-about-v' }, v))
        children.push(h('div', {
          className: 'sao-about-scrim',
          key: 'sao-about',
          role: 'presentation',
          onClick: () => setAboutOpen(false),
        },
        h('div', {
          className: 'sao-about',
          role: 'dialog',
          'aria-modal': 'true',
          'aria-label': '关于 SAO 界面皮肤',
          onClick: (event) => { event.stopPropagation() },
        },
        h('div', { className: 'sao-about-cap' }, h('b', null, 'SAO UI'),
          h('span', null, '／ SAO Utils 2 界面皮肤')),
        h('div', { className: 'sao-about-body' },
          aboutRow('运行环境', aboutEnv || '读取中…'),
          engine ? aboutRow('渲染内核', engine) : null,
          aboutRow('宿主', 'DeepSeek Harness')),
        h('div', { className: 'sao-about-foot' },
          h('button', {
            type: 'button',
            className: 'sao-about-close',
            onClick: () => setAboutOpen(false),
          }, '关闭')))))
      }

      return h('div', {
        className: 'sao-ui',
        ref: layerRef,
        'data-theme': prefs.theme,
        'data-hp': hpMode,
        'data-clk': hpMode === 'mask' ? 'mask' : 'css',
        'data-danger': dangerLevel.toFixed(3),
        style: { '--sao-danger': dangerLevel.toFixed(3) },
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

    /* v48：壁纸画面效果的滑块（拖动即生效，抬手也只多一次重渲染）。 */
    function FxSlider({ value, min, max, step = 1, unit = '', onChange, disabled = false }) {
      const current = Number.isFinite(Number(value)) ? Number(value) : min
      return h('div', { className: 'sao-range' },
        h('input', {
          type: 'range', min, max, step, value: current, disabled,
          onChange: (event) => onChange(Number(event.target.value)),
        }),
        h('span', { className: 'sao-range-val' }, Math.round(current) + unit))
    }

    /** 画面效果预设：一键回到「原图 / 柔和 / 鲜明 / 夜间」。 */
    const FX_PRESETS = {
      original: { wallBrightness: 100, wallContrast: 100, wallSaturate: 100, wallHue: 0, wallFxBlur: 0, wallOpacity: 100 },
      soft: { wallBrightness: 104, wallContrast: 94, wallSaturate: 108, wallHue: 0, wallFxBlur: 1, wallOpacity: 96 },
      vivid: { wallBrightness: 108, wallContrast: 112, wallSaturate: 138, wallHue: 0, wallFxBlur: 0, wallOpacity: 100 },
      night: { wallBrightness: 72, wallContrast: 108, wallSaturate: 92, wallHue: -6, wallFxBlur: 0, wallOpacity: 100 },
    }
    const FX_DEFAULTS = {
      wallBrightness: 100, wallContrast: 100, wallSaturate: 100, wallHue: 0, wallFxBlur: 0,
      wallOpacity: 100, wallScale: 100, wallX: 50, wallY: 50, wallFlip: false,
      wallRate: 1, wallMuted: true, wallVolume: 60, wallPlaying: true,
      sceneOn: true, sceneFps: 30, sceneAutoq: true, pauseHidden: true,
    }

    /** 当前值命中哪个预设（都不命中 = custom）。 */
    function fxPresetOf(prefs) {
      for (const [name, values] of Object.entries(FX_PRESETS)) {
        if (Object.keys(values).every((key) => Number(prefs[key]) === values[key])) return name
      }
      return 'custom'
    }

    /* ---------------------------------------------------------------- *
     * Wallpaper Engine 壁纸库选择器（v37）
     *
     * 卡片网格：缩略图 + 标题 + 类型角标。点一张就换成它（视频类立刻开始播）。
     * 一次只画前 120 张 —— 库能有好几百项，一次画几千个 <img> 会让设置窗卡住；
     * 上面的输入框按标题过滤，够用。
     * ---------------------------------------------------------------- */
    const WE_PAGE = 120

    const WePicker = React.memo(function WePicker({ wallId, dir }) {
      const cat = useWeCatalog()
      const [filter, setFilter] = React.useState('')
      const [dirDraft, setDirDraft] = React.useState(dir || '')

      React.useEffect(() => {
        if (!weCatalog.loaded && !weCatalog.loading) void loadWeLibrary(dir)
      }, [dir])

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
        void loadWallpaper(store.prefs.wallpaper).then(() => applyWallpaper())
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
              '共 ' + cat.counts.total + ' 项 · 视频 ' + cat.counts.video
              + ' / 场景 ' + (cat.counts.scene || 0)
              + ' / 网页 ' + (cat.counts.web || 0)
              + ' / 图片 ' + cat.counts.image),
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
            onClick: () => { playUiSound('apply'); void loadWeLibrary(dir, true) },
          }, cat.loading ? '扫描中…' : '重新扫描'),
          h('button', {
            type: 'button', className: 'sao-dir-btn',
            disabled: !wallId,
            onClick: clear,
          }, '不用库壁纸')),
        status,
        cat.found && shown.length > 0
          ? h('div', { className: 'sao-we-grid' }, shown.map((item) => {
            const on = String(item.id) === String(wallId)
            const vw = Number(item.videoWidth) || 0
            const vh = Number(item.videoHeight) || 0
            const pw = Number(item.previewWidth) || 0
            const ph = Number(item.previewHeight) || 0
            const slideCount = Array.isArray(item.slides) ? item.slides.length : 0
            /* 老 Host 没有 kind 字段 / 给错时按 URL 兜：网页 > 场景 > 类型 > 视频/图片 */
            const kindOf = item.kind === 'scene' || item.kind === 'web' ? item.kind
              : (typeof item.webUrl === 'string' && item.webUrl !== '') ? 'web'
                : (typeof item.sceneUrl === 'string' && item.sceneUrl !== '') ? 'scene'
                  : item.kind || (item.hasVideo ? 'video' : 'image')
            const dimText = item.hasVideo
              ? (vw && vh ? vw + '×' + vh : '')
              : (pw && ph ? pw + '×' + ph : '')
            /* 低清判据只对「真的拿这张图当画面」的类别成立：
               视频 < 720p，或图片长边 < 1280。Scene 是实时渲染的，缩略图方不影响。 */
            const low = kindOf === 'scene' || kindOf === 'web'
              ? false
              : item.hasVideo
                ? (vh > 0 && vh < 720)
                : (Math.max(pw, ph) > 0 && Math.max(pw, ph) < 1280)
            const badge = item.hasVideo
              ? '动态'
              : kindOf === 'scene'
                ? (item.sceneUrl ? '场景' : '场景·静帧')
                : kindOf === 'web'
                  ? '网页'
                  : slideCount > 1
                    ? '幻灯片 ' + slideCount
                    : '图片'
            const detail = item.hasVideo
              ? '\n视频壁纸（本机 mp4，' + (dimText || '尺寸未知') + '，可播放、可调倍速）'
              : kindOf === 'scene'
                ? (item.sceneUrl
                  ? '\nScene 实时渲染（WebWallGL，' + Math.max(1, Math.round((Number(item.sceneBytes) || 0) / 1048576)) + ' MB，可调帧率）'
                  : '\nScene 壁纸：渲染引擎不可用，只有作者预览图')
                : kindOf === 'web'
                  ? '\n网页壁纸（跨源沙箱 iframe，真跑）'
                  : '\n图片项目（' + slideCount + ' 张）' + (item.slideIntervalMs ? '，每 ' + Math.round(item.slideIntervalMs / 1000) + 's 轮播' : '')
            return h('button', {
              key: item.id,
              type: 'button',
              className: 'sao-we-card' + (on ? ' on' : ''),
              title: item.title + '\n' + item.id + detail
                + (low ? '\n源分辨率偏低，铺满会放大；建议「壁纸适配 → 完整+模糊底」' : ''),
              onClick: () => pick(item),
            },
              h('span', { className: 'sao-we-thumb-wrap' },
                item.hasPreview
                  ? h('img', { className: 'sao-we-thumb', src: item.previewUrl, loading: 'lazy', alt: '' })
                  : h('span', { className: 'sao-we-thumb sao-we-thumb-empty' }, '无预览'),
                h('span', { className: 'sao-we-badge' + (item.hasVideo ? ' video' : '')
                  + (kindOf === 'scene' && item.sceneUrl ? ' scene' : '') }, badge),
                dimText
                  ? h('span', { className: 'sao-we-dims' + (low ? ' low' : '') }, dimText)
                  : null),
              h('span', { className: 'sao-we-name' }, item.title))
          }))
          : null,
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
    })

    /* ---------------------------------------------------------------- *
     * 壁纸画面与播放（v48）
     *
     * 对齐社区壁纸插件那套：亮度 / 对比度 / 饱和度 / 模糊 / 不透明度 /
     * 缩放 / 取景 / 翻转 / 倍速 / 音轨 / 场景帧率 / 后台暂停。
     * 所有改动即时生效（只改壁纸层的样式，不重建 <video>）。
     * ---------------------------------------------------------------- */
    function WallFxPanel({ prefs }) {
      const row = (label, hint, control) => h('div', { className: 'sao-set-row' },
        h('div', { className: 'sao-set-label' }, label, hint ? h('small', null, hint) : null),
        control)

      const preset = fxPresetOf(prefs)
      const muted = prefs.wallMuted !== false
      const sceneOn = prefs.sceneOn !== false

      return h('details', { className: 'sao-fx' },
        h('summary', null, '壁纸画面与播放 · 亮度 / 对比度 / 模糊 / 倍速 / 构图'),
        row('画面预设', null, h(Seg, {
          value: preset,
          options: [['original', '原图'], ['soft', '柔和'], ['vivid', '鲜明'], ['night', '夜间'], ['custom', '自定义']],
          onChange: (name) => {
            const values = FX_PRESETS[name]
            if (!values) return
            playUiSound('apply')
            store.set({ ...values })
          },
        })),
        row('亮度', null, h(FxSlider, {
          value: prefs.wallBrightness, min: 40, max: 160, step: 5, unit: '%',
          onChange: (v) => store.set({ wallBrightness: v }),
        })),
        row('对比度', null, h(FxSlider, {
          value: prefs.wallContrast, min: 40, max: 200, step: 5, unit: '%',
          onChange: (v) => store.set({ wallContrast: v }),
        })),
        row('饱和度', null, h(FxSlider, {
          value: prefs.wallSaturate, min: 0, max: 200, step: 5, unit: '%',
          onChange: (v) => store.set({ wallSaturate: v }),
        })),
        row('色相', null, h(FxSlider, {
          value: prefs.wallHue, min: -180, max: 180, step: 5, unit: '°',
          onChange: (v) => store.set({ wallHue: v }),
        })),
        row('画面模糊', h('small', null, '只糊壁纸'), h(FxSlider, {
          value: prefs.wallFxBlur, min: 0, max: 30, step: 1, unit: 'px',
          onChange: (v) => store.set({ wallFxBlur: v }),
        })),
        row('不透明度', null, h(FxSlider, {
          value: prefs.wallOpacity, min: 20, max: 100, step: 5, unit: '%',
          onChange: (v) => store.set({ wallOpacity: v }),
        })),
        row('缩放', null, h(FxSlider, {
          value: prefs.wallScale, min: 50, max: 150, step: 5, unit: '%',
          onChange: (v) => store.set({ wallScale: v }),
        })),
        row('取景水平', null, h(FxSlider, {
          value: prefs.wallX, min: 0, max: 100, step: 5, unit: '',
          onChange: (v) => store.set({ wallX: v }),
        })),
        row('取景垂直', null, h(FxSlider, {
          value: prefs.wallY, min: 0, max: 100, step: 5, unit: '',
          onChange: (v) => store.set({ wallY: v }),
        })),
        row('水平翻转', null, h(Seg, {
          value: prefs.wallFlip === true ? 'on' : 'off',
          options: [['off', '关'], ['on', '开']],
          onChange: (v) => store.set({ wallFlip: v === 'on' }),
        })),
        row('视频倍速', null, h(Seg, {
          value: String(Number(prefs.wallRate) || 1),
          options: [['0.5', '0.5×'], ['0.75', '0.75×'], ['1', '1×'], ['1.25', '1.25×'], ['1.5', '1.5×'], ['2', '2×']],
          onChange: (v) => store.set({ wallRate: Number(v) }),
        })),
        row('壁纸声音', muted ? h('small', null, '已静音') : null, h(Seg, {
          value: muted ? 'mute' : 'on',
          options: [['mute', '静音'], ['on', '有声']],
          onChange: (v) => store.set({ wallMuted: v === 'mute' }),
        })),
        row('音量', null, h(FxSlider, {
          value: prefs.wallVolume, min: 0, max: 100, step: 5, unit: '%', disabled: muted,
          onChange: (v) => store.set({ wallVolume: v }),
        })),
        row('场景实时渲染', h('small', null, 'Scene / 需要 WebGL2'), h(Seg, {
          value: sceneOn ? 'on' : 'off',
          options: [['on', '开（真渲染）'], ['off', '关（静帧省电）']],
          onChange: (v) => {
            playUiSound('apply')
            store.set({ sceneOn: v === 'on' })
          },
        })),
        row('场景帧率', sceneOn ? null : h('small', null, '实时渲染关闭时无效'), h(Seg, {
          value: String(sceneFpsOf()),
          options: [['15', '15'], ['30', '30'], ['60', '60']],
          onChange: (v) => store.set({ sceneFps: Number(v) }),
        })),
        row('后台暂停', h('small', null, '切页 / 最小化'), h(Seg, {
          value: prefs.pauseHidden !== false ? 'on' : 'off',
          options: [['on', '开'], ['off', '关']],
          onChange: (v) => store.set({ pauseHidden: v === 'on' }),
        })),
        row('播放状态', null, h(Seg, {
          value: prefs.wallPlaying === false ? 'pause' : 'play',
          options: [['play', '播放中'], ['pause', '已暂停']],
          onChange: (v) => {
            playUiSound('apply')
            store.set({ wallPlaying: v === 'play' })
          },
        })),
        h('div', { className: 'sao-fx-actions' },
          h('button', {
            type: 'button', className: 'sao-dir-btn',
            onClick: () => { playUiSound('apply'); store.set({ ...FX_DEFAULTS }) },
          }, '画面恢复默认'),
          h('button', {
            type: 'button', className: 'sao-dir-btn',
            onClick: () => { playUiSound('apply'); store.set({ wallX: 50, wallY: 50, wallScale: 100 }) },
          }, '取景回到中心')))
    }

    /* ---------------------------------------------------------------- *
     * 本地壁纸（v49）
     *
     * 和「壁纸库」（Wallpaper Engine）**完全分开**：这里只认用户手填的一张本机图片，
     * 不再自动探测插件包里的测试壁纸 —— 没设置就是没设置，不会再冒出一张你没选过的图。
     * 设置项存 localStorage 的 `wallpaper`；Host 的 `/wallpaper` 只读、不下发非图片。
     * ---------------------------------------------------------------- */
    function LocalWallpaper({ prefs }) {
      const wall = useWallpaperState()
      const [draft, setDraft] = React.useState(prefs.wallpaper || '')
      const [hint, setHint] = React.useState('')

      React.useEffect(() => { setDraft(prefs.wallpaper || '') }, [prefs.wallpaper])

      const status = prefs.weWall
        ? '当前显示的是「壁纸库」那张；应用本地壁纸会切回这张图。'
        : wall.found && wall.path
          ? '已加载：' + wall.path
          : '未设置：填一张本机图片的绝对路径'

      const apply = async () => {
        const next = draft.trim()
        playUiSound('apply')
        if (next !== '' && !/\.(png|jpe?g|webp|gif|avif|bmp)$/i.test(next)) {
          setHint('只接受图片文件：png / jpg / jpeg / webp / gif / avif / bmp')
          return
        }
        /* 先验证再落盘：路径写错时不要动正在显示的那张壁纸 */
        if (next !== '' && !(await probeWallpaper(next))) {
          setHint('这张图读不到：检查路径是否存在、是不是图片文件')
          return
        }
        store.set({ wallpaper: next, weWall: '' })
        setHint('')
        void loadWallpaper(next).then(() => applyWallpaper())
      }

      const clear = async () => {
        playUiSound('apply')
        setDraft('')
        setHint('')
        store.set({ wallpaper: '', weWall: '' })
        await loadWallpaper('')
        applyWallpaper()
      }

      return h('div', { className: 'sao-we' },
        h('div', { className: 'sao-we-bar' },
          h('input', {
            className: 'sao-dir-input',
            value: draft,
            placeholder: '图片绝对路径，例如 D:\\Pictures\\asuna.jpg',
            spellCheck: false,
            onChange: (e) => setDraft(e.target.value),
          }),
          h('button', {
            type: 'button', className: 'sao-dir-btn',
            onClick: () => { void apply() },
          }, '应用'),
          h('button', {
            type: 'button', className: 'sao-dir-btn',
            disabled: !prefs.wallpaper && draft === '',
            onClick: () => { void clear() },
          }, '清除')),
        h('div', { className: 'sao-set-note' }, hint || status))
    }

    function SaoSettings() {
      const prefs = usePrefs()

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
        let alive = true
        const mark = () => {
          if (alive) setStartupReady(Boolean(window.__saoStartup && typeof window.__saoStartup.play === 'function'))
        }
        mark()
        ensureStartupFallback().then(mark)
        return () => { alive = false }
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
              : '启动脚本尚未加载（桌面版会由客户端自动兜底加载；持续不可用时请检查插件配置里的 startup）',
            onClick: () => {
              playUiSound('apply')
              if (window.__saoStartup && typeof window.__saoStartup.play === 'function') {
                window.__saoStartup.play()
              }
            },
          }, startupReady ? '播放一次' : '不可用')),
        h('div', { className: 'sao-set-row' },
          h('div', { className: 'sao-set-label' }, '对话方案'),
          h(Seg, {
            value: normalizeScheme(prefs.scheme),
            /* v50：删掉 B（和 A 太像）与 D（实际只是收窄加竖线）；老值由 normalizeScheme 迁移 */
            options: [['native', '原生'], ['a', '任务HUD'], ['c', 'NPC对话框']],
            onChange: (v) => store.set({ scheme: v }),
          })),
        /* v53：深度思考显示 —— 只留两挡：咏唱条（替换，默认）/ 原生 */
        h('div', { className: 'sao-set-row' },
          h('div', { className: 'sao-set-label' }, '深度思考显示', h('small', null, '咏唱条 + 用时')),
          h(Seg, {
            value: normalizeChant(prefs.chant),
            options: [['replace', '咏唱条'], ['native', '原生']],
            onChange: (v) => store.set({ chant: v }),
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
        h(WallFxPanel, { prefs }),
        h('div', { className: 'sao-set-row' },
          h('div', { className: 'sao-set-label' }, '壁纸库', h('small', null, 'Wallpaper Engine')),
          h(WePicker, { wallId: prefs.weWall, dir: prefs.weDir })),
        h('div', { className: 'sao-set-row' },
          h('div', { className: 'sao-set-label' }, '本地壁纸', h('small', null, '非 Wallpaper Engine')),
          h(LocalWallpaper, { prefs })),
        h('div', { className: 'sao-set-row' },
          h('div', { className: 'sao-set-label' }, '界面材质', h('small', null, '窗口与面板')),
          h(Seg, {
            value: prefs.ui === 'clear' ? 'clear' : 'frost',
            options: [['frost', '磨砂半透明'], ['clear', '透明']],
            onChange: (v) => store.set({ ui: v }),
          })),
        /* v44：形态四选一（立刻生效；对比见 docs/v44-02-icon-forms.png） */
        h('div', { className: 'sao-set-row' },
          h('div', { className: 'sao-set-label' }, '主菜单形态', h('small', null, '圆环/断框/八边/导轨')),
          h(Seg, {
            value: normalizeMenuForm(prefs.menu) || 'bracket',
            options: [['sao', '罗盘环'], ['bracket', '断框'], ['octa', '八边'], ['rail', '导轨']],
            onChange: (v) => store.set({ menu: v }),
          })),
        h('div', { className: 'sao-set-row' },
          h('div', { className: 'sao-set-label' }, '浮窗切角', h('small', null, '左下角线条')),
          h(Seg, {
            value: prefs.chamfer || 'clean',
            options: [['clean', '净切'], ['double', '双斜线'], ['notch', '刻度切']],
            onChange: (v) => store.set({ chamfer: v }),
          })),
        h('div', { className: 'sao-set-row' },
          h('div', { className: 'sao-set-label' }, '浮窗模式'),
          h(Seg, {
            value: prefs.float === false ? 'off' : 'on',
            options: [['on', '开（可拖动）'], ['off', '关']],
            onChange: (v) => store.set({ float: v === 'on' }),
          })),
        h('div', { className: 'sao-set-row' },
          h('div', { className: 'sao-set-label' }, '记住窗口布局', h('small', null, '下次启动自动恢复')),
          h(Seg, {
            value: prefs.layoutRestore === false ? 'off' : 'on',
            options: [['on', '开'], ['off', '关']],
            onChange: (v) => store.set({ layoutRestore: v === 'on' }),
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
            value: prefs.danger === 'off' ? 'off' : 'auto',
            options: [['auto', '自动'], ['off', '关']],
            onChange: (v) => store.set({ danger: v }),
          })),
        h('div', { className: 'sao-set-row' },
          h('div', { className: 'sao-set-label' }, '音效'),
          h(Seg, {
            value: prefs.sound ? 'on' : 'off',
            options: [['on', '开'], ['off', '关']],
            onChange: (v) => store.set({ sound: v === 'on' }),
          })),
      )
    }

    /* ================================================================ *
     * 插件本体
     * ================================================================ */
    return {
      inject: ['slots'],
      apply(ctx) {
        // 0.5) v54：桌面版 0.3 的启动脚本兜底加载 —— 必须在挂载前尽早开始，
        //      会同步先铺白幕（若启动动画开启），再异步拉取 /startup?script=1。
        window.__saoStartupClearCover = clearStartupCover
        ctx.effect(() => {
          ensureStartupFallback()
          return () => {
            if (window.__saoStartupClearCover === clearStartupCover) delete window.__saoStartupClearCover
            clearStartupCover()
          }
        })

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
            document.documentElement.removeAttribute(SIDEBAR_MIN_ATTR)
          }
        })

        // 2) 素材：首次加载 + 偏好变化时重载
        ctx.effect(() => {
          let cancelled = false
          const run = async () => {
            await loadAssets()
            if (cancelled) return
            applyAssetVars()
          }
          void run()
          const unsubscribe = store.subscribe(() => { void run() })
          return () => { cancelled = true; unsubscribe() }
        })

        // 2.5) 壁纸 + UI 透明：加载元信息 → 写 html 属性/CSS 变量；停用复原
        //      v48：只有「来源 / 适配 / 开关」变了才重建层；亮度、倍速之类的
        //      效果偏好只走 applyWallpaperFx()，否则拖一次滑块视频就重启一次。
        ctx.effect(() => {
          let cancelled = false
          let lastSource = null
          let lastStructure = null
          let runSeq = 0

          const loadSource = async () => {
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
          }

          const run = async (first) => {
            const seq = ++runSeq
            const prefs = store.prefs
            const sourceKey = [prefs.weWall, prefs.wallpaper, prefs.weDir].join('|')
            if (first || sourceKey !== lastSource) {
              lastSource = sourceKey
              await loadSource()
              /* 连点两张壁纸时，慢的那次不要覆盖快的那次 */
              if (cancelled || seq !== runSeq) return
              lastStructure = null
            }
            if (cancelled || seq !== runSeq) return
            const structure = wallStructureKey()
            if (structure !== lastStructure) {
              lastStructure = structure
              applyWallpaper()
            } else {
              applyWallpaperFx()
              syncWallPlayback()
            }
          }

          void run(true)
          const unsubscribe = store.subscribe(() => { void run(false) })
          return () => {
            cancelled = true
            unsubscribe()
            if (wallSlideTimer) { window.clearInterval(wallSlideTimer); wallSlideTimer = 0 }
            clearWallpaper()
          }
        })

        // 2.52) Scene 渲染页的回报（ready / error）—— error 退回作者预览图
        ctx.effect(() => {
          window.addEventListener('message', handleSceneMessage)
          return () => window.removeEventListener('message', handleSceneMessage)
        })

        // 2.55) 壁纸省电：页面在后台时暂停视频解码 / Scene 渲染，回到前台继续
        ctx.effect(() => {
          const onVisibility = () => { syncWallPlayback() }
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

        // 3) 对话外观 + 深度思考咏唱条：只加/删 html 属性，样式由 SCHEME_CSS 负责（即时生效、可完全复原）
        ctx.effect(() => {
          applyScheme(store.prefs.scheme)
          applyChant(store.prefs.chant)
          const unsubscribe = store.subscribe((prefs) => {
            applyScheme(prefs.scheme)
            applyChant(prefs.chant)
          })
          return () => {
            unsubscribe()
            applyScheme('native')
            applyChant('native')
          }
        })

        // 3.1) v56：咏唱条模式下把重复的「深度求索中」去掉，只显示宿主动态用时。
        //      另存 data-sao-run 给 CSS ::after 覆盖，原 data-shimmer-text 一字不动，
        //      所以切回「原生」时宿主原句立即恢复。MutationObserver 由 rAF 节流。
        //      v57：同一个 rAF 里给 C 方案的同回合 seat 标 data-sao-cgroup（拼 NPC 卡片）。
        ctx.effect(() => {
          let scheduled = false
          let raf = 0
          const sync = () => {
            scheduled = false
            for (const row of document.querySelectorAll('[data-chat-running]')) {
              const host = row.lastElementChild
              const source = row.querySelector('[data-shimmer-text]')
              const raw = source !== null
                ? source.getAttribute('data-shimmer-text')
                : (host === null ? '' : host.textContent)
              const clean = runClockText(raw)
              if (host !== null && host.getAttribute('data-sao-run') !== clean) {
                host.setAttribute('data-sao-run', clean)
              }
            }
            syncCgroups()
          }
          const schedule = () => {
            if (scheduled) return
            scheduled = true
            raf = window.requestAnimationFrame(sync)
          }
          const mo = new MutationObserver(schedule)
          mo.observe(document.body, {
            childList: true,
            subtree: true,
            attributes: true,
            attributeFilter: ['data-shimmer-text'],
          })
          const unsubscribe = store.subscribe(schedule)
          schedule()
          return () => {
            unsubscribe()
            mo.disconnect()
            if (raf) window.cancelAnimationFrame(raf)
            document.querySelectorAll('[data-sao-run]').forEach((el) => el.removeAttribute('data-sao-run'))
            document.querySelectorAll('[data-sao-cgroup]').forEach((el) => el.removeAttribute('data-sao-cgroup'))
          }
        })

        // 3.5) v43：界面形态（主菜单 / 时钟 / 浮窗切角）—— 同样是 html 属性，
        //      改设置即时生效，卸载时三个属性一起摘掉，外观零残留。
        ctx.effect(() => {
          applySkin(store.prefs)
          const unsubscribe = store.subscribe((prefs) => applySkin(prefs))
          return () => {
            unsubscribe()
            clearSkin()
          }
        })

        // 4) 面板清单：从 sidebar.panellist 槽位读（第三方插件注册的面板也在这里）
        ctx.effect(() => {
          const slots = ctx.slots
          const sync = () => {
            let next = []
            try {
              /*
               * v54 / DSH 0.3：sidebar.panellist 支持同 id 的优先级覆盖
               * （dsh-market 用一个 priority=-1 的装饰条目接管原生「插件」图标）。
               * raw `entries()` 会把被覆盖的旧条目也返回，直接画就会出现
               * 两个「插件」+ 一个「插件市场」三个齿轮。entriesOfSlot() 才返回
               * 每个 id 的生效赢家；老宿主没有它时退回 entries()。
               */
              let raw = []
              if (typeof slots.entriesOfSlot === 'function') {
                raw = slots.entriesOfSlot('sidebar.panellist')
              } else if (typeof slots.entries === 'function') {
                raw = slots.entries('sidebar.panellist')
              }
              if (Array.isArray(raw)) {
                next = raw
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
          /* v49.2：会话重命名 —— 和宿主「重命名会话」同一条通道。
             sessions.using(id, { source:'workspaceOperation' }, ref => ref.binding.session.rename(title)) */
          renameSessionById = (sessionId, title) => {
            let svc
            try { svc = ctx.get('sessions') } catch { svc = undefined }
            if (!svc || typeof svc.using !== 'function') return Promise.resolve(false)
            try {
              return Promise.resolve(svc.using(
                sessionId,
                { source: 'workspaceOperation' },
                (reference) => reference.binding.session.rename(title),
              )).then((result) => !(result && result.ok === false), () => false)
            } catch {
              return Promise.resolve(false)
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
            renameSessionById = () => Promise.resolve(false)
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

        // 8) 账户余额：Host 的 /sao-ui-assets/balance 主动拉（API key 优先 / 账号兜底）
        //    首帧读一次，之后 60s 轮询；点余额数字走 ?refresh=1 强制穿透 Host 缓存。
        ctx.effect(() => {
          fetchBalance(false)
          const timer = window.setInterval(() => { fetchBalance(false) }, BALANCE_POLL_MS)
          return () => { window.clearInterval(timer) }
        }, 'sao-ui: account balance')

        // 9) 真实 HP：会话作用域里的不可见探针，读 contextPressure 投影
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
