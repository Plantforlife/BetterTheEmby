    // ---------- phones ----------
    // A phone keeps Emby's own pages: the stylesheet applies under html.mui only, and none of the look runs there.
    // What works on Emby's own pages does: the external player on Android, Open in on details, title and pinyin
    // search, the pinyin A-Z index and the reload after an update.
    var plain = false;
    function startPlain() {
        plain = true;
        document.addEventListener('visibilitychange', checkAssets);
        if (SETTINGS.externalPlayerMenu === true) {
            document.addEventListener('viewshow', function (e) {
                var view = e.target, r = routeInfo();
                if (!view || !view.querySelector || r.path !== 'item' || !r.params.id) return;
                getItem(r.params.id).then(function (item) {
                    waitFor(function () { return view.querySelector('.mainDetailButtons'); }, function () { externalDetailButton(view, item); });
                }, function () { });
            }, true);
        }
        (function hook(attempt) {
            if (typeof window.require !== 'function' || !window.ConnectionManager || !document.querySelector('.view') ||
                !window.Emby || typeof Emby.importModule !== 'function') {
                if ((attempt || 0) < 240) setTimeout(function () { hook((attempt || 0) + 1); }, 250);
                return;
            }
            if (SETTINGS.smartSearch !== false) patchSearch();
            if (SETTINGS.pinyinIndex !== false) patchAlphaPicker();
            window.require(['playbackManager'], function (p) {
                pm = p && p.default ? p.default : p;
                patchExternalPlayer(pm);
            }, function (e) { console.warn('[ModernUI] playback hook unavailable', e); });
        })();
    }

