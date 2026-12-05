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

