    // ---------- pinyin: for searching and the A-Z index ----------

    // pinyin.js (the most common reading of every CJK character) comes in only when it is first needed
    var OWN_VERSION = (document.currentScript && /\?v=[^&]+/.exec(document.currentScript.src) || [''])[0];
    var pinyinMap = null, pinyinLoad = null;
    function loadPinyin() {
        if (pinyinLoad) return pinyinLoad;
        pinyinLoad = new Promise(function (resolve) {
            function build() {
                var map = {};
                String(window.MuiPinyinData || '').split(',').forEach(function (g) {
                    var i = g.indexOf(':'), py = g.slice(0, i), chars = g.slice(i + 1);
                    for (var k = 0; k < chars.length; k++) map[chars[k]] = py;
                });
                pinyinMap = map;
                resolve(map);
            }
            if (window.MuiPinyinData) { build(); return; }
            var sc = document.createElement('script');
            sc.src = 'pinyin.js' + OWN_VERSION;
            sc.async = true;
            sc.onload = build;
            sc.onerror = function () { pinyinLoad = null; resolve(null); };
            document.head.appendChild(sc);
        });
        return pinyinLoad;
    }
    // n and l count as the same sound (the way many speakers say them), on both sides of a comparison
    function nlSame(s) { return s.replace(/n/g, 'l'); }
    // a name in the forms it can be searched by: as written, its pinyin, and the pinyin's initials
    function nameKeys(name) {
        var n = searchKey(name), full = '', ini = '';
        for (var i = 0; i < n.length; i++) {
            var c = n[i], py = pinyinMap && pinyinMap[c];
            full += py || c;
            ini += py ? py[0] : c;
        }
        return { n: n, full: nlSame(full), ini: nlSame(ini) };
    }
    // the letter a name starts under in the A-Z index ('#' for digits and signs)
    var PINYIN_EDGES = '吖八嚓咑妸发旮铪丌咔垃妈拏噢妑七呥仨他屲夕丫帀', PINYIN_LETTERS = 'ABCDEFGHJKLMNOPQRSTWXYZ';
    var zhCollator = window.Intl && Intl.Collator ? new Intl.Collator('zh-Hans-CN') : null;
    function letterOf(ch) {
        ch = String(ch || '').charAt(0);
        if (/[a-z]/i.test(ch)) return ch.toUpperCase();
        if (!/[一-鿿㐀-䶿]/.test(ch)) return '#';
        var py = pinyinMap && pinyinMap[ch];
        if (py) return py[0].toUpperCase();
        if (zhCollator) for (var i = PINYIN_EDGES.length - 1; i >= 0; i--) if (zhCollator.compare(ch, PINYIN_EDGES[i]) >= 0) return PINYIN_LETTERS[i];
        return ch;
    }

    // ---------- the A-Z index beside a library grid: pinyin initials instead of characters ----------

    // Emby lists the first character of each group of titles (阿, 爱, 宝 …), and only the first 27 of them. A
    // button jumps to the titles from its character on (the server counts those), so one character per letter
    // does: the first of each pinyin initial, labelled with the letter. The current title lights up its letter.
    function patchAlphaPicker() {
        Emby.importModule('./modules/alphapicker/alphapicker.js').then(function (m) {
            var proto = (m && m.default || m).prototype;
            if (!proto || proto.__muiLetters) return;
            proto.__muiLetters = true;
            var setPrefixes = proto.setPrefixes, setCurrentFromItem = proto.setCurrentFromItem;
            proto.setPrefixes = function (prefixes) {
                var self = this, all = (prefixes || []).slice();
                var picker = self.options.element;
                function apply() {
                    var heads = {}, values = [];
                    all.forEach(function (ch) {
                        var L = letterOf(ch);
                        if (!heads[L]) { heads[L] = ch; values.push(ch); }
                    });
                    self.__muiHeads = heads;
                    // A to Z (titles in Latin letters can sort after the Chinese ones)
                    values.sort(function (x, y) {
                        var lx = letterOf(x), ly = letterOf(y);
                        return lx === ly ? 0 : lx === '#' ? -1 : ly === '#' ? 1 : lx < ly ? -1 : 1;
                    });
                    setPrefixes.call(self, values);
                    self.options.element.querySelectorAll('.alphaPickerButton[data-value]').forEach(function (b) {
                        b.textContent = letterOf(b.getAttribute('data-value'));
                    });
                }
                apply();
                // the exact letters once the pinyin table is in (until then the collator's guess)
                if (!pinyinMap) loadPinyin().then(function () { if (self.options && self.options.element.isConnected) apply(); });
            };
            proto.setCurrentFromItem = function (item) {
                var ch = item && (item.Prefix || String(item.SortName || item.Name || '').charAt(0));
                var head = ch && this.__muiHeads && this.__muiHeads[letterOf(ch)];
                return setCurrentFromItem.call(this, head ? { Prefix: head } : item);
            };
        }, function (e) { console.warn('[ModernUI] alphapicker', e); });
    }

    // ---------- search: titles, by name or pinyin, not everything that mentions them ----------

    // Emby's search finds an episode or a song by its show's, album's or artist's name too, so a show's name
    // brings up all its episodes; and it knows no pinyin. Here shows, films, albums and album artists are matched
    // in the browser against cached lists, by name, original title, pinyin or pinyin initials (gdyg, guduyaogun,
    // with n and l alike); episodes and songs come from the server and stay only when their own name matches. The
    // search page lists them by kind, one heading under another, and the first match's art lights the page. The
    // drawer's search box suggests the same and, on Enter, opens that page (Emby would open its own list).
    var SEARCH_KINDS = [
        { type: 'Series', name: L('节目', 'Shows'), list: { shape: 'auto', fields: ['Name', 'ProductionYear'], focusTransformTitleAdjust: true, reportSearched: true } },
        { type: 'Movie', name: L('电影', 'Movies'), list: { shape: 'auto', fields: ['Name', 'ProductionYear'], focusTransformTitleAdjust: true, reportSearched: true } },
        { type: 'MusicAlbum', name: L('专辑', 'Albums'), list: { shape: 'auto', fields: ['Name', 'ParentName'], focusTransformTitleAdjust: true, reportSearched: true } },
        { type: 'MusicArtist', name: L('专辑艺人', 'Album artists'), list: { shape: 'auto', fields: ['Name'], focusTransformTitleAdjust: true, reportSearched: true } },
        { type: 'Episode', name: L('集', 'Episodes'), own: true, list: { shape: 'auto', fields: ['ParentName', 'Name'], focusTransformTitleAdjust: true, reportSearched: true } },
        { type: 'Audio', name: L('歌曲', 'Songs'), own: true, list: { shape: 'auto', preferArtistTitle: true, fields: ['ParentName', 'Name'], action: 'play', sideFooter: true, focusTransformTitleAdjust: true, reportSearched: true } }
    ];
    var SEARCH_LIMIT = 24;
    function searchKey(s) { return String(s || '').toLowerCase().replace(/[\s·・\-_.,，、:：!！?？'"“”‘’()（）\[\]【】~～]/g, ''); }
    function hasCjk(s) { return /[一-鿿㐀-䶿぀-ヿ가-힯]/.test(s); }
    // how well a name (its keys) answers a search; 0: not at all
    function nameScore(k, q) {
        if (!k || !q.n) return 0;
        var i = k.n.indexOf(q.n);
        if (i === 0) return k.n.length === q.n.length ? 100 : 90;
        if (i > 0) return 80;
        if (!q.latin) return 0;
        if (k.ini.indexOf(q.l) === 0) return 70;
        if (k.full.indexOf(q.l) === 0) return 66;
        if (k.ini.indexOf(q.l) > 0) return 56;
        if (k.full.indexOf(q.l) > 0) return 50;
        return 0;
    }
    function searchEntry(it) {
        // AlbumArtists identifies the album credit; track performers must not expand album-name matches.
        var artists = it.Type === 'MusicAlbum' ? (it.AlbumArtists || []).map(function (a) { return a.Name; }).filter(Boolean) : [];
        if (it.Type === 'MusicAlbum' && !artists.length && it.AlbumArtist) artists.push(it.AlbumArtist);
        return { it: it, k: nameKeys(it.Name), k2: it.OriginalTitle && it.OriginalTitle !== it.Name ? nameKeys(it.OriginalTitle) : null,
            artists: artists.map(nameKeys) };
    }
    // The title and album-artist catalogues are cached per account and library. Failed lookups can retry.
    var titleLists = {}, albumArtistLists = {};
    function titleList(a, parentId) {
        var key = accountKey(a) + '|' + (parentId || ''), hit = titleLists[key];
        if (hit && Date.now() - hit.at < 10 * 60 * 1000) return hit.p;
        var query = {
            IncludeItemTypes: 'Series,Movie,MusicAlbum', Recursive: true, Fields: 'PrimaryImageAspectRatio,ProductionYear,Status,EndDate,OriginalTitle',
            EnableImageTypes: 'Primary,Backdrop,Thumb', ImageTypeLimit: 1, EnableTotalRecordCount: false
        };
        if (parentId) query.ParentId = parentId;
        var p = Promise.all([a.getItems(a.getCurrentUserId(), query), SETTINGS.pinyinSearch !== false ? loadPinyin() : null]).then(function (r) {
            return (r[0].Items || []).map(searchEntry);
        });
        titleLists[key] = { p: p, at: Date.now() };
        p.catch(function () { if (titleLists[key] && titleLists[key].p === p) delete titleLists[key]; });
        return p;
    }
    function albumArtistList(a, parentId) {
        var key = accountKey(a) + '|' + (parentId || ''), hit = albumArtistLists[key];
        if (hit && Date.now() - hit.at < 10 * 60 * 1000) return hit.p;
        // MusicArtist items are not reliably included by the general item query. Use Emby's album-artist
        // endpoint so results include only artists credited on albums in this user's selected library.
        var query = { UserId: a.getCurrentUserId(), Recursive: true, Fields: 'PrimaryImageAspectRatio,OriginalTitle',
            EnableImageTypes: 'Primary,Backdrop,Thumb', ImageTypeLimit: 1, EnableTotalRecordCount: false };
        if (parentId) query.ParentId = parentId;
        var p = Promise.all([a.getJSON(a.getUrl('Artists/AlbumArtists', query)), SETTINGS.pinyinSearch !== false ? loadPinyin() : null]).then(function (r) {
            return (r[0].Items || []).map(searchEntry);
        });
        albumArtistLists[key] = { p: p, at: Date.now() };
        p.catch(function () { if (albumArtistLists[key] && albumArtistLists[key].p === p) delete albumArtistLists[key]; });
        return p;
    }
    // episodes or songs whose own name has the search in it
    function ownNameMatches(a, type, term, parentId, signal) {
        var q = searchKey(term);
        var query = { IncludeItemTypes: type, Recursive: true, SearchTerm: term, Limit: 80, Fields: 'PrimaryImageAspectRatio,ProductionYear', ImageTypeLimit: 1, EnableTotalRecordCount: false };
        if (parentId) query.ParentId = parentId;
        return a.getItems(a.getCurrentUserId(), query, signal).then(function (res) {
            return (res.Items || []).filter(function (it) { return searchKey(it.Name).indexOf(q) >= 0; }).slice(0, SEARCH_LIMIT);
        }, function () { return []; });
    }
    // everything a search finds, by kind
    function runSearch(a, term, parentId, signal) {
        var account = artworkAccount();
        if (!account || account.key !== accountKey(a)) return Promise.reject(abortError());
        var n = searchKey(term), latin = SETTINGS.pinyinSearch !== false && /^[a-z0-9]+$/.test(n);
        var q = { n: n, l: nlSame(n), latin: latin };
        var own = n && (hasCjk(n) || n.length >= 2);
        return Promise.all([
            titleList(a, parentId),
            albumArtistList(a, parentId).catch(function () { return []; }),
            own ? ownNameMatches(a, 'Episode', term, parentId, signal) : [],
            own ? ownNameMatches(a, 'Audio', term, parentId, signal) : []
        ]).then(function (r) {
            if (artworkAccount() !== account) throw abortError();
            var hits = [];
            r[0].concat(r[1]).forEach(function (e) {
                var score = Math.max(nameScore(e.k, q), nameScore(e.k2, q) - 4);
                e.artists.forEach(function (k) { score = Math.max(score, nameScore(k, q) - 15); });
                if (score) hits.push({ it: e.it, score: score });
            });
            hits.sort(function (x, y) { return y.score - x.score || String(x.it.SortName || x.it.Name).localeCompare(String(y.it.SortName || y.it.Name), 'zh-Hans-CN'); });
            var found = { Series: [], Movie: [], MusicAlbum: [], MusicArtist: [], Episode: r[2], Audio: r[3] };
            hits.forEach(function (h) { var list = found[h.it.Type]; if (list && list.length < SEARCH_LIMIT) list.push(h.it); });
            return found;
        });
    }
    function abortError() {
        try { return new DOMException('Aborted', 'AbortError'); } catch (e) { var err = new Error('Aborted'); err.name = 'AbortError'; return err; }
    }
    function patchSearch() {
        Emby.importModule('./search/search.js').then(function (m) {
            var proto = (m && m.default || m).prototype;
            if (!proto || proto.__muiSearch) return;
            proto.__muiSearch = true;
            var fetchSections = proto.fetchSections;
            proto.fetchSections = function (options) {
                var self = this, term = ((options && options.searchValue) || '').trim(), signal = options && options.signal;
                // nothing typed: Emby's own page (recent searches), without the last search's art
                if (!term) {
                    if (this.view) this.view.__muiArt = null;
                    setPageBg(null);
                    return fetchSections.apply(this, arguments);
                }
                if (this.view) this.view.classList.add('mui-searchpage');
                var n = searchKey(term);
                if (!hasCjk(n) && n.length < 2) {
                    return Promise.resolve([{ Id: 'error', ScrollDirection: 'Vertical', ViewType: 'text', SectionType: 'text', TextInfo: { Text: L('请至少输入两个字母或一个汉字', 'Type at least two letters') } }]);
                }
                var a = this.getApiClient ? this.getApiClient() : api();
                var account = artworkAccount();
                return runSearch(a, term, this.params && this.params.parentId, signal).then(function (found) {
                    if (artworkAccount() !== account || (signal && signal.aborted)) throw abortError();
                    var sections = SEARCH_KINDS.filter(function (kind) { return found[kind.type].length; }).map(function (kind) {
                        return { Id: kind.type, Name: kind.name, Monitor: [], ListOptions: Object.assign({}, kind.list), Items: found[kind.type] };
                    });
                    if (!sections.length) sections.push({ Id: 'error', ScrollDirection: 'Vertical', ViewType: 'text', SectionType: 'text', TextInfo: { Text: L('没有找到匹配的内容', 'Nothing matches') } });
                    searchArt(self, sections[0].Items || [], account);
                    return sections;
                });
            };
        }, function (e) { console.warn('[ModernUI] search', e); });
        hookDrawerSearch();
    }
    function searchArt(view, items, account) {
        var url = null;
        items.some(function (it) { url = artUrl(it); return !!url; });
        var v = view && view.view;
        if (v) v.__muiArt = { tag: account.artTag, url: url };
        if (url && (!v || !v.classList.contains('hide'))) setPageBg(url, 'lib');
    }
    function hookDrawerSearch() {
        if (hookDrawerSearch.done) return;
        hookDrawerSearch.done = true;
        function isBox(t) { return t && t.classList && t.classList.contains('txtNavDrawerSearch'); }
        // its suggestions: the same search, best matches first
        document.addEventListener('focusin', function (e) {
            var t = e.target;
            if (isBox(t) || (t && t.classList && t.classList.contains('searchfields-txtSearch'))) {
                // the list of titles is ready by the time the first letters are typed
                var a = api();
                if (accountKey(a)) { titleList(a, null); albumArtistList(a, null).catch(function () { }); }
            }
            if (!isBox(t) || typeof t.getItems !== 'function' || t.__muiItems) return;
            t.__muiItems = true;
            // Emby hands this to its menu as options.getItems and calls it on those options, not on the box
            // (its own is bound), so the typed text comes from the box itself
            t.getItems = function () {
                var term = (t.value || '').trim(), n = searchKey(term);
                if (!n || (!hasCjk(n) && n.length < 2)) return Promise.resolve({ Items: [], TotalRecordCount: 0 });
                return runSearch(api(), term, null).then(function (found) {
                    var items = [].concat(found.Series, found.Movie, found.MusicArtist, found.MusicAlbum, found.Episode, found.Audio).slice(0, 20);
                    return { Items: items, TotalRecordCount: items.length };
                });
            };
        }, true);
        // Enter: our search page
        function go(e, box) {
            var term = (box.value || '').trim();
            if (!term) return;
            e.preventDefault();
            e.stopImmediatePropagation();
            if (typeof box.closeSelectionDialog === 'function') box.closeSelectionDialog();
            if (routeInfo().path !== 'search') location.hash = '#!/search?serverId=' + encodeURIComponent(api().serverId());
            waitFor(function () {
                var v = document.querySelector('.view:not(.hide)');
                return v && routeInfo().path === 'search' ? v.querySelector('.searchfields-txtSearch') : null;
            }, function (field) {
                if (field.value === term) return;
                field.value = term;
                field.dispatchEvent(new Event('input', { bubbles: true }));
            }, 4000);
        }
        window.addEventListener('keydown', function (e) {
            if (e.key === 'Enter' && !e.isComposing && isBox(e.target)) go(e, e.target);
        }, true);
        window.addEventListener('submit', function (e) {
            var box = e.target && e.target.querySelector ? e.target.querySelector('.txtNavDrawerSearch') : null;
            if (box) go(e, box);
        }, true);
    }

    var cardBuilder = null;
    function getCardBuilder() {
        return cardBuilder || (cardBuilder = Emby.importModule('./modules/cardbuilder/cardbuilder.js').then(function (m) { return m.default || m; }));
    }
    function hideLoading() {
        Emby.importModule('./modules/loading/loading.js').then(function (m) { (m.default || m).hide(); }, function () { });
    }
    // a card grid (or row) Emby builds and handles itself: clicks, context menu, play buttons, images
    function cardsInto(host, items, options) {
        host.innerHTML = '<div is="emby-itemscontainer" class="itemsContainer focuscontainer-x ' + (options.row ? 'mui-cardrow' : 'vertical-wrap mui-cardgrid') + '"></div>';
        var box = host.firstChild;
        return getCardBuilder().then(function (cb) {
            cb.buildCards(items, Object.assign({ itemsContainer: box, fields: ['Name', 'ProductionYear'], centerText: true, overlayPlayButton: true, cardLayout: false }, options));
            return box;
        });
    }

    // Our tab controllers: the same life cycle as Emby's (created on first show, onResume each time it shows).
    // The tab slot arrives filled with Emby's template for that slot; ours replaces it.
    function MuiTab(view, params, options) {
        this.view = view;
        this.params = params;
        this.options = options || {};
        this.item = this.options.item;
    }
    MuiTab.prototype.loadTemplate = function () { return Promise.resolve(); };
    MuiTab.prototype.onTemplateLoaded = function () {
        this.view.innerHTML = '';
        this.view.classList.add('mui-tab');
        this.body = el('div', 'mui-tabbody padded-left padded-right padded-top-page padded-bottom-page');
        this.view.appendChild(this.body);
        this.view.__muiReady = false;
        this.body.style.visibility = 'hidden';
    };
    MuiTab.prototype.onResume = function () {
        if (!this.started) {
            this.started = true;
            var self = this;
            return Promise.resolve(this.render()).catch(function (e) {
                console.warn('[ModernUI] tab', e);
                self.body.appendChild(el('div', 'mui-tabempty', L('加载失败', 'Could not load')));
            }).then(function () {
                if (!self.view || !self.body) return;
                self.view.__muiReady = true;
                self.body.style.visibility = '';
                self.view.dispatchEvent(new Event('mui:tabready', { bubbles: true }));
                hideLoading();
            });
        }
        hideLoading();
        return Promise.resolve();
    };
    MuiTab.prototype.onPause = function () { };
    MuiTab.prototype.destroy = function () {
        if (this.io) this.io.disconnect();
        this.view = this.body = null;
    };
    MuiTab.prototype.scrollToBeginning = function () {
        if (this.view) this.view.scrollTop = 0;
    };
    MuiTab.prototype.hasFocus = function () { return false; };
    MuiTab.prototype.autoFocus = function () { return false; };
    MuiTab.prototype.refresh = function () { return Promise.resolve(); };
    function tabClass(render) {
        function Tab() { MuiTab.apply(this, arguments); }
        Tab.prototype = Object.create(MuiTab.prototype);
        Tab.prototype.render = render;
        return Tab;
    }

    // ----- folder tabs: albums in the order of their folders (numbered folders by number), never by title -----

    // folder names in the order a file manager lists them: numbers by value, Chinese by pinyin
    var folderCollator = window.Intl && Intl.Collator ? new Intl.Collator('zh-Hans-CN', { numeric: true, sensitivity: 'base' }) : null;
    function folderOrder(a, b) { return folderCollator ? folderCollator.compare(a, b) : (a < b ? -1 : a > b ? 1 : 0); }
    // "02.蒙德 - 风与牧歌之城" (a folder) and "原神 - 风与牧歌之城" (its album) both read "风与牧歌之城"
    function titleKey(s) {
        s = String(s || '').replace(/^\s*\d+\s*[.、_-]\s*/, '');
        var i = s.lastIndexOf(' - ');
        if (i >= 0) s = s.slice(i + 3);
        return s.replace(/[\s·・\-_.,，、:：!！?？'"“”‘’()（）\[\]【】]/g, '').toLowerCase();
    }
    // Albums carry no path (Emby builds them from the tags), so each one is matched to the folder it sits in:
    // by title, and for a folder named differently, by asking what is inside. Worked out once per library.
    var shelfCache = {};
    function folderShelves(lib, conf) {
        var a = api(), uid = a.getCurrentUserId(), key = accountKey(a) + '|' + lib.Id;
        if (shelfCache[key]) return shelfCache[key];
        var albumQuery = { IncludeItemTypes: 'MusicAlbum', Recursive: true, Fields: 'PrimaryImageAspectRatio,ProductionYear,ChildCount,RecursiveItemCount,PremiereDate', EnableImageTypes: 'Primary', ImageTypeLimit: 1 };
        var p = a.getItems(uid, { ParentId: lib.Id }).then(function (res) {
            var byName = {};
            (res.Items || []).forEach(function (f) { byName[f.Name] = f; });
            return Promise.all(conf.shelves.filter(function (g) { return byName[g.folder]; }).map(function (g) {
                var shelf = byName[g.folder];
                return Promise.all([
                    a.getItems(uid, { ParentId: shelf.Id }),
                    a.getItems(uid, Object.assign({ ParentId: shelf.Id }, albumQuery))
                ]).then(function (r) {
                    var folders = (r[0].Items || []).filter(function (x) { return x.IsFolder && x.Type !== 'MusicAlbum'; })
                        .sort(function (x, y) { return folderOrder(x.Name, y.Name); });
                    var albums = r[1].Items || [], byKey = {}, placed = [], unmatched = [];
                    albums.forEach(function (al) { (byKey[titleKey(al.Name)] = byKey[titleKey(al.Name)] || []).push(al); });
                    folders.forEach(function (fo, i) {
                        var hit = (byKey[titleKey(fo.Name)] || []).shift();
                        if (hit) placed[i] = hit; else unmatched.push(i);
                    });
                    return Promise.all(unmatched.map(function (i) {
                        return a.getItems(uid, Object.assign({ ParentId: folders[i].Id, Limit: 1 }, albumQuery)).then(function (x) { placed[i] = x.Items && x.Items[0]; });
                    })).then(function () {
                        // in folder order; anything left over (loose in the shelf folder) at the end
                        var seen = {}, list = [];
                        placed.concat(albums).forEach(function (al) { if (al && !seen[al.Id] && !(conf.hide && conf.hide.test(al.Name))) { seen[al.Id] = 1; list.push(al); } });
                        return { group: g, albums: list };
                    });
                });
            }));
        });
        shelfCache[key] = p;
        p.catch(function () { if (shelfCache[key] === p) delete shelfCache[key]; });
        return p;
    }
    // the start every album title of the library shares (stripPrefix: "原神 - "), left off; the library says it
    function gsTitle(name, strip) {
        name = String(name || '');
        var bare = strip ? strip.trim() : '';
        if (bare && name.indexOf(bare) === 0) name = name.slice(bare.length).replace(/^[\s\-–—:：·]+/, '');
        return name;
    }
    // Native home rows use the same titles as folder tabs. Their heading links identify the library;
    // album artists and albums in other libraries can share a name, so neither names nor artists scope this.
    // phone rows show the library's own name, as Emby's iOS app does: Emby prefixes it with "最新" / "Latest" (the
    // stylesheet puts 更多 at the end of the heading)
    function shortRowTitles(scope) {
        if (!isPhone() || !scope.querySelectorAll) return;
        Array.prototype.forEach.call(scope.querySelectorAll('.sectionTitleTextButton .sectionTitle'), function (title) {
            var text = title.textContent, short = text.replace(/^(最新|Latest)\s*/i, '');
            if (short && short !== text) title.textContent = short;
        });
    }

    function homeAlbumTitles(scope) {
        var path = routeInfo().path;
        if (!scope || (path !== 'home' && path !== 'home.html') || !FOLDER_TABS.some(function (c) { return !!c.strip; })) return;
        var section = scope.closest && scope.closest('.verticalSection');
        if (section) homeAlbumSectionTitles(section);
        if (scope.querySelectorAll) scope.querySelectorAll('.verticalSection').forEach(homeAlbumSectionTitles);
    }
    function homeAlbumSectionTitles(section) {
        var candidates = section.querySelectorAll('.itemsContainer > .card');
        var hasTitle = Array.prototype.some.call(candidates, function (card) {
            var item = cardItem(card);
            return item && item.Type === 'MusicAlbum' && item.Name && FOLDER_TABS.some(function (conf) {
                return conf.strip && gsTitle(item.Name, conf.strip) !== item.Name;
            });
        });
        if (!hasTitle) return;
        var heading = section.querySelector('.sectionTitleTextButton[href], .sectionTitleContainer a[href]');
        var match = heading && /[?&]parentId=([^&#]+)/i.exec(heading.getAttribute('href') || '');
        if (!match) return;
        var id;
        try { id = decodeURIComponent(match[1]); } catch (e) { return; }
        var state = section.__muiAlbumTitles;
        if (state && state.id === id) {
            if (state.ready) applyHomeAlbumTitles(section, state.conf);
            return;
        }
        state = section.__muiAlbumTitles = { id: id, ready: false, conf: null };
        getItem(id).then(function (lib) {
            if (section.__muiAlbumTitles !== state) return;
            state.conf = lib.CollectionType === 'music' ? folderTabsFor(lib) : null;
            state.ready = true;
            if (section.isConnected) applyHomeAlbumTitles(section, state.conf);
        }, function () {
            if (section.__muiAlbumTitles === state) delete section.__muiAlbumTitles;
        });
    }
    function applyHomeAlbumTitles(section, conf) {
        if (!conf || !conf.strip) return;
        section.querySelectorAll('.itemsContainer > .card').forEach(function (card) {
            var item = cardItem(card);
            if (!item || item.Type !== 'MusicAlbum' || !item.Name) return;
            var title = card.querySelector('.cardText-first'), name = String(item.Name), shortened = gsTitle(name, conf.strip);
            if (!title || !shortened || shortened === name) return;
            // Change only the title's text node. Emby's original DTO, artist links, actions and DOM listeners
            // stay intact, and virtual cards get this display-only change again whenever Emby refills them.
            var texts = document.createTreeWalker(title, 4), text;
            while ((text = texts.nextNode())) {
                if (text.nodeValue.trim() === name) text.nodeValue = text.nodeValue.replace(name, shortened);
            }
            if (title.getAttribute('title') === name) title.setAttribute('title', shortened);
            title.querySelectorAll('[title]').forEach(function (node) {
                if (node.getAttribute('title') === name) node.setAttribute('title', shortened);
            });
        });
    }
    function trackCount(al) { return al.ChildCount || al.RecursiveItemCount || 0; }
    function coverOf(al) {
        if (al.ImageTags && al.ImageTags.Primary) return { id: al.Id, tag: al.ImageTags.Primary };
        if (al.PrimaryImageItemId && al.PrimaryImageTag) return { id: al.PrimaryImageItemId, tag: al.PrimaryImageTag };
        return null;
    }
    function playButton(label, iconName, onClick, cls) {
        var b = el('button', 'mui-btn ' + (cls || 'mui-btn-glass'));
        b.type = 'button';
        b.appendChild(icon(iconName));
        if (label) b.appendChild(el('span', '', label));
        else b.setAttribute('aria-label', L('播放', 'Play'));
        b.addEventListener('click', function (e) { e.stopPropagation(); onClick(); });
        return b;
    }
    // A category: its name, what is in it and a way to play it all, over the first cover blurred; its covers
    // fanned out on the right
    function gsHeader(title, albums) {
        var head = el('header', 'mui-gs-head'), covers = albums.map(coverOf).filter(Boolean);
        if (covers[0]) head.style.setProperty('--mui-panel-art', 'url("' + imgUrl(covers[0].id, 'Primary', covers[0].tag, 320, 60) + '")');
        var text = el('div', 'mui-gs-headtext');
        text.appendChild(el('h2', 'mui-gs-name', title));
        var years = albums.map(function (al) { return al.ProductionYear; }).filter(Boolean);
        var tracks = albums.reduce(function (n, al) { return n + trackCount(al); }, 0);
        var meta = [albumCount(albums.length)];
        if (years.length) {
            var lo = Math.min.apply(null, years), hi = Math.max.apply(null, years);
            meta.push(lo === hi ? String(lo) : lo + '–' + hi);
        }
        if (tracks) meta.push(L('共 ' + tracks + ' 首', tracks + ' tracks'));
        text.appendChild(el('div', 'mui-gs-meta', meta.join(' · ')));
        var actions = el('div', 'mui-gs-actions');
        actions.appendChild(playButton(L('播放全部', 'Play all'), 'play_arrow', function () { if (pm) pm.play({ items: albums }); }, 'mui-btn-primary'));
        text.appendChild(actions);
        head.appendChild(text);
        var fan = el('div', 'mui-gs-fan');
        covers.slice(0, 4).forEach(function (c, i) {
            var img = el('img');
            img.alt = '';
            img.src = imgUrl(c.id, 'Primary', c.tag, 280, 85);
            img.style.setProperty('--i', i);
            fan.appendChild(img);
        });
        head.appendChild(fan);
        return head;
    }
    // One album as a wide tile: the cover; its title, year, length and first tracks. The tile opens the album.
    function gsTile(al, io, strip) {
        var tile = el('div', 'mui-gs-tile'), c = coverOf(al);
        tile.tabIndex = 0;
        tile.__album = al;
        if (c) tile.style.setProperty('--mui-panel-art', 'url("' + imgUrl(c.id, 'Primary', c.tag, 200, 60) + '")');
        var cover = el('div', 'mui-gs-cover');
        if (c) {
            var img = el('img');
            img.alt = '';
            img.loading = 'lazy';
            img.src = imgUrl(c.id, 'Primary', c.tag, 400, 85);
            cover.appendChild(img);
        }
        cover.appendChild(playButton('', 'play_arrow', function () { if (pm) pm.play({ items: [al] }); }, 'mui-btn-primary mui-btn-round mui-gs-play'));
        tile.appendChild(cover);
        var info = el('div', 'mui-gs-info');
        info.appendChild(el('h3', 'mui-gs-title', gsTitle(al.Name, strip)));
        var meta = [];
        if (al.ProductionYear) meta.push(al.ProductionYear);
        if (trackCount(al)) meta.push(L(trackCount(al) + ' 首', trackCount(al) + ' tracks'));
        if (al.RunTimeTicks) meta.push(Math.round(al.RunTimeTicks / 6e8) + L(' 分钟', ' min'));
        info.appendChild(el('div', 'mui-gs-tmeta', meta.join(' · ')));
        var tracks = el('ol', 'mui-gs-tracks');
        // Reserve exactly the preview rows, so track requests don't resize the tiles during the tab slide.
        for (var i = 0; i < Math.min(trackCount(al), 5); i++) {
            var row = el('li', '', '\u00a0');
            row.style.visibility = 'hidden';
            row.setAttribute('aria-hidden', 'true');
            tracks.appendChild(row);
        }
        info.appendChild(tracks);
        tile.appendChild(info);
        tile.addEventListener('click', function () { showItem(al); });
        tile.addEventListener('keydown', function (e) {
            if (e.key === 'Enter' && e.target === tile) { e.preventDefault(); tile.click(); }
        });
        if (io) io.observe(tile); else gsTracks(tile);
        return tile;
    }
    // the first few tracks, once the tile is near
    function gsTracks(tile) {
        if (tile.__tracksLoading) return;
        tile.__tracksLoading = true;
        var a = api(), al = tile.__album;
        a.getItems(a.getCurrentUserId(), {
            ParentId: al.Id, IncludeItemTypes: 'Audio', Recursive: true, SortBy: 'ParentIndexNumber,IndexNumber,SortName', Limit: 4, EnableImages: false
        }).then(function (res) {
            var ol = tile.querySelector('.mui-gs-tracks'), items = res.Items || [];
            ol.textContent = '';
            items.forEach(function (t) { ol.appendChild(el('li', '', t.Name)); });
            var rest = trackCount(al) - items.length;
            if (rest > 0) ol.appendChild(el('li', 'mui-gs-rest', L('还有 ' + rest + ' 首', rest + ' more')));
        }, function () { tile.__tracksLoading = false; });
    }
    function folderTab(conf, tab) {
        return tabClass(function () {
            var body = this.body;
            body.classList.add('mui-gs');
            var io = this.io = window.IntersectionObserver ? new IntersectionObserver(function (entries) {
                entries.forEach(function (en) { if (en.isIntersecting) { io.unobserve(en.target); gsTracks(en.target); } });
            }, { rootMargin: '400px 0px' }) : null;
            return folderShelves(this.item, conf).then(function (shelves) {
                var all = !!tab.all;
                var parts = shelves.filter(function (s) { return all || s.group.tab === tab.id; });
                if (!all && parts.length) {
                    var albums = [].concat.apply([], parts.map(function (s) { return s.albums; }));
                    body.appendChild(gsHeader(tab.name, albums));
                }
                // the all tab: each shelf under its name, as a grid of covers; a shelf of its own: wide tiles
                return Promise.all(parts.map(function (s) {
                    var sec = el('section', 'mui-gsec'), grid = el('div');
                    if (all) {
                        var h = el('h2', 'mui-gsec-title', s.group.title);
                        h.appendChild(el('span', 'mui-gsec-count', String(s.albums.length)));
                        sec.appendChild(h);
                    } else grid.className = 'mui-gs-grid';
                    sec.appendChild(grid);
                    body.appendChild(sec);
                    if (!all) {
                        s.albums.forEach(function (al) { grid.appendChild(gsTile(al, io, conf.strip)); });
                        return null;
                    }
                    return cardsInto(grid, s.albums, { shape: 'square', context: 'music' }).then(function (box) {
                        if (!conf.strip) return;
                        box.querySelectorAll('.cardText').forEach(function (t) {
                            var n = t.firstChild && t.firstChild.nodeType === 3 ? t.firstChild : t;
                            n.textContent = gsTitle(n.textContent, conf.strip);
                        });
                    });
                }));
            });
        });
    }
    // a tab controller per folder tab; again when the folder tabs arrive from the server after signing in
    function registerFolderTabs() {
        FOLDER_TABS.forEach(function (conf) { conf.tabs.forEach(function (t) { TAB_CONTROLLERS[t.id] = folderTab(conf, t); }); });
    }
    registerFolderTabs();

    // ----- series: Emby collections whose entries include this library's titles, in release order -----

    function dateOf(it) { return it.PremiereDate ? Date.parse(it.PremiereDate) : it.ProductionYear ? Date.UTC(it.ProductionYear, 0, 1) : 0; }
    TAB_CONTROLLERS['mui-series'] = tabClass(function () {
        var a = api(), uid = a.getCurrentUserId(), body = this.body, lib = this.item;
        var fields = 'PremiereDate,ProductionYear,PrimaryImageAspectRatio,EndDate,Status,Overview,Genres';
        return a.getItems(uid, { IncludeItemTypes: 'BoxSet', Recursive: true, SortBy: 'SortName', Fields: 'Overview', EnableImageTypes: 'Primary,Backdrop,Logo', ImageTypeLimit: 1 }).then(function (res) {
            return Promise.all((res.Items || []).map(function (box) {
                return a.getItems(uid, { ParentId: box.Id, Fields: fields, EnableImageTypes: 'Primary,Backdrop,Logo', ImageTypeLimit: 1 }).then(function (kids) {
                    var items = (kids.Items || []).filter(function (k) { return VIDEO_TYPES[k.Type]; });
                    if (!items.length) return null;
                    // only series that have something in this library
                    return a.getItems(uid, { ParentId: lib.Id, Recursive: true, Ids: items.map(function (k) { return k.Id; }).join(','), Limit: 1 }).then(function (inLib) {
                        return inLib.TotalRecordCount ? { box: box, items: items.sort(function (x, y) { return dateOf(x) - dateOf(y); }) } : null;
                    });
                });
            }));
        }).then(function (all) {
            var series = all.filter(Boolean);
            if (!series.length) {
                var empty = el('div', 'mui-tabempty');
                empty.appendChild(el('h2', '', L('还没有系列', 'No series yet')));
                empty.appendChild(el('p', '', L('系列来自 Emby 的合集：把同一系列的剧集和剧场版放进一个合集，它就会按上映顺序出现在这里。', 'Series come from Emby collections: put the shows and films of one franchise in a collection and they appear here in release order.')));
                body.appendChild(empty);
                return;
            }
            return Promise.all(series.map(function (s) { return seriesSection(body, s); }));
        });
    });
    // One series: its cover on the left; on the right what it is, then its entries in release order. The
    // newest entry's backdrop tints the panel.
    function seriesSection(body, s) {
        var sec = el('section', 'mui-series');
        var art = null;
        if (s.box.BackdropImageTags && s.box.BackdropImageTags.length) art = { id: s.box.Id, tag: s.box.BackdropImageTags[0] };
        for (var i = s.items.length - 1; i >= 0 && !art; i--) art = backdropOf(s.items[i]);
        if (art) sec.style.setProperty('--mui-series-art', 'url("' + imgUrl(art.id, 'Backdrop', art.tag, 480, 60, 0) + '")');

        // the collection's own cover if it has one (Emby: edit images), else the first entry's poster
        var cover = el('button', 'mui-series-cover'), poster = null;
        cover.__muiItem = s.box;
        cover.type = 'button';
        cover.setAttribute('aria-label', s.box.Name);
        if (s.box.ImageTags && s.box.ImageTags.Primary) poster = { id: s.box.Id, tag: s.box.ImageTags.Primary };
        for (var j = 0; j < s.items.length && !poster; j++) if (s.items[j].ImageTags && s.items[j].ImageTags.Primary) poster = { id: s.items[j].Id, tag: s.items[j].ImageTags.Primary };
        if (poster) {
            var img = el('img');
            img.alt = '';
            img.loading = 'lazy';
            img.src = imgUrl(poster.id, 'Primary', poster.tag, 480, 85);
            cover.appendChild(img);
        }
        cover.addEventListener('click', function () { showItem(s.box); });
        sec.appendChild(cover);

        var side = el('div', 'mui-series-side'), info = el('div', 'mui-series-info');
        var name = el('h2', 'mui-series-name', s.box.Name);
        name.addEventListener('click', function () { showItem(s.box); });
        info.appendChild(name);
        var tv = s.items.filter(function (x) { return x.Type === 'Series'; }).length, films = s.items.length - tv;
        var years = s.items.map(function (x) { return x.ProductionYear; }).filter(Boolean);
        var meta = [L(s.items.length + ' 部', s.items.length + (s.items.length > 1 ? ' titles' : ' title'))];
        if (years.length) meta.push(Math.min.apply(null, years) + (Math.max.apply(null, years) > Math.min.apply(null, years) ? '–' + Math.max.apply(null, years) : ''));
        if (tv) meta.push(L(tv + ' 部 TV', tv + ' TV'));
        if (films) meta.push(L(films + ' 部剧场版', films + (films > 1 ? ' films' : ' film')));
        info.appendChild(el('div', 'mui-series-meta', meta.join(' · ')));
        var genres = [];
        s.items.forEach(function (x) { (x.Genres || []).forEach(function (g) { if (genres.indexOf(g) < 0) genres.push(g); }); });
        if (genres.length) {
            var chips = el('div', 'mui-series-chips');
            genres.slice(0, 4).forEach(function (g) { chips.appendChild(el('span', '', g)); });
            info.appendChild(chips);
        }
        // the collection's overview, or the earliest entry's (what the series started as), one in Chinese first
        var told = s.items.filter(function (x) { return x.Overview; });
        var about = stripTags(s.box.Overview) || stripTags((told.filter(function (x) { return /[一-鿿]/.test(x.Overview); })[0] || told[0] || {}).Overview);
        if (about) {
            var p = el('p', 'mui-series-about', about);
            p.addEventListener('click', function () { p.classList.toggle('is-open'); });
            info.appendChild(p);
        }
        side.appendChild(info);
        var row = el('div', 'mui-series-row');
        side.appendChild(row);
        sec.appendChild(side);
        body.appendChild(sec);
        return cardsInto(row, s.items, { shape: 'portrait', row: true });
    }

    // ----- album artists as a vertical feed: who they are, then their albums -----

    var FEED_PAGE = 20;
    function monogramColor(name) {
        var h = 0;
        for (var i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) % 360;
        return 'linear-gradient(135deg,hsl(' + h + ',45%,42%),hsl(' + ((h + 40) % 360) + ',55%,28%))';
    }
    TAB_CONTROLLERS['mui-artists'] = tabClass(function () {
        var self = this, a = api(), uid = a.getCurrentUserId(), lib = this.item, next = 0, total = null, busy = false;
        var list = el('div', 'mui-feed'), more = el('div', 'mui-feed-more');
        this.body.appendChild(list);
        this.body.appendChild(more);
        // albums come in when an artist scrolls near
        var albumIo = window.IntersectionObserver ? new IntersectionObserver(function (entries) {
            entries.forEach(function (en) {
                if (!en.isIntersecting) return;
                albumIo.unobserve(en.target);
                loadAlbums(en.target);
                fitBio(en.target);
            });
        }, { rootMargin: '600px 0px' }) : null;
        function loadAlbums(sec) {
            var artist = sec.__artist;
            a.getItems(uid, {
                ParentId: lib.Id, Recursive: true, IncludeItemTypes: 'MusicAlbum', AlbumArtistIds: artist.Id,
                SortBy: 'ProductionYear,SortName', SortOrder: 'Descending', Fields: 'PrimaryImageAspectRatio,ProductionYear',
                EnableImageTypes: 'Primary', ImageTypeLimit: 1
            }).then(function (res) {
                var albums = res.Items || [];
                sec.querySelector('.mui-artist-count').textContent = albumCount(albums.length);
                // no photo of the artist: their latest cover stands in, and tints the panel (an album without
                // its own picture shows its tracks' embedded art, which Emby hands over as PrimaryImageItemId)
                var cover = null;
                albums.some(function (al) {
                    if (al.ImageTags && al.ImageTags.Primary) cover = { id: al.Id, tag: al.ImageTags.Primary };
                    else if (al.PrimaryImageItemId && al.PrimaryImageTag) cover = { id: al.PrimaryImageItemId, tag: al.PrimaryImageTag };
                    return !!cover;
                });
                if (cover && sec.__noPhoto) {
                    var face = sec.querySelector('.mui-artist-face'), art = imgUrl(cover.id, 'Primary', cover.tag, 240, 60), probe = new Image();
                    probe.onload = function () {
                        face.style.setProperty('--mui-face-art', 'url("' + art + '")');
                        face.classList.add('is-cover');
                    };
                    probe.src = art;
                    sec.style.setProperty('--mui-panel-art', 'url("' + art + '")');
                }
                return cardsInto(sec.querySelector('.mui-artist-albums'), albums, { shape: 'square', row: true, context: 'music' });
            });
        }
        // a long biography shows its first lines, with a way to read on
        function fitBio(sec) {
            var p = sec.querySelector('.mui-artist-bio:not(.is-empty)');
            if (!p || p.__fit) return;
            p.__fit = true;
            if (p.scrollHeight <= p.clientHeight + 2) return;
            var more = el('button', 'mui-artist-more', L('展开', 'More'));
            more.type = 'button';
            more.addEventListener('click', function () {
                var open = p.classList.toggle('is-open');
                more.textContent = open ? L('收起', 'Less') : L('展开', 'More');
            });
            p.parentNode.insertBefore(more, p.nextSibling);
        }
        // The photo (a square with soft corners) on the left; on the right the name, album count and genres, the
        // biography, then the albums. Photo and name open the artist.
        function artistSection(artist) {
            var sec = el('section', 'mui-artist');
            sec.__artist = artist;
            var face = el('button', 'mui-artist-face');
            face.type = 'button';
            face.setAttribute('aria-label', artist.Name);
            if (artist.ImageTags && artist.ImageTags.Primary) {
                var img = el('img');
                img.alt = '';
                img.loading = 'lazy';
                img.src = imgUrl(artist.Id, 'Primary', artist.ImageTags.Primary, 500, 85);
                face.appendChild(img);
                sec.style.setProperty('--mui-panel-art', 'url("' + imgUrl(artist.Id, 'Primary', artist.ImageTags.Primary, 240, 60) + '")');
            } else {
                // a colour of its own until the albums are in (then their newest cover, blurred)
                sec.__noPhoto = true;
                face.classList.add('is-initial');
                face.style.setProperty('--mui-face-tone', monogramColor(artist.Name));
                face.appendChild(el('span', 'mui-artist-initial', Array.from(artist.Name.trim())[0] || '?'));
            }
            face.addEventListener('click', function () { showItem(artist); });
            sec.appendChild(face);

            var main = el('div', 'mui-artist-main'), head = el('div', 'mui-artist-head');
            var name = el('h2', 'mui-artist-name', artist.Name);
            name.addEventListener('click', function () { showItem(artist); });
            head.appendChild(name);
            var sub = el('div', 'mui-artist-sub');
            sub.appendChild(el('span', 'mui-artist-count', ''));
            (artist.Genres || []).slice(0, 3).forEach(function (g) { sub.appendChild(el('span', 'mui-artist-tag', g)); });
            head.appendChild(sub);
            main.appendChild(head);
            var about = el('div', 'mui-artist-about'), bio = stripTags(artist.Overview);
            about.appendChild(el('p', 'mui-artist-bio' + (bio ? '' : ' is-empty'), bio || ''));
            main.appendChild(about);
            main.appendChild(el('div', 'mui-artist-albums'));
            sec.appendChild(main);
            return sec;
        }
        function page() {
            if (busy || (total != null && next >= total) || !self.body) return;
            busy = true;
            a.getJSON(a.getUrl('Artists/AlbumArtists', {
                UserId: uid, ParentId: lib.Id, SortBy: 'SortName', SortOrder: 'Ascending', StartIndex: next, Limit: FEED_PAGE,
                Fields: 'Overview,Genres,PrimaryImageAspectRatio', EnableImageTypes: 'Primary,Backdrop', ImageTypeLimit: 1
            })).then(function (res) {
                total = res.TotalRecordCount;
                (res.Items || []).forEach(function (artist) {
                    var sec = artistSection(artist);
                    list.appendChild(sec);
                    if (albumIo) albumIo.observe(sec); else loadAlbums(sec);
                });
                next += (res.Items || []).length;
                busy = false;
                if (next >= total || !(res.Items || []).length) more.remove();
                else page();
            }, function () { busy = false; });
        }
        if (window.IntersectionObserver) {
            this.io = new IntersectionObserver(function (entries) { if (entries[0].isIntersecting) page(); }, { rootMargin: '1200px 0px' });
            this.io.observe(more);
        }
        page();
    });

