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

