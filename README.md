# ReCity 城市活动地图

[逛北京](https://city.capyread.com/?city=bj) · [逛大理](https://city.capyread.com/?city=dl) · [本地运行](#本地运行) · [维护数据](docs/data.md) · [部署与投稿](#部署与投稿) · [MIT](LICENSE)

在立体街区里找一场演出、一个市集，或一条周末出游路线。点开地图上的数字，看看附近有哪些活动。选中一张卡片，就能查看场次、价格、原始出处和场馆位置。

![北京活动地图，左侧是近期活动列表，右侧是带聚合标记的立体街区](docs/beijing.jpg)

- **按计划找活动**　可叠加日期、来源、类别、关键词、免费和收藏筛选。场次按北京时间计算，支持多场演出、周期活动和休馆日。
- **在地图上逛**　拖动平移，滚轮或双指缩放，右键拖动旋转。支持立体与俯视视角切换。手机上可上下拖动列表，收藏保存在当前浏览器。
- **分享活动**　选择海报后，浏览器用 Tesseract.js 识别中文并预填表单。核对后可以投稿，也可以申请认领场馆。图片和识别草稿留在本机。

<details>
<summary>查看大理全景和手机界面</summary>

![大理活动地图，苍山与洱海之间的活动点位](docs/dali.jpg)

<img src="docs/mobile.jpg" alt="大理活动地图的手机视图" width="320">

</details>

## 本地运行

使用 Node.js 22.17 和 npm。仓库已包含两座城市的底图和活动快照，浏览地图无需地图密钥、数据库或 Python。

```bash
git clone https://github.com/Andrew-ppppeng/recity-events.git
cd recity-events
npm ci
npm run dev
```

打开终端显示的地址，默认是 [北京](http://localhost:5173/)，加上 [`?city=dl`](http://localhost:5173/?city=dl) 切换到大理。需要 WebGL 2 才能显示立体场景，平面底图和活动列表可以独立使用。

**看不到活动时**，点「全部日期」→「选择日期」，试试 `2026-12-31`，再搜索「蓝色港湾」。默认列表会隐藏已结束的活动。随仓库发布的快照采于 2026-12-29，共 668 条，北京 556 条、大理 112 条，包含往期记录。线上数据可能已更新。

## 项目结构

| 路径 | 内容 |
| --- | --- |
| [src/events/](src/events/) | React 界面、Three.js 场景、标记聚合、日期筛选、海报识别 |
| [public/events/](public/events/) | 活动清单、WebP 底图、道路标签和场景数据 |
| [scripts/](scripts/) | 活动汇总、审核导入、底图生成和浏览器回归测试 |
| [worker/](worker/) | 投稿与场馆认领接口、D1 表结构 |
| [tests/](tests/) | 活动数据、日期规则、来源合并、投稿和审核测试 |

想换一批活动，可以直接编辑 [list.json](public/events/list.json)，也可以使用 [数据维护指南](docs/data.md) 中的汇总脚本。启动和构建时不会自动采集外站数据。

## 测试和构建

```bash
npm test
npm run build
npm run preview
```

构建产物在 `dist/`。开发和构建前会从 npm 依赖复制 OCR 运行库及中文语言包，浏览器只在识别海报时加载它们。

要验证手机手势、两城切换、中文 OCR 和投稿，在运行 `npm run dev` 的同时另开一个终端执行以下命令。使用默认端口 5173，其他端口可通过环境变量 `EVENT_URL` 指定完整地址。OCR 测试使用中文字体，投稿写入模拟数据库。

```bash
npx playwright install chromium
npm run test:browser
```

## 部署与投稿

**静态站点**　将 `dist/` 发布到域名根目录即可浏览地图、筛选、收藏和识别海报。资源使用 `/events/` 绝对路径。Vite 和纯静态托管不处理 `POST /api/inbox`，保存投稿需要下方的服务端。

**本地联调**　完成构建后，在本机初始化 D1 并启动 Worker。示例配置可直接用于本地测试。

```bash
npx wrangler d1 execute recity-events-inbox --local --config wrangler.example.jsonc --file worker/schema.sql
npx wrangler dev --local --config wrangler.example.jsonc
```

**Cloudflare Workers + D1**　复制 [wrangler.example.jsonc](wrangler.example.jsonc) 为 `wrangler.jsonc`，在自己的账号下选择 Worker 名称。执行 `npx wrangler login` 和 `npx wrangler d1 create recity-events-inbox`，把返回的数据库 ID 填到 `database_id`，保留绑定名 `DB` 和 `ASSETS`，然后执行以下命令。

```bash
npx wrangler d1 execute recity-events-inbox --remote --file worker/schema.sql
npm run deploy
```

活动和场馆认领都会先进入 `pending` 队列。公开接口只接收投稿，不提供队列查询。活动经过人工核对、[导入并重新发布](docs/data.md#处理投稿)后才会显示在地图上。

## 数据与许可

原创代码按 [MIT 许可证](LICENSE) 开源。第三方数据、字体和依赖各自遵循原许可。活动详情保留来源链接，部分原文需在对应应用中查看。具体场次、票价、余票和临时调整请以主办方公告为准。

地图使用 [OpenFreeMap](https://openfreemap.org/) 和 [OpenMapTiles](https://openmaptiles.org/)，地理数据来自 [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright)，遵循 [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/)。场馆标记为近似位置，地标、建筑、车流和活动封面为示意。
