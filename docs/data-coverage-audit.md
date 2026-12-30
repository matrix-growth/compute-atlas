# 算力星图 · 数据收录完整度核查报告

核查日期：2026-12-30
核查对象：`src/data/centers.json`（`meta.count = 38`，24 个国家/地区，9 个统计大区）
依据：本地数据集字段统计、`scripts/validate-data.mjs` 校验规则，以及 Synergy Research、CBRE、各国官方/运营商公开报道对照。

## 一、总体结论

**当前收录确实不全。** 现有 38 个节点是按大洲做「代表性新闻热点抽样」得到的样板集，而不是全球算力枢纽的系统覆盖：

- 按 Synergy Research 2026 年 4 月报告，全球 21 家超大规模云商运营的超大规模数据中心已达 **1,360 座**，另有 **803 座储备项目**（其中美国 580 座运营中、437 座储备）。我们的 38 个节点仅相当于全球超大规模设施数量的 **约 2.8%**。
- 若对照所有商业数据中心（Statista / Data Center Map 口径），全球总量超过一万座（美国约 4,000+ 座，中国约 381 座、英国约 499 座、德国约 487 座）。
- 偏差来源：选点高度偏向 2025–2026 年新闻热度高的 AI 新项目（哪怕尚未开工、只有几十 MW），而漏掉了存量规模大、知名度高、长期构成区域骨干的超大规模园区与国家级枢纽。

参考来源：
- Synergy Research（2026-04-13）：https://www.srgresearch.com/articles/focus-of-us-hyperscale-investment-shifts-dramatically-inland
- DataCenterKnowledge 转引 Synergy 数据：https://www.datacenterknowledge.com/data-center-site-selection/hyperscale-growth-shifts-inland-as-ai-drives-power-demand
- 全球超大规模 2025Q3 口径（1,297 座运营、770 座储备、美国容量占 55%、中美北弗吉尼亚/大北京集群集中度）：https://www.sgpjbg.com/searchtag/26774281.html

## 二、分区域核心缺口

### 1. 北美：收录 10 个（美国 8、加拿大 2）——缺全球第一大枢纽
- **北弗吉尼亚 Ashburn / Loudoun「数据中心走廊」完全为 0**。
  - CBRE 2025 年度报告：北弗吉尼亚总库存已达 **4,039.6 MW**（同比 +37%，2025 年交付超 1 GW，净吸纳 1,102 MW，空置率仅 0.5%），是全球第一大数据中心市场。
  - 来源：https://www.cbre.com/press-releases/northern-virginia-extends-lead-as-largest-u-s-data-center-market-in-2025
- **美国其他 1 GW 级核心市场空白**：佐治亚**亚特兰大**（库存 >1 GW、在建约 2,076 MW）、**达拉斯-沃斯堡**（库存 >1 GW）、亚利桑那**凤凰城**。CBRE 报告指出亚特兰大、凤凰城已超过达拉斯/硅谷进入第一梯队。
  - 来源：https://www.cbre.com/insights/books/european-real-estate-market-outlook-mid-year-review-2025/data-centres 、https://www.cbre.com/press-releases/silicon-valley-data-centers-expands-modestly-as-power-rich-states-capture-mega-campus-growth
- **标志性 AI 园区漏收**：
  - xAI **Colossus 1（孟菲斯）**：我们收了 Whitehaven 片区的 Colossus 2（>1.2 GW），反而漏了最早建成的 Colossus 1。
  - OpenAI「星际之门」扩张站点：除得州 Abilene 外，**新墨西哥圣特蕾莎 Project Jupiter（约 1.5 GW）**、威斯康星州 Stargate（Port Washington）等均未收。
  - **Fermi America 得州 Amarillo「Project Matador」**（规划 11 GW 级核能配套园区）未收。

### 2. 中国：仅 5 个 ——「东数西算」十大集群严重漏项
发改委批复的 **8 大国家算力枢纽、10 大数据中心集群**官方名单为：
张家口集群、长三角生态绿色一体化发展示范区集群、芜湖集群、韶关集群、天府集群、重庆集群、和林格尔集群、贵安集群、庆阳集群、中卫集群。

现有 5 个中国节点对照：
- `cn-guian-huawei`（贵安华为）—— **明确落在官方集群内（1/10）**
- `cn-huailai-chindata`（张家口怀来）—— 行政上属张家口市，可算沾边张家口集群，但不是张家口官方集群起步区代表园区整体口径
- `cn-ulanqab-alibaba`（乌兰察布）—— 属内蒙古枢纽内重要集聚区，但官方十大集群名称是 **和林格尔集群**
- `cn-shanghai-sensetime`（上海临港商汤）、`cn-shenzhen-pengcheng`（深圳鹏城云脑Ⅲ）—— 属于超算/智算代表设施，**不属于**官方十大集群落点

明确缺失：
- **庆阳集群（甘肃）**、**中卫集群（宁夏）**、**韶关集群（广东）**、**芜湖集群（安徽）**、**和林格尔集群（内蒙古）**、**天府集群（四川）**、**重庆集群**、**长三角示范区集群**。
  - 八大枢纽参考：https://www.escn.com.cn/news/show-2338945.html 、https://www.toutiao.com/article/7701916428600902178/
- 旗舰超算缺失：**神威·太湖之光（国家超级计算无锡中心）**、**天河二号（国家超级计算广州中心）**。

### 3. 欧洲：8 个 —— FLAPD 五大核心枢纽的运营园区几乎为 0
欧洲行业公认的五大核心市场 **法兰克福、伦敦（Slough）、阿姆斯特丹、巴黎、都柏林（FLAPD）**，合计 IT 负载约 **4.5–5 GW**，其中伦敦（约 1.3 GW）+ 法兰克福（约 1.2 GW）占全欧供应约一半（CBRE）。
- 来源：https://www.cbre.com/insights/books/european-real-estate-market-outlook-mid-year-review-2025/data-centres 、https://buildermuse.com/commercial/europe-data-center-boom-flap-d-markets/

我们对应的收录情况：
- **法兰克福：0**（德国只收了于利希 JUPITER 超算，不在法兰克福）
- **伦敦 / Slough：0**（英国只收了布里斯托尔 Isambard-AI 超算）
- **阿姆斯特丹：0**（荷兰只收了鹿特丹港尚未建设的 VOLT 600 MW 规划园区）
- **巴黎核心：0**（法国只收了郊外 44 MW 的 Mistral 训练站）
- **都柏林：1 个，但是未开工地块**：`ie-dublin-aws` 是 2025-12 才获批的 Cruiserath 扩建地块（73 MW，`planned`，来源爱尔兰 EPA 许可与 Irish Times 2025-12-26 报道，状态标注本身没错），**真正代表都柏林已投运容量（数百 MW 存量园区）的一个没收**。

其他欧洲空白：
- **西班牙 0 个**：漏 AWS 阿拉贡园区、Meta / Microsoft 伊比利亚大型园区（南欧增长最快枢纽）。
- **意大利 0 个**：漏米兰枢纽与 EuroHPC 旗舰 Leonardo（Bologna CINECA）。
- **北欧/瑞士超算与绿电缺代表**：漏芬兰 CSC **LUMI**（卡亚尼；2026-08-31 刚签 3.878 亿欧元 LUMI-AI 升级合同，来源 https://csc.fi/mediatiedote/lumi-ai-supertietokone-kymmenkertaistaa-tekoalykapasiteetin/ ）、瑞士 CSCS **Alps**（卢加诺）、冰岛/挪威绿电数据中心。

### 4. 亚太（除中国外）：12 个 —— 有枢纽国家整国为 0
- **新加坡 0 个**：东南亚最核心的传统算力枢纽完全没收。例如 Google Jurong West 园区（2013 年运营，跟踪容量约 220 MW，来源 https://aidatacenterindex.com/datacenters/google-singapore-ai-data-center.html ），以及 Equinix SG 系列、万国/字节等园区。
- **马来西亚偏科**：只收了柔佛州古来（YTL Kulai），漏了全球关注度极高的 **新山 / 努沙再也（Johor Bahru / Nusajaya）超大规模走廊**（GDS、Princeton Digital Group JH1 等）及雪兰莪园区。
- **韩国只有 1 个**：只收了 Naver 世宗（200 MW），漏了亚洲最大单体数据中心之一的 **Naver 春川 GAK Chuncheon**。
- **日本只有 2 个**：富岳超算与北海道石狩，漏了东京/大阪核心 hyperscale 园区以及软银（SoftBank）大阪堺（Sharp 旧厂）AI 数据中心等。
- **印度只有 2 个**：漏了 AI 算力扩张最快的 **海得拉巴（Hyderabad）** 与海底光缆枢纽 **金奈（Chennai）**。

### 5. 中东、非洲、拉美、大洋洲
- **中东（3 个，2 个未投运）**：阿联酋只收了 5 GW 在建 Stargate UAE，漏了中东最大批发运营商 **Khazna Data Centers** 的运营园区；沙特只收了 100 MW 规划中的 HUMAIN Al-Saad，漏了 **DataVolt NEOM Oxagon**（吉瓦级绿电 AI 园区）。
- **非洲（2 个）**：南非收了开普敦 Teraco CT2（50 MW），却漏了旗舰园区 **Teraco 约翰内斯堡 Isando / JB1（百 MW 级、非洲最大单体集群之一）**；东非空白，漏 **肯尼亚内罗毕（微软 & G42 地热能源 AI 园区）**。
- **拉美（2 个）**：缺 **智利圣地亚哥 Google Quilicura 园区**、巴西 **Ascenty Vinhedo** 旗舰园区。
- **大洋洲（1 个）**：只有悉尼 AirTrunk SYD1（130 MW），缺墨尔本。

## 三、收录口径与档案字段完整性问题

1. **体量口径不一致**：既有 5,000 MW（5 GW）的超大型园区，也有 19 MW 的单体机房楼（`mx-queretaro-kio-qro2`）和 73 MW 刚获批未建的扩建地块（`ie-dublin-aws`）；而真正几千 MW 的存量枢纽（北弗吉尼亚等）反而缺席。
2. **算力规模单位混杂，且 4 个缺数值**：
   - `scale.unit` 同时混用 `MW`（电力容量）、`PFLOPS`（超算浮点峰值）、`accelerators`（加速卡张数）三种不可直接比较或相加的口径。
   - `scale.value === null` 的 4 个节点：`fi-hamina-google`（哈米纳 Google）、`se-lulea-meta`（吕勒奥 Meta）、`cn-ulanqab-alibaba`（乌兰察布阿里）、`cn-guian-huawei`（贵安华为）——虽有文字说明，但无数值规模，无法做规模分级或统计汇总。
3. **字段空项较多**：
   - `partners`（合作企业）**13/38 为空**（34%）：包括谷歌康瑟尔布拉夫斯、微软 Fairwater、三星级运营商 AirTrunk 悉尼、华为贵安、鹏城云脑等——其实电力公司、EPC、服务器/芯片供应商多有公开报道，当时未补录。
   - `area`（占地面积）**19/38 标「未披露」**（50%）。
4. **工程硬编码约束（扩充数据时必须同步改）**：
   - `index.html` 中 meta 描述与「关于」弹窗文案写死了「38 个」「38 张档案卡」（首页顶部数字和抽屉副标题已由 `ui.js` 动态渲染，改这几处静态文案即可）。
   - `scripts/verify.mjs` 写死了 `assert(state.pins === 38)`。
   - `scripts/validate-data.mjs` 第 140–157 行会读取 `research/{americas,emea,apac}.json`，并强制要求三个文件里的条目总数**恰好等于** `centers.json` 总数——后续扩库必须改为「`research/` 只作为初始抽样来源记录，不限制 `centers.json` 总条数」，或同步把新增节点写入对应 `research/*.json`。
