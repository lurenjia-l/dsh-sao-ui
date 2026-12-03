# WebWallGL（随包副本）

本目录是开源库 **WebWallGL** 的浏览器构建产物副本，用于在 DSH 页面里**实时渲染
Wallpaper Engine 的 Scene 壁纸**（`scene.pkg` / 松散 `scene.json` 工程）。

- 上游：<https://github.com/oneincase/webwallgl>
- 版本：**3.1.1**（2026 年随 `dsh-plugin-wallpaper-engine@1.5.1` 的依赖一并取得）
- 许可：MIT（见同目录 `LICENSE`，版权归 `oneincase <462534624@qq.com>`）
- 文件：`webwallgl.global.min.js` —— 上游 `files` 中的 UMD 全局构建（1.1 MB），
  暴露 `globalThis.WebWallGL`，本插件只调用 `createScene` / `httpSource` 两个导出。
- 未随包：上游 `imgs/`（演示用图片）与 `mediabunny` 运行时依赖。

## 为什么随包

插件需要在不安装其它插件（例如 `dsh-plugin-wallpaper-engine`）的机器上也能渲染
Scene 壁纸。运行时的解析顺序（见 `lib/scene-engine.js`）是：

1. 插件配置 `webwallglPath`（文件或目录，便于换新版）
2. 环境变量 `DSH_SAO_WEBWALLGL`
3. **本目录**
4. 已安装的 `webwallgl` npm 包（含 `dsh-plugin-wallpaper-engine` 的同级依赖）

因此这里只是一份**兜底副本**；想升级时把同名文件替换掉即可（MIT 允许再分发，
但请保留 `LICENSE`）。

## 它不是 Wallpaper Engine 本身

WebWallGL 是社区实现：它真的解析 `scene.pkg`（LZ4/TEX/DXT、HLSL→GLSL）并用
WebGL2 画帧，但不是逐像素等价 —— 引用 WE 官方公共贴图（`util/*`、`particle/**`）
的效果会走程序化近似。渲染失败时本插件会退回作者预览图，不会留黑屏。
