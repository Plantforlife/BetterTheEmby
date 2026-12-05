/*
 * Modern UI for Emby Web (4.9.5.0): page and tab transitions, sliding highlights on the tabs and in the drawer,
 * cards that rise in, lean toward the pointer and fly to the detail page and back, images that fade in, spotlight
 * banners on the home page and the library suggestions, art behind library pages and video details, and
 * play/pause feedback in the video player; also the library tabs (series, artists, folder tabs), title and pinyin
 * search, the pinyin A-Z index and the phone layout. Styles live in modernui.css; both are injected by the
 * BetterTheEmby server plugin, whose settings arrive as window.BetterTheEmbySettings. Kill switch for one browser:
 * ModernUI.disable() / ModernUI.enable() (localStorage 'modernui.disabled').
 */
(function () {
    'use strict';
    if (window.ModernUI) return;

    var DISABLED_KEY = 'modernui.disabled';
    // the plugin's settings (its settings page); everything is on when they are missing
    var SETTINGS = Object.assign({
        modernUI: true, phoneLayout: false, simplifyTabs: true, seriesTab: false, artistFeed: false, folderTabs: '',
        smartSearch: true, pinyinSearch: true, pinyinIndex: true, shortVersionNames: true,
        externalPlayer: false, externalPlayerPackage: 'xyz.mpv.rex', externalPlayerMenu: false
    }, window.BetterTheEmbySettings || {});
    // text in Chinese when Emby's interface is Chinese, in English otherwise
    function L(zh, en) { return /^zh/i.test(document.documentElement.getAttribute('lang') || navigator.language || '') ? zh : en; }
    var EASE = 'cubic-bezier(.22,.8,.24,1)';
    var SLIDE_MS = 8000;
    var SPOT_COUNT = 7;
    var VIDEO_TYPES = { Movie: 1, Series: 1, Season: 1, Episode: 1, BoxSet: 1, Video: 1, Trailer: 1, MusicVideo: 1 };
    // library pages; they all carry the library (or folder) as parentId
    var LIBRARY_PATHS = /^(tv|movies|music|videos|list|livetv|collections|homevideos|musicvideos|photos|books)$/;
    var root = document.documentElement;
    var reduceMotion = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
    // Phones get calmer motion: one short fade per page, no flying posters, nothing coming in piece by piece
    // (on a small screen those overlap into a jumble).
    var phoneQuery = window.matchMedia ? matchMedia('(max-width: 40em)') : null;
    function isPhone() { return SETTINGS.phoneLayout !== false && !!(phoneQuery && phoneQuery.matches); }
    // a phone, held either way (iOS gives the screen's size upright, other systems as it is held)
    function phoneScreen() { return !!(phoneQuery && phoneQuery.matches) || Math.min(screen.width || 1e4, screen.height || 1e4) < 600; }
    var finePointer = !!(window.matchMedia && matchMedia('(hover: hover) and (pointer: fine)').matches);

    function isDisabled() {
        if (SETTINGS.modernUI === false) return true;
        try { return localStorage.getItem(DISABLED_KEY) === '1'; } catch (e) { return false; }
    }

    window.ModernUI = {
        disable: function () { try { localStorage.setItem(DISABLED_KEY, '1'); } catch (e) { } location.reload(); },
        enable: function () { try { localStorage.removeItem(DISABLED_KEY); } catch (e) { } location.reload(); }
    };
    if (isDisabled()) return;

    // ---------- Emby access ----------

    function api() {
        try { return window.ConnectionManager ? window.ConnectionManager.currentApiClient() : null; } catch (e) { return null; }
    }

    function accountKey(a) {
        if (!a || !a.isLoggedIn()) return null;
        var serverId = a.serverId(), userId = a.getCurrentUserId();
        return serverId && userId ? JSON.stringify([serverId, userId]) : null;
    }

    function routeInfo() {
        var h = location.hash || '', i = h.indexOf('?'), params = {};
        (i >= 0 ? h.slice(i + 1) : '').split('&').forEach(function (kv) {
            var j = kv.indexOf('=');
            if (j > 0) params[decodeURIComponent(kv.slice(0, j))] = decodeURIComponent(kv.slice(j + 1));
        });
        return { path: h.replace(/^#!?\/?/, '').split('?')[0].toLowerCase(), params: params };
    }

    var itemCache = {};
    function getItem(id) {
        var a = api(), account = accountKey(a);
        if (!account) return Promise.reject(new Error('no signed-in user'));
        var key = account + '|' + id;
        if (!itemCache[key]) {
            var p = itemCache[key] = a.getItem(a.getCurrentUserId(), id);
            p.catch(function () { if (itemCache[key] === p) delete itemCache[key]; });
        }
        return itemCache[key];
    }

    // The detail controller already requests this item. Share that request instead of making the server
    // load the same person/album again while Emby is still building the page.
    function detailItem(view, id) {
        var controller = view && view.controller;
        if (controller && controller.params && String(controller.params.id) === String(id) && controller.dataPromise) {
            return controller.dataPromise.then(function () {
                var item = controller.currentItem;
                return item && String(item.Id) === String(id) ? item : getItem(id);
            });
        }
        return getItem(id);
    }

    // Person lookups can take longer than the page transition. Start the same native request when a viewer
    // rests on an actor or focuses one, and hand it to Emby once on navigation (never to later refreshes).
    var personWarm = {}, personTimer = 0, personHover = null;
    var PERSON_FIELDS = 'ShareLevel,SyncStatus,ContainerSyncStatus';
    var PERSON_EXCLUDE = 'VideoChapters,VideoMediaSources,MediaStreams';
    function warmPerson(card) {
        var item = card && cardItem(card), a = api();
        if (!a || !item || item.Type !== 'Person' || card.closest('.detailImageContainer, .dialog')) return;
        var uid = a.getCurrentUserId(), key = uid + '|' + item.Id, now = Date.now();
        Object.keys(personWarm).forEach(function (k) { if (now - personWarm[k].at > 15000) delete personWarm[k]; });
        if (personWarm[key]) return;
        if (!a.__muiPersonWarm) {
            var get = a.getItem;
            a.getItem = function (userId, id, options) {
                var k = userId + '|' + id, saved = personWarm[k];
                if (saved && Date.now() - saved.at <= 15000 && options && options.fields === PERSON_FIELDS &&
                    options.ExcludeFields === PERSON_EXCLUDE && Object.keys(options).length === 2) {
                    delete personWarm[k];
                    return saved.promise;
                }
                return get.apply(this, arguments);
            };
            a.__muiPersonWarm = true;
        }
        var record = { at: now, promise: a.getItem(uid, item.Id, { fields: PERSON_FIELDS, ExcludeFields: PERSON_EXCLUDE }) };
        personWarm[key] = record;
        record.promise.catch(function () { if (personWarm[key] === record) delete personWarm[key]; });
    }
    function onPersonIntent(e) {
        if (!e.target || !e.target.closest) return;
        var card = e.target.closest('.card');
        if (e.type === 'pointerover') {
            if (e.pointerType !== 'mouse' || card === personHover) return;
            personHover = card;
            clearTimeout(personTimer);
            if (card) personTimer = setTimeout(function () { if (card.isConnected) warmPerson(card); }, 120);
        } else {
            clearTimeout(personTimer);
            warmPerson(card);
        }
    }

    function patchPersonCredits() {
        var a = api();
        if (!a || a.__muiCredits || typeof a.getPersonCredits !== 'function' || a.isMinServerVersion('4.10.0.1')) return;
        // Emby 4.9's API client returns an empty items envelope for this unsupported endpoint, but its person
        // page expects an array of credit groups and throws on .map(). Preserve the same empty result shape
        // the renderer expects, without adding a request or changing supported credit responses.
        var get = a.getPersonCredits;
        a.getPersonCredits = function () {
            return get.apply(this, arguments).then(function (res) {
                return res && Array.isArray(res.Items) && !res.Items.length && res.TotalRecordCount === 0 ? [] : res;
            });
        };
        a.__muiCredits = true;
    }
    function emptyCredits(scope) {
        var a = api();
        if (!a || !a.__muiCredits || !scope.querySelectorAll) return;
        scope.querySelectorAll('.creditsItemsContainer').forEach(function (box) {
            var view = box.closest('.itemView'), controller = view && view.controller;
            if (controller && Array.isArray(controller.currentItemCreditTypes) && !controller.currentItemCreditTypes.length) {
                // The native renderer also resumes its hidden empty list and assumes a first credit group.
                // The DOM observer runs before that resume microtask; supply the actual empty list directly.
                box.fetchData = function () { return Promise.resolve([]); };
            }
        });
    }

    // the item behind a card: virtual grids keep it on their container, other rows put its id on the card
    function cardItem(card) {
        if (card.__album) return card.__album;
        if (card.__muiItem) return card.__muiItem;
        var ic = card.parentNode;
        if (ic && typeof ic.getItemFromElement === 'function') {
            try {
                var it = ic.getItemFromElement(card);
                if (it && it.Id) return it;
            } catch (e) { }
        }
        var id = card.getAttribute('data-id');
        return id ? { Id: id } : null;
    }

    var pm = null, events = null, player = null, hooked = false;
    function hookEmby(attempt) {
        if (hooked) return;
        // Emby's own startup has to finish first: requiring its modules while app.js is still setting up
        // (the AMD loader exists a moment before that) loads them half-configured and the app never starts
        if (typeof window.require !== 'function' || !window.ConnectionManager || !document.querySelector('.view')) {
            if ((attempt || 0) < 240) setTimeout(function () { hookEmby((attempt || 0) + 1); }, 250);
            return;
        }
        hooked = true;
        patchPersonCredits();
        patchLibraryTabs();
        if (SETTINGS.phoneLayout !== false && window.Emby && typeof Emby.importModule === 'function') {
            patchScroller().then(function (ok) { docReady = !!ok; syncDocScroll(); }, function (e) { console.warn('[ModernUI] scroller', e); });
        }
        window.require(['playbackManager', 'events'], function (p, ev) {
            pm = p && p.default ? p.default : p;
            events = ev && ev.default ? ev.default : ev;
            events.on(window.ConnectionManager, 'localusersignedin', artworkAccount);
            events.on(window.ConnectionManager, 'localusersignedout', artworkAccount);
            patchExternalPlayer(pm);
            events.on(pm, 'playerchange', bindPlayer);
            events.on(pm, 'playbackstart', bindPlayer);
            bindPlayer();
        }, function (e) { hooked = false; console.warn('[ModernUI] playback hook unavailable', e); });
    }
    // ---------- Android: videos in an external player ----------

    // With the setting on, a video that Emby is about to play in the browser on Android goes to the external player
    // instead (REX Player by default): the play and resume buttons, episode and Continue Watching cards, the phone
    // layout's own buttons and the context menu all end in playbackManager.play. Chrome hands an intent: link to the
    // player: the file itself (static, no transcoding), the chosen version, the title, and where Emby would have
    // started. Audio, photos, Live TV, remote files and casting stay with Emby. Not in Emby's own apps (NativeShell),
    // whose web views don't follow intent: links. An Android browser asked for the desktop site (Edge on Android does
    // it by default on some devices) says "X11; Linux x86_64" and not Android; a touch screen as the main pointer tells
    // it apart from a Linux desktop.
    var ANDROID = !window.NativeShell && (/Android/i.test(navigator.userAgent) ||
        (/\bLinux\b/.test(navigator.userAgent) && !/CrOS/.test(navigator.userAgent) && navigator.maxTouchPoints > 0 &&
            !!(window.matchMedia && matchMedia('(pointer: coarse)').matches)));
    function patchExternalPlayer(manager) {
        if (SETTINGS.externalPlayer !== true || !ANDROID || !manager || manager.__muiExternal) return;
        manager.__muiExternal = true;
        var play = manager.play;
        manager.play = function (options) {
            var self = this, args = arguments;
            var player = typeof self.getCurrentPlayer === 'function' ? self.getCurrentPlayer() : null;
            if (!options || (player && !player.isLocalPlayer)) return play.apply(self, args);
            return externalTarget(options).then(function (target) {
                if (!target || !openExternal(target, options)) return play.apply(self, args);
            }, function () { return play.apply(self, args); });
        };
    }
    function externalTarget(options) {
        var at = options.startIndex || 0, items = options.items;
        var item = items && items.length ? items[at] || items[0] : null;
        var id = item ? (item.Type === 'Chapter' ? item.ItemId : item.Id) : options.ids && (options.ids[at] || options.ids[0]);
        if (!id || (item && item.MediaType && item.MediaType !== 'Video' && item.Type !== 'Chapter')) return Promise.resolve(null);
        var serverId = options.serverId || item && item.ServerId;
        var client = (serverId && window.ConnectionManager && ConnectionManager.getApiClient(serverId)) || window.ApiClient;
        return client.getItem(client.getCurrentUserId(), id).then(function (full) {
            if (full.MediaType !== 'Video' || /^(TvChannel|Program)$/.test(full.Type)) return null;
            var wanted = options.mediaSourceId || (item && item.Type === 'Chapter' && item.MediaSourceId);
            var sources = (full.MediaSources || []).filter(function (s) { return s.Protocol === 'File'; });
            var source = sources.find(function (s) { return s.Id === wanted; }) || sources[0];
            return source ? { client: client, item: full, source: source } : null;
        });
    }
    function openExternal(target, options) {
        var media = externalMedia(target, options);
        if (!/^https?:/i.test(media.url)) return false;
        // Chromium opens an http(s) intent: link without a package in the browser itself, never in Android's app
        // chooser (players take any http address, which it doesn't count as an app for the link), so a package is
        // always named: REX Player when none is set.
        location.href = androidIntent(media, ownPackage());
        return true;
    }
    function ownPackage() { return String(SETTINGS.externalPlayerPackage || '').trim() || 'xyz.mpv.rex'; }
    // What a player needs: the file itself (static, no transcoding) in the chosen version, an external subtitle file
    // (the one picked on the page, else the first Chinese one, else the first one), a title and where to start.
    function externalMedia(target, options) {
        var item = target.item, source = target.source, client = target.client, token = client.accessToken();
        var container = String(source.Container || '').split(',')[0];
        var url = client.getUrl('Videos/' + item.Id + '/stream' + (container ? '.' + container : ''), {
            Static: true, MediaSourceId: source.Id, api_key: token
        });
        var title = item.Name || '';
        if (item.Type === 'Episode' && item.SeriesName) {
            var code = item.ParentIndexNumber != null && item.IndexNumber != null
                ? ' S' + String(item.ParentIndexNumber).padStart(2, '0') + 'E' + String(item.IndexNumber).padStart(2, '0') : '';
            title = item.SeriesName + code + (title ? ' ' + title : '');
        }
        var external = (source.MediaStreams || []).filter(function (s) { return s.Type === 'Subtitle' && s.IsExternal; });
        var picked = options.subtitleStreamIndex != null && options.subtitleStreamIndex !== '' ? Number(options.subtitleStreamIndex) : null;
        var sub = picked != null ? external.find(function (s) { return s.Index === picked; }) : null;
        if (!sub && (picked == null || picked < 0 || !external.length)) {
            sub = picked === -1 ? null : external.find(function (s) { return /^(chi|zho|zh)/i.test(s.Language || ''); }) || external[0];
        }
        var format = sub ? ({ subrip: 'srt', webvtt: 'vtt', ssa: 'ass' })[String(sub.Codec || '').toLowerCase()] || sub.Codec || 'srt' : '';
        return {
            url: url, title: title, ms: Math.round((options.startPositionTicks || 0) / 10000),
            sub: sub ? client.getUrl('Videos/' + item.Id + '/' + source.Id + '/Subtitles/' + sub.Index + '/Stream.' + format, { api_key: token }) : ''
        };
    }
    function androidIntent(media, pkg, extras) {
        var m = /^(https?):\/\/(.+)$/i.exec(media.url);
        return 'intent://' + m[2] + '#Intent;scheme=' + m[1].toLowerCase() + ';action=android.intent.action.VIEW;type=video/*;' +
            'package=' + pkg + ';S.title=' + encodeURIComponent(media.title) + (media.ms > 0 ? ';i.position=' + media.ms : '') +
            (extras || '') + ';end';
    }

    // ---------- "Open in": the detail page's menu of players installed on this device ----------

    // Adapted from embyLaunchPotplayer (MIT, bpking1 and chen3861229, github.com/bpking1/embyExternalUrl): which
    // players exist on which system and the links that open them. Each opens the same file the Android hand-off
    // does. Desktop VLC and mpv need a link handler installed first (vlc-protocol, mpv-handler).
    var UA = navigator.userAgent;
    var OS_IOS = /iPad|iPhone|iPod/.test(UA) || (/Macintosh/.test(UA) && navigator.maxTouchPoints > 1);
    var OS_MAC = /Macintosh/.test(UA) && !OS_IOS, OS_WIN = /Windows/.test(UA);
    var OS_APPLE = OS_IOS || OS_MAC, OS_DESKTOP = !ANDROID && !OS_IOS;
    function b64url(s) {
        return btoa(String.fromCharCode.apply(null, new TextEncoder().encode(s))).replace(/\//g, '_').replace(/\+/g, '-').replace(/=+$/, '');
    }
    // PotPlayer's /seek wants h:mm:ss from milliseconds (the mini player's clock() further down takes seconds: one
    // shared name made this one call that one)
    function seekClock(ms) {
        var s = Math.floor(ms / 1000), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60);
        return h + ':' + String(m).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
    }
    var PLAYERS = [
        // the player named in the settings (REX Player unless another package is set there)
        { id: 'rex', name: /^xyz\.(mpv\.rex|re\.player\.ex)$/.test(ownPackage()) ? 'REX Player' : ownPackage(), on: ANDROID,
            link: function (x) { return androidIntent(x, ownPackage()); } },
        { id: 'mpv-android', name: 'mpv', on: ANDROID, link: function (x) { return androidIntent(x, 'is.xyz.mpv'); } },
        { id: 'potplayer', name: 'PotPlayer', on: OS_WIN, link: potplayer },
        { id: 'iina', name: 'IINA', on: OS_MAC, link: function (x) { return 'iina://weblink?url=' + encodeURIComponent(x.url) + '&new_window=1'; } },
        { id: 'infuse', name: 'Infuse', on: OS_APPLE, link: function (x) {
            return 'infuse://x-callback-url/play?url=' + encodeURIComponent(x.url) + (x.sub ? '&sub=' + encodeURIComponent(x.sub) : '');
        } },
        { id: 'vlc', name: 'VLC', on: true, link: function (x) {
            if (ANDROID) return androidIntent(x, 'org.videolan.vlc', x.sub ? ';S.subtitles_location=' + encodeURIComponent(x.sub) : '');
            if (OS_IOS) return 'vlc-x-callback://x-callback-url/stream?url=' + encodeURIComponent(x.url) + (x.sub ? '&sub=' + encodeURIComponent(x.sub) : '');
            return 'vlc://' + x.url;
        } },
        { id: 'mpv', name: 'mpv', on: OS_DESKTOP, link: function (x) {
            return 'mpv-handler://play/' + b64url(x.url) + '/' + (x.sub ? '?subfile=' + b64url(x.sub) : '');
        } },
        { id: 'mx', name: 'MX Player', on: ANDROID, link: function (x) { return androidIntent(x, 'com.mxtech.videoplayer.ad'); } },
        { id: 'mxpro', name: 'MX Player Pro', on: ANDROID, link: function (x) { return androidIntent(x, 'com.mxtech.videoplayer.pro'); } },
        { id: 'nplayer', name: 'nPlayer', on: ANDROID || OS_APPLE, link: function (x) {
            return OS_MAC ? 'nplayer-mac://weblink?url=' + encodeURIComponent(x.url) + '&new_window=1' : 'nplayer-' + x.url;
        } },
        { id: 'senplayer', name: 'SenPlayer', on: OS_IOS, link: function (x) { return 'SenPlayer://x-callback-url/play?url=' + encodeURIComponent(x.url); } },
        { id: 'fileball', name: 'Fileball', on: OS_APPLE, link: function (x) { return 'filebox://play?url=' + encodeURIComponent(x.url); } },
        { id: 'stellar', name: L('恒星播放器', 'Stellar Player'), on: OS_WIN || OS_MAC || ANDROID, link: function (x) { return 'stellar://play/' + x.url; } },
        { id: 'ddplay', name: L('弹弹play', 'DanDanPlay'), on: OS_WIN || ANDROID, link: function (x) {
            var part = x.url + '|filePath=' + x.title;
            return ANDROID ? 'intent:' + encodeURI(part) + '#Intent;package=com.xyoye.dandanplay;type=video/*;end' : 'ddplay:' + encodeURIComponent(part);
        } },
        { id: 'omniplayer', name: 'OmniPlayer', on: OS_MAC, link: function (x) { return 'omniplayer://weblink?url=' + encodeURIComponent(x.url); } },
        { id: 'figplayer', name: 'FigPlayer', on: OS_MAC, link: function (x) { return 'figplayer://weblink?url=' + encodeURIComponent(x.url); } }
    ];
    // PotPlayer takes its whole command line from the clipboard (potplayer://…/clipboard); a long link with spaces
    // doesn't survive newer Chrome versions. Without clipboard access the link carries it itself.
    function potplayer(x) {
        var args = (x.sub ? ' /sub=' + encodeURI(x.sub) : '') + ' /current' + (x.ms > 0 ? ' /seek=' + seekClock(x.ms) : '') + ' /title="' + x.title.replace(/"/g, "'") + '"';
        var full = 'potplayer://' + encodeURI(x.url) + args;
        return copyText(full).then(function (ok) { return ok ? 'potplayer:///current/clipboard' : full; });
    }
    function copyText(text) {
        function legacy() {
            var area = el('textarea');
            area.value = text;
            area.style.cssText = 'position:fixed;opacity:0;pointer-events:none';
            document.body.appendChild(area);
            area.select();
            var ok = false;
            try { ok = document.execCommand('copy'); } catch (e) { }
            area.remove();
            return ok;
        }
        if (navigator.clipboard && window.isSecureContext) {
            return navigator.clipboard.writeText(text).then(function () { return true; }, legacy);
        }
        return Promise.resolve(legacy());
    }
    function showToast(text) {
        Emby.importModule('./modules/toast/toast.js').then(function (t) { (t.default || t)(text); }).catch(function () { });
    }
    var LAST_PLAYER = 'mui-external-player';
    function externalPlayers() {
        var last = '';
        try { last = localStorage.getItem(LAST_PLAYER) || ''; } catch (e) { }
        var list = PLAYERS.filter(function (p) { return p.on; });
        list.sort(function (a, b) { return (b.id === last) - (a.id === last); });
        return list;
    }
    // get() returns what is to be played: { item, mediaSourceId, subtitleStreamIndex }. A series plays its next
    // episode, a season its first.
    function openWithMenu(anchor, get) {
        var players = externalPlayers();
        Emby.importModule('./modules/actionsheet/actionsheet.js').then(function (mod) {
            var items = players.map(function (p) { return { id: p.id, name: p.name, icon: 'open_in_new' }; });
            items.push({ id: 'copy', name: L('复制串流地址', 'Copy stream URL'), icon: 'content_copy' });
            return (mod.default || mod).show({ items: items, positionTo: anchor, positionY: 'bottom', title: L('用其他播放器打开', 'Open in') });
        }).then(function (id) {
            if (!id) return;
            return Promise.resolve(get()).then(externalSelection).then(function (found) {
                if (!found) { showToast(L('这个条目没有可以直接播放的文件', 'Nothing here can be played as a file')); return; }
                var media = externalMedia(found.target, found.options);
                if (id === 'copy') {
                    return copyText(media.url).then(function (ok) { showToast(ok ? L('已复制串流地址', 'Stream URL copied') : L('无法复制', 'Could not copy')); });
                }
                var player = PLAYERS.find(function (p) { return p.id === id; });
                try { localStorage.setItem(LAST_PLAYER, id); } catch (e) { }
                return Promise.resolve(player.link(media)).then(function (link) { location.href = link; });
            });
        }).catch(function (e) { if (e) console.warn('[ModernUI] open in', e); });
    }
    function externalSelection(sel) {
        if (!sel || !sel.item) return null;
        var a = api(), uid = a.getCurrentUserId(), item = sel.item, pick;
        if (item.Type === 'Series') {
            pick = a.getNextUpEpisodes({ SeriesId: item.Id, UserId: uid, Limit: 1 }).then(function (r) {
                return r.Items[0] || a.getItems(uid, { ParentId: item.Id, Recursive: true, IncludeItemTypes: 'Episode', Limit: 1 }).then(function (e) { return e.Items[0]; });
            });
        } else if (item.Type === 'Season') {
            pick = a.getItems(uid, { ParentId: item.Id, IncludeItemTypes: 'Episode', Limit: 1 }).then(function (r) { return r.Items[0]; });
        } else pick = Promise.resolve(item);
        return pick.then(function (target) {
            if (!target) return null;
            var same = target.Id === item.Id;
            return externalTarget({ items: [target], mediaSourceId: same ? sel.mediaSourceId : null }).then(function (t) {
                if (!t) return null;
                return { target: t, options: {
                    startPositionTicks: t.item.UserData && t.item.UserData.PlaybackPositionTicks || 0,
                    subtitleStreamIndex: same && t.source.Id === sel.mediaSourceId ? sel.subtitleStreamIndex : null
                } };
            });
        });
    }
    // the desktop detail page: a round button beside Played and Favorite
    function externalDetailButton(view, item) {
        if (SETTINGS.externalPlayerMenu !== true || !/^(Movie|Episode|Video|MusicVideo|Trailer|Series|Season)$/.test(item.Type)) return;
        var row = view.querySelector('.mainDetailButtons');
        if (!row || row.querySelector('.mui-btnOpenWith')) return;
        var b = el('button', 'mui-btnOpenWith fab detailButton detailButton-autotext emby-button emby-button-focusscale');
        b.type = 'button';
        b.title = L('用其他播放器打开', 'Open in another player');
        b.setAttribute('aria-haspopup', 'dialog');
        b.append(el('i', 'md-icon detailButton-autotext-icon fab-icon', 'open_in_new'),
            el('div', 'detailButton-autotext-text secondaryText button-text', L('其他播放器', 'Open in')));
        b.onclick = function () {
            openWithMenu(b, function () {
                var source = view.querySelector('.selectSource'), subs = view.querySelector('.selectSubtitles');
                return getItem(item.Id).then(function (fresh) {
                    return { item: fresh, mediaSourceId: source && source.value || null,
                        subtitleStreamIndex: subs && !subs.closest('.hide') && subs.value !== '' ? subs.value : null };
                });
            });
        };
        var before = row.querySelector('.btnMoreCommands');
        if (before) before.before(b); else row.appendChild(b);
    }

    // After the plugin is updated or its settings are saved, an open web client keeps running the old scripts: Emby
    // reconnects to the restarted server without reloading the page. When the page comes back to the foreground,
    // index.html is asked for again, and if it names other plugin files the page reloads, unless something plays.
    // The stylesheet and Album Tint count too: an update that only changes styles names only a new modernui.css.
    function ownAssets(doc) {
        return Array.prototype.map.call(doc.querySelectorAll('script[src*="bettertheemby.settings.js"],script[src*="modernui.js"],' +
            'script[src*="albumtint.js"],link[href*="modernui.css"]'),
            function (s) { return s.getAttribute('src') || s.getAttribute('href'); }).sort().join('|');
    }
    var loadedAssets = ownAssets(document), assetsCheckedAt = 0;
    function checkAssets() {
        if (document.visibilityState !== 'visible' || !loadedAssets || Date.now() - assetsCheckedAt < 60000) return;
        assetsCheckedAt = Date.now();
        fetch('index.html', { cache: 'no-store' }).then(function (r) { return r.ok ? r.text() : ''; }).then(function (html) {
            var now = html && ownAssets(new DOMParser().parseFromString(html, 'text/html'));
            if (!now || now === loadedAssets) return;
            try { if (pm && pm.isPlaying()) return; } catch (e) { }
            location.reload();
        }, function () { });
    }

    function playingAudio() { try { return !!(pm && pm.isPlayingAudio()); } catch (e) { return false; } }

    function showItem(item, canOpen) {
        if (typeof window.require === 'function') {
            function fallback() {
                if (!canOpen || canOpen()) location.hash = '#!/item?id=' + item.Id + '&serverId=' + item.ServerId;
            }
            window.require(['appRouter'], function (r) {
                if (canOpen && !canOpen()) return;
                r = r && r.default ? r.default : r;
                if (r && r.showItem) r.showItem(item);
                else fallback();
            }, fallback);
        }
    }

    function el(tag, cls, text) {
        var e = document.createElement(tag);
        if (cls) e.className = cls;
        if (text != null) e.textContent = text;
        return e;
    }
    function icon(name) { return el('i', 'md-icon', name); }
    function albumCount(n) { return L(n + ' 张专辑', n + (n === 1 ? ' album' : ' albums')); }
    // The text of an HTML string (overviews come from metadata: providers, NFO files, tags inside media files), parsed in
    // a document of its own, where nothing loads or runs. An element of this page, attached or not, would load an
    // <img src=x onerror=...> in it and run the handler.
    function stripTags(s) {
        var doc = new DOMParser().parseFromString('<body>' + String(s || '').replace(/<br\s*\/?>/gi, ' '), 'text/html');
        return (doc.body.textContent || '').replace(/\s+/g, ' ').trim();
    }
    // Image URL with exactly this width. ApiClient.getImageUrl multiplies maxWidth by devicePixelRatio and
    // forces quality 70, which asked for 4480px, 1.5 MB backdrops on a 1.75x screen.
    function imgUrl(id, type, tag, maxWidth, quality, index) {
        return api().getUrl('Items/' + id + '/Images/' + type + (index != null ? '/' + index : ''),
            { tag: tag, maxWidth: Math.round(maxWidth), quality: quality || 85 });
    }
    // banner widths in a few steps (so the same art is fetched, and cached, at the same size), at most 1920px:
    // behind gradients and a slow zoom, more pixels only cost loading time
    function heroWidth(box) {
        var px = (box && box.clientWidth || window.innerWidth) * Math.min(1.5, window.devicePixelRatio || 1);
        var steps = [960, 1280, 1600, 1920];
        for (var i = 0; i < steps.length; i++) if (px <= steps[i]) return steps[i];
        return 1920;
    }
    function waitFor(find, cb, limit, onTimeout) {
        var t0 = Date.now();
        (function poll() {
            var found = find();
            if (found) cb(found);
            else if (Date.now() - t0 < (limit || 3000)) setTimeout(poll, 50);
            else if (onTimeout) onTimeout();
        })();
    }

    // ---------- motion helpers ----------

    // A fade with no movement leaves transform alone: any transform, even translateY(0), makes the element the
    // frame of its position:fixed children (the A-Z index of a library), which would jump while it runs.
    function rise(target, delay, dy, ms) {
        if (!target || reduceMotion || !target.animate) return null;
        var frames = dy ? [{ opacity: 0, transform: 'translateY(' + dy + 'px)' }, { opacity: 1, transform: 'none' }] : [{ opacity: 0 }, { opacity: 1 }];
        return target.animate(frames, { duration: ms || 360, delay: delay || 0, easing: EASE, fill: 'backwards' });
    }
    // fades something in, unless it is fading in already: starting over would throw it back to transparent for a
    // few frames (a header title Emby sets twice, say)
    function fadeIn(target, dy, ms) {
        if (!target) return;
        var a = target.__muiFade;
        if (a && a.playState === 'running') return;
        target.__muiFade = rise(target, 0, dy, ms);
    }
    function slide(target, dx, ms) {
        if (!target || reduceMotion || !target.animate) return null;
        return target.animate([{ opacity: 0, transform: 'translateX(' + dx + 'px)' }, { opacity: 1, transform: 'none' }],
            { duration: ms || 420, easing: EASE });
    }
    // the same curve, for motion driven frame by frame
    function ease(t) {
        if (t <= 0) return 0;
        if (t >= 1) return 1;
        var lo = 0, hi = 1, s = t, u;
        for (var i = 0; i < 16; i++) {
            s = (lo + hi) / 2;
            u = 1 - s;
            if (3 * u * u * s * .22 + 3 * u * s * s * .24 + s * s * s < t) lo = s; else hi = s;
        }
        u = 1 - s;
        return 3 * u * u * s * .8 + 3 * u * s * s + s * s * s;
    }

    // ---------- page transitions ----------

    var prevOsd = false, firstView = true, choreo = null;
    function onViewShow(e) {
        var view = e.target;
        if (!view || !view.classList) return;
        artworkAccount();
        // phones: the page comes back where it was left, a new one starts at the top (see "the document scrolls")
        if (docScroll && view.classList.contains('page')) docRestore((e.detail || {}).isRestored ? pageFrame(view) : null);
        if (view.classList.contains('page')) markScrolled();
        // dashboard pages (settings, plugins) aren't views: they get no art, and the last page's goes
        if (!view.classList.contains('view')) {
            if (view.classList.contains('page')) {
                ++artToken;
                ++itemToken;
                artPage = false;
                root.classList.remove('mui-videoitem', 'mui-haslogo-page');
                setPageBg(null);
                if (isPhone()) phoneRoute(view, routeInfo(), true);
            }
            return;
        }
        var r = routeInfo(), isOsd = /^(videoosd|nowplaying)/.test(r.path), wasOsd = prevOsd;
        var detail = e.detail || {}, restored = !!detail.isRestored, back = restored || !!detail.isBack;
        view.__muiRouteUrl = detail.url;
        prevOsd = isOsd;
        hookEmby();
        if (isPhone()) phoneRoute(view, r, back);
        var detail = r.path === 'item';
        if (detail && !restored && !isPhone()) {
            // Only video details share the preceding video's hero. A person/album card already identifies
            // the new layout: carrying a hero there left .mui-hashero padding after the art was removed.
            var type = flyFrom && flyFrom.type;
            if (type && !VIDEO_TYPES[type]) heroCarry = null;
            else carryHero(view);
        }
        var item = view.controller && view.controller.currentItem;
        var entryType = item && String(item.Id) === String(r.params.id) ? item.Type :
            flyFrom && String(flyFrom.id) === String(r.params.id) ? flyFrom.type : null;
        var flying = startFlight(view, r, back, isOsd);
        // Album Tint animates the way into and out of the music player
        var albumTint = window.AlbumTint && (isOsd || wasOsd) && playingAudio(), entrance = [];
        if (!albumTint && !isOsd && !isPhone()) {
            if (wasOsd || firstView) {
                // leaving the video player (Emby brings back the page, the header and the drawer at once), or
                // the first page after start: the three fade in together
                var ms = firstView ? 460 : 340;
                entrance.push(rise(view, 0, 0, ms));
                entrance.push(rise(document.querySelector('.skinHeader'), 0, 0, ms));
                entrance.push(rise(document.querySelector('.mainDrawer'), 0, 0, ms));
            } else {
                // Back where it came from: going forward a page comes up into place; going back, the page we return
                // to comes down into place, from where it had gone (a poster in flight already says where it goes,
                // and detail pages bring their parts in one after another, see checkChoreo). On a detail page only
                // the content moves: its backdrop stays still (it may be the very one the last page had).
                var dy = flying || detail ? 0 : back ? -12 : 14;
                var parts = detail ? Array.prototype.filter.call(view.children, function (c) { return !c.classList.contains('mui-hero'); }) : [view];
                parts.forEach(function (p) { entrance.push(rise(p, 0, dy, restored ? 220 : 300)); });
            }
        }
        firstView = false;
        // the cards of the last page don't rise in on this one; this page's rise in with it (holdEntrance)
        revealUntil = 0;
        revealPending = [];
        var reveal = !restored && !isOsd && !isPhone();
        if (reveal && r.path === 'item') choreo = { view: view, until: Date.now() + 4000 };
        if (restored) entrance = [];
        holdEntrance(view, r, entrance, function (ready) {
            if (!reveal) return;
            revealCards(view);
            // If the server outlasted the entrance, don't make already-visible text disappear and rise again.
            if (!ready && choreo && choreo.view === view) choreo = null;
            checkChoreo();
        });
        setTimeout(function () { afterShow(view, r); }, 0);
    }

    // A page Emby is still filling in moves under its own fade: its tabs come a frame later, a detail page's facts
    // and buttons when the item arrives, the home page's rows and banner after that. So its entrance is held at its
    // first frame (invisible) until what it waits for is there and its size has stayed put for a moment, then
    // plays: the page comes in once, already in place. A page that is already complete (one we come back to) and
    // a slow server is bounded: at most HOLD_MS for libraries, 1200ms for a detail page's metadata.
    var HOLD_MS = 450, SETTLE_MS = 70, holding = 0;
    function holdEntrance(view, r, anims, done) {
        anims = anims.filter(Boolean);
        var over = false, last = null, since = 0, cap = 0;
        function release(cancelled) {
            if (over) return;
            over = true;
            clearTimeout(cap);
            holding = Math.max(0, holding - 1);
            view.__muiHold = false;
            if (view.__muiRelease === release) view.__muiRelease = null;
            anims.forEach(function (a) { try { if (cancelled) a.cancel(); else a.play(); } catch (e) { } });
            if (!cancelled && done) done(pageReady(view, r));
        }
        if (!anims.length) { if (done) done(pageReady(view, r)); return; }
        anims.forEach(function (a) { a.pause(); });
        holding++;
        view.__muiHold = true;
        view.__muiRelease = release;
        cap = setTimeout(release, r.path === 'item' ? 1200 : HOLD_MS);
        (function frame(now) {
            if (over) return;
            if (!view.isConnected || view.classList.contains('hide')) { release(true); return; }
            if (pageReady(view, r)) {
                // A person's header has its own fixed portrait slot. Filmography rows can keep changing the
                // page height below it; they must not hold this ready header or start another text sequence.
                if (r.path === 'item' && personDetail(view)) { release(); return; }
                var size = pageSize(view);
                if (size !== last) { last = size; since = now || performance.now(); }
                else if ((now || performance.now()) - since >= SETTLE_MS) { release(); return; }
            }
            requestAnimationFrame(frame);
        })();
    }
    function pageReady(view, r) {
        if (r.path === 'item') {
            var name = view.querySelector('.detailTextContainer .itemName-primary');
            var type = view.controller && view.controller.currentItem && view.controller.currentItem.Type;
            return !!(name && name.textContent.trim());
        }
        if (view.classList.contains('withTabs')) {
            var tab = view.querySelector('.tabContent.is-active');
            if (!tab || tab.__muiReady === false) return false;
            var spot = spotlightTarget(); // a page with a banner waits for its rows and the banner
            return !spot || (!spot.pending && !!spot.sections.querySelector(':scope > .mui-spotlight'));
        }
        return true;
    }
    function personDetail(view) {
        var item = view && view.controller && view.controller.currentItem;
        return !!(view && view.__muiPerson) || !!(item && item.Type === 'Person');
    }
    function pageSize(view) {
        var f = view.querySelector(':scope > .tabContent.is-active') || view, header = document.querySelector('.skinHeader');
        return f.scrollHeight + 'x' + f.scrollWidth + '|' + (header ? header.offsetHeight : 0);
    }

    // The version picker of a detail page names each version after its file: "Title - 4K BluRay-Remux ... - Group".
    // The title is already the page's heading, so each option shows what comes after the first " - ". Emby builds
    // the picker's menu from the options' text, so one rewrite covers the closed picker and its menu. Options Emby
    // fills in again (a new page) are rewritten as they arrive, before they are first painted.
    function shortVersionNames(scope) {
        if (SETTINGS.shortVersionNames === false || !scope || !scope.querySelectorAll) return;
        var selects = scope.matches && scope.matches('select.selectSource') ? [scope] : scope.querySelectorAll('select.selectSource');
        Array.prototype.forEach.call(selects, function (select) {
            Array.prototype.forEach.call(select.options, function (option) {
                var text = option.textContent;
                if (text === option.__muiShort) return;
                var at = text.indexOf(' - ');
                var rest = at > 0 ? text.slice(at + 3).trim() : '';
                if (!rest) return; // no title in front of it, or nothing after: keep the name as it is
                option.__muiShort = rest;
                option.textContent = rest;
            });
        });
    }

    // The menu of a select (version, audio, subtitles) opens as an action sheet that Emby places 26px left of the
    // select, to make room for a check-mark column in front of every entry; the entries' text then lined up with
    // nothing. It is placed at the select's own left edge instead, with the same space on all four sides of each entry
    // and a dot in front of the chosen one (modernui.css, .mui-select-menu). Phones keep Emby's bottom sheets.
    var selectOpened = null;
    function alignSelectMenu(sheet, retried) {
        var from = selectOpened;
        if (!from || Date.now() - from.at > 1500 || !from.wrapper.isConnected || isPhone()) return;
        if (sheet.style.position !== 'fixed' || !sheet.style.left) {
            // not placed by Emby yet (or a bottom sheet): look once more after it has had a frame
            if (!retried) requestAnimationFrame(function () { alignSelectMenu(sheet, true); });
            return;
        }
        sheet.classList.add('mui-select-menu');
        sheet.classList.toggle('mui-video-select-menu', !!from.wrapper.querySelector('select.detailTrackSelect'));
        function place() {
            if (!sheet.isConnected) return;
            var w = from.wrapper.getBoundingClientRect();
            var left = Math.min(w.left, window.innerWidth - sheet.offsetWidth - 8);
            sheet.style.left = Math.max(8, left) + 'px';
            sheet.style.minWidth = w.width + 'px';
        }
        place();
        // Emby may place it again once it has measured it
        requestAnimationFrame(place);
    }

    function afterShow(view, r) {
        syncTabs(true);
        syncNav(false);
        watchTitle();
        updatePageArt(view, r);
        updateSpotlights();
        shortVersionNames(view);
        shortRowTitles(view);
        homeAlbumTitles(view);
        markLoaded(view);
        setTimeout(function () { markLoaded(view); }, 1500);
    }

    // Detail pages: the poster and the lines of text come in one after another once Emby has filled them in.
    // Also called from the DOM observer, so it runs before the filled-in page is first painted; not while the page
    // is held (holdEntrance runs it when the page comes in).
    function checkChoreo() {
        if (!choreo) return;
        var view = choreo.view;
        if (Date.now() > choreo.until || !view.isConnected) { choreo = null; return; }
        if (view.__muiHold) return;
        var name = view.querySelector('.detailTextContainer .itemName-primary');
        if (!name || !name.textContent.trim()) return;
        choreo = null;
        if (personDetail(view)) return; // the portrait flies while the whole header fades in once
        if (reduceMotion || !document.body.animate) return;
        var parts = [], poster = view.querySelector('.detailImageContainer-main');
        if (poster && !root.classList.contains('mui-fly-detail')) parts.push(poster); // a poster in flight lands by itself
        var text = view.querySelector('.detailTextContainer');
        for (var c = text && text.firstElementChild; c; c = c.nextElementSibling) {
            if (c.offsetParent !== null) parts.push(c);
        }
        parts.forEach(function (p, i) { rise(p, 40 + i * 55, 16, 600); });
    }

    // ---------- tabs: one pill that slides to the active tab ----------

    var tabObservers = typeof WeakMap === 'function' ? new WeakMap() : null, tabsQueued = 0;
    function syncTabs(instant) {
        document.querySelectorAll('.emby-tabs-slider').forEach(function (slider) {
            if (!slider.querySelector('.emby-tab-button')) return;
            var pill = slider.querySelector('.mui-tab-pill');
            var fresh = !pill;
            if (fresh) {
                pill = el('div', 'mui-tab-pill');
                slider.insertBefore(pill, slider.firstChild);
                slider.classList.add('mui-has-pill');
                if (tabObservers && window.MutationObserver && !tabObservers.has(slider)) {
                    var mo = new MutationObserver(queueTabs);
                    mo.observe(slider, { attributes: true, attributeFilter: ['class'], subtree: true, childList: true });
                    tabObservers.set(slider, mo);
                }
            }
            var active = slider.querySelector('.emby-tab-button-active');
            if (!active || !active.offsetWidth) { pill.style.opacity = '0'; return; }
            if (fresh || instant || pill.style.opacity === '0') pill.style.transition = 'none';
            pill.style.opacity = '1';
            pill.style.width = active.offsetWidth + 'px';
            pill.style.height = active.offsetHeight + 'px';
            pill.style.transform = 'translate(' + active.offsetLeft + 'px,' + active.offsetTop + 'px)';
            if (pill.style.transition === 'none') {
                pill.offsetWidth; // apply the jump before turning the slide back on
                pill.style.transition = '';
            }
        });
    }
    function queueTabs() {
        if (tabsQueued) return;
        tabsQueued = requestAnimationFrame(function () { tabsQueued = 0; syncTabs(false); });
    }

    // the tab we leave stops sliding in, and on phones keeps its place in the document (see "the document scrolls")
    function onBeforeTabChange(e) {
        var bar = e.target;
        if (bar && bar.classList && bar.classList.contains('tabs-viewmenubar')) stopTabSlide(document.querySelector('.view.withTabs:not(.hide)'));
        if (docScroll && bar && bar.classList && bar.classList.contains('tabs-viewmenubar')) docSave(pageFrame());
    }

    function stopTabSlide(view) {
        if (!view || !view.__muiTabSlide) return;
        view.__muiTabSlide.cancel();
        view.__muiTabSlide = null;
    }

    // a tab switch: the new tab's content slides in from the side of the tab that was picked
    function onTabChange(e) {
        setTimeout(function () { syncTabs(false); updateSpotlights(); updatePageArt(); }, 0);
        var d = e.detail || {}, bar = e.target, to = d.selectedTabIndex, from = d.previousIndex;
        if (!bar || !bar.classList || !bar.classList.contains('tabs-viewmenubar')) return;
        if (to == null || from == null || +from < 0 || +to === +from) return;
        // Emby has made the new tab active by now: it comes back where it was left
        if (docScroll) docRestore(pageFrame());
        if (reduceMotion || !window.MutationObserver) return;
        var view = document.querySelector('.view.withTabs:not(.hide)');
        if (!view) return;
        var direction = +to > +from ? 1 : -1, done = false, timer;
        var tabs = view.controller && view.controller.getTabs ? view.controller.getTabs() : [];
        var custom = tabs[to] && tabs[to].mui;
        // A new custom tab is activated before its controller/template and data have arrived.
        // Keep its direction, and let the controller start the one slide when the body is complete.
        if (view.__muiCancelTabEnter) view.__muiCancelTabEnter();
        revealUntil = 0;
        revealPending = [];
        function cancel() {
            done = true;
            clearTimeout(timer);
            mo.disconnect();
            view.removeEventListener('mui:tabready', enter);
            if (view.__muiCancelTabEnter === cancel) view.__muiCancelTabEnter = null;
        }
        function enter() {
            var c = view.querySelector('.tabContent.is-active[data-index="' + to + '"]');
            if (done || !c || !view.isConnected || view.classList.contains('hide') || (custom && c.__muiReady !== true)) return;
            var content = c.querySelector(':scope > .scrollSlider, :scope > .mui-tabbody');
            if (!content) return; // a native tab can activate before its template has arrived
            cancel();
            // one movement: the cards it brings (or Emby builds again) come with it, they don't rise in as well
            revealUntil = 0;
            revealPending = [];
            // its content moves, not the tab itself, whose A-Z index is fixed to the screen
            var phone = isPhone(), width = c.clientWidth || view.clientWidth || window.innerWidth;
            var distance = phone ? Math.min(32, Math.max(20, width * .07)) : Math.min(96, Math.max(40, width * .06));
            stopTabSlide(view);
            var animation = view.__muiTabSlide = slide(content, direction * distance, phone ? 260 : 360);
            if (animation) animation.finished.then(clear, clear);
            function clear() { if (view.__muiTabSlide === animation) view.__muiTabSlide = null; }
        }
        // Emby has usually activated the content already (between beforetabchange and tabchange, in this same
        // task, so nothing has been painted yet)
        // A custom controller can finish before Emby activates it, or the other way around. Listen for both;
        // either signal starts the same single entrance, before the completed content is painted.
        var mo = new MutationObserver(enter);
        mo.observe(view, { attributes: true, attributeFilter: ['class'], childList: true, subtree: true });
        view.addEventListener('mui:tabready', enter);
        view.__muiCancelTabEnter = cancel;
        timer = setTimeout(cancel, 10000);
        enter();
    }

    // ---------- drawer: one highlight that slides to the selected entry ----------

    var navQueued = 0, navDrawer = null, navMo = null;
    function syncNav(instant) {
        var drawer = document.querySelector('.mainDrawer');
        var slider = drawer && drawer.querySelector('.mainDrawerScrollSlider');
        if (!slider) return;
        if (navDrawer !== drawer && window.MutationObserver) {
            if (navMo) navMo.disconnect();
            navDrawer = drawer;
            navMo = new MutationObserver(queueNav);
            navMo.observe(drawer, { attributes: true, attributeFilter: ['class'], subtree: true, childList: true });
            drawer.addEventListener('transitionend', queueNav); // "My media" folding open or shut
        }
        var pill = slider.querySelector(':scope > .mui-nav-pill');
        if (!pill) {
            pill = el('div', 'mui-nav-pill');
            slider.insertBefore(pill, slider.firstChild);
            drawer.classList.add('mui-has-navpill');
            instant = true;
        }
        var sel = slider.querySelector('.navMenuOption-selected .listItem-content-bg');
        if (!sel || !sel.offsetWidth || sel.closest('.collapseContent:not(.expanded)')) { pill.style.opacity = '0'; return; }
        var sr = slider.getBoundingClientRect(), r = sel.getBoundingClientRect();
        // from nowhere (or on the first run) it appears in place instead of sliding in from the last entry
        var jump = instant || pill.style.opacity !== '1';
        if (jump) pill.style.transition = 'opacity .25s ease';
        pill.style.opacity = '1';
        pill.style.width = r.width + 'px';
        pill.style.height = r.height + 'px';
        pill.style.transform = 'translate(' + (r.left - sr.left) + 'px,' + (r.top - sr.top) + 'px)';
        if (jump) {
            pill.offsetWidth;
            pill.style.transition = '';
        }
    }
    function queueNav() {
        if (navQueued) return;
        navQueued = requestAnimationFrame(function () { navQueued = 0; syncNav(false); });
    }

    // ---------- header title: fades over when it changes ----------

    var titleEl = null, titleSig = null;
    function watchTitle() {
        var t = document.querySelector('.skinHeader .pageTitle');
        if (!t || t === titleEl || !window.MutationObserver) return;
        titleEl = t;
        titleSig = t.className + '|' + t.textContent;
        new MutationObserver(function () {
            var sig = t.className + '|' + t.textContent;
            if (sig === titleSig) return;
            titleSig = sig;
            fadeIn(t, 5, 320);
        }).observe(t, { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: ['class'] });
    }

    // ---------- images fade in once loaded; cards rise in when a page fills ----------

    function isCardImage(t) { return t && t.tagName === 'IMG' && t.classList.contains('cardImage'); }
    function markImg(img) { if (!img.classList.contains('mui-ld')) img.classList.add('mui-ld'); }
    function onImageEvent(e) { if (isCardImage(e.target)) markImg(e.target); }
    function checkImg(img) { if (img.complete && (img.naturalWidth || !img.getAttribute('src'))) markImg(img); }
    function markLoaded(scope) {
        if (scope && scope.querySelectorAll) scope.querySelectorAll('img.cardImage:not(.mui-ld)').forEach(checkImg);
    }

    var revealUntil = 0, revealPending = [], revealSeen = typeof WeakSet === 'function' ? new WeakSet() : null;
    var lastScroll = 0, lastPick = 0;
    function revealCards(view) {
        if (reduceMotion || !document.body.animate) return;
        revealUntil = Date.now() + 2500;
        queueReveal(view.querySelectorAll('.card'));
    }
    // The cards start rising at once, not a frame later: Emby's virtual grids fill their cards inside an animation
    // frame, and a reveal put off to the next one let that frame paint them fully shown, after which they dropped
    // back to transparent and rose (a flash, then the same cards again).
    function queueReveal(cards, again) {
        for (var i = 0; i < cards.length; i++) {
            if (again && revealSeen) revealSeen.delete(cards[i]);
            revealPending.push(cards[i]);
        }
        flushReveal();
    }
    function flushReveal() {
        var vh = window.innerHeight, vw = window.innerWidth, batch = [];
        revealPending.forEach(function (card) {
            if (!card.isConnected || (revealSeen && revealSeen.has(card))) return;
            if (revealSeen) revealSeen.add(card);
            // the poster of a detail page comes in with the page (or flies in), not as one of the cards
            if (card.parentNode && card.parentNode.classList && card.parentNode.classList.contains('detailImageContainer')) return;
            // a virtual grid refills its cards in place, so the card itself moves (its box is replaced)
            var target = card.classList.contains('virtualScrollItem') ? card : card.querySelector('.cardBox');
            if (!target) return;
            var r = target.getBoundingClientRect();
            if (r.width && r.bottom > 0 && r.top < vh && r.right > 0 && r.left < vw) batch.push({ el: target, top: r.top, left: r.left });
        });
        revealPending = [];
        batch.sort(function (a, b) { return Math.abs(a.top - b.top) > 8 ? a.top - b.top : a.left - b.left; });
        batch = batch.slice(0, 48);
        // reading order, spread over at most 260ms however many cards there are
        var step = Math.min(18, 260 / Math.max(1, batch.length - 1));
        batch.forEach(function (c, i) { rise(c.el, Math.round(i * step), 14, 380); });
    }

    // ---------- cards lean toward the pointer, with a soft glare (Apple TV) ----------

    var tilt = null, tiltFrame = 0, tiltX = 0, tiltY = 0;
    function onPointerMove(e) {
        if (e.pointerType !== 'mouse' || reduceMotion || isPhone()) return;
        var t = e.target, card = t && t.closest ? t.closest('.card-hoverable') : null, ic = card && card.parentNode;
        var box = ic && ic.classList && ic.classList.contains('itemsContainer') && !ic.classList.contains('detailImageContainer') &&
            !ic.classList.contains('osdPosterContainer') ? card.querySelector(':scope > .cardBox') : null;
        var media = box && box.querySelector('.cardImageContainer');
        if ((tilt && tilt.box) !== (media ? box : null)) {
            if (tilt) endTilt();
            if (media) tilt = { box: box, rect: media.getBoundingClientRect(), since: performance.now(), close: false };
        }
        if (!tilt) return;
        tiltX = (e.clientX - tilt.rect.left) / tilt.rect.width;
        tiltY = (e.clientY - tilt.rect.top) / tilt.rect.height;
        if (!tiltFrame) tiltFrame = requestAnimationFrame(applyTilt);
    }
    function applyTilt(now) {
        tiltFrame = 0;
        if (!tilt) return;
        // the side under the pointer comes up toward the viewer, where the glare is
        var x = Math.min(1, Math.max(0, tiltX)), y = Math.min(1, Math.max(0, tiltY)), s = tilt.box.style;
        s.setProperty('--mui-rx', ((y - 0.5) * 8).toFixed(2) + 'deg');
        s.setProperty('--mui-ry', ((0.5 - x) * 10).toFixed(2) + 'deg');
        // the lift eases in first; after that the card follows the pointer closely
        if (!tilt.close && now - tilt.since > 320) {
            tilt.close = true;
            tilt.box.classList.add('mui-tilt');
        }
    }
    function endTilt() {
        var b = tilt.box;
        tilt = null;
        b.classList.remove('mui-tilt');
        b.style.removeProperty('--mui-rx');
        b.style.removeProperty('--mui-ry');
    }

    // ---------- a card's poster flies to the detail page, and back ----------

    var flyFrom = null, flyBack = null, lastCard = null, flight = null;

    // corner radius in px; Album Tint's covers use clamp(6px, 3%, 10px), which stays unresolved here
    function radiusOf(e) {
        var v = getComputedStyle(e).borderTopLeftRadius, m;
        if (/^[\d.]+px$/.test(v)) return parseFloat(v);
        if ((m = /^clamp\(([\d.]+)px,\s*([\d.]+)%,\s*([\d.]+)px\)$/.exec(v))) return Math.min(+m[3], Math.max(+m[1], e.offsetWidth * m[2] / 100));
        if ((m = /^([\d.]+)%$/.exec(v))) return e.offsetWidth * m[1] / 100;
        return 10;
    }
    function sameShape(a, b) { return Math.abs(a.width / a.height - b.width / b.height) < 0.2 * b.width / b.height; }

    // the picture of a card, or of a list row (a season's episodes are a list), and its url
    function mediaOf(card) {
        return card.classList.contains('mui-series-cover') ? card : card.querySelector('.cardImageContainer, .listItemImage, .mui-gs-cover');
    }
    function pictureOf(media) {
        var img = media && media.querySelector('img');
        if (img) return img.complete && img.naturalWidth ? img.currentSrc || img.src : null;
        var m = media && /url\(["']?([^"')]+)["']?\)/.exec(media.style.backgroundImage || '');
        return m ? m[1] : null;
    }
    function noteCardClick(e) {
        flyFrom = null;
        if (reduceMotion || e.button) return;
        var t = e.target, card = t.closest('.card, .listItem, .mui-gs-tile, .mui-series-cover');
        if (!card && t.closest('.mui-series-name')) card = t.closest('.mui-series').querySelector('.mui-series-cover');
        if (!card || card.closest('.detailImageContainer, .osdPosterContainer, .dialog, .mainDrawer, .lyricsScroller')) return;
        if (t.closest('.mui-gs-play')) return;
        var act = t.closest('[data-action]');
        if (act && card.contains(act) && act.getAttribute('data-action') !== 'link') return; // play, menu...
        var it = cardItem(card);
        if (!it) return;
        // phones: what the card knew draws the detail page before Emby's data arrives (pdBefore)
        if (isPhone()) { phoneTap = { id: String(it.Id), item: it, at: Date.now() }; return; }
        var media = mediaOf(card), src = pictureOf(media);
        if (!src) return;
        var r = media.getBoundingClientRect();
        if (!r.width || !r.height) return;
        flyFrom = { id: it.Id, type: it.Type, card: card, rect: r, src: src, radius: radiusOf(media), at: Date.now() };
    }

    // where the poster of a detail page is, when it is on screen (for the flight back to its card)
    function posterSpot(view) {
        var card = view.querySelector('.detailImageContainer-main .card');
        var media = card && card.querySelector('.cardImageContainer'), img = media && media.querySelector('img');
        if (!media || !img || !img.complete || !img.naturalWidth) return null;
        var r = media.getBoundingClientRect();
        if (!r.width || r.bottom < 0 || r.top > window.innerHeight) return null;
        return { id: card.getAttribute('data-id'), rect: r, src: img.currentSrc || img.src, radius: radiusOf(media), at: Date.now() };
    }
    function onViewBeforeHide(e) {
        var view = e.target;
        if (!view || !view.classList) return;
        // phones: where the page was left, for when it comes back (see "the document scrolls")
        if (docScroll && view.classList.contains('page')) docSave(pageFrame(view));
        if (isPhone()) phoneLeave(view);
        if (view.__muiRelease) view.__muiRelease(true);
        if (view.__muiCancelTabEnter) view.__muiCancelTabEnter();
        stopTabSlide(view);
        if (!view.classList.contains('itemView')) return;
        flyBack = posterSpot(view);
        rememberHero(view);
    }

    function startFlight(view, r, back, isOsd) {
        if (flight) flight.end();
        var from = flyFrom, home = flyBack;
        flyFrom = flyBack = null;
        if (isOsd || reduceMotion || document.hidden || isPhone()) return false;
        var fresh = function (x) { return x && Date.now() - x.at < 3000; };
        if (!back && fresh(from) && r.path === 'item' && r.params.id === from.id) return flyToDetail(view, from);
        if (back && fresh(home) && home.id) return flyToCard(view, home);
        return false;
    }

    // a copy of the picture, laid over the page at the spot it starts from
    function newFlight(spot, onEnd) {
        var g = el('div', 'mui-fly'), img = el('img');
        img.alt = '';
        img.src = spot.src;
        g.appendChild(img);
        place(g, spot.rect, spot.radius);
        document.body.appendChild(g);
        var f = {
            ghost: g, frame: 0, ended: false,
            end: function () {
                if (f.ended) return;
                f.ended = true;
                cancelAnimationFrame(f.frame);
                clearTimeout(f.safety);
                if (flight === f) flight = null;
                if (onEnd) onEnd();
                // the real picture is back underneath: the copy fades away over it
                g.classList.add('mui-fly-out');
                setTimeout(function () { g.remove(); }, 260);
            }
        };
        f.safety = setTimeout(f.end, 5000); // never leave a copy hanging (a tab throttled in the background, say)
        flight = f;
        return f;
    }
    function place(g, r, radius) {
        var s = g.style;
        s.left = r.left + 'px';
        s.top = r.top + 'px';
        s.width = r.width + 'px';
        s.height = r.height + 'px';
        s.borderRadius = radius + 'px';
    }
    // from a to wherever dest() is now: re-measured every frame, since the page under it may still move
    function fly(f, a, ra, dest, rb, ms, landed) {
        var t0 = 0, last = a;
        function step(now) {
            if (f.ended) return;
            if (!t0) t0 = now;
            var b = dest() || last, p = Math.min(1, (now - t0) / ms), k = ease(p);
            last = b;
            place(f.ghost, {
                left: a.left + (b.left - a.left) * k, top: a.top + (b.top - a.top) * k,
                width: a.width + (b.width - a.width) * k, height: a.height + (b.height - a.height) * k
            }, ra + (rb - ra) * k);
            if (p < 1) f.frame = requestAnimationFrame(step);
            else landed();
        }
        f.frame = requestAnimationFrame(step);
    }
    // the destination's sharper picture, laid over the copy as soon as it has loaded
    function sharpen(g, img) {
        var src = img && (img.currentSrc || img.getAttribute('src'));
        if (!src || src === g.firstChild.src) return;
        var hi = el('img', 'mui-sharp');
        hi.alt = '';
        hi.onload = function () { hi.classList.add('mui-ld'); };
        hi.src = src;
        g.appendChild(hi);
    }
    function whenLoaded(img, limit, cb) {
        if (!img || (img.complete && img.naturalWidth)) { cb(); return; }
        var done = false, timer = setTimeout(go, limit);
        function go() { if (done) return; done = true; clearTimeout(timer); cb(); }
        img.addEventListener('load', go, { once: true });
        img.addEventListener('error', go, { once: true });
    }

    function flyToDetail(view, from) {
        lastCard = { id: from.id, el: from.card };
        var person = from.type === 'Person', placeholder = null;
        if (person) view.__muiPerson = true;
        root.classList.add('mui-fly-detail'); // the page's own poster stays hidden until the copy lands on it
        var f = newFlight(from, function () {
            root.classList.remove('mui-fly-detail');
            if (placeholder && placeholder.classList.contains('mui-person-placeholder')) placeholder.remove();
        });
        function realPoster() {
            return view.querySelector('.detailImageContainer-main .card:not(.mui-person-placeholder) .cardImageContainer');
        }
        waitFor(function () {
            if (f.ended) return 'off';
            if (!person && !pageReady(view, { path: 'item' })) return null;
            var box = view.querySelector('.detailImageContainer-main');
            if (!box) return null;
            if (getComputedStyle(box).display === 'none') return 'off'; // phones show no poster there
            if (person && !box.querySelector('.cardImageContainer') && box.clientWidth && !placeholder) {
                // Use Emby's own portrait geometry before the slow person query finishes. This is invisible
                // beneath the flying copy, and is replaced by Emby's real card when metadata arrives.
                placeholder = el('div', 'card portraitCard detailImageContainerCard mui-person-placeholder');
                placeholder.setAttribute('aria-hidden', 'true');
                var cardBox = el('div', 'detailImageContainerCard-cardBox cardBox');
                cardBox.appendChild(el('div', 'cardContent cardImageContainer cardPadder-portrait'));
                placeholder.appendChild(cardBox);
                box.appendChild(placeholder);
            }
            var m = box.querySelector('.cardImageContainer'), b = m && m.getBoundingClientRect();
            return b && b.width && b.height ? m : null;
        }, function (dest) {
            if (dest === 'off' || f.ended || !sameShape(from.rect, dest.getBoundingClientRect())) { f.end(); return; }
            sharpen(f.ghost, dest.querySelector('img'));
            fly(f, from.rect, from.radius, function () {
                // Emby may render the poster again while the copy is in the air: follow the current one
                var real = realPoster();
                if (real && real !== dest) { dest = real; sharpen(f.ghost, real.querySelector('img')); }
                return dest.isConnected ? dest.getBoundingClientRect() : null;
            }, radiusOf(dest), 580, function () {
                // Hand over only once the page's own picture is there, and show it at once (no fade of its own):
                // the copy then fades away over the same picture. Otherwise the copy went, the spot was empty for a
                // moment, and the picture faded in a second time.
                waitFor(function () { return f.ended ? 'off' : realPoster(); }, function (real) {
                    if (real === 'off' || f.ended) return;
                    var img = real.querySelector('img');
                    whenLoaded(img, 3000, function () {
                        var card = real.closest('.card');
                        if (card) card.classList.add('mui-landing');
                        if (img && img.naturalWidth) markImg(img);
                        f.end();
                        if (card) setTimeout(function () { card.classList.remove('mui-landing'); }, 400);
                    });
                }, 3000, f.end);
            });
        }, 1200, f.end);
        return true;
    }

    function flyToCard(view, spot) {
        var card = lastCard && lastCard.id === spot.id && lastCard.el && lastCard.el.isConnected && view.contains(lastCard.el) &&
            (cardItem(lastCard.el) || {}).Id === spot.id ? lastCard.el : findCard(view, spot.id);
        var media = card && mediaOf(card), b = media && media.getBoundingClientRect();
        if (!b || !b.width || b.bottom < 0 || b.top > window.innerHeight || b.right < 0 || b.left > window.innerWidth || !sameShape(spot.rect, b)) return false;
        card.classList.add('mui-fly-target');
        var f = newFlight(spot, function () { card.classList.remove('mui-fly-target'); });
        fly(f, spot.rect, spot.radius, function () { return media.isConnected ? media.getBoundingClientRect() : null; },
            radiusOf(media), 500, f.end);
        return true;
    }
    function findCard(view, id) {
        var cards = view.querySelectorAll('.itemsContainer > .card, .itemsContainer > .listItem, .mui-gs-tile, .mui-series-cover');
        for (var i = 0; i < cards.length; i++) {
            if (cards[i].parentNode.classList.contains('detailImageContainer')) continue;
            var it = cardItem(cards[i]);
            if (it && it.Id === id) return cards[i];
        }
        return null;
    }

    // ---------- spotlight banner: home page and library suggestions ----------

    var SPOT_PREFIX = 'mui.spot.', pageAccount = null;
    function artworkAccount() {
        var a = api(), key = accountKey(a);
        if (pageAccount ? pageAccount.key === key && pageAccount.client === a : !key) return pageAccount;
        var prefix = key && SPOT_PREFIX + 'v2.' + key + '|';
        pageAccount = key ? { key: key, prefix: prefix, client: a, userId: a.getCurrentUserId(), spots: {}, art: {}, artTag: Symbol() } : null;
        // Discard the old unscoped entries and any picks left by a previous account in this tab.
        try {
            for (var i = sessionStorage.length - 1; i >= 0; i--) {
                var name = sessionStorage.key(i);
                if (name.indexOf(SPOT_PREFIX) === 0 && (!prefix || name.indexOf(prefix) !== 0)) sessionStorage.removeItem(name);
            }
        } catch (e) { }
        spotlights.forEach(function (s) { s.dispose(); });
        spotlights = [];
        clearTimeout(spotWait);
        updateSpotlights.tries = 0;
        root.classList.remove('mui-onspotlight');
        ++artToken;
        ++itemToken;
        artPage = false;
        itemCache = {};
        titleLists = {};
        albumArtistLists = {};
        shelfCache = {};
        refreshFolderTabs();
        heroCarry = null;
        hoverCard = pinnedCard = null;
        clearTimeout(hoverTimer);
        setPageBg(null);
        bgBusy = 0;
        if (bgLayers) bgLayers.forEach(function (layer) { layer.style.backgroundImage = ''; });
        return pageAccount;
    }

    function spotlightItems(parentId, account) {
        var key = account.prefix + (parentId || 'home'), spotCache = account.spots, a = account.client;
        if (spotCache[key]) return spotCache[key];
        try {
            var saved = JSON.parse(sessionStorage.getItem(key) || 'null');
            if (saved && Date.now() - saved.at < 30 * 60000 && saved.items && saved.items.length) return (spotCache[key] = Promise.resolve(saved.items));
        } catch (e) { }
        var query = {
            IncludeItemTypes: 'Movie,Series', Recursive: true, SortBy: 'DateCreated', SortOrder: 'Descending', ImageTypes: 'Backdrop',
            Limit: 30, ImageTypeLimit: 1, EnableImageTypes: 'Backdrop,Logo,Primary', EnableUserData: true,
            Fields: 'Overview,Genres,ProductionYear,CommunityRating,OfficialRating,RunTimeTicks,ChildCount,EndDate,Status'
        };
        if (parentId) query.ParentId = parentId;
        spotCache[key] = a.getItems(account.userId, query).then(function (res) {
            if (artworkAccount() !== account) return [];
            var all = (res.Items || []).filter(function (it) { return it.BackdropImageTags && it.BackdropImageTags.length; });
            // the newest ones that have a title logo first, then pick a few of those at random
            var withLogo = all.filter(function (it) { return it.ImageTags && it.ImageTags.Logo; });
            var pool = withLogo.length >= SPOT_COUNT ? withLogo.slice(0, SPOT_COUNT * 2) : withLogo.concat(all.filter(function (it) { return withLogo.indexOf(it) < 0; })).slice(0, SPOT_COUNT * 2);
            for (var i = pool.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = pool[i]; pool[i] = pool[j]; pool[j] = t; }
            var items = pool.slice(0, SPOT_COUNT).map(function (it) {
                var ud = it.UserData || {};
                return {
                    Id: it.Id, ServerId: it.ServerId, Name: it.Name, Type: it.Type, Overview: stripTags(it.Overview),
                    Genres: (it.Genres || []).slice(0, 3), Year: it.ProductionYear, Rating: it.CommunityRating, Official: it.OfficialRating,
                    Ticks: it.RunTimeTicks, Seasons: it.ChildCount, EndDate: it.EndDate, Status: it.Status,
                    Backdrop: it.BackdropImageTags[0], Logo: it.ImageTags && it.ImageTags.Logo,
                    Position: ud.PlaybackPositionTicks || 0, Favorite: !!ud.IsFavorite
                };
            });
            try { sessionStorage.setItem(key, JSON.stringify({ at: Date.now(), items: items })); } catch (e) { }
            return items;
        });
        spotCache[key].catch(function () { delete spotCache[key]; });
        return spotCache[key];
    }

    // where a banner belongs right now: the home tab of the home page, or a library's suggestions tab.
    // Returns null for other pages, or { pending: true } while Emby is still filling in the sections.
    function spotlightTarget() {
        // Phones open straight onto My Media: no banner. The home's blurred art still comes from the library's picks.
        if (isPhone()) return null;
        var r = routeInfo(), parentId = null, home = r.path === 'home' || r.path === 'home.html';
        if (!home) {
            if (!/^(videos|tv|movies)$/.test(r.path) || !r.params.parentId || r.params.tab !== 'suggestions') return null;
            parentId = r.params.parentId;
        }
        var view = document.querySelector('.view.withTabs:not(.hide)');
        var content = view && view.querySelector('.tabContent.is-active');
        if (!content || content.offsetParent === null) return { pending: true };
        if (home && content.getAttribute('data-index') !== '0') return null; // the favorites tab
        var sections = content.querySelector('.sections, .verticalSections');
        if (!sections || !sections.querySelector('.verticalSection')) return { pending: true };
        return { sections: sections, scroller: content, parentId: parentId };
    }

    var spotlights = [], spotWait = 0;
    function updateSpotlights() {
        var account = artworkAccount(), t = account && spotlightTarget();
        clearTimeout(spotWait);
        if (t && t.pending) {
            // try again shortly; the sections arrive a moment after the page shows
            var tries = (updateSpotlights.tries || 0) + 1;
            updateSpotlights.tries = tries;
            if (tries < 60) spotWait = setTimeout(updateSpotlights, 100);
            t = null;
        } else updateSpotlights.tries = 0;
        root.classList.toggle('mui-onspotlight', !!t);
        spotlights = spotlights.filter(function (s) {
            if (s.sections.isConnected && (!t || s.sections !== t.sections || s.parentId === t.parentId)) return true;
            s.dispose();
            return false;
        });
        spotlights.forEach(function (s) { s.setActive(!!t && s.sections === t.sections); });
        if (!t) return;
        var existing = spotlights.filter(function (s) { return s.sections === t.sections; })[0];
        if (existing) { existing.ensureAttached(); return; }
        var record = { sections: t.sections, parentId: t.parentId, setActive: function () { }, ensureAttached: function () { }, dispose: function () { } };
        spotlights.push(record);
        spotlightItems(t.parentId, account).then(function (items) {
            if (artworkAccount() !== account || spotlights.indexOf(record) < 0 || !t.sections.isConnected || !items.length) return;
            var s = createSpotlight(items, t.sections, t.parentId, account);
            record.setActive = s.setActive;
            record.ensureAttached = s.ensureAttached;
            record.dispose = s.dispose;
            s.ensureAttached();
            var now = spotlightTarget();
            s.setActive(!!now && now.sections === t.sections && now.parentId === t.parentId);
        }, function (e) {
            spotlights = spotlights.filter(function (s) { return s !== record; });
            console.warn('[ModernUI] spotlight', e);
        });
    }

    function metaLine(it) {
        var meta = el('div', 'mui-sl-meta');
        if (it.Rating) {
            var star = el('span');
            star.appendChild(el('i', 'md-icon md-icon-fill mui-star', 'star'));
            star.appendChild(document.createTextNode(Number(it.Rating).toFixed(1)));
            meta.appendChild(star);
        }
        if (it.Year) meta.appendChild(el('span', '', it.Type === 'Series' && it.EndDate && it.Status === 'Ended' ? it.Year + '–' + new Date(it.EndDate).getFullYear() : String(it.Year)));
        if (it.Type === 'Series' && it.Seasons) meta.appendChild(el('span', '', L(it.Seasons + ' 季', it.Seasons + (it.Seasons > 1 ? ' seasons' : ' season'))));
        else if (it.Ticks) {
            var min = Math.round(it.Ticks / 600000000);
            meta.appendChild(el('span', '', min >= 60 ? Math.floor(min / 60) + L(' 小时 ', ' h ') + (min % 60) + L(' 分钟', ' min') : min + L(' 分钟', ' min')));
        }
        if (it.Official) meta.appendChild(el('span', 'mui-sl-badge', it.Official));
        if (it.Genres.length) meta.appendChild(el('span', '', it.Genres.join(' · ')));
        return meta;
    }

    function createSpotlight(items, sections, parentId, account) {
        var a = account.client, key = account.prefix + (parentId || 'home');
        function currentAccount() { return artworkAccount() === account; }
        function openItem(it) { if (currentAccount()) showItem(it, currentAccount); }
        var host = el('div', 'mui-spotlight');
        var shade = el('div', 'mui-sl-shade');
        var dots = el('div', 'mui-sl-dots');
        var prev = el('button', 'mui-sl-arrow mui-sl-prev'), next = el('button', 'mui-sl-arrow mui-sl-next');
        prev.type = next.type = 'button';
        prev.setAttribute('aria-label', L('上一个', 'Previous'));
        next.setAttribute('aria-label', L('下一个', 'Next'));
        prev.appendChild(icon('chevron_left'));
        next.appendChild(icon('chevron_right'));
        host.style.setProperty('--mui-sl-ms', SLIDE_MS + 'ms');

        var slides = [], infos = [], dotEls = [];
        items.forEach(function (it, i) {
            var slide = el('div', 'mui-sl-slide');
            var img = el('img');
            img.alt = '';
            img.decoding = 'async';
            img.draggable = false;
            slide.appendChild(img);
            slide.addEventListener('click', function () { openItem(it); });
            slides.push(slide);

            var info = el('div', 'mui-sl-info');
            var title = el('h1', 'mui-sl-title', it.Name);
            if (it.Logo) {
                var logoSlot = el('div', 'mui-sl-logo-slot');
                var logo = el('img', 'mui-sl-logo');
                logo.alt = it.Name;
                logo.decoding = 'async';
                logo.hidden = true;
                logo.onload = function revealLogo() {
                    if (swipeMotion && swipeMotion.playState === 'running') {
                        swipeMotion.finished.then(revealLogo, revealLogo);
                        return;
                    }
                    logo.hidden = false;
                    title.hidden = true;
                };
                logo.dataset.src = imgUrl(it.Id, 'Logo', it.Logo, 600, 90);
                logoSlot.append(logo, title);
                info.appendChild(logoSlot);
            } else info.appendChild(title);
            info.appendChild(metaLine(it));
            if (it.Overview) info.appendChild(el('p', 'mui-sl-overview', it.Overview));

            var actions = el('div', 'mui-sl-actions');
            var play = el('button', 'mui-btn mui-btn-primary');
            play.type = 'button';
            play.appendChild(icon('play_arrow'));
            var resume = it.Position > 0 && it.Ticks;
            play.appendChild(el('span', '', resume ? L('继续播放', 'Resume') : L('播放', 'Play')));
            if (resume) {
                var bar = el('span', 'mui-sl-progress'), fill = el('i');
                fill.style.width = Math.min(100, it.Position / it.Ticks * 100).toFixed(1) + '%';
                bar.appendChild(fill);
                play.appendChild(bar);
            }
            play.addEventListener('click', function () {
                if (!currentAccount()) return;
                if (!pm) return openItem(it);
                var opts = { ids: [it.Id], serverId: it.ServerId };
                if (resume) opts.startPositionTicks = it.Position;
                pm.play(opts);
            });
            var more = el('button', 'mui-btn mui-btn-glass');
            more.type = 'button';
            more.appendChild(icon('info'));
            more.appendChild(el('span', '', L('详细信息', 'Details')));
            more.addEventListener('click', function () { openItem(it); });
            var fav = el('button', 'mui-btn mui-btn-glass mui-btn-round');
            fav.type = 'button';
            fav.setAttribute('aria-label', L('收藏', 'Favorite'));
            var favIcon = el('i', 'md-icon' + (it.Favorite ? ' md-icon-fill' : ''), 'favorite');
            fav.appendChild(favIcon);
            fav.addEventListener('click', function () {
                if (!currentAccount()) return;
                var on = !it.Favorite;
                a.updateFavoriteStatus(account.userId, it.Id, on).then(function () {
                    if (!currentAccount()) return;
                    it.Favorite = on;
                    favIcon.classList.toggle('md-icon-fill', on);
                    try {
                        var saved = JSON.parse(sessionStorage.getItem(key) || 'null');
                        if (saved) { saved.items.forEach(function (x) { if (x.Id === it.Id) x.Favorite = on; }); sessionStorage.setItem(key, JSON.stringify(saved)); }
                    } catch (e) { }
                });
            });
            actions.appendChild(play);
            actions.appendChild(more);
            actions.appendChild(fav);
            info.appendChild(actions);
            infos.push(info);

            var dot = el('button', 'mui-sl-dot');
            dot.type = 'button';
            dot.setAttribute('aria-label', it.Name);
            dot.addEventListener('click', function () { go(i, true); });
            dotEls.push(dot);
            dots.appendChild(dot);
        });

        slides.forEach(function (s) { host.appendChild(s); });
        host.appendChild(shade);
        infos.forEach(function (x) { host.appendChild(x); });
        if (items.length > 1) { host.appendChild(dots); host.appendChild(prev); host.appendChild(next); }

        var index = -1, timer = 0, active = false, hovering = false, swipeMotion, nextSlide;
        function art(i) {
            var img = slides[i].firstChild;
            if (!img.getAttribute('src')) {
                img.onload = function () { tint(slides[i], img); };
                img.src = imgUrl(items[i].Id, 'Backdrop', items[i].Backdrop, heroWidth(host), 80, 0);
            }
            var logo = infos[i].querySelector('.mui-sl-logo');
            if (logo && !logo.getAttribute('src')) logo.src = logo.dataset.src;
        }
        function go(i, manual) {
            if (!currentAccount()) return;
            var n = items.length;
            i = ((i % n) + n) % n;
            if (swipeMotion && swipeMotion.playState === 'running') {
                nextSlide = { index: i, direction: manual };
                art(i);
                return;
            }
            if (i === index) return;
            var old = index;
            index = i;
            art(i);
            if (n > 1) art((i + 1) % n);
            if (n > 2 && isPhone()) art((i + n - 1) % n);
            slides.forEach(function (s, k) { s.classList.toggle('is-active', k === i); });
            infos.forEach(function (x, k) { x.classList.toggle('is-active', k === i); });
            dotEls.forEach(function (d, k) {
                d.classList.toggle('is-active', k === i);
                if (k === i) { d.style.animation = 'none'; d.offsetWidth; d.style.animation = ''; }
            });
            // restart the Ken Burns drift and the dot's fill
            var img = slides[i].firstChild;
            img.style.animation = 'none';
            img.offsetWidth;
            img.style.animation = '';
            if (isPhone() && old >= 0 && !reduceMotion && host.animate) {
                var direction = manual || 1;
                var dx = host.clientWidth * (direction < 0 ? -1 : 1);
                var options = { duration: 360, easing: EASE };
                [slides[i], infos[i], slides[old], infos[old]].forEach(function (node) {
                    var incoming = node === slides[i] || node === infos[i];
                    var motion = node.animate([
                        { transform: 'translateX(' + (incoming ? dx : 0) + 'px)', opacity: 1, visibility: 'visible' },
                        { transform: 'translateX(' + (incoming ? 0 : -dx) + 'px)', opacity: 1, visibility: 'visible' }
                    ], options);
                    if (node === slides[i]) swipeMotion = motion;
                });
                swipeMotion.finished.then(function () {
                    var queued = nextSlide;
                    nextSlide = null;
                    if (queued && active && host.isConnected) go(queued.index, queued.direction);
                }, function () {});
            }
            spotArt(host, items[i], account);
            if (old >= 0 || manual) schedule();
        }
        function schedule() {
            clearTimeout(timer);
            if (!active || items.length < 2 || reduceMotion) return;
            timer = setTimeout(function () {
                if (!active) return;
                if (hovering || !seen || document.hidden || host.offsetParent === null) { schedule(); return; }
                go(index + 1);
            }, SLIDE_MS);
        }
        // start the current slide over (its dot fills from empty again)
        function restart() {
            var dot = dotEls[index];
            if (dot) { dot.classList.remove('is-active'); dot.offsetWidth; dot.classList.add('is-active'); }
            schedule();
        }
        // the slides only turn while the banner is in view; scrolled back to it, the current one starts over
        var seen = true;
        var io = window.IntersectionObserver ? new IntersectionObserver(function (entries) {
            var now = entries[entries.length - 1].intersectionRatio > 0.2;
            if (now === seen) return;
            seen = now;
            setPaused();
            if (seen && active) restart();
        }, { threshold: [0, 0.2, 0.4] }) : null;
        if (io) io.observe(host);
        function setPaused() { host.classList.toggle('is-paused', hovering || !seen || !active || document.hidden); }
        // the pointer on the banner brings the page's art back to the banner's picture
        host.addEventListener('pointerenter', function (e) { if (e.pointerType === 'mouse') { hovering = true; setPaused(); spotArt(host, items[index], account, true); } });
        host.addEventListener('pointerleave', function (e) { if (e.pointerType === 'mouse') { hovering = false; setPaused(); schedule(); } });
        host.addEventListener('focusin', function () { hovering = true; setPaused(); });
        host.addEventListener('focusout', function () { hovering = false; setPaused(); schedule(); });
        document.addEventListener('visibilitychange', setPaused);
        prev.addEventListener('click', function (e) { e.stopPropagation(); go(index - 1, -1); });
        next.addEventListener('click', function (e) { e.stopPropagation(); go(index + 1, 1); });

        // swipe on touch screens
        var sx = null, sy = 0, skipClick = 0;
        host.addEventListener('click', function (e) {
            if (Date.now() < skipClick) { e.preventDefault(); e.stopImmediatePropagation(); }
        }, true);
        host.addEventListener('pointercancel', function () { sx = null; });
        host.addEventListener('pointerdown', function (e) { if (e.pointerType !== 'mouse') { sx = e.clientX; sy = e.clientY; } });
        host.addEventListener('pointerup', function (e) {
            if (sx === null) return;
            var dx = e.clientX - sx, dy = e.clientY - sy;
            sx = null;
            if (Math.abs(dx) > 38 && Math.abs(dx) > Math.abs(dy) * 1.4) {
                skipClick = Date.now() + 300;
                var step = dx < 0 ? 1 : -1;
                go((nextSlide ? nextSlide.index : index) + step, step);
            }
        });

        function layout() {
            // reach up under the transparent header, and line the text up with the rows below
            var pull = parseFloat(getComputedStyle(sections).paddingTop) || 0;
            host.style.setProperty('--mui-pull', pull + 'px');
            var pad = sections.querySelector('.padded-left-page');
            if (pad) host.style.setProperty('--mui-padx', getComputedStyle(pad).paddingLeft);
        }
        var mo = window.MutationObserver ? new MutationObserver(function () { if (host.parentNode !== sections) ensureAttached(); }) : null;
        if (mo) mo.observe(sections, { childList: true });
        function ensureAttached() {
            if (!currentAccount()) return;
            if (host.parentNode !== sections || sections.firstElementChild !== host) sections.insertBefore(host, sections.firstElementChild);
            layout();
        }
        function onResize() { if (host.isConnected) layout(); }
        window.addEventListener('resize', onResize);

        go(0);
        return {
            ensureAttached: ensureAttached,
            dispose: function () {
                active = false;
                clearTimeout(timer);
                if (io) io.disconnect();
                if (mo) mo.disconnect();
                document.removeEventListener('visibilitychange', setPaused);
                window.removeEventListener('resize', onResize);
                host.remove();
            },
            setActive: function (on) {
                if (active === on) return;
                active = on;
                setPaused();
                if (on) restart(); // the page came back
                else clearTimeout(timer);
            }
        };
    }

    // the art's own color, darkened, for the glow under the banner text (sampled from the loaded image)
    function tint(slide, img) {
        setTimeout(function () {
            try {
                var c = document.createElement('canvas'), w = 24, h = 14;
                c.width = w; c.height = h;
                var g = c.getContext('2d', { willReadFrequently: true });
                g.drawImage(img, 0, 0, w, h);
                var d = g.getImageData(0, 0, w, h).data, r = 0, gr = 0, b = 0, n = 0;
                for (var i = 0; i < d.length; i += 4) {
                    var mx = Math.max(d[i], d[i + 1], d[i + 2]), mn = Math.min(d[i], d[i + 1], d[i + 2]);
                    var weight = 1 + (mx - mn) / 32; // colorful pixels count more than grey ones
                    r += d[i] * weight; gr += d[i + 1] * weight; b += d[i + 2] * weight; n += weight;
                }
                var hsl = toHsl(r / n, gr / n, b / n);
                slide.style.setProperty('--mui-tint', 'hsla(' + hsl[0].toFixed(0) + ',' + Math.min(70, hsl[1] * 100 + 15).toFixed(0) + '%,' + Math.min(38, Math.max(22, hsl[2] * 100)).toFixed(0) + '%,.9)');
            } catch (e) { }
        }, 50);
    }
    function toHsl(r, g, b) {
        r /= 255; g /= 255; b /= 255;
        var mx = Math.max(r, g, b), mn = Math.min(r, g, b), h = 0, s = 0, l = (mx + mn) / 2;
        if (mx !== mn) {
            var d = mx - mn;
            s = l > .5 ? d / (2 - mx - mn) : d / (mx + mn);
            h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
            h *= 60;
        }
        return [h, s, l];
    }

    // ---------- art behind the page: the banner's or the library's on home and library pages, the video's on its details ----------

    var bgLayers = null, bgFront = 0, bgWant = null, bgShown = null, bgBusy = 0, bgTimer = 0;
    var artToken = 0, itemToken = 0, artPage = false;
    function ensureBg() {
        if (bgLayers && bgLayers[0].isConnected) return true;
        var anchor = document.querySelector('.backgroundContainer');
        if (!anchor) return false;
        var host = document.getElementById('mui-bg');
        if (!host) {
            host = el('div');
            host.id = 'mui-bg';
            host.appendChild(el('div'));
            host.appendChild(el('div'));
            anchor.parentNode.insertBefore(host, anchor.nextSibling);
        }
        bgLayers = [host.children[0], host.children[1]];
        return true;
    }
    // Crossfades to url (kind 'lib' or 'item'). A change that comes in while a crossfade runs waits for it, so a
    // layer never swaps its picture while it is still fading out.
    function setPageBg(url, kind) {
        if (plain) return;
        // phones: no blurred art behind pages (two full-screen blurred layers cost every frame of a scroll)
        if (isPhone()) url = null;
        var account = url && artworkAccount();
        if (url && !account) return;
        var want = url ? kind + '|' + url : null;
        if (want === bgWant) return;
        bgWant = want;
        root.classList.toggle('mui-pagebg', !!url);
        root.classList.toggle('mui-itembg', !!url && kind === 'item');
        clearTimeout(bgTimer);
        function show() {
            if (bgWant !== want || (account && artworkAccount() !== account) || !ensureBg()) return;
            if (!url) { bgLayers.forEach(function (l) { l.classList.remove('mui-on'); }); bgShown = null; barColour(null); return; }
            var wait = bgBusy - Date.now();
            if (wait > 0) { bgTimer = setTimeout(show, wait); return; }
            if (bgShown === want) return;
            var next = bgLayers[1 - bgFront];
            next.style.backgroundImage = 'url("' + url.replace(/"/g, '%22') + '")';
            next.classList.toggle('mui-lib', kind === 'lib');
            // dim bright art more than dark art, so every page ends up about as dark (a white album cover would
            // otherwise turn the page grey)
            var lib = kind === 'lib', lum = lumaOf(probe);
            var bgb = Math.max(.2, Math.min(lib ? .62 : .5, (lib ? .18 : .14) / Math.max(lum, .05)));
            next.style.setProperty('--mui-bgb', bgb.toFixed(3));
            barColour(probe, bgb);
            next.classList.add('mui-on');
            bgLayers[bgFront].classList.remove('mui-on');
            bgFront = 1 - bgFront;
            bgShown = want;
            bgBusy = Date.now() + 900;
        }
        if (!url) { show(); return; }
        var probe = new Image();
        probe.onload = show;
        probe.src = url;
    }
    // the colour of the top edge of the page's art, as dim as the page shows it, for the browser's bars
    var themeMeta = null, themeDefault = null;
    function barColour(img, dim) {
        if (!themeMeta) {
            themeMeta = document.querySelector('meta[name="theme-color"]');
            if (!themeMeta) { themeMeta = document.createElement('meta'); themeMeta.name = 'theme-color'; document.head.appendChild(themeMeta); }
            themeDefault = themeMeta.getAttribute('content') || '#141414';
        }
        var colour = themeDefault;
        if (img) {
            try {
                var c = document.createElement('canvas');
                c.width = 8; c.height = 2;
                var g = c.getContext('2d', { willReadFrequently: true });
                // the blurred layer shows the picture scaled to cover; its top strip is what sits under the bar
                g.drawImage(img, 0, 0, img.naturalWidth, img.naturalHeight * .2, 0, 0, 8, 2);
                var d = g.getImageData(0, 0, 8, 2).data, r = 0, gr = 0, b = 0, n = d.length / 4;
                for (var i = 0; i < d.length; i += 4) { r += d[i]; gr += d[i + 1]; b += d[i + 2]; }
                var k = (dim || .4) / n;
                colour = 'rgb(' + Math.round(r * k) + ',' + Math.round(gr * k) + ',' + Math.round(b * k) + ')';
            } catch (e) { }
        }
        if (themeMeta.getAttribute('content') !== colour) themeMeta.setAttribute('content', colour);
    }
    // average brightness (0..1) of a loaded image, from a 16x9 copy
    function lumaOf(img) {
        try {
            var c = document.createElement('canvas'), w = 16, h = 9;
            c.width = w; c.height = h;
            var g = c.getContext('2d', { willReadFrequently: true });
            g.drawImage(img, 0, 0, w, h);
            var d = g.getImageData(0, 0, w, h).data, sum = 0;
            for (var i = 0; i < d.length; i += 4) sum += .2126 * d[i] + .7152 * d[i + 1] + .0722 * d[i + 2];
            return sum / (d.length / 4) / 255;
        } catch (e) { return .35; }
    }

    // average brightness (0..1) of the drawn part of a logo (its transparent background left out)
    function logoLuma(img) {
        try {
            var c = document.createElement('canvas'), w = 48, h = 24;
            c.width = w; c.height = h;
            var g = c.getContext('2d', { willReadFrequently: true });
            g.drawImage(img, 0, 0, w, h);
            var d = g.getImageData(0, 0, w, h).data, sum = 0, n = 0;
            for (var i = 0; i < d.length; i += 4) {
                if (d[i + 3] < 128) continue;
                sum += .2126 * d[i] + .7152 * d[i + 1] + .0722 * d[i + 2];
                n++;
            }
            return n ? sum / n / 255 : 1;
        } catch (e) { return 1; }
    }

    function backdropOf(item) {
        if (item.BackdropImageTags && item.BackdropImageTags.length) return { id: item.Id, tag: item.BackdropImageTags[0] };
        if (item.ParentBackdropItemId && item.ParentBackdropImageTags && item.ParentBackdropImageTags.length) return { id: item.ParentBackdropItemId, tag: item.ParentBackdropImageTags[0] };
        return null;
    }
    function logoOf(item) {
        if (item.ImageTags && item.ImageTags.Logo) return { id: item.Id, tag: item.ImageTags.Logo };
        if (item.ParentLogoItemId && item.ParentLogoImageTag) return { id: item.ParentLogoItemId, tag: item.ParentLogoImageTag };
        return null;
    }
    // a small copy is enough for the heavily blurred background
    function artUrl(item) {
        var bd = backdropOf(item);
        if (bd) return imgUrl(bd.id, 'Backdrop', bd.tag, 320, 60, 0);
        if (item.ImageTags && item.ImageTags.Primary) return imgUrl(item.Id, 'Primary', item.ImageTags.Primary, 240, 60);
        return null;
    }

    // parentId null: the home page (its banner's picks, or covers from anywhere)
    function libraryArt(parentId, account) {
        var cache = account.art, key = parentId || 'home';
        if (cache[key]) return cache[key];
        var p = spotlightItems(parentId, account).then(function (items) {
            if (artworkAccount() !== account) return [];
            if (items.length) return items.map(function (it) { return imgUrl(it.Id, 'Backdrop', it.Backdrop, 320, 60, 0); });
            // music and photo libraries have no backdrops; their covers work as well, blurred
            var query = {
                Recursive: true, SortBy: 'Random', Limit: 6, ImageTypes: 'Primary', EnableImageTypes: 'Primary',
                ImageTypeLimit: 1, IncludeItemTypes: 'MusicAlbum,Movie,Series,Video,Photo,BoxSet'
            };
            if (parentId) query.ParentId = parentId;
            return account.client.getItems(account.userId, query).then(function (res) {
                if (artworkAccount() !== account) return [];
                return (res.Items || []).map(artUrl).filter(Boolean);
            });
        });
        cache[key] = p;
        p.catch(function () { delete cache[key]; });
        return p;
    }

    function savedPageArt(view, account) {
        var art = view && view.__muiArt;
        return art && art.tag === account.artTag ? art.url : null;
    }

    function updatePageArt(view, r) {
        r = r || routeInfo();
        view = view || document.querySelector('.view:not(.hide)');
        var account = artworkAccount();
        if (!account) return;
        var token = ++artToken, pid = r.params.parentId, lib = !!pid && LIBRARY_PATHS.test(r.path);
        artPage = lib || r.path === 'home' || r.path === 'home.html';
        if (r.path.indexOf('item') === 0 && r.params.id) { updateItemPage(view, r, account); return; }
        ++itemToken;
        root.classList.remove('mui-videoitem', 'mui-haslogo-page');
        if (isPhone()) { setPageBg(null); return; }
        // the search page comes back with the art of its first match
        var saved = savedPageArt(view, account);
        if (r.path === 'search' && saved) { setPageBg(saved, 'lib'); return; }
        if (!artPage) { setPageBg(null); return; }
        // a page that comes back shows the art it had (the banner's last picture, or the last card the pointer
        // rested on)
        if (saved) {
            setPageBg(saved, 'lib');
            return;
        }
        libraryArt(lib ? pid : null, account).then(function (urls) {
            if (artworkAccount() !== account || token !== artToken || !urls.length) return;
            var url = savedPageArt(view, account) || urls[0];
            if (view) view.__muiArt = { tag: account.artTag, url: url };
            setPageBg(url, 'lib');
        }, function () { });
    }
    // The banner's current picture lights the page behind it, so the banner fades into its own art. Skipped while
    // the pointer rests on the card whose art is showing; force: the pointer just came onto the banner.
    function spotArt(host, it, account, force) {
        var view = host.closest('.view');
        if (!view || !it || !it.Backdrop || (pinnedCard && !force) || artworkAccount() !== account) return;
        var url = imgUrl(it.Id, 'Backdrop', it.Backdrop, 320, 60, 0);
        view.__muiArt = { tag: account.artTag, url: url };
        if (artPage && !view.classList.contains('hide') && host.offsetParent !== null) setPageBg(url, 'lib');
    }

    // on home and library pages the art follows the card the pointer rests on, the way Plex does
    // (pinnedCard: the card under the pointer whose art is showing)
    var hoverCard = null, hoverTimer = 0, pinnedCard = null;
    function onPointerOver(e) {
        if (e.pointerType !== 'mouse' || !artPage || isPhone()) return;
        var account = artworkAccount();
        if (!account || !artPage) return;
        var card = e.target && e.target.closest ? e.target.closest('.card') : null;
        if (card === hoverCard) return;
        hoverCard = card;
        pinnedCard = null;
        clearTimeout(hoverTimer);
        if (!card || card.closest('.dialog')) return;
        hoverTimer = setTimeout(function () {
            if (artworkAccount() !== account || hoverCard !== card || !artPage || !card.isConnected) return;
            // a library tile's picture is a collage of posters, which only blurs into mud
            var it = cardItem(card), url = it && it.Type && it.Type !== 'CollectionFolder' && it.Type !== 'UserView' ? artUrl(it) : null;
            if (!url) return;
            var view = card.closest('.view');
            if (view) view.__muiArt = { tag: account.artTag, url: url };
            pinnedCard = card;
            setPageBg(url, 'lib');
        }, 450);
    }

    // ---------- video detail pages: backdrop hero, title logo, blurred art behind the page ----------

    // A show, its seasons and its episodes share one backdrop. The detail page we leave hands its backdrop to the
    // next one, which shows it straight away (instead of going dark and fading the same picture in again) and
    // swaps it only if its own is a different one.
    var heroCarry = null;
    function rememberHero(view) {
        var hero = view.querySelector(':scope > .mui-hero:not(.mui-hero-leaving)'), img = hero && hero.querySelector('img');
        var opacity = hero ? parseFloat(hero.style.opacity || '1') : 0, shift = hero && /translate3d\(0px?,\s*(-?[\d.]+)px/.exec(hero.style.transform || '');
        heroCarry = img && img.complete && img.naturalWidth && opacity > 0.02
            ? { src: img.getAttribute('src'), opacity: opacity, shift: shift ? +shift[1] : 0, at: Date.now() } : null;
    }
    function carryHero(view) {
        var carry = heroCarry;
        heroCarry = null;
        if (!carry || Date.now() - carry.at > 4000 || view.querySelector(':scope > .mui-hero')) return;
        var hero = el('div', 'mui-hero mui-hero-still'), img = el('img', 'mui-ld');
        img.alt = '';
        img.src = carry.src;
        hero.appendChild(img);
        hero.dataset.carried = '1';
        view.insertBefore(hero, view.firstChild);
        view.classList.add('mui-hashero');
        bindParallax(view, hero);
        // it was scrolled away (faded and shifted up) on the last page; the new page starts at the top
        if (!reduceMotion && hero.animate && (carry.opacity < 0.98 || carry.shift)) {
            hero.animate([{ opacity: carry.opacity, transform: 'translate3d(0,' + carry.shift + 'px,0)' }, { opacity: 1, transform: 'translate3d(0,0,0)' }],
                { duration: 520, easing: EASE });
        }
    }
    function leaveHero(hero, after) {
        setTimeout(function () {
            hero.classList.add('mui-hero-leaving');
            setTimeout(function () { hero.remove(); }, 750);
        }, after || 0);
    }

    function updateItemPage(view, r, account) {
        var token = ++itemToken;
        function clear() {
            setPageBg(null);
            root.classList.remove('mui-videoitem', 'mui-haslogo-page');
            if (view) view.classList.remove('mui-hashero');
            var carried = view && view.querySelector(':scope > .mui-hero[data-carried]');
            if (carried) leaveHero(carried);
        }
        detailItem(view, r.params.id).then(function (item) {
            if (artworkAccount() !== account || token !== itemToken) return;
            // Scope the phone album header by item type, independently of Album Tint or available artwork.
            if (view) view.classList.toggle('mui-albumpage', item.Type === 'MusicAlbum');
            if (view && isPhone()) phoneDetail(view, item);
            if (item.Type === 'MusicArtist') { clear(); artistPage(view, item, token); return; }
            if (!VIDEO_TYPES[item.Type]) { clear(); return; }
            var bd = backdropOf(item), logo = logoOf(item);
            root.classList.add('mui-videoitem');
            root.classList.toggle('mui-haslogo-page', !!logo);
            setPageBg(artUrl(item), 'item');
            waitFor(function () {
                var v = view && view.classList.contains('itemView') && !view.classList.contains('hide') ? view : document.querySelector('.itemView:not(.hide)');
                return v && v.querySelector('.detailMainContainer .itemName-primary') ? v : null;
            }, function (v) {
                if (token !== itemToken) return;
                decorateItemView(v, item, bd, logo);
                externalDetailButton(v, item);
                // Emby fills in parts of the page again a moment later (user data, versions); put the logo back
                [800, 2000].forEach(function (ms) {
                    setTimeout(function () { if (token === itemToken && v.isConnected) decorateItemView(v, item, bd, logo); }, ms);
                });
            });
        }, function () { if (token === itemToken) clear(); });
    }

    // ---------- artist pages: photo (or latest cover) as a rounded square, blurred art behind, about section ----------

    var artistAsked = {};
    function artistPage(view, item, token) {
        var a = api(), uid = a.getCurrentUserId();
        var albums = a.getItems(uid, {
            AlbumArtistIds: item.Id, IncludeItemTypes: 'MusicAlbum', Recursive: true, SortBy: 'ProductionYear,SortName',
            SortOrder: 'Descending', Limit: 8, EnableImageTypes: 'Primary', ImageTypeLimit: 1
        }).then(null, function () { return { Items: [], TotalRecordCount: 0 }; });
        albums.then(function (res) {
            if (token !== itemToken) return;
            var pic = artistPicture(item, res.Items || []);
            setPageBg(pic ? imgUrl(pic.id, 'Primary', pic.tag, 240, 60) : null, 'item');
            waitFor(function () {
                var v = view && view.classList.contains('itemView') && !view.classList.contains('hide') ? view : document.querySelector('.itemView:not(.hide)');
                return v && v.querySelector('.detailMainContainer .itemName-primary') ? v : null;
            }, function (v) {
                if (token !== itemToken) return;
                decorateArtistView(v, item, res, pic);
                [800, 2000].forEach(function (ms) {
                    setTimeout(function () { if (token === itemToken && v.isConnected) decorateArtistView(v, item, res, pic); }, ms);
                });
                askForArtist(v, item, token);
            });
        });
    }
    // the artist's photo, else the newest album's cover (or its tracks' art)
    function artistPicture(item, albums) {
        if (item.ImageTags && item.ImageTags.Primary) return { id: item.Id, tag: item.ImageTags.Primary, own: true };
        var pic = null;
        albums.some(function (al) {
            if (al.ImageTags && al.ImageTags.Primary) pic = { id: al.Id, tag: al.ImageTags.Primary };
            else if (al.PrimaryImageItemId && al.PrimaryImageTag) pic = { id: al.PrimaryImageItemId, tag: al.PrimaryImageTag };
            return !!pic;
        });
        return pic;
    }
    function decorateArtistView(v, item, res, pic) {
        v.classList.add('mui-artistpage');
        var box = v.querySelector('.detailImageContainer .cardImageContainer');
        if (box && pic && !box.__muiArt) {
            if (!pic.own) {
                // no photo: the newest cover, blurred, with the initial (a sharp cover would read as an album)
                box.__muiArt = true;
                box.classList.add('mui-hasart');
                box.style.setProperty('--mui-face-art', 'url("' + imgUrl(pic.id, 'Primary', pic.tag, 300, 60) + '")');
                box.appendChild(el('span', 'mui-page-initial', Array.from(String(item.Name || '').trim())[0] || '?'));
            } else if (box.querySelector('.cardImageIcon')) {
                // a photo that has only just arrived isn't on Emby's placeholder yet
                box.__muiArt = true;
                box.querySelector('.cardImageIcon').remove();
                box.style.backgroundImage = 'url("' + imgUrl(pic.id, 'Primary', pic.tag, 600, 85) + '")';
                box.style.backgroundSize = 'cover';
            }
        }
        var bio = stripTags(item.Overview);
        // under the albums (Emby shows its sections a moment after the page)
        var after = v.querySelector('.artistAlbumsSection:not(.hide)') || v.querySelector('.artistSongsSection:not(.hide)') || v.querySelector('.detailMainContainer');
        var old = v.querySelector('.mui-about');
        if (old && old.__id === item.Id + '|' + bio.length) {
            if (old.previousElementSibling !== after) after.parentNode.insertBefore(old, after.nextSibling);
            return;
        }
        if (old) old.remove();
        if (!bio) return;
        var sec = el('div', 'verticalSection mui-about padded-left padded-left-page padded-right');
        sec.__id = item.Id + '|' + bio.length;
        sec.appendChild(el('h2', 'sectionTitle sectionTitle-cards', L('关于', 'About')));
        var card = el('div', 'mui-about-card' + (bio.length > 420 ? ' is-long' : ''));
        if (pic) card.style.setProperty('--mui-panel-art', 'url("' + imgUrl(pic.id, 'Primary', pic.tag, 240, 60) + '")');
        var text = el('div', 'mui-about-text');
        bio.split(/\n+/).forEach(function (para) { if (para.trim()) text.appendChild(el('p', '', para.trim())); });
        card.appendChild(text);
        var facts = el('div', 'mui-about-facts');
        var bits = [];
        if (res.TotalRecordCount) bits.push(albumCount(res.TotalRecordCount));
        (item.Genres || []).slice(0, 3).forEach(function (g) { bits.push(g); });
        bits.forEach(function (b) { facts.appendChild(el('span', '', b)); });
        var ne = item.ProviderIds && (item.ProviderIds.NetEaseArtist || item.ProviderIds.neteaseartist);
        if (ne) {
            var link = el('a', 'mui-about-src', L('网易云音乐', 'NetEase Cloud Music'));
            link.href = 'https://music.163.com/#/artist?id=' + encodeURIComponent(ne);
            link.target = '_blank';
            link.rel = 'noopener';
            facts.appendChild(link);
        }
        if (facts.children.length) card.appendChild(facts);
        sec.appendChild(card);
        after.parentNode.insertBefore(sec, after.nextSibling);
    }
    // An artist NetEase hasn't filled in yet (a library refresh hit NetEase's limit): an administrator opening
    // the page asks Emby to look them up now, and the page takes the answer in when it arrives.
    function askForArtist(v, item, token) {
        if (stripTags(item.Overview) || artistAsked[item.Id]) return;
        artistAsked[item.Id] = true;
        var a = api();
        a.getCurrentUser().then(function (u) {
            if (!u || !u.Policy || !u.Policy.IsAdministrator || token !== itemToken) return;
            return a.ajax({
                type: 'POST',
                url: a.getUrl('Items/' + item.Id + '/Refresh', {
                    MetadataRefreshMode: 'FullRefresh', ImageRefreshMode: 'FullRefresh', ReplaceAllMetadata: false, ReplaceAllImages: false
                })
            }).then(function () {
                var tries = 0;
                (function poll() {
                    if (token !== itemToken || ++tries > 12) return;
                    setTimeout(function () {
                        if (token !== itemToken) return;
                        a.getItem(a.getCurrentUserId(), item.Id).then(function (fresh) {
                            var got = stripTags(fresh.Overview) || (fresh.ImageTags && fresh.ImageTags.Primary && !(item.ImageTags && item.ImageTags.Primary));
                            if (!got) { poll(); return; }
                            delete itemCache[accountKey(a) + '|' + item.Id];
                            if (token === itemToken && v.isConnected) artistPage(v, fresh, token);
                        }, poll);
                    }, 5000);
                })();
            });
        }).then(null, function () { });
    }

    // the same picture, whatever size it was asked for in (pages ask for their width, which can differ)
    function artKey(src) {
        var m = /Items\/([^/]+)\/Images\/Backdrop(?:\/\d+)?\?(?:.*&)?tag=([^&]+)/.exec(src || '');
        return m ? m[1] + '|' + m[2] : src;
    }
    function decorateItemView(view, item, bd, logo) {
        var src = bd ? imgUrl(bd.id, 'Backdrop', bd.tag, heroWidth(view), 82, 0) : null;
        var heroes = Array.prototype.filter.call(view.querySelectorAll(':scope > .mui-hero'), function (h) { return !h.classList.contains('mui-hero-leaving'); });
        var own = heroes.filter(function (h) { return h.dataset.id === item.Id; })[0] || null;
        if (!own) {
            var carried = heroes.filter(function (h) { return h.dataset.carried; })[0] || null;
            // backdrops of an earlier page shown in this view
            heroes.forEach(function (h) { if (h !== carried) h.remove(); });
            if (carried) {
                delete carried.dataset.carried;
                // the last page's backdrop is this page's too: it simply stays (a sharper copy swaps in quietly)
                if (src && artKey(carried.firstChild.getAttribute('src')) === artKey(src)) {
                    carried.dataset.id = item.Id;
                    own = carried;
                    if (carried.firstChild.getAttribute('src') !== src) {
                        var sharp = new Image();
                        sharp.onload = function () { carried.firstChild.src = src; };
                        sharp.src = src;
                    }
                }
            }
            // phones show Emby's own backdrop at the top of the page: no second, hidden copy to download
            if (!own && src && !isPhone()) {
                own = el('div', 'mui-hero');
                own.dataset.id = item.Id;
                var img = el('img');
                img.alt = '';
                img.decoding = 'async';
                img.onload = img.onerror = function () {
                    img.classList.add('mui-ld');
                    // a different backdrop came with this page: it fades in over the last one, which then goes
                    if (carried) leaveHero(carried, 900);
                };
                img.src = src;
                own.appendChild(img);
                view.insertBefore(own, carried ? carried.nextSibling : view.firstChild);
            } else if (!own && carried) leaveHero(carried);
            if (own) {
                view.classList.add('mui-hashero');
                bindParallax(view, own);
            }
        }
        var name = view.querySelector('.itemPrimaryNameContainer');
        if (logo && name && !view.querySelector('.mui-detail-logo')) {
            var lg = el('img', 'mui-detail-logo');
            lg.alt = item.Name;
            lg.decoding = 'async';
            lg.onerror = function () { lg.remove(); view.classList.remove('mui-haslogo'); root.classList.remove('mui-haslogo-page'); };
            lg.src = imgUrl(logo.id, 'Logo', logo.tag, 700, 90);
            name.parentNode.insertBefore(lg, name);
            view.classList.add('mui-haslogo');
        }
    }

    function bindParallax(view, hero) {
        if (view.__muiParallax) { view.__muiParallax.hero = hero; return; }
        var state = view.__muiParallax = { hero: hero, frame: 0 };
        function apply() {
            state.frame = 0;
            var st = view.scrollTop, h = state.hero.offsetHeight || 1;
            if (st > h * 1.2) { state.hero.style.opacity = '0'; return; }
            state.hero.style.transform = reduceMotion ? '' : 'translate3d(0,' + (st * 0.38).toFixed(1) + 'px,0)';
            state.hero.style.opacity = Math.max(0, 1 - st / (h * 0.9)).toFixed(3);
        }
        view.addEventListener('scroll', function () {
            if (!isPhone() && !state.frame) state.frame = requestAnimationFrame(apply);
        }, { passive: true });
        apply();
    }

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
    FOLDER_TABS.forEach(function (conf) { conf.tabs.forEach(function (t) { TAB_CONTROLLERS[t.id] = folderTab(conf, t); }); });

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

    // ---------- phones: the document scrolls, the way an ordinary site does ----------

    // Safari shrinks its toolbar as a page scrolls, shows the page under the status bar and the toolbar, and goes
    // back to the top on a tap on the status bar, but only while the document itself scrolls (Chrome on Android
    // hides its address bar the same way). Emby locks the document and scrolls a container per page instead: the
    // page itself or its tab, an emby-scroller marked data-bindheader. On phones that container is let out into the
    // document (modernui.css, html.mui-docscroll) and its scroller is told so: positions, sizes and scrolling go to
    // the document, and the document's scroll events go on to the container, where Emby's virtual grids and its
    // header listen. Each page and each tab keeps its own place, as it did in its own container.
    var FRAME = '.scrollFrameY[data-bindheader="true"]';
    var docEl = document.scrollingElement || document.documentElement, docScroll = false, docReady = false;
    function docY(includeOverscroll) {
        var y = docEl.scrollTop;
        return includeOverscroll === true ? y : Math.max(0, y);
    }
    function docScrollTo(y, behavior) {
        y = Math.max(0, Math.round(y || 0));
        try { docEl.scrollTo({ top: y, behavior: behavior || 'instant' }); } catch (e) { docEl.scrollTop = y; }
    }
    function docSave(frame) { if (frame) frame.__muiDocY = docY(); }
    function docRestore(frame) { docScrollTo(frame && frame.__muiDocY || 0); }
    // what scrolls a page: the page itself, or its active tab (one of Emby's or one of ours)
    function pageFrame(page) {
        page = page || document.querySelector('.page:not(.hide):not(.dialog)');
        if (!page || !page.matches) return null;
        if (page.matches(FRAME)) return page;
        return page.querySelector(':scope > .tabContent.is-active') || page.querySelector(':scope > ' + FRAME);
    }
    function isDocScroller(s) {
        var f = s && s.frame;
        return docScroll && !!f && !(s.options && s.options.horizontal) && f.getAttribute('data-bindheader') === 'true' && !f.closest('.dialog');
    }
    // Emby's scroller (smoothscroller.js), for the containers that scroll pages. Scrolling to an element (focus
    // scrolling, for keyboards and remotes) goes through slideTo and does nothing there; touch doesn't use it.
    function patchScroller() {
        return Emby.importModule('./modules/scroller/smoothscroller.js').then(function (m) {
            var proto = (m && m.default || m).prototype;
            if (!proto || typeof proto.getScrollTop !== 'function') return false;
            if (proto.__muiDoc) return true;
            proto.__muiDoc = true;
            function over(name, fn) {
                var own = proto[name];
                if (typeof own === 'function') proto[name] = function () { return isDocScroller(this) ? fn.apply(this, arguments) : own.apply(this, arguments); };
            }
            over('getScrollTop', docY);
            over('getLastScrollTop', docY);
            over('getScrollHeight', function () { return docEl.scrollHeight; });
            // the screen, where the container's box was: Emby's virtual grids measure what is in view against it
            over('getScrollContainerBoundingClientRect', function () {
                var f = this.frame.getBoundingClientRect(), h = Math.max(window.innerHeight, docEl.clientHeight);
                return { left: f.left, right: f.right, width: f.width, x: f.left, top: 0, y: 0, bottom: h, height: h };
            });
            over('scrollToPosition', function (pos) {
                var top = pos && (pos.position != null ? pos.position : pos.top);
                if (top != null) docScrollTo(top, pos.behavior || 'smooth');
                return Promise.resolve();
            });
            over('scrollBy', function (delta) { if (delta) docScrollTo(docY() + delta); });
            return true;
        });
    }
    // html.mui-scrolled while the document is scrolled away from its top (the header's band on lists, seasons and people)
    function markScrolled() {
        var s = docScroll && docY() > 2;
        if (root.classList.contains('mui-scrolled') !== s) root.classList.toggle('mui-scrolled', s);
    }
    function onDocScroll() {
        if (!docScroll) return;
        markScrolled();
        var f = pageFrame();
        if (f) {
            f.dispatchEvent(new Event('scroll'));
        }
    }
    // the page's scrolling moves between the document and its container (at start, and when a phone turns
    // sideways, which is no phone layout any more): it keeps its place, and Emby's scrollers and virtual grids
    // measure again
    function syncDocScroll() {
        var on = docReady && isPhone();
        if (on === docScroll) return;
        var f = pageFrame(), y = f ? (docScroll ? docY() : f.scrollTop) : 0;
        docScroll = on;
        root.classList.toggle('mui-docscroll', on);
        if (on) {
            if (f) f.scrollTop = 0;
            docScrollTo(y);
        } else {
            docScrollTo(0);
            if (f) f.scrollTop = y;
        }
        document.querySelectorAll(FRAME).forEach(function (fr) {
            if (fr.scroller && typeof fr.scroller.notifyResized === 'function') fr.scroller.notifyResized();
            fr.querySelectorAll('.itemsContainer').forEach(function (ic) {
                var vs = ic.scroller;
                if (vs && typeof vs._scrollTargetSizeChanged === 'function') vs._scrollTargetSizeChanged([]);
            });
        });
        if (f) f.dispatchEvent(new Event('scroll'));
    }

    // ---------- now-playing bar: a docked player on the desktop, a floating mini player on phones ----------
    // Emby lays the bar out as one row, with the position slider pinned along its top edge and only the elapsed time
    // shown. The stylesheet turns it into a grid with the slider under the transport; here the elapsed time moves out
    // of the transport group to sit before the slider, and a duration of our own follows it. Nothing else moves: the
    // sliders are custom elements that drop their parts when they are taken out of the page and never get them back.
    function arrangeBar(bar) {
        if (!bar || bar.__muiBar) return;
        var top = bar.querySelector('.nowPlayingBarTop'), slider = bar.querySelector('.nowPlayingBarPositionContainer');
        var time = bar.querySelector('.nowPlayingBarCurrentTime');
        if (!top || !slider || !time || slider.parentNode !== top) return;
        bar.__muiBar = true;
        var duration = el('div', 'mui-bar-duration');
        top.append(time, duration);
        bar.classList.add('mui-bar');
        // Emby rewrites the elapsed time on every tick; the duration follows it from the same player.
        function showDuration() {
            var ticks = 0;
            try { ticks = pm && pm.duration ? pm.duration() : 0; } catch (e) { }
            var text = ticks > 0 ? clock(ticks / 1e7) : '';
            if (duration.textContent !== text) duration.textContent = text;
        }
        new MutationObserver(showDuration).observe(time, { childList: true, characterData: true, subtree: true });
        showDuration();
    }
    function clock(seconds) {
        seconds = Math.round(seconds);
        var h = Math.floor(seconds / 3600), m = Math.floor(seconds % 3600 / 60), s = seconds % 60;
        return (h ? h + ':' + (m < 10 ? '0' : '') : '') + m + ':' + (s < 10 ? '0' : '') + s;
    }


    // ---------- video player: play / pause feedback ----------

    var lastInput = 0;
    function bindPlayer() {
        if (!events || !pm) return;
        var p = pm.getCurrentPlayer ? pm.getCurrentPlayer() : null;
        if (p === player) return;
        if (player) { events.off(player, 'pause', onPause); events.off(player, 'unpause', onUnpause); }
        player = p;
        if (player) { events.on(player, 'pause', onPause); events.on(player, 'unpause', onUnpause); }
    }
    function onPause() { flash('pause'); }
    function onUnpause() { flash('play_arrow'); }
    function flash(name) {
        // only right after a click or key press in the video player, not when playback pauses by itself
        if (Date.now() - lastInput > 700 || !/^videoosd/.test(routeInfo().path) || playingAudio()) return;
        var old = document.querySelector('.mui-osd-flash');
        if (old) old.remove();
        var f = el('div', 'mui-osd-flash');
        f.appendChild(el('i', 'md-icon md-icon-fill', name));
        f.addEventListener('animationend', function () { f.remove(); });
        document.body.appendChild(f);
        setTimeout(function () { if (f.isConnected) f.remove(); }, 1200);
    }
    function onInput(e) {
        if (e.type === 'keydown') {
            if (e.key !== ' ' && e.key !== 'k' && e.key !== 'K' && e.key !== 'MediaPlayPause') return;
        } else if (e.target && e.target.closest && e.target.closest('.videoOsdBottom, .skinHeader, .dialogContainer, button')) {
            return; // the control bar has its own play button; the feedback is for clicks on the picture
        }
        lastInput = Date.now();
    }

    // ---------- phones: after Emby's iOS app ----------
    // Emby draws its own mobile pages; these add only what CSS can't: a tab bar along the bottom, a detail page that
    // slides in over the page it was opened from, the detail page's colour taken from its artwork, a Play button
    // that says where it resumes, and on a show the episode row as a picker for the Play button above it.

    // the route as classes on html, set as a page shows (the stylesheet's per-page rules can't wait for data)
    function phoneRoute(view, r, back) {
        var lib = LIBRARY_PATHS.test(r.path) && !!r.params.parentId;
        root.classList.toggle('mui-route-item', r.path === 'item');
        root.classList.toggle('mui-route-home', r.path === 'home' || r.path === 'home.html');
        root.classList.toggle('mui-route-lib', lib);
        if (r.path !== 'item') root.classList.remove('mui-route-season', 'mui-route-person', 'mui-route-named');
        syncHeaderMore(r.path === 'item' || lib);
        syncHeaderFav(view);
        pushIn(view, r, back);
        syncHeaderPlay();
    }

    // The header's own buttons (the stylesheet shows the ones a page has): ⋯ on details (Emby's item menu), in a
    // library (its views, whose tab row is hidden as in Emby's iOS app, and its toolbar's actions) and on a person
    // (Emby's menu); ♡ on a person (their favorite); ↑ on a season (its list back to the top)
    var headerMore = null, headerFav = null, headerTop = null, headerPlay = null;
    function shownView() { return document.querySelector('.page.view:not(.hide)'); }
    function headerButton(cls, glyph, label, onclick) {
        var b = el('button', 'headerButton headerSectionItem paper-icon-button-light ' + cls);
        b.type = 'button';
        b.setAttribute('aria-label', label);
        b.appendChild(icon(glyph));
        b.onclick = onclick;
        return b;
    }
    function syncHeaderMore(want) {
        if (!want || (headerMore && headerMore.isConnected)) return;
        var right = document.querySelector('.skinHeader:not(.videoOsdHeader) .headerRight');
        if (!right) return;
        headerFav = headerButton('mui-header-fav', 'favorite_border', L('收藏', 'Favorite'), function () { personFav(shownView()); });
        headerTop = headerButton('mui-header-top', 'arrow_upward', L('回到顶部', 'Back to top'), function () {
            var view = shownView();
            if (docScroll) docScrollTo(0, 'smooth');
            else if (view) viewScroller(view).scrollTo({ top: 0, behavior: 'smooth' });
        });
        headerMore = headerButton('mui-header-more', 'more_horiz', L('更多', 'More'), function () {
            var view = shownView();
            if (!view) return;
            if (view.__muiPd) pdMore(view.__muiPd, headerMore);
            else if (root.classList.contains('mui-route-lib')) libraryMenu(view, headerMore);
            else { var own = view.querySelector('.btnMoreCommands'); if (own) own.click(); }
        });
        right.append(headerFav, headerTop, headerMore);
    }
    // the element a page scrolls in (a tabbed page its tab, an item page Emby's scroller around its content)
    function viewScroller(view) {
        var tab = view.querySelector(':scope > .tabContent.is-active');
        if (tab) return tab;
        for (var e = view.querySelector('.itemMainScrollSlider'), p = e && e.parentElement; p && p !== view.parentElement; p = p.parentElement) {
            var o = getComputedStyle(p).overflowY;
            if (o === 'auto' || o === 'scroll') return p;
        }
        return view;
    }
    function personFav(view) {
        var p = view && view.__muiPerson, a = api();
        if (!p || !a) return;
        var ud = p.UserData = p.UserData || {}, on = !ud.IsFavorite;
        ud.IsFavorite = on;
        syncHeaderFav(view);
        Promise.resolve(a.updateFavoriteStatus(a.getCurrentUserId(), p.Id, on)).then(function (r) {
            if (r && typeof r === 'object' && 'IsFavorite' in r) ud.IsFavorite = r.IsFavorite;
            syncHeaderFav(view);
        }, function () { ud.IsFavorite = !on; syncHeaderFav(view); });
    }
    function syncHeaderFav(view) {
        if (!headerFav) return;
        var p = view && view.__muiPerson, on = !!(p && p.UserData && p.UserData.IsFavorite);
        headerFav.firstChild.textContent = on ? 'favorite' : 'favorite_border';
        headerFav.classList.toggle('mui-lit', on);
    }
    // On details, once the Play pill has scrolled under the header a small copy of it shows there, on the page's
    // tint, as in Emby's iOS app (an IntersectionObserver on the pill, not a scroll listener)
    function pdPin(st) {
        if (!window.IntersectionObserver) return;
        st.pinObs = new IntersectionObserver(function (es) {
            var e = es[es.length - 1], r = e.boundingClientRect;
            st.pinned = !e.isIntersecting && r.height > 0 && r.bottom < 140;
            syncHeaderPlay();
        }, { rootMargin: '-96px 0px 0px 0px' });
        st.pinObs.observe(st.play);
    }
    function syncHeaderPlay() {
        var view = shownView(), st = view && view.__muiPd;
        var on = !!(st && st.pinned && isPhone() && root.classList.contains('mui-route-item'));
        if (on && !(headerPlay && headerPlay.isConnected)) {
            var left = document.querySelector('.skinHeader:not(.videoOsdHeader) .headerLeft');
            if (!left) return;
            headerPlay = el('button', 'mui-header-play');
            headerPlay.type = 'button';
            headerPlay.onclick = function () { var v = shownView(); if (v && v.__muiPd) pdPlay(v.__muiPd); };
            left.appendChild(headerPlay);
        }
        if (on && headerPlay.textContent !== st.play.textContent) headerPlay.textContent = st.play.textContent;
        root.classList.toggle('mui-pd-pinned', on);
        var item = root.classList.contains('mui-route-item');
        // the colour of the artwork's top edge goes to the document: Safari shows it in the status bar above the top
        // of the page, so the artwork runs on into it (see "the document scrolls")
        rootVar('--mui-bar', st && st.bar && item ? st.bar : '');
        // and its tint to the header's band, once Play is in the header
        rootVar('--mui-page-tint', st && st.tint && item ? st.tint : '');
    }
    function rootVar(name, value) {
        if (root.style.getPropertyValue(name) === value) return;
        if (value) root.style.setProperty(name, value);
        else root.style.removeProperty(name);
    }
    var LIB_ACTIONS = [['btnShuffle', '随机播放', 'Shuffle'], ['btnSort', '排序', 'Sort'], ['btnFilter', '筛选', 'Filter'], ['btnViewSettings', '显示方式', 'View']];
    function libraryMenu(view, anchor) {
        var items = [], seen = {};
        Array.prototype.forEach.call(document.querySelectorAll('.skinHeader .emby-tab-button'), function (b, i) {
            var t = b.textContent.trim();
            if (t && !seen[t]) { seen[t] = 1; items.push({ id: 't' + i, name: t, selected: b.classList.contains('emby-tab-button-active'), el: b }); }
        });
        var tab = view.querySelector(':scope > .tabContent.is-active') || view;
        LIB_ACTIONS.forEach(function (x) {
            var b = tab.querySelector('.itemsViewSettingsContainer .' + x[0] + ':not(.hide)');
            if (b) items.push({ id: x[0], name: L(x[1], x[2]), el: b });
        });
        if (!items.length) return;
        Emby.importModule('./modules/actionsheet/actionsheet.js').then(function (m) {
            return (m.default || m).show({ items: items.map(function (x) { return { id: x.id, name: x.name, selected: x.selected }; }), positionTo: anchor });
        }).then(function (id) {
            var x = id && items.find(function (it) { return it.id === id; });
            if (x) x.el.click();
        }).catch(function () { });
    }

    // A detail page slides in from the right over the page it was opened from, which stays where it was underneath
    // until the slide ends (Emby hides it at once). Going back shows the page at once: the system gesture moves it.
    var lastLeft = null;
    function phoneLeave(view) {
        Array.prototype.forEach.call(document.querySelectorAll('.mui-sheet'), function (s) { s.remove(); });
        if (!view.classList.contains('page')) return;
        var frame = pageFrame(view) || view;
        lastLeft = { view: view, frame: frame, y: docScroll ? docY() : frame.scrollTop, at: Date.now() };
    }
    function pushIn(view, r, back) {
        var under = lastLeft;
        lastLeft = null;
        if (back || reduceMotion || r.path !== 'item' || !view.animate || !under || under.view === view ||
            !under.view.isConnected || Date.now() - under.at > 1000) return;
        under.view.classList.add('mui-under');
        if (under.frame.scrollTop !== under.y) under.frame.scrollTop = under.y;
        view.classList.add('mui-pushing');
        // the page underneath drifts a little to the left and dims, as on iOS (transforms and opacity only)
        var shade = el('div', 'mui-push-shade');
        view.parentNode.insertBefore(shade, view);
        var timing = { duration: 340, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'forwards' };
        var slide = view.animate([{ transform: 'translate3d(100%,0,0)' }, { transform: 'none' }], timing);
        var drift = under.view.animate([{ transform: 'none' }, { transform: 'translate3d(-25%,0,0)' }], timing);
        shade.animate([{ opacity: 0 }, { opacity: 1 }], timing);
        function done() {
            slide.cancel();
            drift.cancel();
            shade.remove();
            under.view.classList.remove('mui-under');
            view.classList.remove('mui-pushing');
        }
        slide.finished.then(done, done);
    }

    // ---------- phones: detail pages drawn by the plugin ----------
    // A video's details (movie, show, episode) are a layer at the top of Emby's page, in place of Emby's own top part:
    // artwork running up behind the header and fading into a page tinted from it, then the centred logo, facts, a blue
    // Play pill, round buttons and the overview; on a show an episode row picks what Play plays. The layer goes in
    // before the page shows (viewbeforeshow), from what the tapped card already knew, so the page appears once in its
    // final shape and what arrives later only fills it in. It lives in the page (nothing is fixed,
    // blurred or tied to scrolling), and Emby's rows under it (cast, similar) stay Emby's.
    var phoneTap = null;
    var PD_TYPES = { Movie: 1, Series: 1, Episode: 1, Video: 1, MusicVideo: 1, Trailer: 1 };
    function pdBefore(e) {
        var view = e.target;
        if (!isPhone() || !view || !view.classList || !view.classList.contains('itemView')) return;
        var d = e.detail || {}, params = d.params || routeInfo().params, id = params && params.id && String(params.id);
        if (!id) return;
        var tap = phoneTap && phoneTap.id === id && Date.now() - phoneTap.at < 10000 ? phoneTap.item : null;
        phoneTap = null;
        var ctl = view.controller && view.controller.currentItem;
        var known = ctl && String(ctl.Id) === id ? ctl : tap;
        pdPlainPage(view, known);
        if (known && known.Type && !PD_TYPES[known.Type]) { pdUnmount(view); return; }
        pdMount(view, id, known);
    }
    function pdUnmount(view) {
        var st = view.__muiPd;
        if (st && st.root) st.root.remove();
        if (st && st.stills) st.stills.remove();
        if (st && st.pinObs) st.pinObs.disconnect();
        view.__muiPd = null;
        view.classList.remove('mui-pd-on');
    }
    function pdButton(glyph, label) {
        var b = el('button', 'mui-pd-btn');
        b.type = 'button';
        b.title = label;
        b.setAttribute('aria-label', label);
        b.appendChild(icon(glyph));
        return b;
    }
    function pdMount(view, id, known) {
        var st = view.__muiPd;
        if (st && st.id === id && st.root.isConnected) return st;
        pdUnmount(view);
        var host = view.querySelector('.itemMainScrollSlider');
        if (!host) return null;
        st = view.__muiPd = { id: id, item: null, sel: null };
        st.root = el('section', 'mui-pd');
        st.bg = el('div', 'mui-pd-bg');
        var art = el('div', 'mui-pd-art');
        st.img = el('img');
        st.img.alt = '';
        st.img.decoding = 'async';
        st.img.onload = function () { art.classList.add('mui-pd-art-on'); pdTint(view, st.img); };
        art.appendChild(st.img);
        var body = el('div', 'mui-pd-body');
        st.logo = el('img', 'mui-pd-logo');
        st.logo.alt = '';
        st.logo.hidden = true;
        st.title = el('h1', 'mui-pd-title', known && (known.SeriesName || known.Name) || '');
        st.logo.onload = function () { st.logo.hidden = false; st.title.hidden = true; };
        st.logo.onerror = function () { st.logo.hidden = true; st.title.hidden = false; };
        st.line = el('div', 'mui-pd-line');
        st.line.hidden = true;
        st.facts = el('div', 'mui-pd-facts');
        st.genres = el('div', 'mui-pd-genres');
        st.play = el('button', 'mui-pd-play', L('播放', 'Play'));
        st.play.type = 'button';
        var acts = el('div', 'mui-pd-actions');
        st.watched = pdButton('check', L('已播放', 'Played'));
        st.fav = pdButton('favorite_border', L('收藏', 'Favorite'));
        acts.append(st.watched, st.fav);
        if (SETTINGS.externalPlayerMenu === true) {
            st.openWith = pdButton('open_in_new', L('用其他播放器打开', 'Open in'));
            acts.appendChild(st.openWith);
        }
        st.version = pdButton('video_library', L('版本', 'Version'));
        st.version.hidden = true;
        st.audio = pdButton('headphones', L('音频', 'Audio'));
        st.subs = pdButton('subtitles', L('字幕', 'Subtitles'));
        acts.append(st.version, st.audio, st.subs);
        st.overview = el('p', 'mui-pd-overview');
        body.append(st.logo, st.title, st.line, st.facts, st.genres, st.play, acts, st.overview);
        st.eps = el('div', 'mui-pd-eps');
        st.eps.hidden = true;
        var head = el('div', 'mui-pd-eph');
        st.season = el('button', 'mui-pd-season');
        st.season.type = 'button';
        st.epMore = el('button', 'mui-pd-epmore', L('更多', 'More'));
        st.epMore.type = 'button';
        head.append(st.season, st.epMore);
        st.strip = el('div', 'mui-pd-strip');
        st.eps.append(head, st.strip);
        st.root.append(st.bg, art, body, st.eps);
        host.insertBefore(st.root, host.firstChild);
        view.classList.add('mui-pd-on');
        pdPin(st);
        st.play.onclick = function () { pdPlay(st); };
        st.watched.onclick = function () { pdToggle(st, 'Played'); };
        st.fav.onclick = function () { pdToggle(st, 'IsFavorite'); };
        if (st.openWith) st.openWith.onclick = function () {
            openWithMenu(st.openWith, function () {
                var x = pdStreams(st);
                return { item: x.item || st.sel || st.item, mediaSourceId: x.source && x.source.Id, subtitleStreamIndex: st.subIndex != null ? st.subIndex : null };
            });
        };
        st.version.onclick = function () { pdPick(st, 'version', st.version); };
        st.audio.onclick = function () { pdPick(st, 'audio', st.audio); };
        st.subs.onclick = function () { pdPick(st, 'subs', st.subs); };
        st.season.onclick = function () { pdSeasonMenu(st); };
        st.epMore.onclick = function () {
            if (!st.seasonItem) return;
            phoneTap = { id: String(st.seasonItem.Id), item: st.seasonItem, at: Date.now() };
            showItem(st.seasonItem);
        };
        if (known) pdFill(view, known, true);
        return st;
    }
    // what is known about the item; partial: from the tapped card, before the page's own data
    function pdFill(view, item, partial) {
        var st = view.__muiPd;
        if (!st || String(item.Id) !== st.id) return;
        var episode = item.Type === 'Episode';
        var bd = backdropOf(item);
        // without a backdrop the item's own picture, but only from the full item: a tapped episode card has no
        // backdrop of its own yet, and its still was replaced by the show's backdrop a moment later
        var prim = !partial && item.ImageTags && item.ImageTags.Primary;
        var src = bd ? imgUrl(bd.id, 'Backdrop', bd.tag, 1280, 80, 0) : prim ? imgUrl(item.Id, 'Primary', prim, 900, 80) : null;
        if (src && st.img.getAttribute('src') !== src) st.img.src = src;
        var bsrc = bd ? imgUrl(bd.id, 'Backdrop', bd.tag, 96, 70, 0) : prim ? imgUrl(item.Id, 'Primary', prim, 96, 70) : null;
        if (bsrc && st.bgSrc !== bsrc) { st.bgSrc = bsrc; st.bg.style.backgroundImage = 'url("' + bsrc + '")'; }
        var logo = logoOf(item);
        if (logo) {
            var lsrc = imgUrl(logo.id, 'Logo', logo.tag, 600, 90);
            if (st.logo.getAttribute('src') !== lsrc) st.logo.src = lsrc;
        } else if (!partial) {
            st.logo.hidden = true;
            st.title.hidden = false;
        }
        st.title.textContent = episode ? item.SeriesName || item.Name || '' : item.Name || '';
        if (item.Genres || !partial) st.genres.textContent = (item.Genres || []).slice(0, 4).join('  ');
        if (item.Overview || !partial) st.overview.textContent = item.Overview ? stripTags(item.Overview) : '';
        // a show's episode line (第1季 · 第01集 · …) holds its room until an episode is picked, so nothing moves then
        if (item.Type === 'Series' && !st.sel) {
            st.line.hidden = false;
            st.line.style.visibility = 'hidden';
            if (!st.line.textContent) st.line.textContent = '\u00a0';
        }
        if (partial) return;
        st.item = item;
        pdStills(view, st, item);
        pdRenameRows(view);
        if (item.Type === 'Series') pdSeries(st, item);
        else pdSelect(st, item);
    }
    // The facts as spans (the rating in a frame). An episode card has no streams yet: it keeps the picture size shown
    // so far until its full item comes, so the centred line doesn't jump; an unchanged line isn't redrawn.
    function pdFacts(box, it) {
        var parts = episodeFacts(it, true), full = !!(it.MediaSources || it.MediaStreams);
        var pic = parts.find(function (f) { return f.pic; });
        if (full) box.__muiPic = pic ? pic.text : '';
        else if (!pic && box.__muiPic) parts.push({ text: box.__muiPic, pic: true });
        var key = parts.map(function (f) { return f.text; }).join('|');
        if (box.__muiKey === key) return;
        box.__muiKey = key;
        box.textContent = '';
        parts.forEach(function (f) {
            box.appendChild(el('span', f.rating ? 'mui-pd-rating' : '', f.text));
        });
    }
    function pdSelect(st, it) {
        var cached = st.full && st.full[it.Id];
        if (cached) it = cached;
        if (!st.sel || st.sel.Id !== it.Id) st.sourceId = st.audioIndex = st.subIndex = null;
        st.sel = it;
        var episode = it.Type === 'Episode';
        st.line.hidden = !episode;
        st.line.style.visibility = '';
        st.line.textContent = episode ? [it.ParentIndexNumber != null ? L('第' + it.ParentIndexNumber + '季', 'S' + it.ParentIndexNumber) : '',
            it.IndexNumber != null ? L('第' + pad2(it.IndexNumber) + '集', 'E' + pad2(it.IndexNumber)) : '', it.Name || ''].filter(Boolean).join(' · ') : '';
        pdFacts(st.facts, it);
        pdState(st);
        Array.prototype.forEach.call(st.strip.children, function (c) { c.classList.toggle('mui-pd-picked', c.dataset.id === String(it.Id)); });
        // the full item for the facts (its picture's size) and its current resume point
        if (cached || (!it.MediaSources && !it.MediaStreams)) {
            var a = api();
            a.getItem(a.getCurrentUserId(), it.Id).then(function (full) {
                (st.full = st.full || {})[full.Id] = full;
                if (!st.sel || st.sel.Id !== full.Id) return;
                st.sel = full;
                pdFacts(st.facts, full);
                pdState(st);
            }, function () { });
        }
    }
    // Play says where it resumes (继续 16:04) or 播放; played applies to what Play plays, favorite to the page's item
    function pdState(st) {
        var it = st.sel || st.item || {}, ud = it.UserData || {}, pos = ud.PlaybackPositionTicks || 0;
        var label = pos > 0 ? L('继续 ', 'Resume ') + clock(pos / 1e7) : L('播放', 'Play');
        if (st.play.textContent !== label) st.play.textContent = label;
        st.watched.classList.toggle('mui-pd-lit', !!ud.Played);
        var fav = !!(st.item && st.item.UserData && st.item.UserData.IsFavorite);
        st.fav.classList.toggle('mui-pd-lit', fav);
        var glyph = fav ? 'favorite' : 'favorite_border';
        if (st.fav.firstChild.textContent !== glyph) st.fav.firstChild.textContent = glyph;
        // versions are known from the full item only: an episode card leaves the button as it was until then (it used
        // to hide it for a moment, and the centred row of buttons jumped twice on every episode picked)
        var x = pdStreams(st);
        if (x.item) st.version.hidden = !(x.item.MediaSources && x.item.MediaSources.length > 1);
        syncHeaderPlay();
    }
    // what Play plays: the item (or selected episode) with its full data, the version picked and its streams
    function pdStreams(st) {
        var it = st.sel && st.sel.MediaSources ? st.sel : st.item && st.item.MediaSources && st.item.Type !== 'Series' ? st.item : null;
        var sources = it && it.MediaSources || [];
        var source = sources.find(function (s) { return s.Id === st.sourceId; }) || sources[0] || null;
        return { item: it, source: source, streams: source && source.MediaStreams || [] };
    }
    function pdPick(st, kind, anchor) {
        var x = pdStreams(st), items;
        if (!x.source) return;
        if (kind === 'version') { pdVersions(st, x); return; }
        if (kind === 'audio') {
            var a = st.audioIndex != null ? st.audioIndex : x.source.DefaultAudioStreamIndex;
            items = x.streams.filter(function (s) { return s.Type === 'Audio'; }).map(function (s) {
                return { id: String(s.Index), name: s.DisplayTitle || s.Language || '#' + s.Index, selected: s.Index === a };
            });
        } else {
            var sub = st.subIndex != null ? st.subIndex : x.source.DefaultSubtitleStreamIndex != null ? x.source.DefaultSubtitleStreamIndex : -1;
            items = [{ id: '-1', name: L('关闭', 'Off'), selected: sub === -1 }].concat(x.streams.filter(function (s) { return s.Type === 'Subtitle'; }).map(function (s) {
                return { id: String(s.Index), name: s.DisplayTitle || s.Language || '#' + s.Index, selected: s.Index === sub };
            }));
        }
        if (!items.length) return;
        Emby.importModule('./modules/actionsheet/actionsheet.js').then(function (m) {
            return (m.default || m).show({ items: items, positionTo: anchor });
        }).then(function (id) {
            if (id == null) return;
            if (kind === 'audio') st.audioIndex = +id;
            else st.subIndex = +id;
            pdState(st);
        }).catch(function () { });
    }
    function pdToggle(st, field) {
        var a = api(), it = field === 'Played' ? st.sel || st.item : st.item;
        if (!a || !it) return;
        var uid = a.getCurrentUserId(), ud = it.UserData = it.UserData || {}, on = !ud[field];
        ud[field] = on;
        pdState(st);
        var req = field === 'Played' ? (on ? a.markPlayed(uid, it.Id, new Date()) : a.markUnplayed(uid, it.Id)) : a.updateFavoriteStatus(uid, it.Id, on);
        Promise.resolve(req).then(function (r) {
            if (r && typeof r === 'object' && 'Played' in r) Object.assign(ud, r);
            pdState(st);
        }, function () { ud[field] = !on; pdState(st); });
    }
    function pdPlay(st) {
        var it = st.sel || st.item;
        if (!it || !pm || it.Type === 'Series') return;
        var x = pdStreams(st), opts = { items: [it], startPositionTicks: it.UserData && it.UserData.PlaybackPositionTicks || 0 };
        if (x.source && st.sourceId) opts.mediaSourceId = x.source.Id;
        if (st.audioIndex != null) opts.audioStreamIndex = st.audioIndex;
        if (st.subIndex != null) opts.subtitleStreamIndex = st.subIndex;
        pm.play(opts);
    }
    function pdMore(st, anchor) {
        var a = api(), it = st.sel || st.item;
        if (!a || !it) return;
        Promise.all([a.getCurrentUser(), Emby.importModule('./modules/itemcontextmenu.js')]).then(function (r) {
            return (r[1].default || r[1]).show({ items: [it], user: r[0], positionTo: anchor, open: false, play: false,
                playFromBeginning: true, showSeason: true, showSeries: true, share: true, edit: true, editImages: true });
        }).catch(function () { });
    }
    // The version panel, after Emby's iOS app: a bottom sheet listing each version with its chips; the green button
    // plays that version at once, the rest of the row makes it the one Play plays
    function pdVersions(st, x) {
        var sheet = el('div', 'mui-sheet'), shade = el('div', 'mui-sheet-shade'), box = el('div', 'mui-sheet-box');
        var head = el('div', 'mui-sheet-head'), cancel = el('button', 'mui-sheet-cancel', L('取消', 'Cancel'));
        cancel.type = 'button';
        head.append(cancel, el('div', 'mui-sheet-title', L('选择版本', 'Versions')));
        box.appendChild(head);
        x.item.MediaSources.forEach(function (s) {
            var on = s.Id === x.source.Id, row = el('div', 'mui-sheet-row' + (on ? ' mui-sheet-on' : ''));
            var play = el('button', 'mui-sheet-play'), info = el('button', 'mui-sheet-info'), chips = el('span', 'mui-sheet-chips');
            play.type = info.type = 'button';
            play.setAttribute('aria-label', L('播放此版本', 'Play this version'));
            play.appendChild(icon('play_arrow'));
            sourceChips(s).forEach(function (t) { chips.appendChild(el('span', '', t)); });
            info.append(el('span', 'mui-sheet-name', s.Name || s.Container || ''), chips);
            row.append(play, info);
            if (on) row.appendChild(icon('check'));
            play.onclick = function () { pick(s, true); };
            info.onclick = function () { pick(s, false); };
            box.appendChild(row);
        });
        sheet.append(shade, box);
        document.body.appendChild(sheet);
        void sheet.offsetWidth;
        sheet.classList.add('mui-sheet-open');
        function close() {
            sheet.classList.remove('mui-sheet-open');
            setTimeout(function () { sheet.remove(); }, 300);
        }
        function pick(s, now) {
            st.sourceId = s.Id;
            st.audioIndex = st.subIndex = null;
            pdState(st);
            close();
            if (now) pdPlay(st);
        }
        shade.onclick = cancel.onclick = close;
    }
    // A film's or show's stills (剧照) after the cast, as in Emby's iOS app: its backdrops when it has several, else
    // a film's chapter pictures (frames from the video itself)
    function pdStills(view, st, item) {
        var tags = item.BackdropImageTags || [], pics = [];
        if (item.Type === 'Movie' || item.Type === 'Series') {
            if (tags.length > 1) pics = tags.map(function (tag, i) { return imgUrl(item.Id, 'Backdrop', tag, 640, 80, i); });
            else pics = (item.Chapters || []).map(function (c, i) { return c.ImageTag ? imgUrl(item.Id, 'Chapter', c.ImageTag, 640, 80, i) : null; }).filter(Boolean).slice(0, 12);
        }
        var key = item.Id + ':' + pics.join('|').length;
        if (st.stills && st.stills.isConnected && st.stillsKey === key) return;
        if (st.stills) st.stills.remove();
        st.stills = null;
        if (pics.length < 2) return;
        var sec = st.stills = el('section', 'mui-stills'), row = el('div', 'mui-stills-row');
        st.stillsKey = key;
        pics.forEach(function (src) {
            var pic = el('div', 'mui-stills-pic'), im = el('img');
            im.alt = '';
            im.loading = 'lazy';
            im.decoding = 'async';
            im.src = src;
            pic.appendChild(im);
            row.appendChild(pic);
        });
        sec.append(el('h2', 'mui-stills-title', L('剧照', 'Stills')), row);
        var people = view.querySelector('.peopleSection');
        if (people && people.parentNode) people.parentNode.insertBefore(sec, people.nextSibling);
        else st.root.appendChild(sec);
    }
    // Emby's 其他类似 row is 相似作品 in Emby's iOS app
    function pdRenameRows(view) {
        var t = view.querySelector('.similarSection .sectionTitle');
        if (t && !t.children.length) t.textContent = L('相似作品', t.textContent);
    }
    // the page's colour: the lower half of its artwork, darkened under white text
    // The page's colours from its artwork: how much to dim it (bright pictures more, so white text reads on every page;
    // --mui-bgb, for the blurred copy behind the page's top), the tint the rest of the page has (the lower half,
    // saturated a little and dimmed as much: what the blurred copy fades into) and the top edge (the status bar's).
    function pdTint(view, img) {
        try {
            var c = document.createElement('canvas');
            c.width = 8; c.height = 8;
            var g = c.getContext('2d', { willReadFrequently: true });
            var w = img.naturalWidth, h = img.naturalHeight;
            var avg = function (sx, sy, sw, sh, rows) {
                g.drawImage(img, sx, sy, sw, sh, 0, 0, 8, rows);
                var d = g.getImageData(0, 0, 8, rows).data, s = [0, 0, 0], n = d.length / 4;
                for (var i = 0; i < d.length; i += 4) { s[0] += d[i]; s[1] += d[i + 1]; s[2] += d[i + 2]; }
                return [s[0] / n, s[1] / n, s[2] / n];
            };
            var all = avg(0, 0, w, h, 8), lum = (.2126 * all[0] + .7152 * all[1] + .0722 * all[2]) / 255;
            var dim = Math.max(.25, Math.min(.6, .22 / Math.max(lum, .05)));
            var low = avg(0, h / 2, w, h / 2, 8), m = (low[0] + low[1] + low[2]) / 3;
            var tint = 'rgb(' + low.map(function (v) { return Math.max(0, Math.min(255, Math.round((m + (v - m) * 1.3) * dim))); }).join(',') + ')';
            var top = avg(w * .27, 0, w * .46, h * .06, 2);
            view.style.setProperty('--mui-bgb', dim.toFixed(3));
            view.style.setProperty('--mui-tint', tint);
            if (view.__muiPd) {
                view.__muiPd.tint = tint;
                view.__muiPd.bar = 'rgb(' + top.map(Math.round).join(',') + ')';
            }
            syncHeaderPlay();
        } catch (e) { }
    }
    // a show: its seasons, and the episodes of the one with the next episode to watch
    function pdSeries(st, series) {
        var a = api(), uid = a.getCurrentUserId();
        st.eps.hidden = false;
        if (st.seasons) { if (st.sel) pdSelect(st, st.sel); return; }
        st.seasons = [];
        Promise.all([a.getSeasons(series.Id, { userId: uid }), a.getNextUpEpisodes({ SeriesId: series.Id, UserId: uid, Limit: 1 })]).then(function (r) {
            st.seasons = r[0] && r[0].Items || [];
            var next = r[1] && r[1].Items && r[1].Items[0];
            var season = next && st.seasons.find(function (s) { return s.Id === next.SeasonId; }) ||
                st.seasons.find(function (s) { return s.IndexNumber > 0; }) || st.seasons[0];
            pdSeason(st, season, next);
        }).catch(function () { });
    }
    function pdSeason(st, season, want) {
        if (!season) return;
        var a = api(), uid = a.getCurrentUserId();
        st.seasonItem = season;
        st.season.textContent = season.Name || L('第' + season.IndexNumber + '季', 'Season ' + season.IndexNumber);
        if (st.seasons.length > 1) st.season.appendChild(icon('unfold_more'));
        a.getEpisodes(st.item.Id, { userId: uid, seasonId: season.Id, Fields: 'Overview,PrimaryImageAspectRatio' }).then(function (r) {
            if (st.seasonItem !== season || !st.root.isConnected) return;
            var list = r && r.Items || [];
            st.strip.textContent = '';
            list.forEach(function (ep, i) {
                var card = el('button', 'mui-pd-ep');
                card.type = 'button';
                card.dataset.id = ep.Id;
                var pic = el('div', 'mui-pd-ep-pic');
                if (ep.ImageTags && ep.ImageTags.Primary) {
                    var im = el('img');
                    im.alt = '';
                    im.loading = i < 4 ? 'eager' : 'lazy';
                    im.decoding = 'async';
                    im.src = imgUrl(ep.Id, 'Primary', ep.ImageTags.Primary, 360, 80);
                    pic.appendChild(im);
                }
                var pct = ep.UserData && ep.UserData.PlayedPercentage;
                if (pct) { var bar = el('i', 'mui-pd-ep-bar'); bar.style.width = Math.min(100, pct) + '%'; pic.appendChild(bar); }
                card.append(pic, el('strong', '', (ep.IndexNumber != null ? ep.IndexNumber + '. ' : '') + (ep.Name || '')),
                    el('span', '', stripTags(ep.Overview || '')));
                card.onclick = function () { pdSelect(st, ep); };
                st.strip.appendChild(card);
            });
            var pick = want && list.find(function (e) { return e.Id === want.Id; }) ||
                list.find(function (e) { return !(e.UserData && e.UserData.Played); }) || list[0];
            if (!pick) return;
            pdSelect(st, pick);
            var c = st.strip.querySelector('[data-id="' + pick.Id + '"]');
            if (c) st.strip.scrollLeft = Math.max(0, c.offsetLeft - 16);
        }, function () { });
    }
    function pdSeasonMenu(st) {
        if (!st.seasons || st.seasons.length < 2) return;
        Emby.importModule('./modules/actionsheet/actionsheet.js').then(function (m) {
            return (m.default || m).show({ positionTo: st.season, items: st.seasons.map(function (s) {
                return { id: s.Id, name: s.Name, selected: !!(st.seasonItem && s.Id === st.seasonItem.Id) };
            }) });
        }).then(function (id) {
            var s = id && st.seasons.find(function (x) { return x.Id === id; });
            if (s) pdSeason(st, s, null);
        }).catch(function () { });
    }
    // Seasons and people, as in Emby's iOS app: Emby's top part makes way and the header shows the name; a season
    // keeps Emby's episode list (restyled), a person gets a grid of the films and shows they are in (pdWorks)
    function pdPlainPage(view, item) {
        var type = item && item.Type, season = type === 'Season', person = type === 'Person';
        view.classList.toggle('mui-season', season);
        view.classList.toggle('mui-person', person);
        root.classList.toggle('mui-route-season', season);
        root.classList.toggle('mui-route-person', person);
        root.classList.toggle('mui-route-named', season || person);
        if (season || person) root.style.setProperty('--mui-title', JSON.stringify(item.Name || ''));
        if (person) {
            view.__muiPerson = item;
            pdWorks(view, item);
            syncHeaderFav(view);
        } else if (view.__muiWorks) {
            view.__muiWorks.remove();
            view.__muiWorks = view.__muiPerson = null;
        }
    }
    function pdWorks(view, person) {
        var host = view.querySelector('.itemMainScrollSlider'), id = String(person.Id);
        if (!host || (view.__muiWorks && view.__muiWorks.dataset.id === id && view.__muiWorks.isConnected)) return;
        if (view.__muiWorks) view.__muiWorks.remove();
        var sec = view.__muiWorks = el('section', 'mui-works'), a = api();
        sec.dataset.id = id;
        host.insertBefore(sec, host.firstChild);
        a.getItems(a.getCurrentUserId(), { PersonIds: id, Recursive: true, IncludeItemTypes: 'Movie,Series,Video,MusicVideo',
            SortBy: 'ProductionYear,SortName', SortOrder: 'Ascending', Fields: 'PrimaryImageAspectRatio,ProductionYear',
            ImageTypeLimit: 1, EnableImageTypes: 'Primary', Limit: 300 }).then(function (r) {
            if (view.__muiWorks !== sec) return;
            (r && r.Items || []).forEach(function (it) {
                var b = el('button', 'mui-work'), pic = el('div', 'mui-work-pic');
                b.type = 'button';
                if (it.ImageTags && it.ImageTags.Primary) {
                    var im = el('img');
                    im.alt = '';
                    im.loading = 'lazy';
                    im.decoding = 'async';
                    im.src = imgUrl(it.Id, 'Primary', it.ImageTags.Primary, 300, 80);
                    pic.appendChild(im);
                }
                b.append(pic, el('strong', '', it.Name || ''), el('span', '', it.ProductionYear ? String(it.ProductionYear) : ''));
                b.onclick = function () { phoneTap = { id: String(it.Id), item: it, at: Date.now() }; showItem(it); };
                sec.appendChild(b);
            });
        }, function () { });
    }
    function phoneDetail(view, item) {
        pdPlainPage(view, item);
        if (PD_TYPES[item.Type]) {
            if (!view.__muiPd) pdMount(view, String(item.Id), item);
            pdFill(view, item);
        } else if (view.__muiPd) pdUnmount(view);
    }

    function pad2(n) { return (n < 10 ? '0' : '') + n; }
    function resolution(v) {
        return v.Width >= 3200 || v.Height >= 2000 ? '4K' : v.Height >= 1000 || v.Width >= 1800 ? '1080p' : v.Height >= 700 ? '720p' : v.Height + 'p';
    }
    function pictureSize(v) { return resolution(v) + ' ' + (v.VideoRange || 'SDR'); }
    // a version's chips in the version panel: size, bit rate, resolution, range, codec
    function sourceChips(s) {
        var v = (s.MediaStreams || []).find(function (m) { return m.Type === 'Video'; }), chips = [];
        if (s.Size) chips.push(s.Size >= 1073741824 ? (s.Size / 1073741824).toFixed(1) + ' GB' : (s.Size / 1048576).toFixed(1) + ' MB');
        if (s.Bitrate) chips.push((s.Bitrate / 1e6).toFixed(1) + ' Mbps');
        if (v && v.Height) chips.push(resolution(v), v.VideoRange || 'SDR');
        if (v && v.Codec) chips.push(v.Codec.toUpperCase());
        return chips;
    }
    function episodeFacts(ep, asParts) {
        var parts = [], rating = '';
        if (ep.RunTimeTicks) {
            var mins = Math.round(ep.RunTimeTicks / 6e8);
            parts.push(mins >= 60 && ep.Type !== 'Episode' ? L(Math.floor(mins / 60) + '小时' + (mins % 60) + '分钟', Math.floor(mins / 60) + ' h ' + (mins % 60) + ' min') : L(mins + '分钟', mins + ' min'));
        }
        var d = ep.PremiereDate ? new Date(ep.PremiereDate) : null;
        if (d && !isNaN(d)) parts.push(L(d.getFullYear() + '年' + (d.getMonth() + 1) + '月' + d.getDate() + '日', d.toLocaleDateString()));
        if (ep.OfficialRating) parts.push(rating = ep.OfficialRating);
        var streams = ep.MediaStreams || (ep.MediaSources && ep.MediaSources[0] && ep.MediaSources[0].MediaStreams) || [];
        var v = streams.find(function (s) { return s.Type === 'Video'; });
        if (v && v.Height) parts.push(pictureSize(v));
        if (asParts) return parts.map(function (t) { return { text: t, rating: t === rating, pic: !!(v && v.Height) && t === parts[parts.length - 1] }; });
        return parts.join('   ');
    }

    // ---------- phones without the phone layout ----------
    // With the phone layout off (the settings page) a phone keeps Emby's own pages: the stylesheet applies under
    // html.mui only, and none of the look runs. What works on Emby's own pages stays: the external player on Android,
    // Open in on details, title and pinyin search, the pinyin A-Z index and the reload after an update.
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

    // ---------- start ----------

    function start() {
        if (SETTINGS.phoneLayout === false && phoneScreen()) { startPlain(); return; }
        try {
            listen();
        } catch (e) {
            // without the listeners the card images would never be marked loaded (and stay transparent)
            console.error('[ModernUI] not started', e);
            return;
        }
        // the stylesheet only applies from here on
        root.classList.add('mui');
        if (SETTINGS.phoneLayout !== false) root.classList.add('mui-phonelayout');
        hookEmby();
        window.ModernUI.refresh = refresh;
        // in case the page was already up when this script ran
        refresh();
    }
    function listen() {
        document.addEventListener('viewshow', onViewShow, true);
        document.addEventListener('viewbeforehide', onViewBeforeHide, true);
        document.addEventListener('viewbeforeshow', pdBefore, true);
        document.addEventListener('viewhide', function () { setTimeout(updateSpotlights, 0); }, true);
        document.addEventListener('beforetabchange', onBeforeTabChange, true);
        document.addEventListener('tabchange', onTabChange, true);
        window.addEventListener('scroll', onDocScroll, { passive: true });
        if (phoneQuery) {
            var onPhoneWidthChange = function () {
                syncDocScroll();
                updateSpotlights();
                updatePageArt();
            };
            if (phoneQuery.addEventListener) phoneQuery.addEventListener('change', onPhoneWidthChange);
            else if (phoneQuery.addListener) phoneQuery.addListener(onPhoneWidthChange);
        }
        window.addEventListener('hashchange', function () { setTimeout(updateSpotlights, 50); });
        window.addEventListener('resize', function () { queueTabs(); queueNav(); onDocScroll(); });
        document.addEventListener('load', onImageEvent, true);
        document.addEventListener('error', onImageEvent, true);
        document.addEventListener('pointerup', onInput, true);
        document.addEventListener('pointerover', onPersonIntent, { passive: true });
        document.addEventListener('focusin', onPersonIntent, true);
        document.addEventListener('pointerdown', onPersonIntent, { passive: true, capture: true });
        document.addEventListener('keydown', onInput, true);
        document.addEventListener('visibilitychange', checkAssets);
        document.addEventListener('click', function (e) {
            if (!e.target || !e.target.closest) return;
            if (e.target.closest('.actionSheet')) lastPick = Date.now(); // a sort or filter pick refills the grid
            var picker = e.target.closest('.emby-select-wrapper, label.selectLabel');
            if (picker) selectOpened = { wrapper: picker.querySelector('.emby-select-wrapper') || picker, at: Date.now() };
            noteCardClick(e);
        }, true);
        document.addEventListener('scroll', function () {
            lastScroll = Date.now();
            if (tilt) endTilt();
        }, { capture: true, passive: true });
        if (finePointer) {
            document.addEventListener('pointermove', onPointerMove, { passive: true });
            document.addEventListener('pointerover', onPointerOver, { passive: true });
            document.addEventListener('pointerout', function (e) {
                if (e.relatedTarget) return;
                // the pointer left the window
                if (tilt) endTilt();
                hoverCard = pinnedCard = null;
                clearTimeout(hoverTimer);
            }, { passive: true });
        }
        if (window.MutationObserver) {
            new MutationObserver(function (records) {
                var cards = [], refilled = [], now = Date.now(), tabsFaded = false;
                records.forEach(function (rec) {
                    homeAlbumTitles(rec.target);
                    // the version picker's options are filled in as <option>s of the select, or the select arrives whole
                    if (rec.target.classList && rec.target.classList.contains('selectSource')) shortVersionNames(rec.target);
                    rec.addedNodes.forEach(function (n) {
                        if (n.nodeType !== 1) return;
                        if (n.classList.contains('selectSource') || (n.firstElementChild && n.querySelector('select.selectSource'))) shortVersionNames(n);
                        if (selectOpened) {
                            var sheet = n.classList.contains('actionSheet') ? n : n.firstElementChild && n.querySelector('.actionSheet');
                            if (sheet) alignSelectMenu(sheet);
                        }
                        if (n.classList.contains('verticalSection') || n.querySelector('.verticalSection')) { shortRowTitles(n); homeAlbumTitles(n); }
                        if (isCardImage(n)) { checkImg(n); return; }
                        var cl = n.classList;
                        if (cl.contains('nowPlayingBar') || cl.contains('nowPlayingBarTop')) arrangeBar(n.closest('.nowPlayingBar'));
                        if (rec.target.classList && rec.target.classList.contains('creditsSubSections')) emptyCredits(n);
                        // a new set of header tabs (another page) fades in, before it is first painted
                        if (!tabsFaded && (cl.contains('emby-tab-button') || (n.firstElementChild && n.querySelector('.emby-tab-button')))) {
                            var bar = n.closest('.tabs-viewmenubar');
                            if (bar) { tabsFaded = true; fadeIn(bar.querySelector('.emby-tabs-slider') || bar, 0, 320); }
                        }
                        if (!n.firstElementChild) return;
                        n.querySelectorAll('img.cardImage').forEach(checkImg);
                        if (cl.contains('cardBox') && rec.target.classList && rec.target.classList.contains('virtualScrollItem')) refilled.push(rec.target);
                        else if (now < revealUntil) {
                            if (cl.contains('card')) cards.push(n);
                            else n.querySelectorAll('.card').forEach(function (c) { cards.push(c); });
                        }
                    });
                });
                if (cards.length) queueReveal(cards);
                // A virtual grid reuses its cards. A whole batch refilled while nobody scrolls is a new sort or
                // filter (or data that arrived late), not scrolling: those rise in again. Not on phones (no cards
                // rise in there), nor while a page waits to come in (its cards come with it).
                if (refilled.length && !isPhone() && !holding) {
                    if (now < revealUntil) queueReveal(refilled);
                    else if (refilled.length >= 6 && (now - lastScroll > 300 || now - lastPick < 1500)) queueReveal(refilled, true);
                }
                checkChoreo();
            }).observe(document.body, { childList: true, subtree: true });
        }
    }
    function refresh() {
        arrangeBar(document.querySelector('.nowPlayingBar'));
        var view = document.querySelector('.view:not(.hide)');
        if (view) afterShow(view, routeInfo());
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
    else start();
})();
