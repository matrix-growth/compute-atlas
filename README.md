# 算力星图 Compute Atlas

> 一张正在被算力重新绘制的世界地图。  
> 全球算力中心 3D 夜光地球看板 · 纯前端静态站点 · PC / 移动端自适应

视觉灵感来自参考作品「世界香水地图」的夜间地球与档案卡片语言：深邃的蓝色夜光地表、暖金色大气边缘辉光、发光节点与弧线，把实体香水瓶换成算力中心的光柱信标与悬浮档案卡。技术栈采用 **Three.js 自绘 3D 夜光地球 + DOM 投影标签/卡片 + Vite 纯静态构建**，不依赖 React，不需要任何后端服务或 API Key，运行时 **0 外部域名请求**。

---

## 预览

| PC 全球视角 | PC 点击展开档案 |
| --- | --- |
| ![PC 全球视角](./docs/screenshots/desktop-home.jpg) | ![PC 档案详情](./docs/screenshots/desktop-detail.jpg) |

| 移动端地球 | 移动端详情抽屉（含原文来源） |
| --- | --- |
| ![移动端地球](./docs/screenshots/mobile-home.jpg) | ![移动端详情抽屉](./docs/screenshots/mobile-detail-sources.jpg) |

---

## 已收录数据一览

资料核对基准日期：**2026-12-30**（持续扩充中）。

- **167 个算力节点**，覆盖 **64 个国家与地区**，横跨 10 个统计大区
- **建设状态分布**：运营中 126 · 在建 24 · 规划中 17
- **区域分布**：北美 37、拉丁美洲 14、欧洲 30、中东 13、非洲 14、东亚 31、东南亚 10、南亚 8、中亚 4、大洋洲 6
- **档案完整度**：167/167 含算力规模说明、归属机构、状态、简介与原文来源；167/167 收录合作企业或机构信息；148/167 有公开占地面积数据；共 **311 条去重原文链接**
- 典型节点：星际之门阿比林园区、Meta Hyperion / Prometheus / Sturgeon、微软 Fairwater 与 Goodyear、谷歌 Stillwater / Midlothian、Colossus 2、El Capitan / Frontier / Fugaku 超算、TELUS 里穆斯基主权 AI 工厂、G42 / OpenAI Stargate UAE、HUMAIN AI-Saad、Otech 菲尔克、Syntys 卡塔尔自由区、Nexus Core 努瓦赛尔 AI 工厂、Start Campus 锡尼什、AWS 欧洲主权云（勃兰登堡）、信实 Jamnagar、VOLT 鹿特丹 AI 超级工厂、华为贵安云数据中心、Teraco CT2、Kasi Cloud 拉各斯、Raxio 乌干达 / 埃塞俄比亚、Scala Tamboré、AirTrunk SYD1 / SYD2 等；内蒙古枢纽已收录中国移动呼和浩特智算中心、华为云和林格尔、中国电信云计算内蒙古信息园、世纪互联乌兰察布云智算中心、中金数据乌兰察布零碳算力基地等 11 处

> **口径提醒**：不同项目披露的是 IT 负载（MW）、园区供电容量（GW）、加速卡数量（块 GPU）或超算浮点峰值（EFLOPS），口径互不统一。本项目保留原文口径并在卡片中写明「规模说明」，**刻意不做跨项目简单加总的“全球总算力 MW”**。详细规则见 [数据口径与采信说明](./docs/data-methodology.md)。

---

## 快速开始

环境要求：Node.js 20+（在 Node 22 下开发与验证）。

```bash
cd compute-atlas
npm install

# 本地开发（默认 http://127.0.0.1:5173）
npm run dev

# 构建纯静态产物到 dist/
npm run build

# 本地预览生产构建
npm run preview

# 一键验收：数据校验 + 构建 + 无头 Chrome PC/移动/无 WebGL 端到端测试
npm run check
```

`npm run test:e2e` 使用 `playwright-core` 驱动本机已安装的 Chrome（默认自动查找 macOS / Linux 常见 Chrome 路径，也可设置环境变量 `CHROME_PATH`），无需下载 Playwright 浏览器。测试报告与截图输出到 `test-results/`。

---

## 部署（纯静态，零后端）

`npm run build` 生成的 `dist/` 就是完整的网站：

- **全部资源本地化**：Three.js、字体（Manrope / Instrument Serif / IBM Plex Mono，通过 `@fontsource` 打包）、国界 GeoJSON（来自 `world-atlas` 并在构建时内联/打包）、地球纹理（`earth-night.jpg` 与 `earth-day.jpg`）、节点 JSON 均在产物内。
- **相对路径构建**：`vite.config.js` 设置了 `base: './'`，因此部署在根路径 `/` 或任意子路径（如 GitHub Pages 的 `/repo/`）都可以直接工作。已实测挂在 `/atlas/` 子路径下正常加载。
- **无需 SPA 回退配置**：单页单路由，筛选状态仅保存在内存与 DOM 中，直接刷新即可恢复。

可选托管方式：

| 平台 | 配置 |
| --- | --- |
| GitHub Pages | 仓库 Settings → Pages → GitHub Actions（或上传 `dist/` 到 `gh-pages` 分支） |
| Netlify / Vercel / Cloudflare Pages | Build command: `npm run build`；Output directory: `dist` |
| Nginx / 任意静态服务器 | 把 `dist/` 内全部文件复制到站点目录，`index index.html;` 即可 |
| 本地临时分享 | `npx serve dist` 或 `python3 -m http.server 8080 -d dist` |

> 注意：不要直接双击 `dist/index.html` 走 `file://` 协议打开。ES Module 在 `file://` 下会被浏览器 CORS 策略拦截，用任意静态服务器（或上面的托管平台）访问即可。

---

## 功能与交互

### 地球与光点
- 3D 夜光地球：昼夜纹理混合、经纬网格与海岸线/国界描边、大气菲涅尔暖金与青蓝边缘辉光、星空背景、公转轨道环。
- 版式：3D 地球画布铺满全屏，地球圆心固定在视口几何中心；主标题「算力星图」为无背景、无遮罩的纯文字浮层（`pointer-events: none`），不遮挡地球交互。
- 节点以 **3D 光柱（信标）+ 地表光晕 + DOM 投影按钮（`.pin`）** 呈现：
  - 状态颜色：琥珀金 = 运营中，青蓝 = 在建，淡紫 = 规划中；
  - 只有光点位于朝向镜头的半球时才显示；
  - DOM 按钮天然支持清晰的中英文排版、`Tab` 聚焦、屏幕阅读器朗读与 44px 触控热区。
- 光弧连线与选中态：选中节点时高亮光柱、扩散脉冲环，并绘制连向周边算力节点的发光弧线和巡游光点。

### 悬浮卡片与详情
- **桌面端**：鼠标悬停光点出现轻量速览卡（名称、状态、城市、规模摘要）；点击光点后镜头平滑飞至该节点，右侧展开档案卡，左侧速览卡避让隐藏。
- **移动端（窄屏 / 触控优先）**：轻触光点直接以底部抽屉形式展开详情，光点标签显示在抽屉上方；抽屉内部独立滚动查看全部字段与来源链接。
- **详情字段**：当前状态、归属/运营机构、合作企业、占地面积、建成/投运时间、算力规模说明、项目简介、补充要点列表、信息来源（发布机构 · 日期 · 标题 · 原文外链）、资料核对日期。公开资料未披露的字段明确写「未披露」或具体未披露说明，不编造数字。

### 目录、搜索与筛选
- 顶栏「节点目录」打开侧边抽屉（移动端为近全屏浮层），支持关键词搜索（名称、中英文别名、城市、国家、归属机构）与按大区下拉过滤、按状态过滤。
- 底部居中（移动端为底部通栏）的快捷状态筛选 chip 同步过滤地球光点；被过滤掉的光点同时隐藏或不可点击。
- 「关于」弹窗说明数据边界、口径与开源组件来源。

### 无障碍与降级
- 键盘快捷键（焦点在地球上时）：方向键旋转、`+` / `-` 缩放、`Home` 重置全球视角；全局 `Esc` 依次关闭详情 / 目录 / 关于弹窗。
- 尊重系统 `prefers-reduced-motion: reduce`：自动关闭自动旋转与粒子飞行动画，镜头飞行改为立即到位，相关按钮给出禁用提示。
- **无 WebGL 降级**：当设备不支持 WebGL 或纹理加载失败时，自动切换到「目录模式」：隐藏场景控制按钮、展示降级提示卡，并自动居中显示从目录打开的详情档案，所有搜索、筛选和档案浏览功能照常可用。

---

## 开源组件与选型

本项目参考了 Globe.gl / three-globe 等现成地球组件，最终选择 **Three.js 原生场景 + DOM 投影覆盖层**。核心原因：

1. 需要自定义夜光材质、大气辉光、选中环与弧线巡游光效，并希望精确控制包体积（自绘方案gzip 后 JS 约 222 KB）；
2. 希望节点标签是真实 DOM 而非 Canvas 贴图，以保证中文排版清晰、支持无障碍与原生点击/键盘事件；
3. 要求零外部运行时依赖与纯静态部署，避免地图样式 Token 或在线切片服务依赖。

详细的候选库对比表、许可证、纹理来源以及为什么没用 Globe.gl / Cesium / deck.gl / MapLibre，见 [docs/open-source-components.md](./docs/open-source-components.md)。

---

## 如何修改或扩充数据

数据采用「分区采集稿 → 合并脚本 → 单一数据源」的工作流：

```
research/americas.json   ─┐
research/emea.json       ─┼─▶ node scripts/merge-research.mjs ─▶ src/data/centers.json
research/apac.json       ─┘                                     （页面直接 import 此文件）
```

步骤：

1. 编辑对应的 `research/*.json` 里的 `items` 数组（字段结构见下文）。
2. 如需调整全球视角常驻显示的推荐点位或展示名覆盖，编辑 `scripts/merge-research.mjs` 中的 `FEATURED_IDS` / `DISPLAY_OVERRIDES`。
3. 执行合并与验收：

   ```bash
   node scripts/merge-research.mjs
   npm run check
   ```

   `npm run check` 会跑 `validate:data`（字段完整性、枚举、经纬度、URL 合法性、与 research 条数一致性）、生产构建和 11 项端到端测试。
4. 也可以直接手工编辑 `src/data/centers.json` 快速微调，然后跑 `npm run check`（注意 `validate-data.mjs` 会核对 `src/data/centers.json` 与 `research/*.json` 的节点总数一致，因此增删节点时请走上面的 research 工作流）。

### 单节点字段结构

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `id` | string | 唯一 kebab-case 标识，如 `us-abilene-stargate` |
| `name` / `nameZh` | string | 英文/原名 与 中文展示名 |
| `operator` | string | 归属 / 运营机构（可写多方分工） |
| `country` / `countryCode` | string | 中文国家名 / ISO 3166-1 alpha-2 两位大写码 |
| `region` | enum | `north-america`、`latin-america`、`europe`、`middle-east`、`africa`、`east-asia`、`southeast-asia`、`south-asia`、`oceania`（合并脚本也支持 `central-asia`） |
| `city` | string | 城市或园区位置说明 |
| `lat` / `lng` | number | 城市/园区级近似经纬度（不指向具体机房坐标） |
| `status` | enum | `operating`（运营中）、`construction`（在建，含调试未投运）、`planned`（规划中，未开工） |
| `scale` | object | `{ headline: "1.2 GW", value: 1200, unit: "MW", note: "口径说明……" }`；`value`/`unit` 用于排序或展示参考，正文始终展示 `headline` 与 `note` |
| `area` | string | 占地面积原文描述，未披露时写 `未披露（…）` 说明 |
| `completion` | string | 建成/投运时间或动工进度描述 |
| `partners` | string[] | 具名合作企业/机构（含电力、工程、芯片、投资方等，注明角色更清晰） |
| `summary` | string | 一句话/一段话简介 |
| `details` | string[] | 补充要点（每条一个事实，建议注明来源属性如“第三方估算”） |
| `sources` | `{title, publisher, date, url}[]` | 至少 1 条可追溯来源链接，优先官方公告、政府文件、运营商页面 |
| `verifiedAt` | string | 本条资料核对日期，格式 `YYYY-MM-DD` |

`statusLabel`、`regionLabel`、`featured`、`catalogNo`、`index` 和 `meta` 由 `merge-research.mjs` 自动生成，无需手填。

---

## 目录结构

```
compute-atlas/
├── index.html                  # 页面骨架、无障碍标注与内联 SVG 图标符号
├── vite.config.js              # base: './'，保证任意子路径静态部署可用
├── public/
│   ├── favicon.svg
│   └── textures/               # earth-night.jpg + earth-day.jpg（本地加载）
├── src/
│   ├── main.js                 # 启动入口：先挂载 UI，再异步初始化 3D 地球与失败降级
│   ├── globe.js                # ComputeGlobe：Three.js 地球、光柱、弧线、相机、拾取与帧投影
│   ├── ui.js                   # initAtlasUI：筛选、目录、搜索、速览卡、详情卡、关于与弹层焦点管理
│   ├── style.css               # 全部样式与 PC / 平板 / 手机响应式断点
│   └── data/centers.json       # 生成的节点数据集（单一数据源）
├── scripts/
│   ├── merge-research.mjs      # 合并分区调研数据 → centers.json
│   ├── validate-data.mjs       # 数据结构与一致性校验
│   └── verify.mjs              # 基于 playwright-core 的真实 Chrome 端到端验收（含无 WebGL 模拟）
├── research/                   # 分区原始采集稿与处理中间素材
├── docs/
│   ├── data-methodology.md     # 数据口径、状态定义与局限性
│   ├── open-source-components.md # 开源地球组件选型对比与许可证说明
│   └── screenshots/            # README 预览截图
└── dist/                       # npm run build 产出的纯静态站点（可直接部署）
```
