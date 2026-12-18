/* 淫涩仓库（ysck）：MacCMS 成人视频站，列表/搜索 HTML 解析，播放取 player_data 的 m3u8。 */
(function () {
  const BASE = 'https://agr.ysck6.casa/cn/home/web';

  function playUrl(id, sid, nid) {
    return BASE + '/index.php/vod/play/id/' + id +
      '/sid/' + (sid || 1) + '/nid/' + (nid || 1) + '.html';
  }

  Park.register({
    key: 'ysck',
    name: '淫涩仓库',
    version: '0.2.0',
    minAppVersion: '0.15.6',
    type: 'video',
    category: 'adult',
    language: 'zh',
    color: '#C62828',
    homepage: 'https://rny.ysck8.pics/cn/home/web/',
    description: '淫涩仓库 · 精品成人视频，支持最新、日/周/月/年排行榜、分类与搜索',
    domains: ['rny.ysck8.pics', 'agr.ysck6.casa'],
    network: {mode: 'native', origin: BASE, vpnHint: true},
    imageHeaders: {Referer: BASE + '/'},
    defaultFeed: 'latest',
    feeds: [
      {key: 'latest', label: '最新更新'},
      {key: 'hot', label: '总排行榜'},
      {key: 'hot_day', label: '日排行榜'},
      {key: 'hot_week', label: '周排行榜'},
      {key: 'hot_month', label: '月排行榜'},
      {key: 'hot_year', label: '年排行榜'},
      {key: 'type20', label: '亚洲情色'},
      {key: 'type21', label: '制服师生'},
      {key: 'type22', label: '卡通动漫'},
      {key: 'type23', label: '三级伦理'},
      {key: 'type24', label: '强奸乱伦'},
      {key: 'type25', label: '偷拍自拍'},
      {key: 'type26', label: '中文字幕'},
      {key: 'type27', label: '欧美性爱'},
      {key: 'type28', label: '人妻熟女'},
      {key: 'type29', label: '无码专区'},
    ],
    linkPatterns: [
      '(?:rny\\.ysck8\\.pics|agr\\.ysck6\\.casa)/cn/home/web/index\\.php/vod/(?:play|detail)/id/(\\d+)',
    ],
    idPattern: '^\\d+$',
    BASE,

    idValue(value) {
      const v = String(value == null ? '' : value).trim();
      const m = /\/vod\/(?:play|detail)\/id\/(\d+)/.exec(v) || /^(\d+)$/.exec(v);
      if (!m) throw Park.error('NOT_FOUND', '影片编号无效');
      return m[1];
    },

    siteUrl(value) { return Park.url.site(this, value); },

    coverUrl(value) {
      const raw = String(value || '').trim();
      if (!raw || /^data:/i.test(raw)) return '';
      try {
        const u = new URL(raw, this.BASE + '/');
        if (!/^https?:$/.test(u.protocol)) return '';
        return Park.url.parse(u.href, this.BASE, [u.hostname])?.href || '';
      } catch (_) { return ''; }
    },

    async page(url) {
      if (!this.siteUrl(url)) throw Park.error('CONFIG', '页面地址无效');
      const res = await this.http.get(url, {headers: {Referer: this.BASE + '/'}});
      if (!res.ok) {
        if (res.status === 404) throw Park.error('NOT_FOUND', '内容不存在');
        throw Park.error('HTTP', '站点返回 HTTP {status}', {params: {status: res.status}, status: res.status});
      }
      return {html: res.body, doc: Park.html.parse(res.body)};
    },

    cards(doc) {
      const items = [], seen = new Set();
      for (const card of doc.querySelectorAll('.video-card')) {
        const a = card.querySelector('.video-title a') || card.querySelector('a[href*="/vod/play/id/"]');
        const href = a ? a.getAttribute('href') || '' : '';
        const m = /\/vod\/play\/id\/(\d+)\/sid\/(\d+)\/nid\/(\d+)/.exec(href);
        if (!m || seen.has(m[1])) continue;
        const img = card.querySelector('img');
        const cover = this.coverUrl((img && (img.getAttribute('data-original') || img.getAttribute('data-src') || img.getAttribute('src'))) || '');
        const title = (Park.html.text(a) || '').replace(/\s+/g, ' ').trim();
        if (!cover || !title) continue;
        seen.add(m[1]);
        items.push({
          id: m[1],
          title,
          cover,
          coverAspect: 16 / 9,
          url: playUrl(m[1], m[2], m[3]),
          language: 'zh',
        });
      }
      return items;
    },

    feedUrl(key, page) {
      if (key === 'latest') return this.BASE + '/index.php/label/new/page/' + page + '.html';
      if (key === 'hot') return this.BASE + '/index.php/label/hot/page/' + page + '.html';
      if (key === 'hot_day') return this.BASE + '/index.php/label/hot_day/page/' + page + '.html';
      if (key === 'hot_week') return this.BASE + '/index.php/label/hot_week/page/' + page + '.html';
      if (key === 'hot_month') return this.BASE + '/index.php/label/hot_month/page/' + page + '.html';
      // 站点未提供年榜标签（hot_year 返回“非法请求”），年度榜沿用站点总排行榜。
      if (key === 'hot_year') return this.BASE + '/index.php/label/hot/page/' + page + '.html';
      const m = /^type(\d+)$/.exec(String(key || ''));
      if (m) return this.BASE + '/index.php/vod/type/id/' + m[1] + '/page/' + page + '.html';
      throw Park.error('CONFIG', '未知列表');
    },

    async feed(key, req) {
      const page = Math.max(1, Math.floor(Number(req && req.page) || 1));
      const {doc} = await this.page(this.feedUrl(key, page));
      const items = this.cards(doc);
      return {items, page, hasNext: items.length > 0};
    },

    async search(req) {
      const keyword = String((req && req.keyword) || '').trim();
      const page = Math.max(1, Math.floor(Number((req && req.page) || 1)));
      if (!keyword) return {items: [], page, hasNext: false};
      const url = this.BASE + '/index.php/vod/search/page/' + page +
        '/wd/' + encodeURIComponent(keyword) + '.html';
      const {doc} = await this.page(url);
      const items = this.cards(doc);
      return {items, page, hasNext: items.length > 0};
    },

    playerData(html) {
      const m = /var\s+player_data\s*=\s*(\{[\s\S]*?\})\s*<\/script>/.exec(html) ||
        /var\s+player_data\s*=\s*(\{[\s\S]*?\})\s*;/.exec(html);
      if (!m) return null;
      try { return JSON.parse(m[1]); } catch (_) { return null; }
    },

    async detail(value) {
      const id = this.idValue(value);
      const url = playUrl(id, 1, 1);
      const {html, doc} = await this.page(url);
      const title = (Park.html.text(doc.querySelector('.single-video-title h2 a, .single-video-title h2')) || '')
        .replace(/\s+/g, ' ').trim() ||
        (doc.title || '').replace(/\s*-\s*淫涩仓库\s*$/, '').trim();
      if (!title) throw Park.error('NOT_FOUND', '影片不存在');
      const pd = this.playerData(html);
      const imgEl = doc.querySelector('.single-video-author img');
      const cover = this.coverUrl(
        (imgEl && (imgEl.getAttribute('data-original') || imgEl.getAttribute('src'))) || (pd && pd.pic) || ''
      );
      const descEl = doc.querySelector('meta[name="description"]');
      const desc = (descEl ? String(descEl.getAttribute('content') || '') : '')
        .replace(/\s*-\s*高清视频在线观看\s*-\s*淫涩仓库\s*$/, '').trim();
      return {
        id,
        title,
        cover,
        coverAspect: 16 / 9,
        url,
        description: desc && desc !== title ? desc : undefined,
        language: 'zh',
        chapters: null,
        related: this.cards(doc).filter(x => x.id !== id).slice(0, 12),
      };
    },

    async videos(value) {
      const id = this.idValue(value);
      const url = playUrl(id, 1, 1);
      const {html} = await this.page(url);
      const pd = this.playerData(html);
      if (!pd || !pd.url) throw Park.error('PARSE', '没有解析到播放地址');
      const media = String(pd.url).trim();
      if (!/^https?:\/\//i.test(media)) throw Park.error('PARSE', '播放地址无效');
      return [{
        url: media,
        quality: '高清',
        format: /\.m3u8(\?|$)/i.test(media) ? 'hls' : 'mp4',
        headers: {Referer: url},
        preferred: true,
      }];
    },
  });
})();
