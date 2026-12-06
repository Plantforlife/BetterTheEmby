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
            // Album Tint colours the page from the same picture, as it does an album's; the blurred picture only without it
            var tint = window.AlbumTint && window.AlbumTint.enabled && window.AlbumTint.enabled();
            setPageBg(pic && !tint ? imgUrl(pic.id, 'Primary', pic.tag, 240, 60) : null, 'item');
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
        // where the biography came from (the album count and genres are on the page already)
        var facts = el('div', 'mui-about-facts');
        var ne = item.ProviderIds && (item.ProviderIds.NetEaseArtist || item.ProviderIds.neteaseartist);
        if (ne) {
            var link = el('a', 'mui-about-src', L('来自网易云音乐', 'From NetEase Cloud Music'));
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

