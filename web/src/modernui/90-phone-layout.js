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

