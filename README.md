# dsh-sao-ui

把 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) Web 界面的左侧边栏换成《刀剑神域》风格：
一个 **SAO 主钮**，点开后展开级联圆钮菜单，条目与宿主原生左栏一一对应；再叠上壁纸层、HUD、浮窗窗框、
点击音效和一段 **Link Start** 启动画面。

> **插件包里没有一个图片、字体或音频文件。** 贴图、SAOUI 字体、语音与音效全部在你本机运行时读取
> （SAO Utils 2 主题包 / Wallpaper Engine 创意工坊），由宿主只下发给本机页面。想让它长得像模像样，
> 你本机得装着 [SAO Utils 2](https://www.gpbeta.com/) 和 `com.gpbeta.theme.sao` 主题包；
> 没有也能用，只是血条和时钟会退成纯 CSS 形态。

## 亮点

| 能力 | 说明 |
| --- | --- |
| **左侧边栏视觉接管** | 原生左栏隐藏（DOM 与布局保留），换成 SAO 主钮 + 级联菜单；条目从 `sidebar.panellist` 槽位**实时读取**，第三方插件注册的面板也会自动出现，点击走 `ctx.layout.selectPanel(id)` 驱动原生切换。 |
| **Link Start 启动画面** | 页面打开时白底 + 彩色光条掠过镜头，约 4.7 秒收掉；自研 WebGL，注入在 `<head>`（不会先闪白帧），可选角色语音与下潜音效，点一下 / Esc 跳过。 |
| **壁纸库 + 真渲染** | 直接列出本机 Wallpaper Engine 创意工坊的壁纸：`video` 类用 mp4 真播（HTTP Range 流式、可 seek），`Web` 类在跨源沙箱 iframe 里真跑，`scene` / `application` 类交给 Wallpaper Engine 本体开弹窗渲染。 |
| **HUD 与任务条** | HP 条 = 剩余上下文（`contextPressure`）、LV = 对话次数、余额槽 = 缓存命中率，没有数据就显示 `—`；对话顶部一条 SAO 任务条按 `todos` 投影渲染。 |
| **浮窗化** | 会话窗、右栏、设置窗、全局面板都能拖、能缩、能收起、能一键 `⟲` 还原；右栏页签可以拖出来变成独立浮窗，再拖回去。 |
| **外观四方案 + 明暗主题** | 对话外观「原生 / A 任务 HUD / B 任务日志 / C NPC 对话框 / D 双栏」纯 CSS 切换；明暗主题控制整个界面（不只左栏），左侧一条渐变压暗精确停在原生栏右边界。 |
| **音效** | 点击 / 展开收起 / 开合面板 / 窗口收放还原关闭 / 新建 / 归档 / 应用，共 15 个动作各配一个音效；另有「对话执行完成」与「需要你做选择」两个事件音。 |

完整功能清单、每个版本的改动原因和踩过的坑都在 [`docs/DETAIL.md`](docs/DETAIL.md) 里（40 多个功能点，写得比较细）。

## 环境要求

- **DeepSeek Harness 0.2.x**（Web 客户端，`dsh web` 起的那套界面），插件同时声明 Host 侧路由与 Web 客户端。
- **Windows** 用起来最完整：素材自动探测、Wallpaper Engine 唤起、原生「应用 / 编辑」菜单、SAO 时钟这些依赖本机路径与 Electron 主进程；非 Windows 下这几项会自动隐藏或退化，界面本体照常。
- 可选素材：
  - `SAO Utils 2` + 主题包 `Packages\com.gpbeta.theme.sao`（贴图 / 字体 / 语音）
  - `SAO Utils 2\Sounds\`（`ProgramStart.wav` / `PopupPanel.wav` 两个程序自带音效）
  - Wallpaper Engine（创意工坊壁纸库，`appid 431960`）

  以上都可以不装，也可以装在任何盘 —— 路径自动探测失败时，在配置或设置页里手填即可。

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
npm pack            # 产出 dsh-sao-ui-1.4.0.tgz，再用 DSH 的插件管理装这个包
```

装完**重启 DSH**（Host 侧要重新加载路由），再刷新页面：左侧应该出现 SAO 主钮。
卸载就是删掉依赖与 `bundles` 里那一项，重启。

## 配置

配置项在 `cordis.patch.yml` 的 `config` 下，全部可留空（留空 = 自动探测）。
装好之后跑起来的那份配置由 profile 的补丁层决定，改完重启生效；
**日常调整不用动这里**，设置窗（左下「设置」→ 二级菜单 →「SAO 界面皮肤」）里能改的都在那里。

| 字段 | 默认 | 作用 |
| --- | --- | --- |
| `assetsDir` | `''` | SAO Utils 主题包根目录（`...\Packages\com.gpbeta.theme.sao`）。留空自动探测 `E:\SteamLibrary\...`。 |
| `appSoundsDir` | `''` | 第二条素材根：`SAO Utils 2\Sounds`（`ProgramStart.wav`、`PopupPanel.wav`）。留空从 `assetsDir` 往上两级推导。 |
| `wallpaperEngineDir` | `''` | Wallpaper Engine 创意工坊库根（`...\steamapps\workshop\content\431960`）。留空从 Steam `libraryfolders.vdf` 逐个库试。 |
| `wallpaperEnginePath` | `''` | `wallpaper64.exe` 路径，`scene` / `application` 类壁纸靠它唤起本体渲染。留空从 Steam 库推导。 |
| `wallpaperPath` | `''` | 单张图片壁纸的绝对路径；与「壁纸库」二选一。 |
| `fontPath` | `''` | `SAOUI-Regular.otf` 路径。留空从主题包根往上两级找 `Fonts/`。 |
| `startup` | `true` | 是否注入 Link Start 启动画面（关掉就完全不注入）。 |
| `startupVoice` | `'SAO.Kirito'` | 启动语音 id：`SAO.Kirito` / `SAO.Asuna` / `ALO.Kirito` / `ALO.Asuna` / `ALO.Leafa` / `GGO.Kirito` / `GGO.Kirito2` / `GGO.Sinon` / `GGO.Sinon2` / `none`。 |
| `startupSfx` | `'SAO.NerveGear'` | 下潜 / 加载音效 id：`SAO.NerveGear` / `ALO.NerveGear` / `ALO.AmuSphere` / `GGO.AmuSphere` / `none`。 |
| `startupSfxDelay` | `620` | 加载音效比动画起点晚多少毫秒（默认等「Link Start!」说完）。 |
| `startupVolume` | `0.7` | 启动音量 0–1（语音与音效共用）。 |

素材白名单、单文件大小上限（图片 512KB / 音频 2MB）和路径越界防护都在 `lib/whitelist.js` 里，
想换素材先看那儿。

## 素材与授权

- **插件代码：MIT**（见 [LICENSE](LICENSE)）。
- **贴图 / 字体 / 语音 / 音效：不随本插件分发。** 运行时从你本机的 SAO Utils 2 主题包与程序目录读取，
  由 Host 通过 `/sao-ui-assets` 前缀路由下发给同源页面；单文件限额、总量限额、路径白名单、拒绝 `..` 与绝对路径。
- **Wallpaper Engine 壁纸**（含创意工坊预览图）是你自己的本机内容：只读、不复制、不打包、不上传；
  壁纸版权归原作者，遵守创意工坊条目的使用约定。
- 《刀剑神域》商标与角色版权归 **Aniplex / 角川**；SAO Utils 2 版权归 **GPBeta**。
  本插件是**非官方粉丝项目**，与上述各方均无隶属或背书关系，不含任何原程序代码、不做反汇编、不碰 DLL。
- `/sao-ui-assets` 只监听本机回环，但**不走页面鉴权** —— 不要把本机端口暴露到公网。

## 目录结构

```
dsh-sao-ui/
├── package.json            # dsh.bundle.patch + dsh.client（platform: web）+ exports/files
├── cordis.patch.yml        # 插入插件行 + 全部配置项与注释
├── index.js                # Host：素材路由、白名单、自动探测、启动脚本注入、壁纸库
├── startup.js              # Link Start 启动画面（被注入到 index.html 的 <head>）
├── client.js               # Client：整个界面（菜单、HUD、浮窗、壁纸层、设置窗）
├── lib/
│   ├── whitelist.js        # 纯函数白名单 + 大小闸门（可单测）
│   ├── wallpaper-engine.js # 创意工坊扫描、video 流式下发、Web 类沙箱、scene 唤起
│   └── media-size.js       # 从文件头读真实像素 / 视频宽高（不靠缩略图）
├── locale/{zh,en}.json     # 插件详情页文案
├── icon.svg                # 原创几何图标（不含任何既有商标美术）
├── docs/DETAIL.md          # 完整功能与限制说明
└── test/                   # node:test 自检（不随 npm 包发布）
```

## 开发与自检

```sh
npm test                    # 7 个 node:test 文件：白名单、尺寸嗅探、Host 路由、启动注入、音效、壁纸库
node test/pack-check.mjs .  # 包合规：JSON 可解析、files 清单与实际一致、无第三方素材
```

`pack-check` 会走一遍包目录，确认没有任何 `png/jpg/wav/otf` —— 这是本仓库的硬约束，改代码时别破坏它。
命名声明见 [`dsh-plugin.naming.json`](dsh-plugin.naming.json)。

## 已知限制

- **依赖宿主 DOM 结构定位原生边栏**，DSH 大版本升级后可能需要更新选择器（集中维护在 `client.js` 的选择器常量区）。
  对话外观四方案用的是 `data-chat-*` 属性，属性改名就整体失效（选「原生」不受影响）。
- **只在 Windows 上做了完整验证**；macOS / Linux 下壁纸、WE、原生菜单入口会降级，界面本体可用。
- **启动语音可能被浏览器自动播放策略拦住**，那时动画静音播放，其他不受影响。
- 工作区级联提供浏览 / 打开 / 新建 / 右键归档 / 恢复 / 搜索，**不提供**置顶、重命名、拖拽排序。
- `scene` / `application` 类壁纸网页里不可能逐帧还原，只能交给 Wallpaper Engine 本体开弹窗。
- 没有素材目录时血条、时钟切纯 CSS 形态 —— 功能不缺，只是观感下降。

## 致谢

- [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) —— 宿主插件体系与稳定的 `data-composer-*` / 槽位契约。
- **GPBeta** 的 SAO Utils 2 主题包 —— 视觉参考与（本机）素材来源。
- 《Sword Art Online》© 川原砾 / abec / Aniplex。
