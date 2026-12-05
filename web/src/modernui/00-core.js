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

