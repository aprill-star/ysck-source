# 淫涩仓库 第三方站点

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

## 更新流程

```bash
# 1. 修改 ysck.js 后升 version
# 2. 重新生成 index.json（含 sha256）
PARK_APP=/path/to/Hentai-Park node tools/make-index.mjs
# 3. 校验
PARK_APP=/path/to/Hentai-Park node tools/verify.mjs --live
# 4. 推送
git add -A && git commit -m "update ysck" && git push
# 5. 清 jsDelivr 缓存（把 REPO 换成 账号/仓库）
bash tools/purge-cdn.sh aprill-star/ysck-source
```

## 站点域名

原地址 `rny.ysck8.pics` 会 301 到 `agr.ysck6.casa`，脚本当前使用：

```
BASE = https://agr.ysck6.casa/cn/home/web
```

站点换域名时改 `ysck.js` 顶部的 `BASE`、`domains` 与 `homepage` 即可。
