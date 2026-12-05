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
