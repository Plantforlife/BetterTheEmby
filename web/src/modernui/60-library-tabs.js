    // ---------- library tabs: only the ones in use, plus our own (series, artist feed, Genshin OST) ----------

    // Emby builds a library's tabs from the view's getTabs(); each has an id and an "enabled" flag (Emby itself
    // hides tabs that have no content that way). The page template has one tab slot per position, so tabs are
    // switched off in place rather than removed, and our own tabs take over the slot of a tab that goes away.
    // Folder tabs (settings.folderTabs, JSON): music libraries whose tabs are their folders, e.g.
    //   [{ "library": "Genshin OST", "allTab": "全部", "hide": "精选原声带", "stripPrefix": "原神 - ",
    //      "shelves": [{ "folder": "场景OST", "tab": "地区OST" }, { "folder": "EP", "tab": "EP" }] }]
    // library: the library's name, or /a regular expression/; allTab: an extra first tab with every shelf; hide:
    // a regular expression for albums to leave out; stripPrefix: what every album title starts with, left off.
    // They come from the server only for a signed-in user (BetterTheEmby/FolderTabs; the settings script anyone can
    // read leaves them out, as they name libraries and folders); the last ones are kept in this browser, so a
    // library's tabs are right from the first page that opens.
    var FOLDER_TABS_KEY = 'bte.folderTabs';
    var FOLDER_TABS = parseFolderTabs(SETTINGS.folderTabs || storedFolderTabs());
    var folderTabsAsked = '';
    function storedFolderTabs() { try { return localStorage.getItem(FOLDER_TABS_KEY) || ''; } catch (e) { return ''; } }
    function refreshFolderTabs() {
        var a = api(), uid = a && a.getCurrentUserId && a.getCurrentUserId();
        if (!uid || folderTabsAsked === uid) return;
        folderTabsAsked = uid;
        a.getJSON(a.getUrl('BetterTheEmby/FolderTabs')).then(function (r) {
            var text = r && r.FolderTabs || '';
            try { if (text) localStorage.setItem(FOLDER_TABS_KEY, text); else localStorage.removeItem(FOLDER_TABS_KEY); } catch (e) { }
            FOLDER_TABS = parseFolderTabs(text);
            registerFolderTabs();
        }, function () { folderTabsAsked = ''; });
    }
    function parseFolderTabs(text) {
        if (!text) return [];
        var list;
        try { list = JSON.parse(text); } catch (e) { console.warn('[BetterTheEmby] folder tabs: not valid JSON', e); return []; }
        if (!Array.isArray(list)) return [];
        function regex(value, flags) {
            try { return value ? new RegExp(value, flags) : null; } catch (e) { console.warn('[BetterTheEmby] folder tabs: bad pattern', value); return null; }
        }
        return list.map(function (c, n) {
            if (!c || !c.library || !Array.isArray(c.shelves)) return null;
            var lib = String(c.library), m = /^\/(.*)\/([a-z]*)$/.exec(lib);
            var conf = { match: m ? regex(m[1], m[2]) : null, name: lib, hide: regex(c.hide), strip: String(c.stripPrefix || ''), tabs: [], shelves: [] };
            if (c.allTab) conf.tabs.push({ id: 'mui-ft' + n + '-all', name: String(c.allTab), all: true });
            c.shelves.forEach(function (sh, i) {
                if (!sh || !sh.folder) return;
                var id = 'mui-ft' + n + '-' + i, name = String(sh.tab || sh.folder);
                conf.shelves.push({ folder: String(sh.folder), tab: id, title: name });
                conf.tabs.push({ id: id, name: name });
            });
            return conf.tabs.length ? conf : null;
        }).filter(Boolean);
    }
    function folderTabsFor(item) {
        return FOLDER_TABS.filter(function (c) { return c.match ? c.match.test(item.Name || '') : c.name === item.Name; })[0] || null;
    }
    function tabPlan(item) {
        if (!item) return null;
        var type = item.CollectionType, simplify = SETTINGS.simplifyTabs !== false, custom = [];
        if (type === 'tvshows' || type === 'movies') {
            // the shows / movies grid, suggestions, favorites; then the series of this library
            if (SETTINGS.seriesTab !== false) custom.push({ id: 'mui-series', name: L('系列', 'Series'), slot: 'folders' });
            return simplify || custom.length ? { keep: simplify ? ['series', 'videos', 'suggestions', 'favorites'] : null, custom: custom } : null;
        }
        if (type === 'music') {
            var folders = folderTabsFor(item);
            if (folders) return { keep: [], custom: folders.tabs.map(function (t, i) { return { id: t.id, name: t.name, slot: i }; }) };
            // Emby's album grid, and the album artists as our feed
            if (SETTINGS.artistFeed !== false) custom.push({ id: 'mui-artists', name: L('艺人', 'Artists'), slot: 'albumartists' });
            return simplify || custom.length ? { keep: simplify ? ['albums'] : null, custom: custom } : null;
        }
        return null;
    }
    function applyTabPlan(tabs, plan) {
        plan.custom.forEach(function (c) {
            var at = typeof c.slot === 'number' ? c.slot : tabs.map(function (t) { return t.id; }).indexOf(c.slot);
            if (at >= 0 && at < tabs.length) tabs[at] = { id: c.id, name: c.name, mui: true };
        });
        if (plan.keep) tabs.forEach(function (t) { if (!t.mui && plan.keep.indexOf(t.id) < 0) t.enabled = false; });
        return tabs;
    }
    var TAB_CONTROLLERS = {};
    function patchLibraryTabs() {
        if (!window.Emby || typeof Emby.importModule !== 'function') return;
        ['./tv/tv.js', './videos/videos.js', './music/music.js'].forEach(function (path) {
            Emby.importModule(path).then(function (m) {
                var proto = (m && m.default || m).prototype;
                if (!proto || proto.__muiTabs) return;
                proto.__muiTabs = true;
                var getTabs = proto.getTabs, loadTabController = proto.loadTabController;
                proto.getTabs = function () {
                    var tabs = getTabs.apply(this, arguments), plan = tabPlan(this.item);
                    return plan ? applyTabPlan(tabs, plan) : tabs;
                };
                proto.loadTabController = function (id) {
                    var C = TAB_CONTROLLERS[id];
                    return C ? Promise.resolve({ default: C }) : loadTabController.apply(this, arguments);
                };
            }, function (e) { console.warn('[ModernUI] tabs', path, e); });
        });
        if (SETTINGS.smartSearch !== false) patchSearch();
        if (SETTINGS.pinyinIndex !== false) patchAlphaPicker();
    }

