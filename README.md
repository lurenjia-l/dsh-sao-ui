# dsh-sao-ui

把 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) Web 界面的左侧边栏换成《刀剑神域》风格：
一个 **SAO 主钮**，点开后展开级联圆钮菜单，条目与宿主原生左栏一一对应；再叠上壁纸层、HUD、浮窗窗框、
点击音效和一段 **Link Start** 启动画面。

**v0.1.3**：壁纸可实时渲染 Wallpaper Engine 的 **Scene / 视频 / 网页 / 图片 / 幻灯片**；
**12 张贴图、35 个音效与 SAOUI 字体全部随包内置**，装上即完整显示与发声，不再依赖本机 SAO Utils；
新装默认是**亮色主题**，设置里可切暗色；支持窗口布局自动记忆，助手消息末尾的操作栏与思考用时也融入 SAO 主题。
界面不显示内部开发版本号；素材/壁纸路由已接入 DSH 0.2.3+ 的 WebRoute 路由准入（`auth: 'required'`），
`package.json` 的 `engines.dsh` 限定为 `>=0.2.3`。

> 素材与版权：自 v52 起 `assets/` 内是打包的第三方素材（来源与作者见 [`assets/NOTICE.md`](assets/NOTICE.md)）。
> 本项目是非官方、非商业的粉丝项目，与 GPBeta、DeepSeek、Aniplex 等权利方均无隶属或背书关系。
> 唯一随包的第三方代码是 `vendor/webwallgl/`（MIT，随包一份 LICENSE）。

## 效果截图

主界面（v0.1.3，默认亮色主题）：SAO 主钮与级联菜单、工作区 / 会话浮窗、文件 / 任务 / Git / 侧边对话面板、
壁纸底图、左下 HUD 与右侧栏同屏。

![dsh-sao-ui 主界面：SAO 主钮、级联菜单、浮动窗口、壁纸与 HUD](screenshots/01-interface-overview.jpg)

| 设置：启动动画与语音 | 设置：明暗主题与壁纸库 |
| --- | --- |
| ![启动动画 / 启动语音 / 加载音效 / 对话方案](screenshots/02-settings-launch.jpg) | ![明暗主题 / 壁纸适配 / Wallpaper Engine 壁纸库](screenshots/03-settings-wallpaper.jpg) |

| 设置：主菜单形态与浮窗切角 | HUD：上下文 / 缓存命中率 / 余额 |
| --- | --- |
| ![界面材质 / 主菜单形态 / 浮窗切角 / 窗口布局记忆](screenshots/04-settings-appearance.jpg) | ![HUD：上下文、LV、缓存命中率与余额](screenshots/05-hud.jpg) |

> 截图均为实机运行效果。`screenshots.json` 是插件市场详情页使用的截图清单（按顺序展示，第一张为主封面）。

## 亮点

| 能力 | 说明 |
| --- | --- |
| **左侧边栏视觉接管** | 原生左栏隐藏（DOM 与布局保留），换成 SAO 主钮 + 级联菜单；条目从 `sidebar.panellist` 槽位**实时读取**（v54 起按优先级只取生效条目，插件入口不再重复），点击走 `ctx.layout.selectPanel(id)` 驱动原生切换。 |
| **界面形态（v43.2）** | 主菜单四套形态：罗盘环（SAO）/ 切角块（死亡搁浅）/ 六角核（赛博 HUD）/ 数据导轨（终端）；浮窗切角三套：净切 / 双斜线 / 刻度切。即时生效，卸载时一起摘掉。 |
| **壁纸真渲染（v48）** | 壁纸库列出本机创意工坊全部壁纸：`video` 用原生 `<video>` 播（Range/206 流式、可 seek、可调倍速）、`scene` 由 **WebWallGL 实时渲染**（WebGL2）、`web` 在跨源沙箱 iframe 里真跑、图片项目按 WE 的 `imageswitchtimes` 轮播；失败退回作者预览图，不黑屏。 |
| **画面与播放效果** | 亮度 / 对比度 / 饱和度 / 色相 / 画面模糊 / 不透明度 / 缩放 / 取景偏移 / 水平翻转 / 视频倍速 / 壁纸音轨 / 场景帧率（15 或 30）/ 后台暂停。全部即时生效，改滑块**不会重载视频**。 |
| **随包素材（v50–v52）** | `assets/images/` 12 张贴图、`assets/audio/` 35 个音效（33 主题 + 2 程序）、`assets/fonts/SAOUI-Regular.otf`，经 Host `/asset?src=bundled` 与 `/font` 从包内下发；缺失时退回纯 CSS / 静音 / 系统字体。 |
| **Link Start 启动画面** | 页面打开时白底 + 彩色光条掠过镜头，约 4.7 秒收掉；自研 WebGL；v50 起语音与下潜音效随包；v54 起等首屏挂载完成再播、可自适应降画质，Host 注入失败时客户端自带兜底加载。 |
| **HUD 与任务条（v41）** | 第一行 = 剩余上下文（`contextPressure`，右侧 `已用/窗口`）+ LV = 对话次数；第二行 = 缓存命中率 + 账户余额（赠金放 tooltip）。对话顶部一条 SAO 任务条按 `todos` 投影渲染；无数据时显示 `—`。 |
| **浮窗化 + 窗口布局记忆（v54）** | 会话窗、右栏、设置窗、全局面板、工作区窗都能拖、能缩、能收起；v54 起自动记住打开 / 收起状态与位置大小，刷新或重启后恢复；v54.5–v54.13 针对多浮窗 + Git 变更树的卡顿做了优化，拖动跟手。 |
| **工作区窗与会话右键（v49.2 / v49.4）** | 点一级「工作区」按钮即弹出浮动窗口（左侧工作区含已归档、右侧会话），窗口里点会话不自动关闭；会话行右键可**重命名 / 归档 / 恢复**。 |
| **助手收尾与思考用时（v53 / v55–v59）** | 助手消息末尾的**原生**操作按钮（复制、赞/踩、上下文跳转、朗读、分支、用量、时钟）保持原生样式与逻辑，只在上方补 DSH 同款 0.5px 细线；NPC 对话框下把完成用时、输出与收尾操作栏拼成同一张卡片（v57）并提高对比色（v58）；最后一个已完成回合的收尾栏常显（v59）。深度思考显示为紫色咏唱条：`THINK` 徽章 + 用时 + 流光（v53），可切回原生。 |
| **对话外观两方案** | 原生（默认）/ 任务HUD / NPC对话框（v50 删掉 B 任务日志与 D 双栏），纯视觉变换 + 少量分组标记，不改消息渲染结构。 |
| **音效** | 15 个动作各配一个音效（点击 / 展开收起 / 开合面板 / 窗口收放还原关闭 / 新建 / 归档 / 应用），另有「对话执行完成」与「需要你做选择」两个事件音；全部随包。 |

完整功能清单、每个版本的改动原因和已知限制都在 [`docs/DETAIL.md`](docs/DETAIL.md) 里（500 多行）；
壁纸这块的实现与边界单独写在 [`docs/WALLPAPER-COMPAT.md`](docs/WALLPAPER-COMPAT.md)。

## 环境要求

- **DeepSeek Harness Web 客户端 `>=0.2.3`**（`engines.dsh: ">=0.2.3"`；在 0.3.0-rc.4 桌面版上验证）。
  0.2.3 之前的宿主会忽略 WebRoute 的 `auth` 字段，因此不再支持安装到这些版本。
- **Windows** 用起来最完整：Wallpaper Engine 唤起、原生「应用 / 编辑」菜单、SAO 时钟这些依赖本机路径与 Electron 主进程；非 Windows 下这几项会自动隐藏或退化，界面本体照常。
- **Scene 壁纸需要 WebGL2**（现代 Chromium 默认满足）。没有 WebGL2 或显卡驱动被禁时，Scene 自动走静帧，不黑屏。
- 内置素材已让插件可以独立运行；以下为**可选**：
  - Wallpaper Engine（创意工坊壁纸库，`appid 431960`）
  - 本地图片壁纸（设置里填绝对路径）

## 安装

插件是标准的 DSH bundle 包：`package.json` 里有 `dsh.bundle.patch` 指向自带的 `cordis.patch.yml`，
装上后 DSH 会套用那一层补丁，把插件行插进 loader。

**方式 A：本地目录 / git**

在你要用的那个 profile 的 `package.json`（例如 `~/.dsh/profiles/web/package.json`）里加依赖，
并把它列进 `dsh.profile.bundles`：

```json
{
  "name": "dsh-profile-web",
  "private": true,
  "dependencies": {
    "dsh-sao-ui": "file:../dsh-sao-ui"
  },
  "dsh": {
    "profile": {
      "bundles": [
        "@deepseek-ai/dsh-base",
        "@deepseek-ai/dsh-web-app",
        "dsh-sao-ui"
      ]
    }
  }
}
```

想从 GitHub 直接装就把依赖值换成 `"github:lurenjia-l/dsh-sao-ui"`。

**方式 B：打包后安装**

```sh
git clone https://github.com/lurenjia-l/dsh-sao-ui.git
cd dsh-sao-ui
npm pack            # 产出 dsh-sao-ui-0.1.3.tgz（约 9MB），再用 DSH 的插件管理装这个包
```

装完**重启 DSH**（Host 侧要重新加载路由与回环媒体源），再刷新页面：左侧应该出现 SAO 主钮。
卸载就是删掉依赖与 `bundles` 里那一项，重启 —— 插件卸载时会把回环端口和注入的启动脚本一起收掉。

## 配置

配置项在 `cordis.patch.yml` 的 `config` 下，全部可留空（留空 = 自动探测 / 默认值）。
装好之后跑起来的那份配置由 profile 的补丁层决定，改完重启生效；
**日常调整不用动这里**，设置窗（左下「设置」→ 二级菜单 →「SAO 界面皮肤」）里能改的都在那里。

| 字段 | 默认 | 作用 |
| --- | --- | --- |
| `wallpaperEngineDir` | `''` | Wallpaper Engine 创意工坊库根（`...\steamapps\workshop\content\431960`）。留空从 Steam `libraryfolders.vdf` 逐个库试。 |
| `wallpaperEnginePath` | `''` | `wallpaper64.exe` 路径，「用 Wallpaper Engine 播放这张」靠它开弹窗逐帧渲染。留空从 Steam 库推导。 |
| `webwallglPath` | `''` | Scene 实时渲染引擎。留空按「随包副本 → 已安装的 `webwallgl` npm 包」找；想换新版就填引擎 `.js` 或包目录的绝对路径。 |
| `wallpaperPath` | `''` | 本地图片壁纸的绝对路径；与「壁纸库」二选一。留空 = 未设置（不再自动探测测试壁纸）。 |
| `startup` | `true` | 是否注入 Link Start 启动画面（关掉就完全不注入）。 |
| `startupVoice` | `'SAO.Kirito'` | 启动语音 id：`SAO.Kirito` / `SAO.Asuna` / `ALO.Kirito` / `ALO.Asuna` / `ALO.Leafa` / `GGO.Kirito` / `GGO.Kirito2` / `GGO.Sinon` / `GGO.Sinon2` / `none`。 |
| `startupSfx` | `'SAO.NerveGear'` | 下潜 / 加载音效 id：`SAO.NerveGear` / `ALO.NerveGear` / `ALO.AmuSphere` / `GGO.AmuSphere` / `none`。 |
| `startupSfxDelay` | `620` | 加载音效比动画起点晚多少毫秒（默认等「Link Start!」说完）。 |
| `startupVolume` | `0.7` | 启动音量 0–1（语音与音效共用）。 |

v52 起素材全部随包，不再有 `assetsDir` / `appSoundsDir` / `fontPath` 这些配置项。
壁纸媒体一律按 `id` 取，**客户端不能传路径**（`id=../../x` 一律 400）。

## 素材出处与鸣谢

完整的逐文件清单在 [`assets/NOTICE.md`](assets/NOTICE.md)，摘要：

- **SAO Utils 2: Progressive**（作者 GPBeta，<https://www.gpbeta.com/>）的 SAO 主题包 `com.gpbeta.theme.sao`：
  12 张贴图（`assets/images/Images/etc/`）、33 个主题音效（`Feedback.*` / `Popup.*` / `Dismiss.*` / `Notify.*` /
  `Ready.*` / `LinkStart.*` / `Startup.*`，`assets/audio/Sounds/`）与 `SAOUI-Regular.otf`（`assets/fonts/`）。
  其中 `LinkStart.*.wav` 是《刀剑神域》动画原声；字体源自粉丝项目 **The SAO Font Project**。
- **SAO Utils 2** 程序自带音效：`ProgramStart.wav`、`PopupPanel.wav`（`assets/audio/Sounds/`）。
- **插件头像** `icon.png` / `icon.svg`：亚丝娜插画，由用户提供的图片缩放而来，版权归动画制作方 / Aniplex。
- **WebWallGL**（[oneincase/webwallgl](https://github.com/oneincase/webwallgl) v3.1.1，**MIT**）：
  `vendor/webwallgl/`，上游的 UMD 构建副本，只被 `lib/scene-engine.js` 用来渲染 Scene 壁纸。
- **Wallpaper Engine 壁纸**（含创意工坊预览图与 `scene.pkg`）**不在包内**：它们是使用者自己电脑上的内容，
  运行时只读、不复制、不上传；版权归各创意工坊作者。
- 插件自身代码以 **MIT** 发布（见 [LICENSE](LICENSE)）。
- 上述贴图、音效、语音、字体与头像的版权归各自原作者；本项目是非官方、非营利的粉丝项目，
  没有获得这些素材的额外授权，也不对它们声明任何许可证；与 GPBeta、DeepSeek、Aniplex、角川均无隶属或背书关系。
- 素材授权状态变化时，以 [`assets/NOTICE.md`](assets/NOTICE.md) 为准。

## 目录结构

```
dsh-sao-ui/
├── package.json            # dsh.bundle.patch + dsh.client（platform: web）+ exports/files
├── cordis.patch.yml        # 插入插件行 + 全部配置项与注释
├── index.js                # Host：随包素材/字体路由、启动脚本注入、壁纸库、带素材清单
├── startup.js              # Link Start 启动画面（注入 index.html 的 <head> + 客户端兜底）
├── client.js               # Client：整个界面（菜单、HUD、浮窗、壁纸层、设置窗、效果面板、对话收尾）
├── lib/
│   ├── whitelist.js        # 随包素材白名单（静态清单，可单测）
│   ├── image-manifest.js   # 12 张随包贴图清单
│   ├── audio-manifest.js   # 35 条随包音效清单
│   ├── wallpaper-engine.js # 创意工坊扫库（video/scene/web/image/幻灯片）、回环媒体源、Range/206
│   ├── scene-engine.js     # WebWallGL 定位顺序与降级
│   ├── scene-page/         # Scene 渲染页（沙箱 iframe 里加载，postMessage 协议）
│   └── media-size.js       # 从文件头读真实像素 / 视频宽高（不靠缩略图）
├── assets/
│   ├── NOTICE.md           # 素材出处、作者与版权声明（鸣谢）
│   ├── images/             # 12 张贴图（约 56KB）
│   ├── audio/              # 35 个 wav（约 9.4MB）
│   └── fonts/              # SAOUI-Regular.otf（约 89KB）
├── vendor/webwallgl/       # 第三方 MIT 引擎副本（含 LICENSE 与来源说明）
├── locale/{zh,en}.json     # 插件详情页文案
├── icon.png / icon.svg     # 插件头像（亚丝娜），版权见 assets/NOTICE.md
├── screenshots.json        # 插件市场截图清单（第一张为主封面）
├── screenshots/            # 5 张实机效果截图（README 与插件市场共用）
├── docs/
│   ├── DETAIL.md           # 完整功能、用法、设置项与已知限制
│   ├── WALLPAPER-COMPAT.md # 壁纸兼容（v48）的来龙去脉与边界
│   ├── preview-v43-board.html # 界面形态对照页（样式抽自 client.js）
│   └── sound-audition.html    # 音效试听（在装好的 DSH 页面里打开才有素材）
├── scripts/verify-client-render.mjs # 桩 DOM 里真跑 client.js 的自检（不随 npm 包发布）
└── test/                   # node:test 自检（不随 npm 包发布）
```

## 开发与自检

```sh
npm test                    # node:test：随包素材清单、Host 路由、启动注入、音效、壁纸库、Scene 引擎、v54–v59 交互
npm run pack-check          # 包合规：JSON 可解析、随包音频 35 / 贴图 12 / 字体 1、files 清单与实际一致
npm run verify:client       # 桩 React/DOM 里把 client.js 真加载一遍（9629 行，257 项断言）
```

`pack-check` 会核对 `assets/` 的数量与允许范围（只允许 `assets/audio/Sounds/*.wav`、
`assets/images/Images/etc/*.png`、`assets/fonts/*.otf`），改代码时别破坏它。
命名声明见 [`dsh-plugin.naming.json`](dsh-plugin.naming.json)。

## 已知限制

- **Scene 不是逐帧等价**：WebWallGL 是社区实现，WE 官方 effect 里按名引用的公共贴图走**程序化近似**。
  要逐帧一致，可在 Wallpaper Engine 里直接打开该壁纸。
- **不做转码**：浏览器解不了的编码（部分 HEVC / AV1）会 `error` 后降级为预览图。
- **`application` 类**壁纸会列出但没有可播放媒体，只能交给 WE 本体。
- **网页类壁纸吃不到鼠标**（背景层 `pointer-events:none`）。
- **依赖宿主 DOM 结构定位原生边栏**，DSH 升级后可能需要更新选择器（集中维护在 `client.js` 的选择器常量区）；
  对话两方案与 v55–v59 收尾细线依赖 `data-chat-*`、`[data-turn-tail]`、`[data-clock="end"]` 等属性，
  改名后可能局部失效，按钮本身仍保持原生可用。
- **只在 Windows 上做了完整验证**；macOS / Linux 下壁纸、WE、原生菜单入口会降级，界面本体可用。
- **启动语音可能被浏览器自动播放策略拦住**，那时动画静音播放，其他不受影响。
- 工作区提供浏览 / 打开 / 新建 / 右键重命名、归档、恢复 / 搜索，**不提供**工作区置顶、工作区重命名、拖拽排序。
- 窗口布局记忆保存打开与收起状态、位置大小，不含会话草稿、输入框内容或临时页签。
- 包内素材被裁剪时血条、时钟切纯 CSS 形态，字体退回系统字体 —— 功能不缺，只是观感下降。
- Scene 默认 30fps（可切 15）；4K 视频解码成本高，可换 1080p 源。

## 更新记录

| 版本 | 内容 |
| --- | --- |
| **0.1.3** | 工作区会话排序与 DSH 原生工作区默认一致：按 `updatedAt` 降序（最近更新；正在运行的会话随活动刷新排到最前），时间相同按 id 升序，当前空白会话固定第一；新增 `test/session-order.test.mjs`。 |
| 0.1.2 | 新装默认亮色主题；界面不再显示内部版本号（RIGHTBAR / 设置窗口副标题 / 关于卡）；素材与壁纸路由接入 DSH 0.2.3+ 的 WebRoute 准入（`auth: 'required'` + fail-closed peer 检查），`engines.dsh` 限定 `>=0.2.3`；新增路由准入与默认值测试。 |
| 0.1.1 | 首个公开发布版本（内部开发走到 v59）。v50–v59：贴图 / 音效 / 字体全部随包（v50–v52）；启动脚本客户端兜底；深度思考咏唱条（v53）；窗口布局自动记忆与多浮窗性能优化（v54）；助手收尾原生操作栏 + 思考用时融进主题（v55–v59）；对话方案精简为原生 / 任务HUD / NPC对话框（v50）；工作区点击弹窗与会话右键重命名 / 归档（v49.2 / v49.4）；新头像（v54.4）。 |
| 2.0.0（开发阶段提交） | v40–v48：Scene 壁纸实时渲染（随包 WebWallGL）、图片项目 / 幻灯片、画面与播放效果面板、界面形态四套 + 浮窗切角三套、时钟改 CSS 底板、HUD 两行版式、工作区浮动窗口。 |
| 1.4.0（开发阶段提交） | v34–v39：Link Start 启动画面、按动作分开的点击音效、两个事件音、Wallpaper Engine 壁纸库、壁纸适配与真实分辨率、网页类壁纸真渲染。 |
| 1.0.0（开发阶段提交） | v28–v33：SAO 主钮 + 级联菜单接管左栏、HUD、壁纸层、浮窗模式、窗口收起与还原。 |

## 致谢

- [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) —— 宿主插件体系与稳定的槽位 / 数据契约。
- **GPBeta** 的 [SAO Utils 2: Progressive](https://store.steampowered.com/app/2247120/) —— 视觉参考与主题素材来源。
- **The SAO Font Project** —— SAOUI 字体。
- [oneincase/webwallgl](https://github.com/oneincase/webwallgl) —— 浏览器里的 Wallpaper Engine Scene 渲染器（MIT）。
- 《Sword Art Online》© 川原砾 / abec / Aniplex。
