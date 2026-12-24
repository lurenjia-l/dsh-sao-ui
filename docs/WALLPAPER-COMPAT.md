# 壁纸兼容是怎么做的（v48）

这份文档回答一件事：**为什么以前「有的壁纸能播、有的只能是方图」，现在怎么变成
视频 / 场景 / 网页 / 图片都能上屏，并且带亮度、倍速这些效果。**

## 1. 以前的问题

| 类型 | 旧行为 | 用户看到的 |
| --- | --- | --- |
| video（mp4/webm） | 浏览器原生 `<video>` | 能播 |
| scene（`scene.pkg`） | 只取创意工坊 `preview.jpg` 当静帧 | 一张 150²–1200² 的方图铺满屏，又糊又裁 |
| web（`index.html`） | 跨源 iframe | 能跑 |
| 图片 / 幻灯片项目 | 只取封面 | 不动 |

一个真实的库里 **57 / 83 是 Scene** —— 也就是说大部分壁纸在旧版里是「方图静帧」。
这不是路径没配对，而是浏览器没有 Wallpaper Engine 的私有场景渲染器。

## 2. 社区插件「以什么方式」解决

参考实现（`dsh-plugin-wallpaper-engine`）的组织方式是：

1. **扫描只产条目**：`project.json` → 类型 / 主文件 / 预览 / 幻灯片图集；
   Scene 要解析「声明的是 `scene.json`，实际只有 `scene.pkg`」这种不一致。
2. **清单只产 URL**：客户端永远只传 `id`，路径由 Host 从扫描结果反查。
3. **派生全部带缓存**：探测、转码、缩略图……
4. **出站统一一份 Range/HEAD/304 实现**。
5. **展示层分类型 + 降级链**：Scene 用 WebWallGL 实时渲染；失败退内嵌视频 /
   静帧 / 作者预览图；网页用沙箱 iframe；图片项目交叉淡化轮播。
6. **效果作用在媒体叶子**：filter 固定顺序 `blur → brightness → contrast → saturate`，
   `opacity` 落在叶子上（整层保持不透明，避免玻璃 `backdrop-filter` 失效），
   缩放/取景/翻转分开写，恒等值不写变量。

## 3. 本插件 v48 的做法

### Host（`lib/wallpaper-engine.js`）

- **扫库更全**：`video / scene / web / image` 四类；Scene 主容器按
  `声明值 → scene.pkg → scene.json → 目录里唯一 .pkg` 逐级解析；
  图片项目读 `preset.customdirectory / preset.image / imageswitchtimes`，
  图集按自然序（`1.jpg < 2.jpg < 10.jpg`）。
- **一个回环媒体源**（`127.0.0.1:随机端口`，插件卸载即关）：
  - `/scene/` 渲染页（插件自带，`lib/scene-page/`）
  - `/engine/webwallgl.global.min.js` 引擎
  - `/wall/<id>/<相对路径>` 整份壁纸目录（`scene.pkg` 支持 Range/206）
  - `/w/<id>/…` 旧网页路径（保持 v39 的安全边界：只服务 web 类）
- 所有文件下发都有扩展名白名单 + `realpath` 围栏；`id` 与幻灯片路径只认扫描结果。
- 视频/图片/幻灯片仍走应用源 `/sao-ui-assets/we/media`（Range/416/HEAD）。

### 引擎（`vendor/webwallgl/`）

- 上游 `oneincase/webwallgl@3.1.1` 的 UMD 构建，**MIT**，随包一份 `LICENSE`。
- 运行时定位顺序：配置 `webwallglPath` → 环境变量 `DSH_SAO_WEBWALLGL` →
  随包副本 → 已安装的 `webwallgl` npm 包（`lib/scene-engine.js`）。
- 找不到时：清单里的 Scene 仍有预览图，卡片角标显示「场景·静帧」。

### Client（`client.js`）

- 图层：`#sao-wall-video` / `#sao-wall-image` / `#sao-wall-web` /
  `#sao-wall-scene` / 幻灯片 A/B。
- Scene：跨源沙箱 iframe（`allow-scripts allow-same-origin`），
  postMessage 协议只允许 `pause/resume/setVolume/setFit/setFps`；
  渲染页报错或 75s 无就绪 → `wallFallback()` 换成预览图。
- 效果：亮度/对比度/饱和度/色相/模糊（filter）、不透明度、
  缩放/取景/翻转（transform/background-position）、
  倍速（`video.playbackRate`）、音量+静音（成对写 `volume`/`muted`）、
  场景帧率（postMessage）、后台暂停（visibilitychange）。
- **只有结构变化才重建层**：滑块改动只重写样式，不会重启视频；
  壁纸库网格用 `React.memo` 罩住，拖滑块时不重画上百张缩略图。
- **本地壁纸独立成项（v49）**：设置页「本地壁纸（非 Wallpaper Engine）」只认用户手填的
  图片绝对路径；Host 不再自动兜底插件包里的测试壁纸 —— 没设置就显示「未设置」。
  应用前先向 Host 验证路径，写错不会把屏上正在显示的那张弄没。

## 4. 明确的边界

- WebWallGL 是社区实现，不是 WE 引擎的等价物：引用 WE 官方公共贴图的效果是
  **程序化近似**。要逐帧一致，可直接在 Wallpaper Engine 里打开这个项目
  （设置页已不再提供「交给 WE」按钮）。
- **不做转码**：浏览器解不了的编码（部分 HEVC / AV1）会 `error` 后降级为预览图；
  参考实现默认也只做「帧率上限」的抽帧转码，不做编码兜底。
- 没有 WebGL2 / 显卡驱动被禁用 → Scene 自动走静帧，不黑屏。
- 库根判定放宽到「数字目录 或 带 `project.json` 的子目录」，仍只扫一层。

## 5. 自测

```sh
node test/wallpaper-engine.test.mjs   # 扫库 / Range / 回环源 / Scene 页 / 幻灯片
node test/scene-engine.test.mjs       # 引擎定位顺序与降级
node scripts/verify-client-render.mjs      # 桩 DOM 里真跑 client.js（257 项断言）
```
