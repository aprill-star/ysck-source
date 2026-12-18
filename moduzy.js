/* 魔都资源网（moduzy3 / list6 里番动漫）：走 mdzyapi 公开采集 API。 */
(function () {
  const SITE = 'https://moduzy3.com';
  const API = 'https://www.mdzyapi.com/api.php/provide/vod/';
  const PAGE_SIZE = 20;
  const fail = () => Park.error('PARSE', '魔都资源 API 返回的数据无效');

  const idOf = value => {
    const v = String(value == null ? '' : value).trim();
    const m = /\/id\/(\d+)/.exec(v) || /(\d+)(?:\.html)?$/.exec(v);
    if (!m) throw Park.error('CONFIG', '作品编号无效');
    return m[1];
  };
  const pageOf = value => {
    const page = value == null ? 1 : value;
    if (!Number.isSafeInteger(page) || page < 1 || page > 100000) throw Park.error('CONFIG', '分页参数无效');
    return page;
  };
  const str = v => typeof v === 'string' ? v.trim() : '';
  const coverUrl = raw => {
    const v = str(raw);
    if (!v) return '';
    try {
      const u = new URL(v, API);
      const parsed = Park.url.parse(u.href, API, [u.hostname]);
      return parsed ? parsed.href : '';
    } catch (_) { return ''; }
  };
  const uniq = list => [...new Set(list.filter(Boolean))];
  const strip = html => Park.html.strip(String(html || '')).slice(0, 1200);

  function item(v) {
    if (!v || !Number.isSafeInteger(v.vod_id) || !str(v.vod_name)) throw fail();
    return {
      id: String(v.vod_id),
      title: str(v.vod_name),
      subtitle: str(v.vod_remarks) || undefined,
      cover: coverUrl(v.vod_pic),
      coverAspect: 3 / 4,
      url: SITE + '/index.php/vod/detail/id/' + v.vod_id + '.html',
      language: 'zh',
      authors: [str(v.vod_director), str(v.vod_actor)].filter(Boolean),
      tags: uniq([str(v.type_name), str(v.vod_class), str(v.vod_area), str(v.vod_year)]),
      description: strip(v.vod_blurb || v.vod_content) || undefined,
      uploaded: str(v.vod_time) || undefined,
      mediaKind: 'video',
    };
  }

  function parsePlay(v) {
    const froms = String(v.vod_play_from || '').split('$$$');
    const groups = String(v.vod_play_url || '').split('$$$');
    const out = [];
    for (let i = 0; i < groups.length; i++) {
      const eps = groups[i].split('#').map(s => s.trim()).filter(Boolean).map((entry, idx) => {
        const at = entry.indexOf('$');
        const name = at >= 0 ? entry.slice(0, at).trim() : '';
        const url = at >= 0 ? entry.slice(at + 1).trim() : entry;
        return {name: name || ('第' + (idx + 1) + '集'), url};
      }).filter(e => /^https?:\/\//i.test(e.url));
      if (eps.length) out.push({index: i, from: str(froms[i]), eps});
    }
    return out;
  }
  function pickSource(sources) {
    return sources.find(s => /m3u8/i.test(s.from)) ||
      sources.find(s => s.eps.some(e => /\.m3u8(\?|$)/i.test(e.url))) ||
      sources[0] || null;
  }

  Park.register({
    key: 'moduzy',
    name: '魔都资源网',
    version: '0.1.0',
    minAppVersion: '0.15.6',
    type: 'video',
    category: 'hentai',
    color: '#E65100',
    language: 'zh',
    description: '魔都资源网 · 里番动漫与动漫影视资源；数据来自公开采集 API',
    homepage: SITE + '/list6/',
    domains: ['mdzyapi.com', 'moduzy3.com'],
    imageHeaders: {Referer: SITE + '/'},
    network: {mode: 'native', origin: 'https://www.mdzyapi.com', vpnHint: true},
    media: {mode: 'native', scope: 'session', origin: SITE},
    linkPatterns: [
      'https?://(?:www\\.)?moduzy\\d*\\.(?:com|net)/(?:index\\.php/vod/detail/id/|voddetail/|detail/)(\\d+)',
    ],
    idPattern: '^(\\d+)$',
    idExample: '94489',
    defaultFeed: 'type6',
    feeds: [
      {key: 'type6', label: '里番动漫'},
      {key: 'latest', label: '最新更新'},
      {key: 'type1', label: '国产动漫'},
      {key: 'type2', label: '日韩动漫'},
      {key: 'type3', label: '欧美动漫'},
      {key: 'type4', label: '港台动漫'},
      {key: 'type5', label: '动漫电影'},
      {key: 'type42', label: 'AI漫剧'},
      {key: 'type7', label: '电影'},
      {key: 'type8', label: '连续剧'},
      {key: 'type9', label: '综艺'},
    ],
    SITE, API,

    async api(params) {
      const url = API + '?' + Object.entries(params)
        .map(([k, v]) => encodeURIComponent(k) + '=' + encodeURIComponent(String(v))).join('&');
      let res;
      for (let attempt = 0; ; attempt++) {
        try {
          res = await this.http.json(url);
          break;
        } catch (err) {
          const code = err && err.code;
          const retryable = code === 'NETWORK' || code === 'TIMEOUT' || code === 'UNKNOWN' ||
            code === 'ECONNRESET' || code === 'ECONNABORTED';
          if (attempt > 0 || !retryable) throw err;
        }
      }
      if (!res || typeof res !== 'object' || res.code !== 1 || !Array.isArray(res.list)) throw fail();
      return res;
    },

    async feed(key, req = {}) {
      const page = pageOf(req.page);
      const params = {ac: 'videolist', pg: page};
      if (key !== 'latest') {
        const m = /^type(\d+)$/.exec(String(key || ''));
        if (!m) throw Park.error('CONFIG', '未知列表');
        params.t = m[1];
      }
      const res = await this.api(params);
      const items = res.list.map(item);
      const count = Number(res.pagecount) || 0;
      return {items, page, total: Number(res.total) || undefined, hasNext: page < count};
    },

    async search({keyword, page} = {}) {
      const p = pageOf(page);
      const q = str(keyword);
      if (!q) return {items: [], page: p, hasNext: false};
      if (q.length > 100) throw Park.error('CONFIG', '搜索关键词过长');
      const res = await this.api({ac: 'videolist', wd: q, pg: p});
      const items = res.list.map(item);
      const count = Number(res.pagecount) || 0;
      return {items, page: p, total: Number(res.total) || undefined, hasNext: p < count};
    },

    async detail(value) {
      const id = idOf(value);
      const res = await this.api({ac: 'videolist', ids: id});
      const v = res.list.find(x => String(x.vod_id) === id) || res.list[0];
      if (!v || String(v.vod_id) !== id) throw Park.error('NOT_FOUND', '作品不存在');
      const sources = parsePlay(v);
      const active = pickSource(sources);
      const chapters = active ? active.eps.map((e, i) => ({id: active.index + ':' + i, title: e.name})) : null;
      const base = item(v);
      return {
        ...base,
        description: strip(v.vod_content || v.vod_blurb) || undefined,
        tags: uniq([str(v.type_name), str(v.vod_class), str(v.vod_area), str(v.vod_year), str(v.vod_lang)])
          .map(name => ({name, keyword: name})),
        chapters: chapters && chapters.length > 1 ? chapters : null,
        singleChapterId: chapters && chapters.length ? chapters[0].id : undefined,
      };
    },

    async videos(value, episodeId = '_') {
      const id = idOf(value);
      const res = await this.api({ac: 'videolist', ids: id});
      const v = res.list.find(x => String(x.vod_id) === id) || res.list[0];
      if (!v || String(v.vod_id) !== id) throw Park.error('NOT_FOUND', '作品不存在');
      const sources = parsePlay(v);
      if (!sources.length) throw Park.error('UNSUPPORTED', '没有可用的播放地址');
      let source = pickSource(sources), idx = 0;
      if (episodeId && episodeId !== '_') {
        const m = /^(\d+):(\d+)$/.exec(String(episodeId));
        if (m) {
          const found = sources.find(s => s.index === Number(m[1]));
          if (found && found.eps[Number(m[2])]) { source = found; idx = Number(m[2]); }
        }
      }
      const ep = source.eps[idx];
      if (!ep) throw Park.error('NOT_FOUND', '剧集不存在');
      const isHls = /\.m3u8(\?|$)/i.test(ep.url) || /m3u8/i.test(source.from);
      return [{
        url: ep.url,
        quality: 1080,
        label: '原画',
        format: isHls ? 'hls' : 'mp4',
        preferred: true,
        headers: {Referer: SITE + '/'},
      }];
    },
  });
})();
