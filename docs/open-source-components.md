# 开源组件与工程选型说明

本文记录本项目为实现「类香水地图风格的 3D 算力地球看板」调研过的现成开源工程组件、对比结论、最终技术方案，以及所用第三方代码、字体和图像素材的许可证信息。

---

## 1. 从参考作品提炼出的视觉与交互特征

参考图是一张在暗色太空背景中悬浮的夜间地球看板，核心视觉特征是：

1. **夜光球体基底**：深蓝色海洋、低亮度陆地轮廓与细碎暖色城市灯光，边缘有一圈暖橙红到青蓝渐变的大气辉光；
2. **附着于球面的丰富实体/卡片**：信息载体贴在球面表面，随地球旋转产生透视缩放，近大远小，背面的物体被地球遮挡；
3. **强编辑感的排版**：大号衬线英文字母（如 *SWEET*）与中文标题叠在地球上，搭配小字号等宽/无衬线说明文字，形成杂志式视觉层级；
4. **悬浮卡片讲故事**：每个点不只是一个坐标，而是一份可以点开的文化/商业档案。

把它转译成「全球算力中心看板」时，做了两处工程化取舍：
- **实体缩略图满铺球面 → 发光信标 + DOM 悬浮标签/卡片**：如果像参考图那样把几千张实景小图贴在球面上，在欧洲、美国东岸、东亚等密集区域会严重互相遮挡，且在手机 390px 宽度上完全看不清文字。算力中心的核心价值在「位置 + 规模 + 机构 + 状态」，因此用光柱信标表达空间密度，用清晰的 DOM 卡片承载详细信息。
- **保留编辑感排版**：大号中文宋体标题「算力星图」搭配意大利斜体衬线英文 *Compute Atlas*、细等宽数字统计和底部胶囊筛选条，延续参考图「暗底、暖光、大字排版」的气质。

---

## 2. 候选开源地球组件对比

以下组件均为开源界实现「3D 地球 + 标记点 + 弹窗卡片」的成熟或常用方案：

| 方案 | 许可证 | 技术栈 | 优势 | 对本项目的局限 / 未采用原因 |
| --- | --- | --- | --- | --- |
| **[Globe.gl](https://github.com/vasturiano/globe.gl)** / **[three-globe](https://github.com/vasturiano/three-globe)** | MIT | Three.js 封装（Globe.gl 为独立命令式 API） | 最接近参考图的开箱即用库：内置 `htmlElementsData`（把 HTML 元素投影到球面）、`arcsData`、`hexPolygonsData`、`customLayerData`；自带大量 Three.js 示例纹理 | 1. `htmlElementsData` 在多节点密集时遮挡与点击冲突明显，且定位受地球内部 transform 嵌套影响；2. 默认夜光材质和大气是通用封装，定制选中扩散环、局部光弧巡游、细腻暖金边缘光需要绕过封装直接改内部 Three 对象；3. 触屏手势与自定义卡片避让逻辑仍需大量二次改造 |
| **[react-globe.gl](https://github.com/vasturiano/react-globe.gl)** | MIT | React + three-globe 封装 | 与 Globe.gl 同源，适合 React 技术栈团队用 JSX 声明数据图层 | 同上；额外引入 React 运行时，而本项目卡片与列表交互本身很轻量，原生 DOM + 少量状态管理即可，无需 React reconciliation 开销 |
| **[CesiumJS](https://github.com/CesiumGS/cesium)** | Apache-2.0 | WebGL 专业 GIS 引擎 | 工业级 3D 地球、地形、3D Tiles（倾斜摄影/BIM）、精确坐标参考系；若未来要做「机房三维楼宇数字孪生」是最佳底座 | 引擎体积庞大（压缩后数 MB），需要部署影像/地形服务或申请 Cesium ion Token 才能获得精细底图；对「纯静态、零 Token、收录几十到几百个园区档案」的看板属于严重过度设计 |
| **[deck.gl](https://github.com/visgl/deck.gl) `GlobeView`** | MIT | WebGL 大规模数据可视化框架（Uber 系） | 擅长数十万级散点、弧线和六边形聚合图层；与 MapLibre 配合可叠加矢量地图 | `GlobeView` 长期标注为实验性视图；要好看的地球底图通常需配 MapLibre 样式/切片服务（涉及外部网络请求或 Token）；对 38 个精选节点 + 富交互档案卡的场景偏重 |
| **[MapLibre GL JS](https://github.com/maplibre/maplibre-gl-js)（globe 投影）** | BSD-3-Clause | WebGL 矢量地图引擎 | 矢量文字标签碰撞检测极强，支持球面投影与平面无缝过渡 | 依赖地图样式和切片数据源（自托管切片需额外预处理管线，用公共样式则有外部网络依赖）；更像「2.5D 地图球」，与参考图那种三维光影地球的观感不同 |
| **[Apache ECharts GL](https://github.com/ecomfe/echarts-gl) `globe`** | Apache-2.0 | ECharts WebGL 扩展 | 上手快，一行 `series.type = 'globe'` 就有柱状图、散点和航线 | `echarts-gl` 更新节奏较慢，与新版 ECharts 偶有兼容问题；柱子和散点样式较模板化，做参考图级别的定制光影和细腻卡片动效不够灵活 |
| **Three.js 原生自绘（最终采用）** | MIT | Three.js + 原生 ES Modules + DOM 投影层 | 完全掌控 Shader（昼夜混合、大气菲涅尔边缘光、陆地边界线）、信标几何体、选中脉冲环、弧线飞点、星空与轨道；无 React 依赖，按需引入 `three` 模块；DOM 标签完全可控 | 需要自行实现球面经纬度 → 三维坐标换算、相机姿态插值（阻尼旋转/飞行定位）、背面遮挡判断、触屏双指缩放与惯性、标签防重叠/避让。本项目已在 `src/globe.js` 中把这些模块完整实现并通过端到端测试 |

### 为什么保留了 Globe.gl 的两个核心思想

虽然没有直接依赖 `globe.gl` / `three-globe` 包，但本项目的架构吸收了它最正确的两个设计：
1. **`htmlElementsData` 式 DOM 投影**：在 `globe.js` 的渲染循环末尾，把每个节点的三维球面坐标乘以当前相机矩阵做 `vector.project(camera)`，换算成屏幕像素 `(x, y)` 后写进对应 `<button class="pin">` 的 `transform: translate3d(...)`。这样标签永远是矢量的 HTML 文本（中文极清晰、支持 `:hover`、`:focus-visible`、`aria-label`、键盘回车点击），而不是 WebGL 里画出来的模糊贴图。
2. **纹理资产复用**：直接复用 `three-globe` 仓库 `example/img/` 下的示例地球贴图（底层是 NASA 公开影像），不额外引入贴图包依赖。

---

## 3. 最终工程架构

```
┌─────────────────────────────────────────────────────────┐
│  index.html  +  src/style.css  +  src/ui.js              │
│  ├─ 顶栏 / 标题统计 / 底部状态筛选 chip                   │
│  ├─ #marker-layer：DOM 光点按钮（由 globe.js 每帧写坐标）   │
│  ├─ 悬浮速览卡（hover / focus 时展示）                     │
│  ├─ 详情档案卡（PC 右侧停靠卡 / 移动底部抽屉，居中降级模式）  │
│  ├─ 节点目录抽屉（搜索 + 区域 + 状态筛选）                  │
│  └─ 关于弹窗（数据口径与组件说明）                          │
└──────────────────────▲──────────────────────────────────┘
                       │ callbacks（onPinSelect / onHover / onFrame ...）
┌──────────────────────┴──────────────────────────────────┐
│  src/globe.js — ComputeGlobe（纯 Three.js）               │
│  ├─ WebGLRenderer + PerspectiveCamera + 球体姿态惯性控制   │
│  ├─ 地球球体 ShaderMaterial（night / day 混合 + 大气边缘光）│
│  ├─ 国界线 LineSegments（world-atlas 110m TopoJSON 解码）   │
│  ├─ 大气外发光球壳 + 星空 Points + 轨道细环与轨道光点 Sprite │
│  ├─ 节点光柱 Line + 光晕 Sprite 与对应 DOM 光点按钮         │
│  ├─ 选中态：脉冲环 + 邻近节点发光弧线 LineSegments + 巡游光点│
│  └─ 键盘 / 鼠标滚轮 / 拖拽 / 双指捏合 / reduced-motion     │
└──────────────────────▲──────────────────────────────────┘
                       │
┌──────────────────────┴──────────────────────────────────┐
│  src/data/centers.json  ←  scripts/merge-research.mjs    │
│  构建时由 Vite 直接打包进 JS（无运行时 fetch 数据接口）      │
└─────────────────────────────────────────────────────────┘
```

关键设计细节：
- **先挂 UI，再异步初始化地球**：`main.js` 先执行 `initAtlasUI(...)` 渲染目录、筛选和弹窗，再 `new ComputeGlobe(...).init()`。因此即便 WebGL 初始化失败，目录和搜索也已就绪，不会白屏。
- **相机固定、旋转球体组（`globeGroup`）**：相机位置保持稳定，通过阻尼插值改变 `globeGroup.rotation.y`（`yaw`）和 `globeGroup.rotation.x`（`pitch`）转到目标经纬度；自动旋转只是让 `targetYaw` 随时间缓慢递增。飞行动画在经度差上走最短角度路径（处理 ±180° 跨日界线），保证跨太平洋/跨大西洋飞行不绕远路。
- **背面隐藏与可访问性同步**：每帧把节点光柱顶端局部坐标 `view.tip` 经 `globeGroup.matrixWorld` 变换到世界空间，计算法向点积 `facing = dot(normal, toCamera)`；当 `facing <= 0.12`（在背面或接近地平线切线）、超出画布或被筛选隐藏时，给对应 DOM `.pin` 加 `is-behind` 并设 `tabIndex = -1` 与 `aria-hidden="true"`，防止键盘 `Tab` 聚焦到地球背面的不可见按钮。靠近右边缘的光点还会自动加 `pin--label-left` 让标签向左展开，避免溢出屏幕。
- **移动端适配**：CSS 媒体查询 + 指针能力检测（`pointer: coarse`）切换详情卡形态（桌面右侧浮卡 ↔ 移动底部抽屉），触控热区扩大到 44px，球体位置和缩放半径针对竖屏重新计算，保证地球不被顶部标题或底部筛选栏完全遮挡。

---

## 4. 直接依赖清单与许可证

| 包 / 资产 | 版本（package.json 声明） | 许可证 | 用途 |
| --- | --- | --- | --- |
| [`three`](https://threejs.org/) | `^0.188.0` | MIT | 3D 渲染引擎（Scene、Camera、WebGLRenderer、ShaderMaterial、几何体与向量数学） |
| [`world-atlas`](https://github.com/topojson/world-atlas) | `^2.0.2` | ISC（底层数据为 Natural Earth 1:110m，公有领域） | 国家边界 `countries-110m.json`（TopoJSON 格式），用于绘制球面国界线与陆地轮廓 |
| [`topojson-client`](https://github.com/topojson/topojson-client) | `^3.1.0` | ISC | 将 TopoJSON 解码为 GeoJSON 几何坐标 |
| [`vite`](https://vite.dev/) | `^8.4.6`（devDependency） | MIT | 开发服务器与生产构建工具（ES Module 打包、字体/贴图哈希引用） |
| [`@fontsource-variable/manrope`](https://fontsource.org/fonts/manrope) | `^6.0.0` | SIL Open Font License 1.1 | 正文与 UI 无衬线字体（可变字重） |
| [`@fontsource/instrument-serif`](https://fontsource.org/fonts/instrument-serif) | `^6.0.0` | SIL Open Font License 1.1 | 英文衬线展示字体（含斜体，用于 *Compute Atlas* 与标题点缀） |
| [`@fontsource/ibm-plex-mono`](https://fontsource.org/fonts/ibm-plex-mono) | `^6.0.1` | SIL Open Font License 1.1 | 等宽字体（经纬度坐标、编号、标签辅助文字） |
| `earth-night.jpg` | 来自 `three-globe` 仓库 `example/img/earth-night.jpg`（原图缩放/转存，4096×2048） | three-globe 示例资产 MIT；底图为 NASA Earth Observatory **Black Marble**（公有领域） | 夜间地球灯光贴图 |
| `earth-day.jpg` | 来自 `three-globe` 仓库 `example/img/earth-blue-marble.jpg` 缩放生成（2048×1024） | 同上；底图为 NASA Visible Earth **Blue Marble**（公有领域） | 白昼陆地纹理（与夜光图按光照方向/边缘亮度混合，形成蓝金色过渡） |
| [`playwright-core`](https://playwright.dev/) | `^1.66.1`（devDependency，仅测试用） | Apache-2.0 | 驱动本机 Chrome 做 PC、移动端触屏与禁用 WebGL 的自动化端到端验收 |

> **NASA 影像使用说明**：NASA 的 Blue Marble 与 Black Marble 卫星影像属于美国政府作品，通常处于公有领域（可自由使用和修改，但不得暗示 NASA 对本项目背书）。请遵守 NASA 媒体使用指南，不要在宣传中声称本项目由 NASA 官方出品。

> **中文字体说明**：中文部分使用系统字体栈（如 `Songti SC` / `Noto Serif SC` / 系统衬线回退用于标题，`PingFang SC` / `Microsoft YaHei` / 系统无衬线用于正文），不打包体积庞大的完整中文字体文件，保证纯静态首屏加载轻量。跨平台会自动回退到用户设备自带的优质中文字体。

---

## 5. 后续扩展时可考虑接入的模块（未纳入首版）

如果未来数据量或需求扩大，以下现成模块可以平滑加入，而不必推翻当前架构：

- **点位聚合 / 防重叠**：
  - 数百至上千节点时，可引入 [`supercluster`](https://github.com/mapbox/supercluster)（ISC）在二维屏幕空间或按缩放级别聚合光点；
  - 或接入轻量 DOM 标签防碰撞（如 [`d3-force`](https://github.com/d3/d3-force) 的碰撞力模拟，ISC）在屏幕空间推开相邻标签。
- **真实海底光缆 / 网络骨干拓扑**：
  - 可参考公开的 submarine cable map 开源 GeoJSON 数据集，在球面叠加跨洋光缆弧线，解释「为什么算力中心聚集在特定海岸与骨干节点附近」。
- **BIM / 三维园区数字孪生（仅个别标杆园区）**：
  - 若某个园区（如阿比林或 Fairwater）想提供毫米级园区 3D 模型，可在详情卡内嵌独立的 `<model-viewer>`（Apache-2.0）或懒加载的 Three.js glTF 场景（配 `Draco` / `Meshopt` 压缩），保持主地球依然轻量。
- **数据更新流水线**：
  - 数据文件结构是标准 JSON，未来可接 GitHub Actions 定时跑爬虫/校验脚本，自动提 PR 更新 `research/*.json`，人工审核合并后自动构建发布到 GitHub Pages——依然全程纯静态。
