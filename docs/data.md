# 维护活动和地图数据

[回到 README](../README.md) · [活动类型定义](../src/events/data.ts) · [场馆坐标](../scripts/sources/venues.json)

## 在地图上添加一条活动

页面启动时读取 [public/events/list.json](../public/events/list.json)。在 `items` 数组中增加一个对象，更新顶层 `updated` 日期，刷新页面即可。下面是虚构示例，发布前请换成已核对的资料和原文链接。

```json
{
  "id": "example-reading-20261231",
  "city": "bj",
  "title": "湖畔跨年读书会",
  "kind": "体验",
  "venue": "朝阳公园",
  "lng": 116.48,
  "lat": 39.94,
  "start": "2026-12-31",
  "end": "2026-12-31",
  "slots": { "2026-12-31": ["14:00", "16:30"] },
  "price": "免费",
  "desc": "自带一本喜欢的书，任选一场参加。",
  "source": "主办方投稿",
  "url": "https://example.org/reading"
}
```

- `id` 在整个清单中唯一，浏览器用它识别收藏。合并重复活动时，可用 `aliases` 保留旧编号。
- `city` 取 `bj` 或 `dl`。经纬度使用 WGS84，先经度后纬度。类别可选节庆、展览、演出、市集、户外和体验。
- 起止日都计入档期。没有场次表时省略 `slots`，可用 `closed: [1]` 表示周一休馆。星期从周日 0 到周六 6。有场次表时按列出的日期匹配。`rangeUntil` 和 `rangeFrom` 可标明场次表覆盖范围之外仍有效的档期。
- 只有 `price` 等于 `免费` 时才会匹配免费筛选。其他来源放入 `refs` 数组，每项包含 `source` 和 `url`。

直接修改清单适合手工维护。**运行汇总脚本会重新生成清单**。如果要反复刷新，请将长期维护的活动放入下方的来源文件。

## 从来源文件汇总

在仓库根目录使用 Python 3.13、curl 和 Beautiful Soup。以下命令会请求外部公开页面，预览阶段只写入 `.cache/`。

```bash
python -m pip install beautifulsoup4
python -m unittest discover -s tests
npm run events:preview
```

1. 查看 `.cache/community-report.json` 中的失败请求、未匹配场馆和各城数量。预览结果在 `.cache/community-preview.json`。如要复用下载缓存，可运行 `npm run events:preview -- --reuse`。
2. 用浏览器打开 `.cache/social-review.html`，核实线索中的原文、档期、地点和票价。导出 JSONL 到 `scripts/sources/imports/`，每行一条记录。新增场馆先补到 [venues.json](../scripts/sources/venues.json)。
3. 执行 `npm run events:refresh`。脚本会保留旧清单到 `.cache/last-feed.json`，预览并重试缺页，比较两城数量，生成清单并运行测试。若来源不完整，先检查报告和上游页面结构。
4. 运行 `git diff -- public/events/list.json` 检查变化，确认后再构建发布。没有定时任务，刷新不触发部署。

[events.py](../scripts/events.py) 包含人工条目、豆瓣同城和大理赶集日历。[community.py](../scripts/community.py) 汇总演出周表、场馆展讯、社区日历和已核实的分享，合并重复活动及来源。其中部分链接和适配规则针对快照发布时的页面，上游更新后需同步维护。

[reviewed.jsonl](../scripts/sources/reviewed.jsonl) 是随仓库发布的已核实条目。[references.json](../scripts/sources/references.json) 按活动 ID 补充交叉来源。临时导入目录默认不提交。若要让其他人也能重建新增活动，请将核实后的公开字段合并进来源文件，避免与本地导入重复。周期活动可用 `weekdays`、`time` 和 `skip` 指定星期、开始时间和停办日期。

## 处理投稿

[Worker](../worker/index.mjs) 接收活动和场馆认领，联系方式单独保存在 D1 的 `contact` 列。审核时核对原文、档期、场馆、重复记录和自由填写的文字。认领单独处理，不会自动授予编辑权限。

将审核通过的活动标为 `approved`，从自己的 D1 导出以下查询的结果行，保存为 `.cache/approved.json`。文件顶层应是行对象数组，`payload` 保留为 JSON 字符串。

```sql
SELECT id, type, status, payload
FROM inbox
WHERE type = 'event' AND status = 'approved';
```

```bash
python scripts/approve.py .cache/approved.json
npm run events:preview
```

导入器只选公开字段，按回执编号更新本机的 `scripts/sources/imports/organizers.jsonl`。确认预览后再按上节刷新、构建和发布。不要提交数据库导出、联系方式、会话参数和未审核材料。

## 重建底图

仓库内已有北京约 34 × 34 公里和大理约 52.5 × 52.5 公里的底图。只更新活动时无需执行此步骤。

```bash
python -m pip install numpy scipy pillow
node scripts/event-tiles.mjs
python scripts/event-map.py
npm test
```

第一步脚本用 curl 下载 OpenFreeMap 矢量瓦片并缓存在 `.cache/`。第二步生成两座城市的 WebP 底图、场景 JSON 和道路标签。修改覆盖范围时，请一并核对 [point()](../src/events/data.ts)、[相机与地名](../src/events/EventMap.tsx) 和 [场景坐标](../src/events/scene.ts)。
