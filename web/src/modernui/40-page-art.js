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

