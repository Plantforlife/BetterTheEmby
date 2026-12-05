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

