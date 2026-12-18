/* Shionlib 书音的图书馆：公开 API 目录；下载由原站 Cap 验证，插件只做外部跳转。 */
(function () {
  const BASE = 'https://shionlib.com';
  const API = BASE + '/api';
  const PAGE_SIZE = 24;
  const fail = () => Park.error('PARSE', 'Shionlib 返回的数据无效');

  const idOf = value => {
    const v = String(value == null ? '' : value).trim();
    const m = /\/game\/(\d+)/.exec(v) || /^(\d+)$/.exec(v);
    if (!m) throw Park.error('CONFIG', '作品编号无效');
    return m[1];
  };
  const pageOf = value => {
    const page = value == null ? 1 : value;
    if (!Number.isSafeInteger(page) || page < 1 || page > 100000) throw Park.error('CONFIG', '分页参数无效');
    return page;
  };
  const nameOf = game => [game.title_zh, game.title_jp, game.title_en]
    .map(s => typeof s === 'string' ? s.trim() : '').find(Boolean) || '';
  const devNames = game => (Array.isArray(game.developers) ? game.developers : [])
    .map(x => x && x.developer && typeof x.developer.name === 'string' ? x.developer.name.trim() : '')
    .filter(Boolean);

  function coverOf(covers) {
    if (!Array.isArray(covers)) return null;
    const c = covers.find(x => x && x.type === 'pkgfront' && x.url) ||
      covers.find(x => x && x.type === 'dig' && x.url) ||
      covers.find(x => x && x.url);
    if (!c) return null;
    const url = Park.url.parse(c.url, BASE, ['images.yurari.moe']);
    if (!url) return null;
    const dims = Array.isArray(c.dims) ? c.dims : [];
    return { url: url.href, aspect: dims[0] > 0 && dims[1] > 0 ? dims[0] / dims[1] : 0.7 };
  }

  function item(game) {
    if (!game || !Number.isSafeInteger(game.id) || !nameOf(game)) throw fail();
    const cover = coverOf(game.covers);
    const tags = (Array.isArray(game.tags) ? game.tags : [])
      .map(t => t && typeof t.name === 'string' ? t.name.trim() : '')
      .filter(Boolean);
    return {
      id: String(game.id),
      title: nameOf(game),
      subtitle: (Array.isArray(game.aliases) ? game.aliases : []).filter(s => typeof s === 'string' && s).join(' / ') || undefined,
      cover: cover ? cover.url : '',
      coverAspect: cover ? cover.aspect : 0.7,
      url: BASE + '/zh/game/' + game.id,
      language: 'zh',
      authors: devNames(game),
      tags,
      views: Number.isSafeInteger(game.views) ? game.views : undefined,
      uploaded: game.resources && game.resources.latest ? game.resources.latest.at : undefined,
      mediaKind: 'game',
      contentDomain: 'game',
      contentRating: 'unknown',
    };
  }

  Park.register({
    key: 'shionlib',
    name: 'Shionlib',
    version: '0.1.0',
    minAppVersion: '0.15.6',
    type: 'game',
    category: 'game',
    color: '#7C6CF0',
    language: 'zh',
    description: '书音的图书馆 · Galgame 资源库，支持资源更新、热门、搜索与资源列表；下载需在原站完成验证',
    homepage: BASE + '/zh',
    domains: ['shionlib.com', 'images.yurari.moe'],
    imageHeaders: {Referer: BASE + '/'},
    network: {mode: 'native', origin: BASE, vpnHint: true},
    linkPatterns: ['https?://(?:www\\.)?shionlib\\.com/(?:[a-z]{2}(?:-[A-Za-z]{2,4})?/)?game/(\\d+)'],
    idPattern: '^(\\d+)$',
    idExample: '1947',
    defaultFeed: 'latest',
    feeds: [
      {key: 'latest', label: '资源更新'},
      {key: 'hot', label: '热门'},
      {key: 'release', label: '最新发售'},
    ],
    BASE, API,

    async api(path, params) {
      const url = API + path;
      let res;
      for (let attempt = 0; ; attempt++) {
        try {
          res = await this.http.json(url, params ? {params} : undefined);
          break;
        } catch (err) {
          const code = err && err.code;
          const retryable = code === 'NETWORK' || code === 'TIMEOUT' || code === 'UNKNOWN' ||
            code === 'ECONNRESET' || code === 'ECONNABORTED';
          if (attempt > 0 || !retryable) throw err;
        }
      }
      if (!res || typeof res !== 'object' || res.code !== 0) throw fail();
      return res.data;
    },

    async feed(key, req = {}) {
      const page = pageOf(req.page);
      const sort = {latest: 'resource_updated', hot: 'hot_score', release: 'release_date'}[key];
      if (!sort) throw Park.error('CONFIG', '未知列表');
      const data = await this.api('/game/list', {
        page, pageSize: PAGE_SIZE,
        'filter[sort_by]': sort, 'filter[sort_order]': 'desc',
      });
      if (!data || !Array.isArray(data.items)) throw fail();
      const meta = data.meta || {};
      const total = Number.isSafeInteger(meta.totalItems) ? meta.totalItems : undefined;
      return {
        items: data.items.map(item), page, total,
        hasNext: total !== undefined ? page * PAGE_SIZE < total : data.items.length === PAGE_SIZE,
      };
    },

    async search({keyword, page} = {}) {
      const p = pageOf(page);
      const q = String(keyword == null ? '' : keyword).trim();
      if (!q) return {items: [], page: p, hasNext: false};
      if (q.length > 100) throw Park.error('CONFIG', '搜索关键词过长');
      const data = await this.api('/search', {q, types: 'game', page: p, pageSize: PAGE_SIZE});
      if (!data || !data.games || !Array.isArray(data.games.items)) throw fail();
      const items = data.games.items.map(item);
      const total = Number.isSafeInteger(data.games.total) ? data.games.total : undefined;
      return {
        items, page: p, total,
        hasNext: total !== undefined ? p * PAGE_SIZE < total : items.length === PAGE_SIZE,
      };
    },

    async detail(value) {
      const id = idOf(value);
      const [header, details] = await Promise.all([
        this.api('/game/' + id + '/header'),
        this.api('/game/' + id + '/details'),
      ]);
      if (!header || !details || String(header.id) !== id) throw fail();
      const title = nameOf(header);
      if (!title) throw Park.error('NOT_FOUND', '作品不存在');
      const cover = coverOf(header.covers);
      const tagList = (Array.isArray(details.tags) ? details.tags : [])
        .map(row => row && row.tag && typeof row.tag.name === 'string' ? row.tag.name.trim() : '')
        .filter(Boolean)
        .map(name => ({name, keyword: name}));
      const intro = [details.intro_zh, details.intro_jp, details.intro_en]
        .map(s => typeof s === 'string' ? s.trim() : '').find(Boolean) || '';
      return {
        id,
        title,
        subtitle: (Array.isArray(header.aliases) ? header.aliases : []).filter(s => typeof s === 'string' && s).join(' / ') || undefined,
        cover: cover ? cover.url : '',
        coverAspect: cover ? cover.aspect : 0.7,
        url: BASE + '/zh/game/' + id,
        description: intro || undefined,
        tags: tagList.length ? [{namespace: 'tag', label: '标签', tags: tagList}] : [],
        authors: devNames(header),
        language: 'zh',
        mediaKind: 'game',
        contentDomain: 'game',
        contentRating: details.nsfw ? 'r18' : 'unknown',
        isNsfw: !!details.nsfw,
      };
    },

    formatSize(bytes) {
      const n = Number(bytes) || 0;
      if (n <= 0) return '';
      const units = ['B', 'KB', 'MB', 'GB', 'TB'];
      let i = 0, v = n;
      while (v >= 1024 && i < units.length - 1) { v /= 1024; i++; }
      return (i === 0 ? v : v.toFixed(v >= 100 ? 0 : v >= 10 ? 1 : 2)) + ' ' + units[i];
    },

    async sources(id) {
      const rows = await this.api('/game/' + id + '/download-source');
      if (!Array.isArray(rows)) throw fail();
      return rows;
    },

    async gameResources(value) {
      const id = idOf(value);
      const rows = await this.sources(id);
      const out = [];
      for (const r of rows) {
        if (!r || !Number.isSafeInteger(r.id)) continue;
        const files = (Array.isArray(r.files) ? r.files : [])
          .filter(f => f && Number.isSafeInteger(f.id) && f.stage === 'stored' &&
            typeof f.file_name === 'string' && f.file_name);
        if (!files.length) continue;
        const totalSize = files.reduce((sum, f) => sum + (Number(f.file_size) || 0), 0);
        const platforms = (Array.isArray(r.platform) ? r.platform : []).filter(p => typeof p === 'string');
        const languages = (Array.isArray(r.language) ? r.language : []).filter(l => typeof l === 'string');
        const bits = [];
        if (r.edition_name) bits.push(String(r.edition_name));
        if (r.form) bits.push({portable: '便携版', disc: '光盘镜像'}[r.form] || String(r.form));
        if (r.translation && r.translation !== 'none') {
          bits.push({official: '官方中文', group: '汉化', machine: '机器翻译'}[r.translation] || String(r.translation));
        }
        out.push({
          id: String(r.id),
          title: files.length === 1 ? files[0].file_name : (r.edition_name ? String(r.edition_name) : files.length + ' 个文件'),
          version: r.patch_version ? String(r.patch_version) : '',
          size: this.formatSize(totalSize),
          platforms, languages,
          notes: bits.join(' · '),
          testStatus: 'unknown',
          status: 'valid',
          channels: files.map(f => ({
            id: 'file:' + f.id,
            kind: 'external',
            label: f.file_name,
            size: this.formatSize(f.file_size),
          })),
        });
      }
      return out;
    },

    async resolveGameResource(value, resourceId, channelId) {
      const id = idOf(value);
      const rid = String(resourceId == null ? '' : resourceId);
      const fileId = String(channelId == null ? '' : channelId).replace(/^file:/, '');
      const rows = await this.sources(id);
      const resource = rows.find(r => r && String(r.id) === rid);
      if (!resource) throw Park.error('NOT_FOUND', '资源入口已更新，请刷新资源列表');
      const file = (Array.isArray(resource.files) ? resource.files : [])
        .find(f => f && String(f.id) === fileId && f.stage === 'stored');
      if (!file) throw Park.error('NOT_FOUND', '资源入口已更新，请刷新资源列表');
      const url = BASE + '/zh/game/' + id;
      return {kind: 'external', url, urls: [url], filename: file.file_name || ''};
    },
  });
})();
