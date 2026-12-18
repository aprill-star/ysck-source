/* PO18 全本（po18m.com）：Jieqi 小说站，列表/搜索 HTML 解析，正文按章抓取并拼接分页。 */
(function () {
  const BASE = 'https://www.po18m.com';
  const UA_REFERER = BASE + '/';
  const CATS = [
    [1, '校园言情'], [2, '都市言情'], [3, '古代言情'], [4, '罗曼史'],
    [5, '耽美'], [6, '百合'], [7, '同人'], [8, '奇幻玄幻'],
    [9, '网游竞技'], [10, '科幻异能'], [11, '恐怖灵异'], [12, '惊悚推理'],
    [13, '武侠仙侠'], [14, '历史军事'], [15, '穿越重生'], [16, '综合其它'],
  ];

  Park.register({
    key: 'po18',
    name: 'PO18全本',
    version: '0.1.0',
    minAppVersion: '0.15.6',
    type: 'novel',
    category: 'novel',
    language: 'zh',
    color: '#8E24AA',
    homepage: BASE + '/',
    description: 'PO18全本 · 成人小说，支持最新、全本、日/周/月/总点击榜、分类、搜索与按章阅读',
    domains: ['www.po18m.com', 'img.po18m.com'],
    network: {mode: 'native', origin: BASE, vpnHint: true},
    imageHeaders: {Referer: UA_REFERER},
    defaultFeed: 'latest',
    feeds: [
      {key: 'latest', label: '最新更新'},
      {key: 'rank_day', label: '日点击榜'},
      {key: 'rank_week', label: '周点击榜'},
      {key: 'rank_month', label: '月点击榜'},
      {key: 'rank_all', label: '总点击榜'},
      {key: 'completed', label: '全本小说'},
    ].concat(CATS.map(function (c) {
      return {key: 'type' + c[0], label: c[1]};
    })),
    linkPatterns: [
      'po18m\\.com/book/(\\d+)',
      'po18m\\.com/read/(\\d+)/\\d+',
    ],
    idPattern: '^\\d+$',
    BASE,

    idValue(value) {
      const v = String(value == null ? '' : value).trim();
      const m = /\/book\/(\d+)/.exec(v) || /\/read\/(\d+)\//.exec(v) || /^(\d+)$/.exec(v);
      if (!m) throw Park.error('NOT_FOUND', '作品编号无效');
      return m[1];
    },

    siteUrl(value) { return Park.url.site(this, value); },

    bookUrl(id) { return BASE + '/book/' + id + '/'; },

    coverFor(id) {
      // 站点封面规则：image/<id 除以 1000 取整>/<id>/<id>s.jpg
      const n = Number(id);
      return 'https://img.po18m.com/image/' + Math.floor(n / 1000) + '/' + id + '/' + id + 's.jpg';
    },

    coverUrl(value) {
      const raw = String(value || '').trim();
      if (!raw || /^data:/i.test(raw)) return '';
      try {
        const u = new URL(raw, BASE + '/');
        if (!/^https?:$/.test(u.protocol)) return '';
        return Park.url.parse(u.href, BASE, [u.hostname])?.href || '';
      } catch (_) { return ''; }
    },

    async page(url) {
      if (!this.siteUrl(url)) throw Park.error('CONFIG', '页面地址无效');
      const res = await this.http.get(url, {headers: {Referer: UA_REFERER}});
      if (!res.ok) {
        if (res.status === 404) throw Park.error('NOT_FOUND', '内容不存在');
        throw Park.error('HTTP', '站点返回 HTTP {status}', {params: {status: res.status}, status: res.status});
      }
      return {html: res.body, doc: Park.html.parse(res.body)};
    },

    textOf(el) {
      return (Park.html.text(el) || '').replace(/\s+/g, ' ').trim();
    },

    authors(box) {
      const out = [];
      for (const el of box.querySelectorAll('.author')) {
        const m = /^作\s*者[：:]\s*(.+)$/.exec(this.textOf(el));
        if (m && m[1] && out.indexOf(m[1]) < 0) out.push(m[1]);
      }
      return out;
    },

    cards(doc) {
      const items = [], seen = new Set();
      for (const box of doc.querySelectorAll('.bookbox')) {
        const a = box.querySelector('.bookname a') || box.querySelector('a[href*="/book/"]');
        const href = a ? a.getAttribute('href') || '' : '';
        const m = /\/book\/(\d+)\//.exec(href);
        if (!m || seen.has(m[1])) continue;
        const id = m[1];
        const title = this.textOf(a);
        if (!title) continue;
        const intro = this.textOf(box.querySelector('.update'));
        seen.add(id);
        items.push({
          id,
          title,
          cover: this.coverFor(id),
          coverAspect: 3 / 4,
          url: this.bookUrl(id),
          language: 'zh',
          authors: this.authors(box),
          description: intro || undefined,
        });
      }
      return items;
    },

    feedUrl(key, page) {
      if (key === 'latest') return BASE + '/sort/0/' + page + '.html';
      if (key === 'completed') return BASE + '/quanben/' + page + '.html';
      if (key === 'rank_all') return BASE + '/top/allvisit/' + page + '.html';
      if (key === 'rank_month') return BASE + '/top/monthvisit/' + page + '.html';
      if (key === 'rank_week') return BASE + '/top/weekvisit/' + page + '.html';
      if (key === 'rank_day') return BASE + '/top/dayvisit/' + page + '.html';
      const c = /^type(\d+)$/.exec(String(key || ''));
      if (c && Number(c[1]) >= 1 && Number(c[1]) <= 16) {
        return BASE + '/sort/' + c[1] + '/' + page + '.html';
      }
      throw Park.error('CONFIG', '未知列表');
    },

    async feed(key, req) {
      const page = Math.max(1, Math.floor(Number(req && req.page) || 1));
      const {doc} = await this.page(this.feedUrl(key, page));
      const items = this.cards(doc);
      return {items, page, hasNext: !!doc.querySelector('.pages a.next, a.next')};
    },

    async search(req) {
      const keyword = String((req && req.keyword) || '').trim();
      const page = Math.max(1, Math.floor(Number((req && req.page) || 1)));
      if (!keyword) return {items: [], page, hasNext: false};
      // 站点用 jieqiVisitTime 限制搜索频率，清掉旧 Cookie 避免连续搜索返回空结果。
      try { await this.cookies.clear(BASE + '/'); } catch (_) {}
      const body = 'searchkey=' + encodeURIComponent(keyword) + '&action=login&searchtype=all';
      const res = await this.http.post(BASE + '/modules/article/search.php', {
        headers: {
          Referer: BASE + '/modules/article/search.php',
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body,
      });
      if (!res.ok) throw Park.error('HTTP', '搜索返回 HTTP {status}', {params: {status: res.status}, status: res.status});
      let doc = Park.html.parse(res.body);
      let items = this.cards(doc);
      if (!items.length && !doc.querySelector('h1.booktitle')) {
        // 站点偶发返回“非法请求”，换 GET 再查一次。
        const getUrl = BASE + '/modules/article/search.php?searchkey=' + encodeURIComponent(keyword) +
          '&searchtype=all&action=login';
        const retry = await this.http.get(getUrl, {headers: {Referer: BASE + '/modules/article/search.php'}});
        if (retry.ok) {
          const retryDoc = Park.html.parse(retry.body);
          const retryItems = this.cards(retryDoc);
          if (retryItems.length || retryDoc.querySelector('h1.booktitle')) {
            doc = retryDoc;
            items = retryItems;
          }
        }
      }
      if (!items.length) {
        // 精确书名时站点 302 到详情页，按详情页构造单条结果。
        const h1 = doc.querySelector('h1.booktitle');
        const title = this.textOf(h1);
        const canonical = doc.querySelector('link[rel="canonical"]');
        const href = (canonical && canonical.getAttribute('href')) || res.url || '';
        const idM = /\/book\/(\d+)\//.exec(href);
        if (title && idM) {
          items = [{
            id: idM[1],
            title,
            cover: this.coverFor(idM[1]),
            coverAspect: 3 / 4,
            url: this.bookUrl(idM[1]),
            language: 'zh',
            authors: this.detailAuthors(doc),
          }];
        }
      }
      return {items, page, hasNext: false};
    },

    detailAuthors(doc) {
      const out = [];
      for (const a of doc.querySelectorAll('.booktag a[href*="authorarticle"]')) {
        const t = this.textOf(a).replace(/^作\s*者[：:]\s*/, '');
        if (t && out.indexOf(t) < 0) out.push(t);
      }
      return out;
    },

    chaptersFrom(doc) {
      const out = [], seen = new Set();
      const scope = doc.querySelector('#list-chapterAll') || doc.querySelector('dl.chapterlist') || doc;
      for (const a of scope.querySelectorAll('a[href*="/read/"]')) {
        const href = a.getAttribute('href') || '';
        const m = /\/read\/(\d+)\/(\d+)\.html/.exec(href);
        if (!m || seen.has(m[2])) continue;
        const title = this.textOf(a);
        if (!title) continue;
        seen.add(m[2]);
        out.push({id: m[2], title});
      }
      if (!doc.querySelector('#list-chapterAll')) {
        out.sort(function (x, y) { return Number(x.id) - Number(y.id); });
      }
      return out;
    },

    async detail(value) {
      const id = this.idValue(value);
      const url = this.bookUrl(id);
      const {doc} = await this.page(url);
      const title = this.textOf(doc.querySelector('h1.booktitle')) || this.textOf(doc.querySelector('.bookinfo h1'));
      if (!title) throw Park.error('NOT_FOUND', '作品不存在');
      const img = doc.querySelector('.bookintro img');
      const cover = this.coverUrl(img && (img.getAttribute('data-original') || img.getAttribute('src'))) || this.coverFor(id);
      const desc = this.textOf(doc.querySelector('.bookintro'));
      const tags = [];
      for (const a of doc.querySelectorAll('.breadcrumb li a')) {
        const t = this.textOf(a);
        if (t && t !== '首页' && tags.every(function (x) { return x.name !== t; })) tags.push({name: t, keyword: t});
      }
      const chapters = this.chaptersFrom(doc);
      return {
        id,
        title,
        cover,
        coverAspect: 3 / 4,
        url,
        description: desc && desc !== title ? desc : undefined,
        authors: this.detailAuthors(doc),
        tags: tags.length ? [{namespace: 'tag', label: '分类', tags}] : undefined,
        chapters,
        singleChapterId: chapters[0] ? chapters[0].id : undefined,
      };
    },

    async textChapter(value, chapterId) {
      const id = this.idValue(value);
      const cid = String(chapterId || '').trim();
      if (!/^\d+$/.test(cid)) throw Park.error('NOT_FOUND', '章节编号无效');
      let url = BASE + '/read/' + id + '/' + cid + '.html';
      let title = '';
      const paragraphs = [], visited = new Set();
      for (let n = 0; n < 40 && !visited.has(url); n++) {
        visited.add(url);
        const {doc} = await this.page(url);
        if (!title) {
          title = this.textOf(doc.querySelector('h1')).replace(/（\d+\s*\/\s*\d+）\s*$/, '').trim();
        }
        const node = doc.querySelector('#rtext') || doc.querySelector('.readcontent');
        if (node) {
          let ps = [];
          if (Park.html.paragraphs) ps = Park.html.paragraphs(node) || [];
          if (!ps.length) ps = String(Park.html.text(node) || '').split(/\n+/);
          for (const p of ps) {
            const s = String(p || '').replace(/\u00a0/g, ' ').replace(/↑返回顶部↑/g, '').replace(/\s+/g, ' ').trim();
            if (s) paragraphs.push(s);
          }
        }
        const nextEl = doc.querySelector('#linkNext');
        const nextHref = nextEl ? nextEl.getAttribute('href') || '' : '';
        if (!nextHref) break;
        let next = '';
        try {
          next = Park.url.parse(nextHref, url, ['www.po18m.com'])?.href || '';
        } catch (_) { next = ''; }
        if (!new RegExp('/read/' + id + '/' + cid + '_\\d+\\.html(?:[?#].*)?$').test(next)) break;
        url = next;
      }
      if (!paragraphs.length) throw Park.error('PARSE', '正文为空');
      return {title: title || cid, paragraphs};
    },
  });
})();
