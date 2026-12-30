#!/usr/bin/env node
// 生成亚太 + 中亚 + 大洋洲扩充条目（来源均为 2026-12-30 查证的公开资料）
import { writeFile } from 'node:fs/promises';

const V = '2026-12-30';
const e = (o) => ({
  id: o.id,
  name: o.name,
  nameZh: o.zh,
  operator: o.op,
  country: o.country,
  countryCode: o.cc,
  region: o.region,
  city: o.city,
  lat: o.lat,
  lng: o.lng,
  status: o.st,
  scale: { headline: o.h, value: o.v ?? null, unit: o.u || '', note: o.n || '' },
  area: o.area || '未公开',
  completion: o.done || '未公开',
  partners: o.p || [],
  summary: o.sum,
  details: o.det || [],
  sources: o.src.map(([title, publisher, date, url]) => ({ title, publisher, date, url })),
  verifiedAt: V,
});

const S = {
  cdut: ['平台介绍 / 国家超级计算成都中心', '成都超算中心（电子科技大学）', '2026', 'https://planet.cdut.edu.cn/ptjs.htm'],
  stdaily: ['中国移动（宁夏中卫）数据中心：4.8 万架投产', '科技日报', '2025-05-21', 'https://www.stdaily.com/web/gdxw/2025-05/21/content_343183.html'],
  jsbs: ['嘉善打造长三角算力高地', '嘉善新闻网 / 江苏经济报', '2026-01-13', 'https://jsbs.jsxww.cn/html/2026-01/13/content_133722_19214481.htm'],
  nsccwx: ['国家超级计算无锡中心简介', '国家超级计算无锡中心', '2026', 'http://10thnsccwx.nsccwx.cn/?m948page=2'],
  abci: ['About ABCI', 'AIST / ABCI', '2026', 'https://abci.ai/en/about_abci/'],
  eqTy3: ['Equinix TY3 Data Sheet', 'Equinix', '2026', 'https://www.equinix.com/content/dam/eqxcorp/ja_jp/documents/resources/ibx-tech-specs/ibx_ty3_jp.pdf'],
  nchc: ['NCHC 高性能计算资源简报', '台湾国家高速网络与计算中心', '2025', 'https://www.nchc.org.tw/UploadImage/PageEdit/638920899584150350.pdf'],
  googleTw: ['Data centers in Taiwan', 'Google', '2026', 'https://datacenters.google/locations/taiwan/'],
  kakao: ['Kakao 完成政府 GPU 项目 B200 部署', 'Kakao Corp.', '2026-01-02', 'https://www.kakaocorp.com/page/detail/11917?lang=ENG'],
  krPdf: ['국내 AI 데이터센터 투자 및 정책 분석', 'DS Investment Securities', '2026-11-26', 'https://m.stock.naver.com/pdf?url=https%3A%2F%2Fstock.pstatic.net%2Fstock-research%2Findustry%2F66%2F20261126_industry_958384000.pdf&documentType=research&documentId=47246'],
  eqSg3: ['Equinix SG3 Singapore', 'Equinix', '2026', 'https://www.equinix.com/data-centers/asia-pacific-colocation/singapore-colocation/singapore-data-center/sg3'],
  awsTh: ['Announcing the new AWS Asia Pacific (Thailand) Region', 'Amazon Web Services', '2025-01-10', 'https://aws.amazon.com/cn/blogs/china/announcing-the-new-aws-asia-pacific-thailand-region/'],
  awsRegions: ['AWS Global Infrastructure Regions & Zones', 'Amazon Web Services', '2026', 'https://docs.aws.amazon.com/pdfs/global-infrastructure/latest/regions/regions-zones.pdf'],
  capacity: ['Malaysia\'s data centre ceiling', 'Capacity Global', '2026-11', 'https://capacityglobal.com/news/malaysias-data-centre-ceiling/'],
  sify: ['Sify Rabale / Mumbai Data Center', 'Sify Infinit Spaces', '2026', 'https://sifyinfinitspaces.com/data-center/mumbai-data-center/'],
  gdcIndia: ['Operational Data Centres in India', 'GlobalDCWiki', '2026', 'https://www.globaldcwiki.com/data-centres/india/operational'],
  kase: ['Freedom Holding 与哈萨克斯坦签署主权 AI 中心合作', 'KASE 哈萨克斯坦证券交易所', '2026', 'https://www.kase.kz/en/information/news/show/1554797'],
  emergent: ['Freedom Holding plans $400M NVIDIA B300 order for Kazakhstan', 'Emergent.sh', '2026', 'https://emergent.sh/news/freedom-holding-plans-400m-nvidia-b300-order-kazakhstan'],
  ktel: ['Kazakhtelecom 2025 年度报告（全国 23 座数据中心）', 'Kazakhtelecom', '2026', 'https://telecom.kz/storage/uploads/a9/67/7fd9a94e6756da42b27775384c6fad3f8dc0db73/JJDsw3fy9AvALwDzYNBJ08cNk8lwFbZzlcrLl09G.pdf'],
  nextM3: ['About M3 Melbourne', 'NEXTDC', '2026', 'https://www.nextdc.com/community/about-m3-melbourne'],
  nextMap: ['NEXTDC Hyperscale Map', 'NEXTDC', '2026', 'https://www.nextdc.com/hyperscale-map'],
  datacom: ['Datacom acquires T4\'s Auckland data centre', 'Datacom', '2026', 'https://datacom.com/au/en/insights/press-release/datacom-acquires-t4-s-auckland-data-centre'],
};

export const items = [
  // ── 东亚 10 ──
  e({ id:'cn-chengdu-nscc', name:'National Supercomputing Center in Chengdu', zh:'国家超级计算成都中心', op:'国家超级计算成都中心', country:'中国', cc:'CN', region:'east-asia', city:'四川省成都市天府新区兴隆湖畔', lat:30.4850, lng:104.0700, st:'operating', h:'170 PFlops（一期）', v:170, u:'PFlops', n:'成都超算中心官方平台介绍：占地 36 亩、总建面约 6.17 万 m²，总投资 25 亿元，一期峰值 170 PFlops。', area:'约 6.17 万 m²（占地 36 亩）', done:'2020 年 9 月建成；2021 年 6 月通过科技部验收', p:['国家超级计算成都中心','成都天府新区','科技部'], sum:'国家超级计算成都中心位于天府新区兴隆湖畔，总建面约 6.17 万 m²，一期 170 PFlops，2020 年建成、2021 年通过科技部验收。', det:['官网披露占地 36 亩、总建筑面积约 6.17 万平方米、总投资 25 亿元。','一期建设峰值计算能力 170 PFlops，服务成渝地区科研、产业仿真与人工智能。','2021 年 6 月通过科技部组织的国家超级计算中心验收。'], src:[S.cdut] }),

  e({ id:'cn-zhongwei-china-mobile', name:'China Mobile (Ningxia Zhongwei) Data Center', zh:'中国移动（宁夏中卫）数据中心', op:'中国移动宁夏公司', country:'中国', cc:'CN', region:'east-asia', city:'宁夏回族自治区中卫市', lat:37.5000, lng:105.1900, st:'operating', h:'4.8 万架已投产（二期规划 15 万架 / 10 万卡）', n:'科技日报 2025-05 报道：一期 200 亩满载，7 栋机房，4.8 万架投产、上架率 99.8%，累计投资 40 亿元；二期规划 15 万架/10 万卡智算能力。', area:'一期 200 亩（7 栋机房楼）', done:'一期已满载；二期扩建中', p:['中国移动宁夏公司','美团','阿里巴巴','腾讯','字节跳动'], sum:'中国移动在宁夏中卫的"东数西算"枢纽节点，一期 4.8 万架已满负荷运行，累计投资 40 亿元，二期规划 15 万架与 10 万卡智算规模。', det:['一期占地 200 亩、7 栋机房楼，投产 4.8 万架，上架率 99.8%，累计投资 40 亿元。','客户覆盖美团、阿里巴巴、腾讯、字节跳动等互联网与 AI 企业。','二期规划新增约 15 万架机架与 10 万卡级智算能力（科技日报口径）。'], src:[S.stdaily] }),

  e({ id:'cn-jiashan-alibaba', name:'Alibaba Yangtze River Delta Intelligent Computing Base', zh:'阿里巴巴长三角智能计算基地（浙江嘉善）', op:'阿里巴巴', country:'中国', cc:'CN', region:'east-asia', city:'浙江省嘉兴市嘉善经济技术开发区', lat:30.8420, lng:120.9200, st:'operating', h:'约 20 万台服务器 / 万卡级智算', n:'嘉善官方报道：总建面约 24.88 万 m²、10 幢数据中心楼，可支撑 20 万台服务器及万卡级智算集群；2025-06 A/G/F 三幢交付。', area:'约 24.88 万 m²（10 幢数据中心楼）', done:'2025 年 6 月 A/G/F 三幢交付；持续建设', p:['阿里巴巴','嘉善经济技术开发区','中国电信（同园区枢纽）','中国移动（同园区智算中心）'], sum:'阿里巴巴在浙江嘉善的长三角智能计算基地，总建面约 24.88 万 m²、10 幢机房楼，可支撑 20 万台服务器与万卡级智算，2025 年 6 月首批三幢交付。', det:['园区规划 10 幢数据中心楼，总建筑面积约 24.88 万平方米，可支撑约 20 万台服务器。','2025 年 6 月 A、G、F 三幢机房完成交付，支撑万卡级 AI 算力集群。','同在嘉善的中国电信长三角国家枢纽嘉兴算力中心一期约 15.5 万 m²，中国移动嘉善智算中心约 8.26 万 m²/15000P，形成县域超大规模算力集聚。'], src:[S.jsbs] }),

  e({ id:'cn-wuxi-nscc', name:'National Supercomputing Center in Wuxi', zh:'国家超级计算无锡中心（神威·太湖之光）', op:'国家超级计算无锡中心', country:'中国', cc:'CN', region:'east-asia', city:'江苏省无锡市滨湖区', lat:31.4900, lng:120.2900, st:'operating', h:'神威·太湖之光（持续升级）', n:'无锡超算中心运营"神威·太湖之光"，2016 年 6 月对外开放，曾四度蝉联 TOP500 第一；官方页面未披露最新统一 PFlops 口径。', area:'未公开', done:'2016 年 6 月建成开放；持续升级', p:['国家超级计算无锡中心','清华大学','江苏省产业技术研究院'], sum:'国家超级计算无锡中心，搭载国产"神威·太湖之光"超级计算机，2016 年 6 月投入开放服务，是中国超算自主可控的标志性设施。', det:['中心于 2016 年 6 月正式对外开放运营，由清华大学团队参与研制与运维。','"神威·太湖之光"采用全国产申威处理器与高速互连网络，曾连续四次位列 TOP500 榜首。','当前重点面向气候模拟、生命科学、材料计算与 AI 交叉应用。'], src:[S.nsccwx] }),

  e({ id:'jp-kashiwa-abci', name:'AIST ABCI Supercomputer (Kashiwa)', zh:'日本 AIST ABCI 人工智能超算（柏市）', op:'AIST / ABCI', country:'日本', cc:'JP', region:'east-asia', city:'千叶县柏市（Kashiwa，AIST 柏园区）', lat:35.8500, lng:140.0300, st:'operating', h:'ABCI 3.0（2025 年 1 月升级）', n:'ABCI 官网：2018-08 投运，2021-05 升级 2.0，2025-01 升级至 3.0，为日本国家级 AI 计算基础设施。', area:'未公开', done:'2018 年 8 月投运；2025 年 1 月升级至 3.0', p:['AIST（日本国立产业技术综合研究所）','Fujitsu','日本经济产业省（METI）'], sum:'日本 AIST 运营的国家级 AI 超算 ABCI，2018 年投运，2025 年 1 月升级至 ABCI 3.0，面向日本产学研提供 GPU 算力。', det:['ABCI（AI Bridging Cloud Infrastructure）由日本经济产业省支持、AIST 建设运营、富士通承建。','2021 年 5 月升至 2.0，2025 年 1 月升至 3.0，持续扩容以支撑生成式 AI 研发。','定位为" bridging "产学研算力平台，服务日本国内大模型与科研团队。'], src:[S.abci] }),

  e({ id:'tw-nchc-nano5', name:'NCHC NANO5 Supercomputer', zh:'台湾国研院国网中心 NANO5 超算（新竹）', op:'NCHC（国家高速网络与计算中心）', country:'中国台湾', cc:'TW', region:'east-asia', city:'新竹市（NCHC）', lat:24.7800, lng:120.9900, st:'operating', h:'13.06 PFlops（TOP500 Rmax，2025）', v:13.06, u:'PFlops', n:'NCHC 简报：NANO5 在 2025 年 TOP500 中 Rmax 达 13,060,000 GFlops（约 13.06 PFlops），2025 年 1 月开放服务。', area:'未公开', done:'2025 年 1 月开放服务', p:['NCHC（台湾国家高速网络与计算中心）','台湾国家科学及技术委员会（NSTC）'], sum:'台湾国研院国网中心 2025 年启用的 NANO5 超级计算机，TOP500 Rmax 约 13.06 PFlops，服务台湾科研与 AI 算力需求。', det:['NCHC 官方简报记录 NANO5 2025 年 TOP500 Rmax 为 13,060,000 GFlops，即约 13.06 PFlops。','2025 年 1 月起对外开放计算服务，是台湾最高性能公共超算资源之一。','NCHC 位于新竹，与台湾的高速学术网络（TANet）直连。'], src:[S.nchc] }),

  e({ id:'tw-changhua-google', name:'Google Changhua Data Center', zh:'Google 彰化数据中心', op:'Google', country:'中国台湾', cc:'TW', region:'east-asia', city:'彰化县（北斗镇 / 沿海园区）', lat:23.9500, lng:120.4200, st:'operating', h:'未公开（自 2011 年起累计投资逾 16 亿美元）', n:'Google 官方地点页：自 2011 年起在彰化投资超过 16 亿美元，并与台湾电力公司等共建民用电厂（2024 年投运）。', area:'未公开', done:'2011 年起投运；2024 年配套电厂投运', p:['Google','台湾电力公司 / TGECA（共建电厂）'], sum:'Google 在台湾彰化的数据中心，自 2011 年起累计投资逾 16 亿美元，并通过与台电共建专用燃气电厂解决供电与绿化协议问题。', det:['Google 官方地点页披露自 2011 年以来在彰化县投资超过 16 亿美元。','Google 与台湾电力公司（经 TGECA 框架）合作建设的民用电厂于 2024 年投运，专门支持数据中心用电并配合绿电采购。','该数据中心是 Google 在东亚的重要云区域节点之一。'], src:[S.googleTw] }),

  e({ id:'kr-ansan-kakao', name:'Kakao Ansan GPU Data Center', zh:'Kakao 安山 GPU 数据中心', op:'Kakao', country:'韩国', cc:'KR', region:'east-asia', city:'京畿道安山市（Ansan）', lat:37.3400, lng:126.7100, st:'operating', h:'B200 2,424 张（政府 GPU 项目安山 DC 口径）', v:2424, u:'GPU', n:'韩国券商报告列"安산 DC, B200 2,424 장"；Kakao 2026-01-02 公告称 B200 255 节点提前完成政府 GPU 部署。', area:'未公开', done:'2025 年底部署完成；2026-01-02 启动 beta 服务', p:['Kakao','韩国科学技术信息通信部（MSIT）','NVIDIA'], sum:'Kakao 在安山的 GPU 数据中心，部署约 2,424 张 NVIDIA B200（255 节点），承担韩国政府国家 AI 算力基础设施项目。', det:['Kakao 2026-01-02 公告称其承建的政府 GPU 集群已提前达到 255 节点 B200 目标并启动 beta 服务。','韩国券商 2026-11 报告在政府 GPU 项目表中列出"안산 DC, B200 2,424 장"（安山 DC）。','Kakao 另在南洋州规划第二座 80 MW AI 数据中心，预计 2029 年投运。'], src:[S.kakao, S.krPdf] }),

  e({ id:'kr-ulsan-skt-aws', name:'SK Telecom Ulsan AIDC (AWS Partnership)', zh:'SK 电讯蔚山 AI 数据中心（AWS 合作）', op:'SK Telecom / Amazon Web Services', country:'韩国', cc:'KR', region:'east-asia', city:'蔚山广域市（Ulsan）', lat:35.5300, lng:129.3100, st:'construction', h:'初期 100 MW → 规划 1 GW（一期 6 万 GPU）', v:100, u:'MW', n:'韩国 DS Investment Securities 报告：蔚山 AIDC 与 AWS 合作，初期 100 MW、长期 1 GW，一期 60,000 GPU，目标 2027 年完工。', area:'未公开', done:'在建；目标 2027 年完工', p:['SK Telecom','Amazon Web Services','NVIDIA'], sum:'SK 电讯与 AWS 合作在蔚山建设的 AI 数据中心，初期 100 MW、长期规划 1 GW，一期部署约 6 万张 GPU，目标 2027 年完工。', det:['券商报告将其列为韩国三大新建超大规模 AIDC 项目之一（另含 Kakao 南洋州 80 MW、SK 瑞山等）。','AWS 参与合作意味着该园区可能承载 AWS 在韩国的 AI/云容量扩展。','数据来自韩国券商 2026-11 产业报告，非企业官方新闻稿，容量口径需以后续官宣为准。'], src:[S.krPdf] }),

  // ── 东南亚 4 ──
  e({ id:'sg-jurong-equinix-sg3', name:'Equinix SG3 Jurong West', zh:'Equinix SG3 裕廊西数据中心', op:'Equinix', country:'新加坡', cc:'SG', region:'southeast-asia', city:'裕廊西（Jurong West, Singapore）', lat:1.3400, lng:103.7100, st:'operating', h:'未公开（117,219 ft²，2N 供电，直接芯片液冷）', n:'Equinix 官方 SG3 页面：117,219 平方英尺、2N 电力冗余、支持直接芯片液冷（direct-to-chip liquid cooling）。', area:'约 1.09 万 m²（117,219 ft²）', done:'已投运', p:['Equinix'], sum:'Equinix 在新加坡裕廊西的 SG3 IBX，约 117,219 平方英尺，采用 2N 供电并支持直接芯片液冷，是东南亚高密度 AI 托管标杆。', det:['官方明确列出直接芯片液冷能力，适配高功率 GPU 机柜。','裕廊西同时聚集 Google 的 asia-southeast1 云区域（Jurong West）等设施，形成新加坡西部算力集群。','Equinix 在新加坡运营多座 IBX，SG3 是面向高密度计算的重要节点。'], src:[S.eqSg3] }),

  e({ id:'th-bangkok-aws', name:'AWS Asia Pacific (Thailand) Region', zh:'AWS 亚太（泰国）区域 · 曼谷', op:'Amazon Web Services', country:'泰国', cc:'TH', region:'southeast-asia', city:'曼谷（Bangkok）', lat:13.7563, lng:100.5018, st:'operating', h:'未公开（3 AZ，ap-southeast-7）', n:'AWS 2025-01-10 官方宣布泰国区域（ap-southeast-7）正式推出，设 3 个可用区。', area:'未公开', done:'2025 年 1 月 10 日正式推出', p:['Amazon Web Services'], sum:'AWS 于 2025 年 1 月正式启用的泰国区域（ap-southeast-7），位于曼谷，设 3 个可用区，是 AWS 在东南亚的第七个云区域。', det:['AWS 官方中文博客确认 ap-southeast-7 提供 3 个可用区并正式对客户开放。','该博客同时列出亚太既有区域：香港、海得拉巴、雅加达、马来西亚、墨尔本、孟买、大阪、首尔、新加坡、悉尼、东京及中国（北京/宁夏）。','泰国区域补齐 AWS 在湄公河次区域的低时延覆盖。'], src:[S.awsTh] }),

  e({ id:'my-elmina-google', name:'Google Elmina Data Center & Cloud Region', zh:'Google 雪兰莪 Elmina 数据中心与云区域', op:'Google', country:'马来西亚', cc:'MY', region:'southeast-asia', city:'雪兰莪州 Elmina Business Park（巴生谷）', lat:3.0800, lng:101.5400, st:'operating', h:'未公开（2024 承诺 20 亿美元；2026 追加 150 亿美元计划）', n:'Capacity Global 报道：Google 2024 年承诺 20 亿美元建设首座马来西亚数据中心与云区域；2026-11 再承诺 2027–28 投入 150 亿美元扩建新园区。', area:'未公开', done:'2024 动工；2027–28 进一步扩建', p:['Google','Elmina Business Park','Tenaga Nasional（电力）'], sum:'Google 在马来西亚雪兰莪 Elmina Business Park 的数据中心与云区域，2024 年承诺投资 20 亿美元，2026 年 11 月再宣布 2027–28 年追加约 150 亿美元。', det:['Elmina 是 Google 在马来西亚的首座数据中心与云区域所在地，2024 年起建设。','Capacity Global 2026-11 报道，Google 计划在 2027–2028 年于马来西亚新增约 150 亿美元数据中心投资。','与柔佛州 Kulai 的 YTL–Google 数据中心共同构成马来西亚南北双算力集群。'], src:[S.capacity] }),

  e({ id:'id-jakarta-aws', name:'AWS Asia Pacific (Jakarta) Region', zh:'AWS 亚太（雅加达）区域', op:'Amazon Web Services', country:'印度尼西亚', cc:'ID', region:'southeast-asia', city:'雅加达（Jakarta）', lat:-6.2088, lng:106.8456, st:'operating', h:'未公开（3 AZ，ap-southeast-3）', n:'AWS 泰国区域公告列出雅加达为亚太已运营区域之一（ap-southeast-3）；AWS 全球区域清单亦收录。', area:'未公开', done:'2023 年开区', p:['Amazon Web Services'], sum:'AWS 在印尼雅加达的云区域（ap-southeast-3），是 AWS 在东南亚人口最多市场的核心三可用区基础设施。', det:['AWS 官方 2025-01 泰国区域博客将"雅加达"列入已运营的亚太区域。','与新加坡、马来西亚区域互补，服务印尼本地数据驻留与低时延需求。','具体机房面积与 MW 未公开披露。'], src:[S.awsTh, S.awsRegions] }),

  // ── 南亚 3 ──
  e({ id:'in-hyderabad-aws', name:'AWS Asia Pacific (Hyderabad) Region', zh:'AWS 亚太（海得拉巴）区域', op:'Amazon Web Services', country:'印度', cc:'IN', region:'south-asia', city:'特伦甘纳邦海得拉巴（Hyderabad）', lat:17.3850, lng:78.4867, st:'operating', h:'未公开（3 AZ，ap-south-2）', n:'AWS 全球区域文档列明 Asia Pacific (Hyderabad) ap-south-2 为正式运营区域。', area:'未公开', done:'2023 年开区', p:['Amazon Web Services'], sum:'AWS 于 2023 年在印度海得拉巴启用的第二个印度云区域（ap-south-2），与孟买 ap-south-1 共同构成印度双区域布局。', det:['AWS 官方区域清单确认 ap-south-2（Hyderabad）设 3 个可用区并运营中。','海得拉巴是印度南部科技与制药产业中心，该区域强化了印度本地云与 AI 容量。','具体 IT 负载未由 AWS 公开披露。'], src:[S.awsRegions, S.awsTh] }),

  e({ id:'in-greater-noida-yotta', name:'Yotta D1 Greater Noida Data Center', zh:'Yotta D1 大诺伊达数据中心', op:'Yotta Data Services', country:'印度', cc:'IN', region:'south-asia', city:'北方邦大诺伊达（Greater Noida, UP）', lat:28.4700, lng:77.5100, st:'operating', h:'未公开（Yotta D1 园区）', n:'GlobalDCWiki 印度运营数据中心名录收录 Yotta D1, Greater Noida；印度全国共 58 座运营数据中心、约 972 MW IT。', area:'未公开', done:'已投运', p:['Yotta Data Services','Shapoorji Pallonji（集团背景）'], sum:'Yotta Data Services 在北方邦大诺伊达的 D1 运营数据中心，是印度北部德里 NCR 地区重要的本土云与 GPU 算力节点。', det:['GlobalDCWiki 将其列入印度 58 座运营数据中心之一（全国合计约 972 MW IT 负载）。','Yotta 依托 NVIDIA GPU 集群提供 "Shakti" 云 GPU 服务，D1 为其核心园区之一。','与 Yotta 在孟买 Panvel（NM1）及古瓦哈提的设施共同构成全国布局。'], src:[S.gdcIndia] }),

  e({ id:'in-guwahati-yotta', name:'Yotta Guwahati North East Data Center', zh:'Yotta 古瓦哈提东北区域数据中心', op:'Yotta Data Services', country:'印度', cc:'IN', region:'south-asia', city:'阿萨姆邦古瓦哈提（Guwahati, Assam）', lat:26.1400, lng:91.7400, st:'operating', h:'未公开（印度东北区域数据中心）', n:'GlobalDCWiki 印度运营数据中心名录收录 Yotta "North East Region, Guwahati"。', area:'未公开', done:'已投运', p:['Yotta Data Services','阿萨姆邦政府'], sum:'Yotta 在阿萨姆邦古瓦哈提的东北区域数据中心，是印度东北部少数大型运营算力设施之一，承担区域数字主权与边缘云覆盖。', det:['GlobalDCWiki 印度运营列表将其列为 Yotta 在东北地区的设施。','选址古瓦哈提可覆盖印度东北七邦，降低与孟买/诺伊达之间的网络时延。','据公开报道，该中心由 Yotta 与阿萨姆邦合作推进，具体 MW 未统一披露。'], src:[S.gdcIndia] }),

  // ── 中亚 2 ──
  e({ id:'kz-astana-sovereign-ai', name:'Kazakhstan Sovereign AI Center (Astana)', zh:'哈萨克斯坦主权 AI 中心（阿斯塔纳）', op:'Freedom Holding / 哈萨克斯坦政府', country:'哈萨克斯坦', cc:'KZ', region:'central-asia', city:'阿斯塔纳（Astana）', lat:51.1694, lng:71.4491, st:'construction', h:'一期 432 台 B300 / 6.5 MW（规划 20 亿美元 AI Hub）', v:6.5, u:'MW', n:'Emergent.sh 报道：约 4 亿美元 NVIDIA B300 订单支撑 20 亿美元主权 AI Hub，一期 432 台服务器、6.5 MW；需获出口许可。', area:'未公开', done:'规划/建设阶段；受 GPU 出口许可影响', p:['Freedom Holding','哈萨克斯坦人工智能和数字发展部','NVIDIA（拟采购）'], sum:'Freedom Holding 与哈萨克斯坦政府合作建设的 20 亿美元主权 AI 中心，一期规划 432 台 NVIDIA B300 服务器（约 6.5 MW），位于阿斯塔纳。', det:['KASE 公告确认 Freedom Holding 与哈萨克斯坦人工智能和数字发展部签署合作，建设主权 AI 基础设施。','Emergent.sh 报道称拟订购约 4 亿美元 NVIDIA B300 GPU，一期 432 台服务器、6.5 MW。','大规模 GPU 部署仍需美国出口许可，实际交付规模存在不确定性。'], src:[S.kase, S.emergent] }),

  e({ id:'kz-almaty-kazakhtelecom', name:'Kazakhtelecom National Data Center Network', zh:'哈萨克电信全国数据中心网络（阿拉木图总部口径）', op:'Kazakhtelecom', country:'哈萨克斯坦', cc:'KZ', region:'central-asia', city:'阿拉木图（Almaty，集团总部；全国 23 座）', lat:43.2389, lng:76.8897, st:'operating', h:'全国 23 座数据中心（集团口径）', n:'Kazakhtelecom 2025 年度报告披露在全国各州运营 23 座数据中心（23 data centres in all regions of Kazakhstan）。', area:'未公开', done:'多期投运', p:['Kazakhtelecom'], sum:'哈萨克电信在全国各州运营的 23 座数据中心网络，以阿拉木图总部为管理枢纽，是中亚覆盖最广的运营商级托管与云基础设施。', det:['2025 年年报明确披露全国 23 座数据中心，覆盖哈萨克斯坦所有地区。','该条目为集团网络汇总口径（地图锚点取总部阿拉木图），非单一机房楼容量。','与阿斯塔纳主权 AI 中心共同支撑中亚算力需求。'], src:[S.ktel] }),

  // ── 大洋洲 3 ──
  e({ id:'au-west-footscray-nextdc-m3', name:'NEXTDC M3 Melbourne', zh:'NEXTDC M3 墨尔本数据中心', op:'NEXTDC', country:'澳大利亚', cc:'AU', region:'oceania', city:'维多利亚州西富茨克雷 / Tottenham（墨尔本）', lat:-37.8000, lng:144.8900, st:'operating', h:'未公开（Stage 1/2 已投运）', n:'NEXTDC 官方 M3 页面：位于墨尔本 West Footscray / Tottenham，Stage 1 与 Stage 2 已投入运营，为超大规模与云客户提供扩容空间。', area:'未公开', done:'Stage 1/2 已投运；后续分期扩建', p:['NEXTDC'], sum:'NEXTDC 在墨尔本西富茨克雷的 M3 数据中心，Stage 1/2 已投运，是维多利亚州面向云与 AI 客户的大型扩建型园区。', det:['NEXTDC 官方社区页面确认 M3 的 Stage 1 与 Stage 2 已投入服务。','M3 与 NEXTDC 墨尔本 M1/M2 共同构成当地多园区互联布局。','最终总 IT 负载以 NEXTDC 后续分期公告为准。'], src:[S.nextM3] }),

  e({ id:'au-perth-nextdc-p2', name:'NEXTDC P2 Perth CBD', zh:'NEXTDC P2 珀斯 CBD 数据中心', op:'NEXTDC', country:'澳大利亚', cc:'AU', region:'oceania', city:'西澳大利亚州珀斯 CBD（Perth）', lat:-31.9505, lng:115.8605, st:'operating', h:'20+ MW（P2；P1 10+ MW）', v:20, u:'MW', n:'NEXTDC Hyperscale Map：P2 Perth CBD 12,000 m²、20+ MW；P1 Malaga 3,000 m²、10+ MW，均处于运营状态。', area:'约 1.2 万 m²（P2；P1 3,000 m²）', done:'已投运', p:['NEXTDC'], sum:'NEXTDC 在珀斯 CBD 的 P2 数据中心，约 12,000 m²、20+ MW，与北郊 Malaga 的 P1（10+ MW）构成西澳双站点布局。', det:['NEXTDC 官方超大规模地图列出 P2：12,000 m² 机房面积、20+ MW IT 容量。','P1（Malaga）为 3,000 m²、10+ MW，两站点均处于运营状态。','珀斯是澳大利亚通往东南亚与印度洋海底光缆的重要登陆点。'], src:[S.nextMap] }),

  e({ id:'nz-auckland-datacom', name:'Datacom Auckland Data Centre', zh:'Datacom 奥克兰数据中心（原 T4）', op:'Datacom', country:'新西兰', cc:'NZ', region:'oceania', city:'奥克兰（Auckland）', lat:-36.8485, lng:174.7633, st:'operating', h:'未公开（新西兰 5 站点，累计投资 >2 亿澳元）', n:'Datacom 收购 T4 奥克兰数据中心的官方新闻稿：在新西兰运营 5 个数据中心站点、累计投资超过 2 亿澳元，并升级液冷支持 AI 高密度负载。', area:'未公开', done:'运营中并持续升级（含 AI 液冷改造）', p:['Datacom','T4 Group（原业主）'], sum:'Datacom 收购 T4 后运营的奥克兰数据中心，是其在新西兰 5 个站点中的核心设施，累计投资超 2 亿澳元并引入液冷支持 AI 负载。', det:['Datacom 官方新闻稿确认收购 T4 的奥克兰数据中心并整合进其区域网络。','公司在新西兰共运营 5 个数据中心站点，累计投资超过 2 亿澳元。','升级方向包括液冷与高密度机柜，以承接 AI 推理与主权云工作负载。'], src:[S.datacom] }),
];

await writeFile(new URL('./apac-oceania.json', import.meta.url), `${JSON.stringify(items, null, 2)}\n`, 'utf8');
console.log(`wrote ${items.length} items → research/expand/apac-oceania.json`);
