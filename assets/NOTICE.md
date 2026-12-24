# 素材出处与鸣谢

本插件（`dsh-sao-ui`）是非官方、非营利的《刀剑神域》风格粉丝皮肤。
v52 起，界面所需的中性贴图、音效与字体随插件打包在 `assets/` 中，**不是本项目原创**：
下面逐项写明每个文件的出处，版权归各自原作者所有。

## 1. SAO Utils 2 主题包 `com.gpbeta.theme.sao`（GPBeta）

来源：Windows 桌面美化工具 **SAO Utils 2: Progressive**（作者 GPBeta，官方网站 <https://www.gpbeta.com/>，
Steam 商品页可免费获取，软件注明「请勿用于商业用途」）。
本插件中的以下文件取自其主题包 `SAO Utils 2\Packages\com.gpbeta.theme.sao\`，文件名与目录层级保持不变：

| 插件内位置 | 数量 / 体积 | 文件名 | 用途 |
| --- | --- | --- | --- |
| `assets/images/Images/etc/` | 12 张 PNG，约 56 KB | `hp-main.png`、`hp-bar-green/yellow/red/mask.png`、`hp-extra.png`、`hp-extra-bar-green/yellow/red.png`、`clock-bg.png`、`info.png`、`panel.png` | 血条、时钟底板、角色状态浮板（`info` / `panel` 保留在清单中，本版不渲染） |
| `assets/audio/Sounds/` | 33 个 WAV | `Feedback.*`（点击）、`Popup.*`（展开 / 面板 / 菜单）、`Dismiss.*`、`Notify.*`、`Ready.*`、`LinkStart.<角色>.wav`（9 条启动语音）、`Startup.<id>.wav`（4 条下潜 / 加载音效） | 点击、开合、窗口操作、归档 / 恢复、启动画面语音与加载音效 |
| `assets/fonts/SAOUI-Regular.otf` | 1 个字体，约 89 KB | `SAOUI-Regular.otf` | 时钟、血条与窗框标题用的拉丁字体；缺失时退回系统字体 |

其中：

- `LinkStart.*.wav` 的启动语音是《刀剑神域》动画原声（桐人、亚丝娜、莉法、诗乃等角色）。
- `SAOUI-Regular.otf` 源自粉丝项目 **The SAO Font Project**（deviantart），经 SAO Utils 2 的 `Fonts\` 分发。
- 主题包自带的 `LICENSE.GPGPL` 的原文说明它覆盖的是包内的 **codes**（QML 代码）；本次随包的贴图、音效与字体不在该许可的明确范围内，版权仍归原权利方。

## 2. SAO Utils 2 程序目录 `Sounds\`

| 插件内文件 | 用途 | 原路径 |
| --- | --- | --- |
| `assets/audio/Sounds/ProgramStart.wav` | 对话执行完成时的下潜音（约 4.1 s，音量压到 14%） | `SAO Utils 2\Sounds\ProgramStart.wav` |
| `assets/audio/Sounds/PopupPanel.wav` | 需要用户做选择时的提示音（约 0.93 s） | `SAO Utils 2\Sounds\PopupPanel.wav` |

## 3. 插件头像

`icon.png`（256×256，圆角透明边）与内嵌同一张图的 `icon.svg`：亚丝娜的动画插画，
由用户提供的 1077×1077 图片缩放而来（未裁构图），版权归《刀剑神域》动画制作方 / Aniplex 所有。

## 4. 第三方代码

| 组件 | 版本 | 许可 | 版权 | 位置 |
| --- | --- | --- | --- | --- |
| WebWallGL（<https://github.com/oneincase/webwallgl>） | 3.1.1 | MIT | © oneincase `<462534624@qq.com>` | `vendor/webwallgl/`，附 `LICENSE` 与上游说明 |

## 5. 不随包的素材

Wallpaper Engine 创意工坊壁纸（`scene.pkg`、预览图、视频、图片项目）是使用者自己电脑上的内容，
插件只在运行时从本机读取，不复制、不放进 `assets/`、不上传。壁纸版权归各创意工坊作者，
使用时请遵守对应条目的约定。

## 6. 鸣谢

- **GPBeta** —— [SAO Utils 2: Progressive](https://store.steampowered.com/app/2247120/)：本插件的视觉参考，
  以及贴图、主题音效、启动语音与 SAOUI 字体的来源。
- **The SAO Font Project** —— `SAOUI-Regular.otf` 的原始字体项目。
- **oneincase** —— [WebWallGL](https://github.com/oneincase/webwallgl)：浏览器里的 Wallpaper Engine Scene 渲染器（MIT）。
- **DeepSeek Harness** —— 插件宿主与稳定的 UI 槽位 / 数据契约。
- **《Sword Art Online》** © 川原砾 / abec / Aniplex —— 主题灵感来源。

## 7. 版权与使用

- 插件自身代码以 **MIT** 许可发布（见仓库根目录 `LICENSE`）。
- 上述贴图、音效、语音、字体与头像的版权归各自原作者；
  **本项目没有获得这些素材的额外授权，也不对它们声明任何许可证**。
- 本项目是免费、非商业的粉丝项目，与 GPBeta、DeepSeek、Aniplex、角川等权利方均无隶属或背书关系。
- 如有权利方希望移除或调整某份素材，请通过仓库 issues 联系，我们会尽快处理。
