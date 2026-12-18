# HentaiPark 第三方站点

给 [Hentai-Park](https://github.com/twobirdsfly/Hentai-Park) 用的第三方站点仓库。

## 导入地址

把下面任意一条填进应用「我的 → 站点 → 添加站点」：

| 方式 | 地址 |
| --- | --- |
| GitHub Raw | `https://raw.githubusercontent.com/aprill-star/ysck-source/main/index.json` |
| jsDelivr | `https://cdn.jsdelivr.net/gh/aprill-star/ysck-source@main/index.json` |

## 站点

| key | 名称 | 类型 | 能力 |
| --- | --- | --- | --- |
| `ysck` | 淫涩仓库 | video / adult | 最新、热门、11 个分区、搜索、详情、HLS 播放 |
| `shionlib` | Shionlib | game / game | 资源更新、热门、最新发售、搜索、详情、资源列表（下载跳原站完成验证） |
| `moduzy` | 魔都资源网 | video / hentai | 里番动漫等分类、最新更新、搜索、详情、HLS 播放（mdzyapi 公开 API） |

## 更新流程

```bash
# 1. 修改脚本后升对应 version
# 2. 重新生成 index.json（含 sha256）
PARK_APP=/path/to/Hentai-Park node tools/make-index.mjs
# 3. 校验（可加 --only=<key>）
PARK_APP=/path/to/Hentai-Park node tools/verify.mjs --live
# 4. 推送
git add -A && git commit -m "update sources" && git push
# 5. 清 jsDelivr 缓存
bash tools/purge-cdn.sh aprill-star/ysck-source
```

## 站点说明

**ysck（淫涩仓库）**

原地址 `rny.ysck8.pics` 会 301 到 `agr.ysck6.casa`，脚本当前使用：

```
BASE = https://agr.ysck6.casa/cn/home/web
```

站点换域名时改 `ysck.js` 顶部的 `BASE`、`domains` 与 `homepage`。

**moduzy（魔都资源网）**

站点页面由 `_guard` 滑块验证保护，插件改用同站公开采集 API：

```
API = https://www.mdzyapi.com/api.php/provide/vod/
```

- 列表：`?ac=videolist&t=<type_id>&pg=<page>`（`/list6/` 对应 `t=6` 里番动漫）
- 搜索：`?ac=videolist&wd=<关键词>&pg=<page>`
- 详情：`?ac=videolist&ids=<vod_id>`
- 播放：解析 `vod_play_url` 的 `第01集$https://.../index.m3u8`，返回 HLS

**shionlib（书音的图书馆）**

使用公开 API `https://shionlib.com/api`：

- 列表：`/game/list`（`filter[sort_by]=resource_updated|hot_score|release_date`）
- 搜索：`/search?q=...&types=game`
- 详情：`/game/{id}/header` + `/game/{id}/details`
- 资源：`/game/{id}/download-source`

原站下载链接需要先通过浏览器里的 Cap 人机验证（hashwx + instrumentation），插件不在后台绕过验证：
`gameResources` 只列出资源和文件，`resolveGameResource` 返回原站作品页，由用户在浏览器中自行完成验证并下载。
