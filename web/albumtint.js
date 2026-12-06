/*
 * Album Tint for Emby Web — Apple-Music-style background that follows the album art.
 * Part of BetterTheEmby (injected by its server plugin). Kill switch for one browser:
 *   localStorage.setItem('albumtint.disabled', '1')  (AlbumTint.disable() / AlbumTint.enable())
 */
(function () {
    'use strict';
    if (window.AlbumTint) return;

    var FADE_MS = 900;
    var BAR_FADE_MS = 260; // now-playing bar show/hide
    // cover corners like Apple Music: ~3% of the art, but kept to a small fixed range (about 8px on the
    // album page, capped at 10px on the big player cover) instead of growing with the size
    var RADIUS_MIN = 6, RADIUS_PCT = 3, RADIUS_MAX = 10;
    function coverRadius(width) { return Math.min(RADIUS_MAX, Math.max(RADIUS_MIN, width * RADIUS_PCT / 100)); }
    var DISABLED_KEY = 'albumtint.disabled';
    var STYLE = [
        '#albumtint-bg{position:fixed;inset:0;pointer-events:none;contain:strict}',
        '#albumtint-bg>div{position:absolute;inset:0;opacity:0;transition:opacity ' + FADE_MS + 'ms ease;will-change:opacity}',
        '#albumtint-bg>div.albumtint-on{opacity:1}',
        // the player's moving background (flowFrame), over the cover's gradient
        '#albumtint-flow{position:absolute;inset:0;width:100%;height:100%;opacity:0;transition:opacity ' + FADE_MS + 'ms ease}',
        'html.albumtint-osd #albumtint-flow.albumtint-on{opacity:1}',
        // the canvas draws the player cover's halo itself (flowHalo): two big soft box-shadows showed rings of 8-bit steps
        'html.albumtint-osd.albumtint-flowglow .view-videoosd-videoosd .albumtint-cover{box-shadow:0 0 0 1px rgba(255,255,255,.08)!important;transition:none!important}',
        // film grain over the player's background (grainTile): a grey noise tile at one texel to a screen pixel, blended
        // with overlay so it leaves the colours as they are on average; ten jumps a second, still with reduced motion.
        // It also breaks up the 8-bit steps of the dark gradients, which the upscaled canvas can't dither itself.
        '#albumtint-grain{position:absolute;inset:-160px;z-index:1;opacity:0;mix-blend-mode:overlay;background-repeat:repeat;pointer-events:none;transition:opacity ' + FADE_MS + 'ms ease}',
        // its strength is a setting (GrainStrength 0-100: opacity .03 + .17 x strength; at 0 a still .03 against the bands)
        'html.albumtint-osd #albumtint-grain{opacity:var(--albumtint-grain,.064);animation:albumtint-grain 1s steps(1,end) infinite}',
        'html.albumtint-osd #albumtint-grain.albumtint-still{animation:none}',
        '@keyframes albumtint-grain{0%{transform:translate(0,0)}10%{transform:translate(-52px,32px)}20%{transform:translate(44px,-68px)}' +
            '30%{transform:translate(-92px,-12px)}40%{transform:translate(18px,84px)}50%{transform:translate(-34px,-102px)}60%{transform:translate(78px,46px)}' +
            '70%{transform:translate(-118px,62px)}80%{transform:translate(106px,-30px)}90%{transform:translate(-8px,-58px)}}',
        '@media (prefers-reduced-motion:reduce){html.albumtint-osd #albumtint-grain{animation:none}}',
        // the theme's flat background sits under our layer; header/footer/drawer get see-through tints
        'html.albumtint-page .backgroundContainer{background:transparent!important}',
        // Hide inherited artist art as soon as the album is known, including while its palette is loading.
        // Phone layout makes native backdrop children explicitly visible for Safari's bar handling. Hide the
        // drawing descendants as well, so that rule cannot reveal artist artwork over an album palette.
        'html.albumtint-music .backdropContainer,html.albumtint-music .backdropContainer *{visibility:hidden!important}',
        '@media(max-width:40em){html.mui.mui-phonelayout.albumtint-page{background-color:var(--albumtint-base,var(--mui-page))!important}}',
        'html.albumtint-page body{background:transparent}',
        'html.albumtint-page .skinHeader-withBackground,html.albumtint-page .skinHeader-blurred{background:transparent!important}',
        'html.albumtint-page .mainDrawer.drawer-docked{background:rgba(0,0,0,.18)!important}',
        // Emby slides the now-playing bar out (transform, 220ms) when the player opens and back in when you
        // leave; fade it instead. Emby adds .hide on transitionend, which the opacity transition fires as well.
        '.nowPlayingBar-footer{will-change:opacity}',
        '.nowPlayingBar-footer-transition{transition:opacity ' + BAR_FADE_MS + 'ms ease,background-color ' + FADE_MS + 'ms ease!important}',
        '.nowPlayingBar-hidden{transform:none!important;opacity:0;pointer-events:none}',
        // Emby paints the bar's backdrop on .appfooter, which would stay behind as a strip while the bar fades.
        // From 50em up the footer holds nothing but the bar, so the backdrop moves onto the bar itself and fades
        // with it (below 50em the footer also carries Emby's bottom tabs and keeps its own backdrop).
        'html.albumtint-osd .dialog.albumtint-settings.dialog-animated:not(.dialog-close){' +
            'animation:albumtint-settings-in 420ms cubic-bezier(.22,.8,.24,1) both!important}',
        'html.albumtint-osd .dialog.albumtint-settings.dialog-close{' +
            'animation:albumtint-settings-out 220ms ease-in both!important}',
        '@keyframes albumtint-settings-in{from{opacity:0;transform:translateY(16px)}to{opacity:1;transform:none}}',
        '@keyframes albumtint-settings-out{from{opacity:1;transform:none}to{opacity:0;transform:translateY(12px)}}',
        // cover: one radius for image, frame and glow; an even halo all around in the album's light tone
        'html{--albumtint-radius:clamp(' + RADIUS_MIN + 'px,' + RADIUS_PCT + '%,' + RADIUS_MAX + 'px)}',
        // Emby clips around the cover (contain:paint on the card, overflow:hidden on the containers flush
        // with its top edge), which cut the glow into a square. Unclip the card; give the containers room
        // with padding + an equal negative margin so the layout stays put.
        'html.albumtint-page .osdRemoteControlImageCard,html.albumtint-page .osdRemoteControlImageCardBox,' +
            'html.albumtint-page .detailImageContainerCard,html.albumtint-page .detailImageContainerCard-cardBox' +
            '{contain:none!important;overflow:visible!important;background:transparent!important;box-shadow:none!important;border:0!important;outline:0!important}',
        'html.albumtint-osd .osdPosterContainer{padding-top:64px!important;padding-bottom:64px!important;margin-top:-64px!important;margin-bottom:-64px!important}',
        // the cover crosses the container's side edge while the desktop player re-centres around a panel
        'html.albumtint-osd .albumtint-panel-moving .osdPosterContainer{overflow:visible!important}',
        'html.albumtint-page .topDetailsMain{padding-top:64px!important;margin-top:-64px!important}',
        'html.albumtint-page .albumtint-cover{border-radius:var(--albumtint-radius)!important;overflow:hidden!important;background:transparent!important;' +
            'box-shadow:0 0 0 1px rgba(255,255,255,.08),0 0 22px 0 var(--albumtint-glow,rgba(255,255,255,.17)),' +
            '0 0 56px 8px var(--albumtint-glow-soft,rgba(255,255,255,.08))!important;transition:box-shadow ' + FADE_MS + 'ms ease}',
        'html.albumtint-page .albumtint-cover img{border-radius:inherit!important;box-shadow:none!important}',
        // Apple's hairline edge on the art itself
        'html.albumtint-page .albumtint-cover::after{content:"";position:absolute;inset:0;border-radius:inherit;pointer-events:none;' +
            'box-shadow:inset 0 0 0 1px rgba(255,255,255,.14)}',
        // lyrics: soft fade at both edges, distance-based blur, glowing current line, our own eased scroll
        'html.albumtint-osd .lyricsScroller{scroll-behavior:auto!important;' +
            '-webkit-mask-image:linear-gradient(to bottom,transparent 0,#000 var(--albumtint-fade-top,18%),#000 70%,transparent 100%);' +
            'mask-image:linear-gradient(to bottom,transparent 0,#000 var(--albumtint-fade-top,18%),#000 70%,transparent 100%)}',
        // lyrics start at the top; the current line moves down until it reaches the optical middle (a bit
        // above center, like mature players), then the list
        // follows it. Room below the last line lets the ending lines reach the middle too.
        'html.albumtint-osd .osdLyricsItemsContainer{padding-bottom:50vh!important}',
        'html.albumtint-osd .lyricsItem{font-size:225%;font-weight:700;line-height:1.22;margin:.12em 0}',
        'html.albumtint-osd .lyricsItem .listItemBodyText{overflow:visible!important;color:rgba(255,255,255,.34);' +
            'filter:blur(calc(var(--albumtint-d,3) * var(--albumtint-d,3) * .32px));transform-origin:var(--lyrics-transform-origin);' +
            'transition:transform .7s cubic-bezier(.2,.8,.2,1),filter .7s ease,color .7s ease,text-shadow .7s ease}',
        'html.albumtint-osd .lyricsItem-selected .listItemBodyText,html.albumtint-osd .lyricsItem.albumtint-cur .listItemBodyText{color:#fff;filter:none;transform:scale(1.09);' +
            // contour glow, as mature lyric players do it (Spicy Lyrics / am-lyrics use a ~4-5px glow that hugs the
            // glyphs): a tight white rim plus a small halo in the album's hue
            'text-shadow:0 0 3px rgba(255,255,255,.6),0 0 10px var(--albumtint-lyric-glow,rgba(255,255,255,.3))}',
        // hover lights up the whole line group (set by script), instead of Emby's per-row box: quickly on, slowly off
        'html.albumtint-osd .lyricsScroller.albumtint-manual .listItemBodyText,html.albumtint-osd .lyricsItem.albumtint-hov .listItemBodyText{filter:none}',
        'html.albumtint-osd .lyricsItem.albumtint-hov .listItemBodyText{color:rgba(255,255,255,.8);' +
            'transition:transform .7s cubic-bezier(.2,.8,.2,1),filter .22s ease,color .22s ease,text-shadow .7s ease}',
        'html.albumtint-osd .lyricsItem-selected.albumtint-hov .listItemBodyText,html.albumtint-osd .lyricsItem.albumtint-cur.albumtint-hov .listItemBodyText{color:#fff}',
        'html.albumtint-osd .lyricsItem .listItem-content::before{display:none!important}',
        // fixed side padding, so lines of different sizes stay left-aligned (Emby uses ch units)
        'html.albumtint-osd .lyricsItem .listItem-content{padding-inline:14px!important}',
        // bilingual LRC: lines sharing a timestamp form one group (original + translation), NetEase style
        'html.albumtint-osd .lyricsItem.albumtint-lead{margin-top:.34em;margin-bottom:0}',
        'html.albumtint-osd .lyricsItem.albumtint-lead .listItem-content{padding-bottom:0!important}',
        'html.albumtint-osd .lyricsItem.albumtint-sub{font-size:160%;font-weight:600;line-height:1.15;margin-top:-.25em;margin-bottom:.34em}',
        'html.albumtint-osd .lyricsItem.albumtint-sub .listItem-content{padding-top:0!important}',
        // Keep the desktop lyric scale; on a phone leave enough room for a whole phrase and its translation.
        '@media(max-width:40em){' +
            'html.albumtint-osd .lyricsItem{font-size:clamp(1.125rem,5.6vw,1.5rem);line-height:1.4}' +
            'html.albumtint-osd .lyricsItem.albumtint-sub{font-size:clamp(.875rem,3.8vw,1rem);line-height:1.4}' +
            'html.albumtint-osd .lyricsItem-selected .listItemBodyText,html.albumtint-osd .lyricsItem.albumtint-cur .listItemBodyText{transform:scale(1.04)}' +
        '}',
        'html.albumtint-osd .lyricsItem,html.albumtint-osd .lyricsItem:hover,html.albumtint-osd .lyricsItem:focus,' +
            'html.albumtint-osd .lyricsItem .listItem-content{background:transparent!important;box-shadow:none!important}',
        // every line is a "play from here" button (Emby seeks on click). A plate slides under the line the pointer is
        // on (while a finger scrolls: the line at the anchor) and shows the time that line starts at.
        'html.albumtint-osd .lyricsItem{cursor:pointer}',
        'html.albumtint-osd .lyricsScroller{scrollbar-width:none}',
        'html.albumtint-osd .lyricsScroller::-webkit-scrollbar{display:none}',
        '.albumtint-lslider{position:relative;isolation:isolate}',
        '.albumtint-lhl{position:absolute;left:0;top:0;z-index:-1;pointer-events:none;opacity:0;' +
            'transition:transform .34s cubic-bezier(.22,.8,.24,1),width .34s cubic-bezier(.22,.8,.24,1),height .34s cubic-bezier(.22,.8,.24,1),opacity .2s ease}',
        '.albumtint-lhl.albumtint-lhl-on{opacity:1}',
        '.albumtint-lhl::before{content:"";position:absolute;inset:0;border-radius:14px;background:rgba(255,255,255,.075);' +
            'box-shadow:inset 0 0 0 1px rgba(255,255,255,.05);transition:background-color .18s ease,transform .18s ease}',
        '.albumtint-lhl.albumtint-lhl-press::before{background:rgba(255,255,255,.13);transform:scale(.985)}',
        '.albumtint-lhl.albumtint-lhl-tap::before{animation:albumtint-lhl-tap .5s ease-out}',
        '@keyframes albumtint-lhl-tap{from{background:rgba(255,255,255,.22);transform:scale(.975)}to{background:rgba(255,255,255,.075);transform:none}}',
        '.albumtint-lhl-time{position:absolute;right:10px;top:50%;transform:translateY(-50%);display:flex;align-items:center;gap:1px;' +
            'padding:3px 9px 3px 5px;border-radius:999px;background:rgba(255,255,255,.12);color:rgba(255,255,255,.85);' +
            'font-size:13px;font-weight:600;line-height:1;font-variant-numeric:tabular-nums;letter-spacing:.02em;white-space:nowrap}',
        '.albumtint-lhl-time .md-icon{font-size:17px}',
        // the hover overlay is a sibling of the cover, not a child: give it the same corners, no gray wash
        'html.albumtint-page .osdRemoteControlImageCardBox .cardOverlayContainer,html.albumtint-page .detailImageContainerCard-cardBox .cardOverlayContainer' +
            '{border-radius:var(--albumtint-radius)!important;overflow:hidden!important;background:linear-gradient(to bottom,transparent 55%,rgba(0,0,0,.38))!important}',
        // page <-> player transition: a copy of the cover flies between the two positions
        'html.albumtint-hide-osdcover .osdRemoteControlImageCardContent,html.albumtint-hide-pagecover .view-item-item .detailImage,' +
            'html.albumtint-hide-barcover .nowPlayingBarImage{visibility:hidden!important}',
        '.albumtint-fly{position:fixed;z-index:100000;pointer-events:none;background:center/cover no-repeat;' +
            'box-shadow:0 0 0 1px rgba(255,255,255,.08),0 0 22px 0 var(--albumtint-glow,rgba(255,255,255,.17)),0 0 56px 8px var(--albumtint-glow-soft,rgba(255,255,255,.08))}'
    ].join('\n');

    // ---------- color helpers ----------
    function rgbToHsl(r, g, b) {
        r /= 255; g /= 255; b /= 255;
        var max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, h = 0, s = 0;
        if (max !== min) {
            var d = max - min;
            s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
            if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
            else if (max === g) h = (b - r) / d + 2;
            else h = (r - g) / d + 4;
            h *= 60;
        }
        return { h: h, s: s, l: l };
    }
    function hsl(c, a) {
        var s = 'hsl' + (a == null ? '(' : 'a(') + c.h.toFixed(1) + ',' + (c.s * 100).toFixed(1) + '%,' + (c.l * 100).toFixed(1) + '%';
        return s + (a == null ? ')' : ',' + a + ')');
    }
    function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
    function hueDist(a, b) { var d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; }

    // Dominant colors: bucket pixels (4 bits/channel), merge near buckets, score by population and chroma.
    function extract(img) {
        var N = 64, canvas = document.createElement('canvas');
        canvas.width = canvas.height = N;
        var ctx = canvas.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(img, 0, 0, N, N);
        var data = ctx.getImageData(0, 0, N, N).data, buckets = {}, total = 0;
        for (var i = 0; i < data.length; i += 4) {
            if (data[i + 3] < 200) continue;
            var r = data[i], g = data[i + 1], b = data[i + 2];
            var key = (r >> 4) << 8 | (g >> 4) << 4 | (b >> 4);
            var k = buckets[key] || (buckets[key] = { n: 0, r: 0, g: 0, b: 0 });
            k.n++; k.r += r; k.g += g; k.b += b; total++;
        }
        var list = Object.keys(buckets).map(function (key) {
            var k = buckets[key];
            return { n: k.n, r: k.r / k.n, g: k.g / k.n, b: k.b / k.n };
        }).sort(function (a, b) { return b.n - a.n; });

        var clusters = [];
        list.forEach(function (c) {
            for (var j = 0; j < clusters.length; j++) {
                var m = clusters[j], dr = m.r - c.r, dg = m.g - c.g, db = m.b - c.b;
                if (dr * dr + dg * dg + db * db < 42 * 42) {
                    var n = m.n + c.n;
                    m.r = (m.r * m.n + c.r * c.n) / n; m.g = (m.g * m.n + c.g * c.n) / n; m.b = (m.b * m.n + c.b * c.n) / n; m.n = n;
                    return;
                }
            }
            clusters.push({ n: c.n, r: c.r, g: c.g, b: c.b });
        });
        clusters.forEach(function (c) {
            c.hsl = rgbToHsl(c.r, c.g, c.b);
            var chroma = c.hsl.s * (1 - Math.abs(2 * c.hsl.l - 1));
            // near-white / near-black areas (paper, line art) count, but much less than real color
            c.score = (c.n / total) * (0.15 + chroma * 2.2);
        });
        clusters.sort(function (a, b) { return b.score - a.score; });

        var picked = [];
        for (var x = 0; x < clusters.length && picked.length < 5; x++) {
            var c = clusters[x];
            // the fourth and fifth (only for the moving background) have to cover more of the cover
            if (c.n / total < (picked.length < 3 ? 0.015 : 0.04)) continue;
            var distinct = picked.every(function (p) {
                return hueDist(p.hsl.h, c.hsl.h) > 22 || Math.abs(p.hsl.l - c.hsl.l) > 0.22 || Math.abs(p.hsl.s - c.hsl.s) > 0.35;
            });
            if (distinct) picked.push(c);
        }
        if (!picked.length) picked.push(clusters[0] || { hsl: { h: 0, s: 0, l: 0.2 } });
        while (picked.length < 3) picked.push(picked[picked.length - 1]);
        return picked.map(function (c) { return c.hsl; });
    }

    // Map art colors to a dark, readable Apple-Music-like scheme (white text stays readable).
    function buildScheme(colors) {
        function deep(c, lBase, lSpan, sMax) {
            var s = c.s < 0.08 ? c.s : clamp(c.s * 0.9 + 0.1, 0, sMax);
            return { h: c.h, s: s, l: clamp(lBase + c.l * lSpan, 0.06, 0.36) };
        }
        var main = deep(colors[0], 0.13, 0.13, 0.7);
        var second = deep(colors[1], 0.12, 0.16, 0.7);
        var third = deep(colors[2], 0.10, 0.14, 0.65);
        var glow = { h: main.h, s: main.s, l: clamp(main.l + 0.09, 0, 0.42) };
        var floor = { h: main.h, s: main.s * 0.8, l: clamp(main.l * 0.45, 0.04, 0.12) };
        var vivid = colors.slice(0, 3).sort(function (a, b) { return b.s - a.s; })[0];
        var accent = vivid.s < 0.15 ? { h: 0, s: 0, l: 0.85 } : { h: vivid.h, s: clamp(vivid.s, 0.45, 0.85), l: 0.72 };
        var white = colors[0].s < 0.12, light = colors[0].l > 0.75, hue = { h: colors[0].h, s: clamp(colors[0].s, 0.35, 0.7) };
        return {
            main: main,
            // the halo's two layers as numbers (rgb + alpha), for the canvas
            glowN: white ? [1, 1, 1, light ? 0.11 : 0.17] : hslToRgb({ h: hue.h, s: hue.s, l: 0.78 }).concat(0.26),
            glowSoftN: white ? [1, 1, 1, light ? 0.06 : 0.08] : hslToRgb({ h: hue.h, s: hue.s, l: 0.72 }).concat(0.12),
            background: [
                'radial-gradient(110% 80% at 12% 0%,' + hsl(glow, 0.95) + ' 0%,' + hsl(glow, 0) + ' 62%)',
                'radial-gradient(90% 70% at 92% 18%,' + hsl(second, 0.85) + ' 0%,' + hsl(second, 0) + ' 60%)',
                'radial-gradient(120% 90% at 45% 112%,' + hsl(third, 0.8) + ' 0%,' + hsl(third, 0) + ' 62%)',
                'linear-gradient(180deg,' + hsl(main) + ' 0%,' + hsl(floor) + ' 100%)'
            ].join(','),
            // the halo around the cover: soft and spread out; a white cover glows a lot by itself, so even less
            glow: colors[0].s < 0.12 ? (colors[0].l > 0.75 ? 'rgba(255,255,255,.11)' : 'rgba(255,255,255,.17)') : hsl({ h: colors[0].h, s: clamp(colors[0].s, 0.35, 0.7), l: 0.78 }, 0.26),
            glowSoft: colors[0].s < 0.12 ? (colors[0].l > 0.75 ? 'rgba(255,255,255,.06)' : 'rgba(255,255,255,.08)') : hsl({ h: colors[0].h, s: clamp(colors[0].s, 0.35, 0.7), l: 0.72 }, 0.12),
            lyricGlow: colors[0].s < 0.12 ? 'rgba(255,255,255,.3)' : hsl({ h: colors[0].h, s: clamp(colors[0].s, 0.45, 0.7), l: 0.85 }, 0.45),
            flow: flowPalette(colors),
            accent: hsl(accent)
        };
    }

    function hslToRgb(c) {
        var h = c.h / 360, s = c.s, l = c.l;
        if (!s) return [l, l, l];
        var q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
        function f(t) { t = (t + 1) % 1; return t < 1 / 6 ? p + (q - p) * 6 * t : t < 0.5 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p; }
        return [f(h + 1 / 3), f(h), f(h - 1 / 3)];
    }
    // the player's moving background: five of the cover's colours, deep enough for white text (missing ones repeat
    // the first ones a little lighter or darker)
    function flowPalette(colors) {
        var out = [];
        for (var i = 0; i < 5; i++) {
            var c = colors[i] || colors[i % colors.length], extra = !colors[i];
            var s = c.s < 0.08 ? c.s : clamp(c.s * 0.85 + 0.08, 0, 0.62);
            var l = clamp(0.13 + c.l * 0.24 + (extra ? (i % 2 ? -0.06 : 0.05) : 0), 0.08, 0.36);
            out.push(hslToRgb({ h: c.h, s: s, l: l }));
        }
        return out;
    }

    // ---------- image loading (cached per URL) ----------
    var schemeCache = {};
    function loadImage(url, cors) {
        return new Promise(function (resolve, reject) {
            var img = new Image();
            if (cors) img.crossOrigin = 'anonymous';
            img.decoding = 'async';
            img.onload = function () { resolve(img); };
            img.onerror = reject;
            img.src = url;
        });
    }
    function schemeFor(url) {
        if (schemeCache[url]) return schemeCache[url];
        var p = loadImage(url, true).catch(function () { return loadImage(url, false); })
            .then(function (img) { return buildScheme(extract(img)); });
        p.catch(function () { delete schemeCache[url]; });
        return (schemeCache[url] = p);
    }

    // ---------- Emby glue ----------
    function api() { return window.ApiClient; }
    var itemCache = {};
    function getItem(id) {
        var a = api();
        if (!a || !a.getCurrentUserId()) return Promise.reject(new Error('no session'));
        var view = document.querySelector('.itemView:not(.hide)'), controller = view && view.controller;
        if (controller && controller.params && String(controller.params.id) === String(id) && controller.dataPromise) {
            return controller.dataPromise.then(function () {
                var item = controller.currentItem;
                if (item && String(item.Id) === String(id)) return item;
                return a.getItem(a.getCurrentUserId(), id);
            });
        }
        var key = (a.serverId() || '') + '|' + a.getCurrentUserId() + '|' + id;
        if (!itemCache[key]) {
            var p = itemCache[key] = a.getItem(a.getCurrentUserId(), id);
            p.catch(function () { if (itemCache[key] === p) delete itemCache[key]; });
        }
        return itemCache[key];
    }
    // Album art URL for an album or a track (falls back to the track's own art).
    function artUrl(item) {
        var a = api(), id, tag;
        if (!item || !a) return null;
        if (item.Type === 'MusicAlbum' && item.ImageTags && item.ImageTags.Primary) { id = item.Id; tag = item.ImageTags.Primary; }
        else if (item.AlbumId && item.AlbumPrimaryImageTag) { id = item.AlbumId; tag = item.AlbumPrimaryImageTag; }
        else if (item.ImageTags && item.ImageTags.Primary) { id = item.Id; tag = item.ImageTags.Primary; }
        else if (item.PrimaryImageItemId && item.PrimaryImageTag) { id = item.PrimaryImageItemId; tag = item.PrimaryImageTag; }
        if (!id) return null;
        // getImageUrl scales widths by devicePixelRatio and can rewrite quality. Palette extraction needs the
        // same pixels on every screen, rather than a different compressed image on a high-DPI phone.
        return a.getUrl('Items/' + id + '/Images/Primary', { tag: tag, maxWidth: 160, quality: 90 });
    }

    function artistArt(item) {
        var own = artUrl(item), a = api();
        if (own || !a) return Promise.resolve(own);
        return Promise.resolve(a.getItems(a.getCurrentUserId(), {
            AlbumArtistIds: item.Id, IncludeItemTypes: 'MusicAlbum', Recursive: true, SortBy: 'ProductionYear,SortName',
            SortOrder: 'Descending', Limit: 1, EnableImageTypes: 'Primary', ImageTypeLimit: 1
        })).then(function (res) { return artUrl((res.Items || [])[0]); }, function () { return null; });
    }

    function routeInfo() {
        var h = location.hash || '';
        var q = h.indexOf('?') >= 0 ? h.slice(h.indexOf('?') + 1) : '';
        var params = {};
        q.split('&').forEach(function (kv) {
            var i = kv.indexOf('=');
            if (i > 0) params[decodeURIComponent(kv.slice(0, i))] = decodeURIComponent(kv.slice(i + 1));
        });
        return { path: h.replace(/^#!?\/?/, '').split('?')[0].toLowerCase(), id: params.id };
    }

    var pm = null, events = null, playingUrl = null;
    function playingAudioItem() {
        try {
            if (!pm || !pm.isPlayingAudio()) return null;
            var item = pm.currentItem(pm.getCurrentPlayer());
            return item && (item.MediaType === 'Audio' || item.Type === 'Audio') ? item : null;
        } catch (e) { return null; }
    }

    // ---------- applying ----------
    var root = document.documentElement, layers = null, front = 0, pageToken = 0, pageUrl = null;
    var VARS = ['--background-hue', '--background-saturation', '--background-lightness', '--theme-accent-text-color', '--albumtint-glow', '--albumtint-glow-soft',
        '--albumtint-lyric-glow', '--albumtint-base'];

    function ensureDom() {
        if (layers && layers[0].isConnected) return true;
        var anchor = document.querySelector('.backgroundContainer');
        if (!anchor) return false;
        var host = document.getElementById('albumtint-bg');
        if (!host) {
            host = document.createElement('div');
            host.id = 'albumtint-bg';
            host.innerHTML = '<div></div><div></div>';
            anchor.parentNode.insertBefore(host, anchor.nextSibling);
        }
        layers = [host.children[0], host.children[1]];
        if (!document.getElementById('albumtint-grain')) {
            var grain = document.createElement('div'), tile = grainTile();
            grain.id = 'albumtint-grain';
            grain.setAttribute('aria-hidden', 'true');
            grain.style.setProperty('--albumtint-grain', (0.03 + 0.0017 * GRAIN).toFixed(3));
            if (!GRAIN) grain.classList.add('albumtint-still');
            if (tile) {
                grain.style.backgroundImage = 'url(' + tile + ')';
                grain.style.backgroundSize = (256 / (window.devicePixelRatio || 1)) + 'px';
            }
            host.appendChild(grain);
        }
        return true;
    }

    var GRAIN = (function () {
        var s = window.BetterTheEmbySettings || {}, v = s.grainStrength == null ? 20 : Number(s.grainStrength);
        return isFinite(v) ? Math.max(0, Math.min(100, v)) : 20;
    })();
    // a 256 px tile of grey noise around the middle (a sum of three randoms, so most of it stays close)
    var grainUrl = null;
    function grainTile() {
        if (grainUrl !== null) return grainUrl;
        try {
            var n = 256, c = document.createElement('canvas'), x = c.getContext('2d');
            c.width = c.height = n;
            var img = x.createImageData(n, n), d = img.data;
            for (var i = 0; i < d.length; i += 4) {
                d[i] = d[i + 1] = d[i + 2] = 128 + (Math.random() + Math.random() + Math.random() - 1.5) * 70;
                d[i + 3] = 255;
            }
            x.putImageData(img, 0, 0);
            grainUrl = c.toDataURL('image/png');
        } catch (e) { grainUrl = ''; }
        return grainUrl;
    }

    function setPage(url) {
        root.classList.toggle('albumtint-music', !!url);
        if (url === pageUrl) return;
        pageUrl = url;
        var token = ++pageToken;
        setEnhancer(!!url);
        if (!url) {
            root.classList.remove('albumtint-page');
            VARS.forEach(function (v) { root.style.removeProperty(v); });
            if (layers) layers.forEach(function (l) { l.classList.remove('albumtint-on'); });
            return;
        }
        schemeFor(url).then(function (s) {
            if (token !== pageToken || !ensureDom()) return;
            var next = layers[1 - front];
            next.style.background = s.background;
            next.classList.add('albumtint-on');
            layers[front].classList.remove('albumtint-on');
            front = 1 - front;
            root.style.setProperty('--background-hue', s.main.h.toFixed(1));
            root.style.setProperty('--background-saturation', (s.main.s * 60).toFixed(1) + '%');
            root.style.setProperty('--background-lightness', (s.main.l * 100 * 0.8).toFixed(1) + '%');
            root.style.setProperty('--theme-accent-text-color', s.accent);
            root.style.setProperty('--albumtint-glow', s.glow);
            root.style.setProperty('--albumtint-glow-soft', s.glowSoft);
            root.style.setProperty('--albumtint-lyric-glow', s.lyricGlow);
            // Mobile art fades into the document at Safari's bars. Use the palette's real base there, rather
            // than the darker, desaturated theme tint used for Emby's controls.
            root.style.setProperty('--albumtint-base', hsl(s.main));
            root.classList.add('albumtint-page');
        }, function (e) {
            if (token === pageToken) { setPage(null); console.warn('[AlbumTint]', e); }
        });
    }

    // Music uses its cover palette, never the parent artist's backdrop. Hook the native backdrop decision
    // too, so the unused full-screen image is not fetched or briefly painted before Album Tint updates.
    var backdropHooked = false;
    function hookBackdrop() {
        if (backdropHooked || !window.Emby || typeof Emby.importModule !== 'function') return;
        backdropHooked = true;
        Emby.importModule('./modules/backdrop/backdrop.js').then(function (m) {
            var bg = m.default || m, get = bg.getBackdropsFromOptions, set = bg.setBackdrops;
            function music(items) {
                return !isDisabled() && items && items.length && items.every(function (it) {
                    return (it.Type === 'MusicAlbum' || it.Type === 'MusicArtist' || (it.Type === 'Audio' && it.MediaType === 'Audio')) && artUrl(it);
                });
            }
            bg.getBackdropsFromOptions = function (items, options) {
                return music(items) ? [] : get.apply(this, arguments);
            };
            bg.setBackdrops = function (items, options) {
                if (music(items)) { setPage(artUrl(items[0])); return set.call(this, [], options); }
                return set.apply(this, arguments);
            };
        }, function () { backdropHooked = false; });
    }

    // ---------- cover halo + Apple-Music-style lyrics ----------
    var COVERS = [
        ['.view-videoosd-videoosd:not(.hide) .osdRemoteControlImageCardBox', '.osdRemoteControlImageCardContent'],
        ['.view-item-item:not(.hide) .detailImageContainerCard-cardBox', '.detailImage']
    ];
    var LYRIC_ANCHOR = 0.42, GLIDE_MS = 750, MANUAL_MS = 3000;
    // the seek plate: room around the text (vertically it stays inside the row's own padding), gap before the time
    var PLATE_PAD_X = 12, PLATE_PAD_Y = 4, PLATE_GAP = 10;
    var enhanceTimer = 0;

    function setEnhancer(on) {
        if (on && !enhanceTimer) { enhanceTimer = setInterval(enhance, 300); enhance(); }
        else if (!on && enhanceTimer) { clearInterval(enhanceTimer); enhanceTimer = 0; }
    }
    function enhance() {
        COVERS.forEach(function (c) {
            var box = document.querySelector(c[0]);
            if (box) decorateCover(box, box.querySelector(c[1]));
        });
        var list = document.querySelector('.view-videoosd-videoosd:not(.hide) .osdLyricsItemsContainer');
        if (list) { pluginLyrics(list); enhanceLyrics(list); }
        rememberCovers();
    }

    function decorateCover(box, content) {
        if (content) content.classList.add('albumtint-cover');
    }

    // ---------- the plugin's own lyrics ----------
    // Emby shows lyrics in the player only with Emby Premiere; without it the lyrics list holds two lines asking for it
    // (no timings), and with a song Emby found no lyrics for it stays empty. Then the lines come from the plugin
    // instead: its own endpoint (Lyrics.cs) reads the .lrc file beside the song or the lyrics tag in it. They go into
    // the same list as Emby's own, so Emby times, highlights and scrolls them, a click seeks, and the styling here
    // applies. Emby's lyrics always come first, and Emby's licensing is left as it is.
    var PLUGIN_LYRICS = (window.BetterTheEmbySettings || {}).pluginLyrics !== false;
    var pluginLyricsCache = {};
    function pluginLyricsFor(id) {
        var a = api();
        if (!a || !id) return Promise.resolve(null);
        var key = (a.serverId() || '') + '|' + a.getCurrentUserId() + '|' + id;
        if (!pluginLyricsCache[key]) {
            pluginLyricsCache[key] = a.getJSON(a.getUrl('BetterTheEmby/Lyrics/' + id)).then(function (r) {
                return r && r.Lines && r.Lines.length ? r.Lines : null;
            }, function () { delete pluginLyricsCache[key]; return null; });
        }
        return pluginLyricsCache[key];
    }
    // Emby's list without lyrics: nothing, or only lines without a time (the request for Premiere)
    function noEmbyLyrics(items) {
        return !items || !items.length || (items.length <= 2 && items.every(function (it) { return it.StartPositionTicks == null; }));
    }
    function pluginLyrics(list) {
        if (!PLUGIN_LYRICS || list.__albumtintOwn || typeof list.fetchData !== 'function') return;
        list.__albumtintOwn = true;
        var fetch = list.fetchData;
        list.fetchData = function () {
            return Promise.resolve(fetch.apply(this, arguments)).then(function (res) {
                var items = res && res.Items;
                if (!noEmbyLyrics(items)) return res;
                // Emby names its lines after the song (id_lyrics_n); with none, the song playing now
                var m = items && items[0] && /^(.+)_lyrics_\d+$/.exec(items[0].Id || ''), cur = playingAudioItem();
                var id = m ? m[1] : cur && cur.Id, a = api();
                return pluginLyricsFor(id).then(function (lines) {
                    if (!lines) return res;
                    var serverId = (items && items[0] && items[0].ServerId) || (a && a.serverId());
                    var own = lines.map(function (l, i) {
                        var ev = { Id: id + '_lyrics_' + i, Type: 'LyricsLine', ServerId: serverId, Text: l.Text };
                        if (l.StartPositionTicks != null) ev.StartPositionTicks = l.StartPositionTicks;
                        return ev;
                    });
                    return { TotalRecordCount: own.length, Items: own };
                });
            });
        };
        // the list may already show Emby's request: load it again through the plugin
        var shown = list.items || (typeof list.getItems === 'function' ? list.getItems() : null);
        if (noEmbyLyrics(shown)) {
            if (typeof list.refreshItems === 'function') list.refreshItems();
            else if (typeof list.notifyRefreshNeeded === 'function') list.notifyRefreshNeeded(true);
        }
    }

    // checked while a song plays and when the lyrics are opened, with or without the cover's colours (a song without
    // art gets no styling, but still its lyrics)
    function ownLyricsCheck() {
        if (!PLUGIN_LYRICS || isDisabled()) return;
        var list = document.querySelector('.view-videoosd-videoosd:not(.hide) .osdLyricsItemsContainer');
        if (list) pluginLyrics(list);
    }
    function onLyricsToggle(e) {
        if (e.target && e.target.closest && e.target.closest('.btnLyrics')) { setTimeout(ownLyricsCheck, 300); setTimeout(ownLyricsCheck, 1200); }
    }

    function lyricItems(list) { return list.querySelectorAll('.lyricsItem'); }

    // Emby keeps the timed events on the items container; rows carry their index
    function ticksOf(list, el) {
        var row = list.items && list.items[+el.getAttribute('data-index')];
        return row && row.StartPositionTicks != null ? row.StartPositionTicks : null;
    }
    // the line plus its neighbours with the same timestamp (a translation line, a romanization line...)
    function groupOf(list, el) {
        var items = Array.prototype.slice.call(lyricItems(list)), i = items.indexOf(el), t = ticksOf(list, el);
        if (i < 0 || t == null) return [el];
        var a = i, b = i;
        while (a > 0 && ticksOf(list, items[a - 1]) === t) a--;
        while (b < items.length - 1 && ticksOf(list, items[b + 1]) === t) b++;
        return items.slice(a, b + 1);
    }

    // --albumtint-d = distance (in line groups) from the current group, drives the blur
    function markDistances(list) {
        if (list.__albumtintMarkQueued) return;
        list.__albumtintMarkQueued = true;
        setTimeout(function () {
            list.__albumtintMarkQueued = false;
            var items = lyricItems(list), groups = [], sel = -1, last;
            for (var i = 0; i < items.length; i++) {
                var t = ticksOf(list, items[i]);
                if (t == null || t !== last) groups.push([]);
                last = t;
                groups[groups.length - 1].push(items[i]);
                if (items[i].classList.contains('lyricsItem-selected')) sel = groups.length - 1;
            }
            groups.forEach(function (members, g) {
                var d = Math.min(sel < 0 ? g + 1 : Math.abs(g - sel), 4);
                members.forEach(function (el, k) {
                    el.classList.toggle('albumtint-lead', k === 0 && members.length > 1);
                    el.classList.toggle('albumtint-sub', k > 0);
                    el.classList.toggle('albumtint-cur', g === sel);
                    if (el.__albumtintD !== d) { el.__albumtintD = d; el.style.setProperty('--albumtint-d', d); }
                });
            });
        }, 16);
    }

    // els: the current line group; its middle goes to the anchor
    function glide(scroller, els, instant) {
        cancelAnimationFrame(scroller.__albumtintRaf);
        clearTimeout(scroller.__albumtintSettle);
        var sRect = scroller.getBoundingClientRect();
        var top = els[0].getBoundingClientRect().top, bottom = els[els.length - 1].getBoundingClientRect().bottom;
        var target = scroller.scrollTop + (top - sRect.top) + (bottom - top) / 2 - scroller.clientHeight * LYRIC_ANCHOR;
        target = clamp(target, 0, scroller.scrollHeight - scroller.clientHeight);
        var from = scroller.scrollTop, delta = target - from;
        function set(v) { scroller.scrollTop = v; if (scroller.__albumtintFade) scroller.__albumtintFade(); }
        scroller.__albumtintGlideEnd = 0;
        if (instant || document.hidden || Math.abs(delta) < 1) { set(target); return; }
        var t0 = performance.now();
        scroller.__albumtintGlideEnd = t0 + GLIDE_MS;
        function step(now) {
            var t = clamp((now - t0) / GLIDE_MS, 0, 1);
            var e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
            set(from + delta * e);
            if (t < 1) scroller.__albumtintRaf = requestAnimationFrame(step);
        }
        scroller.__albumtintRaf = requestAnimationFrame(step);
        // background tabs pause rAF; make sure we still end up on the line
        scroller.__albumtintSettle = setTimeout(function () {
            cancelAnimationFrame(scroller.__albumtintRaf);
            set(target);
        }, GLIDE_MS + 150);
    }

    // 1:19, or 1:02:05 past an hour
    function clock(ticks) {
        var s = Math.floor(ticks / 1e7), m = Math.floor(s / 60);
        s %= 60;
        return (m >= 60 ? Math.floor(m / 60) + ':' + ('0' + m % 60).slice(-2) : m) + ':' + ('0' + s).slice(-2);
    }

    function enhanceLyrics(list) {
        if (list.__albumtint) return;
        var scroller = list.closest('.lyricsScroller');
        if (!scroller) return;
        list.__albumtint = true;
        var manualUntil = 0, manualTimer = 0;
        // shown: the line group under the plate; mouse: the resting pointer; aiming: a finger is scrolling;
        // pending: a clicked group waiting to become the current one
        var plate = null, shown = null, mouse = null, aiming = false, pending = null, reaimTimer = 0, lastPointer = 'mouse';

        function current() { return list.querySelector('.lyricsItem-selected'); }
        function rowOf(t) { return t && t.closest ? t.closest('.lyricsItem') : null; }
        // the line under the pointer; in the margin between two lines, the nearer one (so the plate doesn't blink
        // off and on while the pointer crosses over); below the last line, none
        function rowAt(t, y) {
            var row = rowOf(t);
            if (row || t !== list) return row;
            var rows = lyricItems(list), best = null, bestD = 16;
            for (var i = 0; i < rows.length; i++) {
                var r = rows[i].getBoundingClientRect(), d = y < r.top ? r.top - y : y > r.bottom ? y - r.bottom : 0;
                if (d < bestD) { bestD = d; best = rows[i]; }
            }
            return best;
        }

        // Emby calls this whenever the current line changes; replace its native jump with an eased glide
        var original = list.scrollToIndex;
        list.scrollToIndex = function (index, options, focus) {
            var el = lyricItems(list)[index];
            if (!el) return original && original.apply(list, arguments);
            if (focus && el.focus) el.focus({ preventScroll: true });
            markDistances(list);
            if (pending) {
                // a clicked line is on its way: don't glide to the lines the seek passes on the way there
                if (pending.group.indexOf(el) < 0 && Date.now() < pending.until) return;
                pending = null;
            }
            if (Date.now() >= manualUntil) glide(scroller, groupOf(list, el));
        };

        function endManual() {
            manualUntil = 0;
            clearTimeout(manualTimer);
            scroller.classList.remove('albumtint-manual');
        }
        function onManual() {
            manualUntil = Date.now() + MANUAL_MS;
            cancelAnimationFrame(scroller.__albumtintRaf);
            clearTimeout(scroller.__albumtintSettle);
            scroller.__albumtintGlideEnd = 0;
            scroller.classList.add('albumtint-manual');
            clearTimeout(manualTimer);
            manualTimer = setTimeout(function () {
                scroller.classList.remove('albumtint-manual');
                if (aiming) { aiming = false; if (!mouse) setHover(null); }
                var el = current();
                if (el && list.isConnected) glide(scroller, groupOf(list, el));
            }, MANUAL_MS);
        }
        scroller.addEventListener('wheel', onManual, { passive: true });
        // a finger that scrolls the lyrics aims at the line at the anchor (a tap alone scrolls nothing, so it doesn't)
        scroller.addEventListener('touchstart', function () { aiming = true; onManual(); }, { passive: true });

        // no top fade while the first lines sit at the top; it grows in as the list starts to scroll
        function updateFade() {
            var pct = Math.min(18, scroller.scrollTop / Math.max(1, scroller.clientHeight) * 100);
            scroller.style.setProperty('--albumtint-fade-top', pct.toFixed(1) + '%');
        }
        scroller.__albumtintFade = updateFade;
        scroller.addEventListener('scroll', function () {
            updateFade();
            if (aiming) onManual(); // momentum keeps it in manual mode
            if (!reaimTimer) reaimTimer = setTimeout(reaim, 40);
        }, { passive: true });
        updateFade();

        // the plate lives in the scrolling content, behind the text, so it moves with the lines
        var slider = list.parentNode;
        if (slider && slider.nodeType === 1) {
            slider.classList.add('albumtint-lslider');
            plate = document.createElement('div');
            plate.className = 'albumtint-lhl';
            plate.innerHTML = '<span class="albumtint-lhl-time"><i class="md-icon">play_arrow</i><span></span></span>';
            plate.addEventListener('animationend', function () { plate.classList.remove('albumtint-lhl-tap'); });
            slider.appendChild(plate);
        }
        // around the group's text (not the whole row), with the group's start time at its end
        function placePlate(group) {
            if (!plate) return;
            var box = null;
            (group || []).forEach(function (row) {
                var t = row.querySelector('.listItemBodyText');
                if (!t || !t.firstChild) return;
                var range = document.createRange();
                range.selectNodeContents(t);
                var r = range.getBoundingClientRect();
                if (!r.width) return;
                box = box ? { l: Math.min(box.l, r.left), t: Math.min(box.t, r.top), r: Math.max(box.r, r.right), b: Math.max(box.b, r.bottom) }
                    : { l: r.left, t: r.top, r: r.right, b: r.bottom };
            });
            if (!box) { plate.classList.remove('albumtint-lhl-on'); shown = null; return; }
            shown = group;
            var ticks = ticksOf(list, group[0]), chip = plate.firstChild;
            chip.style.display = ticks == null ? 'none' : '';
            if (ticks != null) chip.lastChild.textContent = clock(ticks);
            var s = slider.getBoundingClientRect();
            var x = box.l - s.left - PLATE_PAD_X, y = box.t - s.top - PLATE_PAD_Y;
            var w = Math.min(box.r - box.l + 2 * PLATE_PAD_X + (ticks == null ? 0 : chip.offsetWidth + PLATE_GAP), s.width - x);
            var h = box.b - box.t + 2 * PLATE_PAD_Y;
            // coming back: appear in place (fade only), not slide over from wherever it was last
            var appear = !plate.classList.contains('albumtint-lhl-on');
            if (appear) plate.style.transition = 'opacity .2s ease';
            plate.style.transform = 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px)';
            plate.style.width = w.toFixed(1) + 'px';
            plate.style.height = h.toFixed(1) + 'px';
            if (appear) { void plate.offsetWidth; plate.style.transition = ''; }
            plate.classList.add('albumtint-lhl-on');
        }

        // hovering any line of a group highlights the whole group
        function setHover(el) {
            var on = el ? groupOf(list, el) : [];
            if (on.length && shown && on[0] === shown[0]) return;
            Array.prototype.forEach.call(list.querySelectorAll('.albumtint-hov'), function (x) {
                if (on.indexOf(x) < 0) x.classList.remove('albumtint-hov');
            });
            on.forEach(function (x) { x.classList.add('albumtint-hov'); });
            placePlate(on.length ? on : null);
        }
        function aimAtAnchor() {
            var y = scroller.getBoundingClientRect().top + scroller.clientHeight * LYRIC_ANCHOR, rows = lyricItems(list), best = null, bestD = Infinity;
            for (var i = 0; i < rows.length; i++) {
                var r = rows[i].getBoundingClientRect(), d = Math.abs((r.top + r.bottom) / 2 - y);
                if (d < bestD) { bestD = d; best = rows[i]; }
            }
            setHover(best);
        }
        // The pointer is on a line now. While a glide runs, the plate stays with its line (a clicked one, say) and
        // catches up with the pointer once the glide is over, instead of hopping over every line that slides by
        // (Chrome sends hover events for those too).
        function pointTo(t, y) {
            var wait = (scroller.__albumtintGlideEnd || 0) - performance.now();
            if (wait > 0) { clearTimeout(reaimTimer); reaimTimer = setTimeout(reaim, wait + 30); return; }
            setHover(rowAt(t, y));
        }
        // the lines moved under a resting pointer (wheel, glide) or a scrolling finger: aim again
        function reaim() {
            reaimTimer = 0;
            if (!list.isConnected) return;
            if (aiming) aimAtAnchor();
            else if (mouse) pointTo(document.elementFromPoint(mouse.x, mouse.y), mouse.y);
        }
        list.addEventListener('pointerover', function (e) {
            if (e.pointerType !== 'mouse') return;
            mouse = { x: e.clientX, y: e.clientY };
            if (!aiming) pointTo(e.target, e.clientY);
        });
        list.addEventListener('pointermove', function (e) {
            if (e.pointerType !== 'mouse') return;
            mouse = { x: e.clientX, y: e.clientY };
            if (e.target === list && !aiming) pointTo(list, e.clientY);
        }, { passive: true });
        list.addEventListener('pointerleave', function (e) {
            if (e.pointerType !== 'mouse') return;
            mouse = null;
            if (plate) plate.classList.remove('albumtint-lhl-press');
            if (!aiming) setHover(null);
        });
        list.addEventListener('pointerdown', function (e) {
            lastPointer = e.pointerType;
            var row = rowOf(e.target);
            if (plate && row && e.pointerType === 'mouse' && shown && shown.indexOf(row) >= 0) plate.classList.add('albumtint-lhl-press');
        });
        ['pointerup', 'pointercancel'].forEach(function (name) {
            list.addEventListener(name, function () { if (plate) plate.classList.remove('albumtint-lhl-press'); });
        });

        // Emby seeks on the click. The plate flashes, and the line glides to the middle as soon as it is current
        // (Emby itself doesn't scroll to the line that has focus, which a clicked line does).
        function followPending() {
            if (!pending) return;
            var c = current();
            if (c && pending.group.indexOf(c) >= 0) { var g = pending.group; pending = null; glide(scroller, g); }
            else if (Date.now() > pending.until) pending = null;
        }
        list.addEventListener('click', function (e) {
            var row = rowOf(e.target);
            if (!row || ticksOf(list, row) == null) return;
            aiming = false;
            endManual();
            setHover(row);
            if (plate) { plate.classList.remove('albumtint-lhl-tap'); void plate.offsetWidth; plate.classList.add('albumtint-lhl-tap'); }
            pending = { group: groupOf(list, row), until: Date.now() + 2500 };
            followPending();
            // a finger leaves no hover behind: let the plate go once it has flashed
            if (lastPointer !== 'mouse') setTimeout(function () { if (!mouse && !aiming) setHover(null); }, 700);
        });
        // a line that turns current grows; the plate follows once it has
        list.addEventListener('transitionend', function (e) {
            if (shown && e.propertyName === 'transform' && shown.some(function (r) { return r.contains(e.target); })) placePlate(shown);
        });

        new MutationObserver(function () {
            markDistances(list);
            followPending();
            if (shown && !shown[0].isConnected) { shown = null; pending = null; setHover(null); } // another song
        }).observe(list, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] });
        markDistances(list);
        var sel = current();
        if (sel) glide(scroller, groupOf(list, sel), true);
    }

    // ---------- album page / now-playing bar <-> full-screen player transition ----------
    var FLY_MS = 560, FLY_EASE = 'cubic-bezier(.22,.8,.24,1)';
    var reduceMotion = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
    var osdCover = null, pageCover = null, barSource = null, prevViewOsd = false;

    function boxOf(el) {
        var r = el && el.getBoundingClientRect();
        return r && r.width > 4 && r.height > 4 ? { left: r.left, top: r.top, width: r.width, height: r.height } : null;
    }
    function imageOf(el) {
        var img = el.querySelector('img');
        if (img && (img.currentSrc || img.src)) return img.currentSrc || img.src;
        var m = /url\(["']?([^"')]+)/.exec(getComputedStyle(el).backgroundImage || '');
        return m ? m[1] : '';
    }
    function cornerOf(el, box) {
        if (el.classList.contains('albumtint-cover')) return coverRadius(box.width);
        var v = getComputedStyle(el).borderTopLeftRadius;
        return /%$/.test(v) ? box.width * parseFloat(v) / 100 : parseFloat(v) || 0;
    }
    function snapshot(el) {
        var box = boxOf(el);
        return box && el.style.visibility !== 'hidden' ? { box: box, src: imageOf(el), radius: cornerOf(el, box), at: Date.now() } : null;
    }
    // called from the enhancer tick, so we know where the covers were right before a view switch
    function rememberCovers() {
        var osd = document.querySelector('.view-videoosd-videoosd:not(.hide) .albumtint-cover');
        var page = document.querySelector('.view-item-item:not(.hide) .albumtint-cover');
        if (osd) osdCover = snapshot(osd) || osdCover;
        if (page) pageCover = snapshot(page) || pageCover;
    }
    function isPlayingAlbumArt(src) {
        var item = playingAudioItem();
        return !!(item && src && item.AlbumId && src.indexOf('/Items/' + item.AlbumId + '/') >= 0);
    }

    // Fly a copy of the art from `from` to the element findTarget() returns. Everything happens without a
    // visible gap: the destination (and source) covers are hidden by classes on <html> in the same frame the
    // view switches, and the copy sits still on the source spot until the destination has been laid out.
    // Only one copy is ever in the air: navigating again mid-flight continues from where the copy is now.
    var activeFlight = null;
    function flight(from, hideClasses, findTarget) {
        if (reduceMotion) return;
        if (activeFlight) from = activeFlight.stop() || from;
        if (!from || !from.box) return;
        var srcs = from.srcs || [from.src].filter(Boolean);
        var now = { box: from.box, radius: from.radius };
        var ghost = document.createElement('div');
        ghost.className = 'albumtint-fly';
        place(ghost, now.box, now.radius);
        setImages(ghost, srcs);
        document.body.appendChild(ghost);
        hideClasses.forEach(function (c) { root.classList.add(c); });
        var finished = false, self;
        function done() {
            if (finished) return;
            finished = true;
            hideClasses.forEach(function (c) { root.classList.remove(c); });
            ghost.remove();
            if (activeFlight === self) activeFlight = null;
        }
        self = activeFlight = {
            // hand the current position over to the next flight and vanish in the same frame
            stop: function () {
                if (finished) return null;
                var state = { box: now.box, radius: now.radius, srcs: srcs };
                done();
                return state;
            }
        };
        waitFor(function () {
            var el = findTarget();
            return el && boxOf(el) ? el : null;
        }, function (first) {
            if (finished) return;
            var start = { box: now.box, radius: now.radius }, last = boxOf(first);
            var barRadius = first.classList.contains('nowPlayingBarImage') ? cornerOf(first, last) : null;
            // sharp destination art on top, the already-loaded source image underneath
            var src = imageOf(first);
            if (src && srcs.indexOf(src) < 0) srcs = [src].concat(srcs);
            setImages(ghost, srcs);
            // re-measure the destination every frame: the page may still be re-laying out (or swap the
            // element) while we fly, and the copy has to land exactly where the cover really is
            var t0 = performance.now();
            (function step(ts) {
                if (finished) return;
                var el = findTarget(), box = el && boxOf(el);
                if (box) last = box;
                var t = clamp(((ts || performance.now()) - t0) / FLY_MS, 0, 1), e = ease(t);
                var toRadius = barRadius != null ? barRadius : coverRadius(last.width);
                now = {
                    box: {
                        left: mix(start.box.left, last.left, e), top: mix(start.box.top, last.top, e),
                        width: mix(start.box.width, last.width, e), height: mix(start.box.height, last.height, e)
                    },
                    radius: mix(start.radius, toRadius, e)
                };
                place(ghost, now.box, now.radius);
                if (t < 1) requestAnimationFrame(step);
                else done();
            })();
            setTimeout(done, FLY_MS + 400);
        }, 600, function () {
            // the destination never showed up (navigated elsewhere, unusual layout): fade out instead of hanging
            if (finished) return;
            if (ghost.animate) ghost.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200, fill: 'forwards' });
            setTimeout(done, 220);
        });
        setTimeout(done, 600 + FLY_MS + 600);
    }
    function setImages(el, srcs) {
        el.style.backgroundImage = srcs.map(function (u) { return 'url("' + u.replace(/"/g, '%22') + '")'; }).join(',');
    }
    function mix(a, b, t) { return a + (b - a) * t; }
    // cubic-bezier(.22,.8,.24,1), same curve the CSS side uses
    function ease(x) {
        var x1 = 0.22, y1 = 0.8, x2 = 0.24, y2 = 1, t = x;
        for (var i = 0; i < 8; i++) {
            var cx = 3 * x1 * t * (1 - t) * (1 - t) + 3 * x2 * t * t * (1 - t) + t * t * t - x;
            var dx = 3 * x1 * (1 - t) * (1 - 3 * t) + 3 * x2 * t * (2 - 3 * t) + 3 * t * t;
            if (Math.abs(cx) < 1e-4 || !dx) break;
            t = Math.min(1, Math.max(0, t - cx / dx));
        }
        return 3 * y1 * t * (1 - t) * (1 - t) + 3 * y2 * t * t * (1 - t) + t * t * t;
    }
    function place(el, box, radius) {
        el.style.left = box.left + 'px';
        el.style.top = box.top + 'px';
        el.style.width = box.width + 'px';
        el.style.height = box.height + 'px';
        el.style.borderRadius = radius + 'px';
    }
    function rise(el, delay, dy) {
        if (!el || reduceMotion || !el.animate) return;
        el.animate([{ opacity: 0, transform: 'translateY(' + (dy || 0) + 'px)' }, { opacity: 1, transform: 'none' }],
            { duration: dy ? 520 : 320, delay: delay || 0, easing: FLY_EASE, fill: 'backwards' });
    }
    // wait (briefly) for an element that Emby renders a moment after the view shows
    function waitFor(find, cb, limit, onTimeout) {
        var t0 = Date.now();
        (function poll() {
            var el = find();
            if (el) cb(el);
            else if (Date.now() - t0 < (limit || 1500)) setTimeout(poll, 40);
            else if (onTimeout) onTimeout();
        })();
    }

    function onViewShow(e) {
        var view = e.target;
        if (!view || !view.classList || !view.classList.contains('view')) return;
        // the player view gets its view-videoosd class only after viewshow, so go by the route
        var isOsd = /^(videoosd|nowplaying)/.test(routeInfo().path), wasOsd = prevViewOsd;
        prevViewOsd = isOsd;
        if (isDisabled() || !playingAudioItem()) return;

        if (isOsd && !wasOsd) {
            // source: the now-playing bar that was just clicked, else the album page cover of the playing album
            var from = barSource && Date.now() - barSource.at < 2000 ? barSource
                : pageCover && Date.now() - pageCover.at < 1500 && isPlayingAlbumArt(pageCover.src) ? pageCover : null;
            var fromBar = from === barSource;
            barSource = null;
            rise(view, 0, 0);
            // Emby swaps the header's content at once; let it arrive with the player
            rise(document.querySelector('.skinHeader'), 0, 0);
            // the viewshow target is not always the element that ends up visible, so query globally
            waitFor(function () { return document.querySelector('.view-videoosd-videoosd:not(.hide) .osdContentSection:not(.hide)'); },
                function (sec) { rise(sec, 90, 28); });
            flight(from, fromBar ? ['albumtint-hide-osdcover', 'albumtint-hide-barcover'] : ['albumtint-hide-osdcover'], function () {
                return document.querySelector('.view-videoosd-videoosd:not(.hide) .osdRemoteControlImageCardContent');
            });
        } else if (!isOsd && wasOsd && osdCover) {
            // back to the playing album's page: land on its cover; anywhere else: on the now-playing bar
            var r = routeInfo(), item = playingAudioItem(), toPage = r.path.indexOf('item') === 0 && item && r.id === item.AlbumId;
            rise(view, 0, 0);
            // the side drawer and the header come back at once in Emby; fade them in with the page and the bar.
            // Emby un-hides the drawer in its own viewshow handler, after this one: the fade applies once it shows.
            rise(document.querySelector('.skinHeader'), 0, 0);
            rise(document.querySelector('.mainDrawer'), 0, 0);
            flight(osdCover, [toPage ? 'albumtint-hide-pagecover' : 'albumtint-hide-barcover'], function () {
                return document.querySelector(toPage ? '.view-item-item:not(.hide) .detailImage' : '.nowPlayingBarImage');
            });
        }
    }
    // The player has no side drawer, so Emby widens the footer to the full window in the same task that starts
    // hiding the bar: the fading bar jumped sideways by the drawer's width, away from the cover lifting off it.
    // This runs before Emby's own viewbeforeshow handlers and keeps the footer where it is until the fade is over.
    var barPin = null;
    function onViewBeforeShow() {
        unpinBar();
        var bar = document.querySelector('.nowPlayingBar-footer'), footer = bar && bar.parentNode;
        if (!footer || !footer.classList || !footer.classList.contains('appfooter')) return;
        if (bar.classList.contains('hide') || bar.classList.contains('nowPlayingBar-hidden')) return;
        var r = footer.getBoundingClientRect();
        if (r.width < 10) return;
        // left + width rather than left + right, so a scrollbar that comes or goes doesn't move it either
        footer.style.setProperty('left', r.left + 'px', 'important');
        footer.style.setProperty('right', 'auto', 'important');
        footer.style.setProperty('width', r.width + 'px', 'important');
        var pin = barPin = { footer: footer, bar: bar, timer: 0, onEnd: null };
        Promise.resolve().then(function () {
            if (barPin !== pin) return;
            // the bar stays (a normal page change): let it follow the new layout right away, before any paint
            if (!bar.classList.contains('nowPlayingBar-hidden')) { unpinBar(); return; }
            bar.addEventListener('transitionend', pin.onEnd = function (e) {
                if (e.target === bar && e.propertyName === 'opacity') unpinBar();
            });
            pin.timer = setTimeout(unpinBar, BAR_FADE_MS + 500);
        });
    }
    function unpinBar() {
        var pin = barPin;
        if (!pin) return;
        barPin = null;
        clearTimeout(pin.timer);
        if (pin.onEnd) pin.bar.removeEventListener('transitionend', pin.onEnd);
        ['left', 'right', 'width'].forEach(function (p) { pin.footer.style.removeProperty(p); });
    }

    function onPointerDown(e) {
        // only the art / title area opens the player; buttons and sliders in the bar don't
        var info = e.target && e.target.closest && e.target.closest('.nowPlayingBarInfoContainer, .nowPlayingBarImage');
        var bar = info && info.closest('.nowPlayingBar');
        var im = bar && bar.querySelector('.nowPlayingBarImage');
        if (im) barSource = snapshot(im);
    }

    var updateTimer = 0, routeToken = 0;
    function update() {
        clearTimeout(updateTimer);
        updateTimer = setTimeout(doUpdate, 30);
    }
    function doUpdate() {
        var playing = playingAudioItem();
        root.classList.toggle('albumtint-audio', !!playing);
        if (isDisabled()) { setPage(null); setOsd(false); setPlayingTint(null); return; }
        playingUrl = playing ? artUrl(playing) : null;
        setPlayingTint(playingUrl);

        var r = routeInfo(), token = ++routeToken;
        var osd = /^(nowplaying|videoosd|queue)/.test(r.path) && !!playing;
        setOsd(osd);
        if (osd) { setPage(playingUrl); flowCover(playingUrl); setupPhonePlayer(playing); return; }
        if (r.path.indexOf('item') === 0 && r.id) {
            getItem(r.id).then(function (item) {
                if (token !== routeToken) return;
                // an artist's page takes its tint from the photo, or without one from the newest album
                if (item.Type === 'MusicArtist') {
                    artistArt(item).then(function (url) { if (token === routeToken) setPage(url); });
                    return;
                }
                var music = item.Type === 'MusicAlbum' || (item.Type === 'Audio' && item.MediaType === 'Audio');
                setPage(music ? artUrl(item) : null);
            }, function () { if (token === routeToken) setPage(null); });
            return;
        }
        setPage(null);
    }
    // The now-playing bar's progress takes the playing album's accent, on every page (modernui.css reads it).
    var tintToken = 0, tintUrl = null;
    function setPlayingTint(url) {
        if (url === tintUrl) return;
        tintUrl = url;
        var token = ++tintToken;
        if (!url) { root.style.removeProperty('--albumtint-playing'); return; }
        schemeFor(url).then(function (s) {
            if (token === tintToken) root.style.setProperty('--albumtint-playing', s.accent);
        }, function () { });
    }
    var panelMotion, panelMotionFrame;
    function cancelPanelMotion() {
        cancelAnimationFrame(panelMotionFrame);
        panelMotionFrame = 0;
        if (panelMotion) panelMotion.cleanup();
    }
    function setOsd(on) {
        root.classList.toggle('albumtint-osd', on);
        flowShow(on);
        if (!on) cancelPanelMotion();
    }
    function panelPose(node) {
        return node && { bounds: node.getBoundingClientRect(), opacity: getComputedStyle(node).opacity };
    }

    // Keep a short-lived visual copy while Emby immediately switches its native panel. On phones the panel is the
    // whole screen, so it fades and rises in place; the desktop panel slides sideways next to the cover.
    document.addEventListener('click', function (event) {
        var toggle = event.target.closest && event.target.closest('.btnLyrics, .osdContentSectionToggleButton');
        if (!toggle || !root.classList.contains('albumtint-osd')) return;
        if (matchMedia('(prefers-reduced-motion: reduce)').matches || !Element.prototype.animate) {
            cancelPanelMotion();
            return;
        }
        var phone = matchMedia('(max-width: 40em)').matches;
        var bottom = toggle.closest('.videoOsdBottom');
        var panel = bottom && bottom.querySelector(':is(.lyricsSection,.osdPlayQueue,[data-contentsection="playqueue"].osdContentSection):not(.hide)');
        var controls = bottom && bottom.querySelector('.videoOsdBottom-maincontrols');
        if (!bottom || !panel && !controls) return;
        var view = bottom.closest('.view');
        // On the desktop the whole column (cover, title, timeline, buttons) re-centres when a side panel opens or
        // closes, but the column box itself keeps its left edge and only changes width, so moving it moves nothing.
        // Record every box inside it instead; the ones that end up somewhere else glide there with the panel.
        var boxes = new Map();
        if (!phone && controls) (function collect(node, depth) {
            Array.prototype.forEach.call(node.children, function (child) {
                if (!child.offsetWidth) return;
                boxes.set(child, child.getBoundingClientRect());
                // a slider's track, fill and thumb are drawn by separate boxes: it moves and stretches as one
                if (depth < 4 && !child.classList.contains('sliderContainer')) collect(child, depth + 1);
            });
        })(controls, 0);
        // On phones a panel replaces the big cover with the small one in the header row (and back): the art
        // morphs between the two.
        var cover = view && view.querySelector('.osdPosterContainer .card');
        var thumb = bottom.querySelector('.albumtint-phone-identity img');
        var coverBox = phone && cover && cover.offsetWidth ? cover.getBoundingClientRect() : null;
        var thumbBox = phone && thumb && thumb.offsetWidth ? thumb.getBoundingClientRect() : null;
        var leaving = panelPose(panel);
        var previous = panelMotion, returning = previous && panelPose(previous.clone);
        var clone = panel && panel.cloneNode(true);
        if (clone) {
            clone.setAttribute('aria-hidden', 'true');
            clone.inert = true;
            clone.querySelectorAll('[id]').forEach(function (node) { node.removeAttribute('id'); });
        }
        var scroll = panel && panel.querySelector('.lyricsScroller, .scrollFrameY');
        var scrollTop = scroll && scroll.scrollTop;
        var motion = [], hidden = [], ghost = null, state = { cleanup: cleanup, clone: clone, panel: panel };
        function cleanup() {
            if (clone) clone.remove();
            if (ghost) ghost.remove();
            hidden.forEach(function (node) { node.style.visibility = ''; });
            bottom.classList.remove('albumtint-panel-moving');
            motion.forEach(function (animation) { animation.cancel(); });
            if (panelMotion === state) panelMotion = null;
        }
        cancelAnimationFrame(panelMotionFrame);
        panelMotionFrame = requestAnimationFrame(function () {
            panelMotionFrame = 0;
            if (!bottom.isConnected || !root.classList.contains('albumtint-osd')) return;
            var next = bottom.querySelector(':is(.lyricsSection,.osdPlayQueue,[data-contentsection="playqueue"].osdContentSection):not(.hide)');
            if (next === panel) return;
            if (panelMotion) panelMotion.cleanup();
            panelMotion = state;
            // Same curve and duration as the page slides of the main interface (the show and episode transitions),
            // for every part of the toggle: panel, copy, cover, title lines, controls.
            var timing = { duration: 300, easing: 'cubic-bezier(.22,.75,.22,1)' };
            // A short shift read as no motion against the dark player on a wide screen; the panel now comes
            // from further out, while phones keep the small vertical rise.
            var out = phone ? 'translateY(16px)' : 'translateX(72px)';
            if (clone) {
                var bounds = leaving.bounds;
                Object.assign(clone.style, { position: 'fixed', pointerEvents: 'none', zIndex: '1000',
                    left: bounds.left + 'px', top: bounds.top + 'px', width: bounds.width + 'px', height: bounds.height + 'px' });
                bottom.closest('.view').appendChild(clone);
                var copyScroll = clone.querySelector('.lyricsScroller, .scrollFrameY');
                if (copyScroll) copyScroll.scrollTop = scrollTop || 0;
                // The copy is gone by mid-way, so it never lies across the cover gliding over it or the new panel.
                motion.push(clone.animate([{ opacity: leaving.opacity, transform: 'none' }, { opacity: 0, offset: .5 },
                    { opacity: 0, transform: out }], timing));
            }
            if (next) {
                // The desktop panel slides in like a page: it is solid after the first stretch instead of appearing
                // at full strength 72 px off its place. The phone one rises with a soft fade.
                var enter = phone ? { opacity: .4, transform: 'translateY(16px)' } : { opacity: 0, transform: 'translateX(72px)' };
                if (returning && next === previous.panel) {
                    var destination = next.getBoundingClientRect();
                    enter.opacity = returning.opacity;
                    enter.transform = 'translate(' + (returning.bounds.left - destination.left) + 'px,' +
                        (returning.bounds.top - destination.top) + 'px)';
                }
                motion.push(next.animate(phone ? [enter, { opacity: 1, transform: 'none' }]
                    : [enter, { opacity: 1, offset: .4 }, { opacity: 1, transform: 'none' }], timing));
            }
            // Desktop: every part of the column that ended up elsewhere glides from its old place on the same curve.
            // A box that only moved is shifted back; one that changed size hands the move to its children, and a
            // resized leaf (the timeline and volume tracks) is also stretched back. The cover container clips
            // sideways, so it is unclipped while the cover travels through its edge.
            if (boxes.size) {
                bottom.classList.add('albumtint-panel-moving');
                Array.prototype.forEach.call(controls.children, function flip(node) {
                    var old = boxes.get(node);
                    if (!old || !node.isConnected || !node.offsetWidth) return;
                    var now = node.getBoundingClientRect();
                    var resized = Math.abs(old.width - now.width) >= 1 || Math.abs(old.height - now.height) >= 1;
                    var tracked = Array.prototype.some.call(node.children, function (child) { return boxes.has(child); });
                    // a box with a transform of its own would jump back to it at the end; let its children move
                    if (tracked && (resized || getComputedStyle(node).transform !== 'none')) {
                        Array.prototype.forEach.call(node.children, flip);
                        return;
                    }
                    var dx = old.left - now.left, dy = old.top - now.top;
                    if (!resized && Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
                    if (getComputedStyle(node).transform !== 'none') return;
                    var from = 'translate(' + dx + 'px,' + dy + 'px)' +
                        (resized && now.width && now.height ? ' scale(' + old.width / now.width + ',' + old.height / now.height + ')' : '');
                    motion.push(node.animate([{ transform: from, transformOrigin: '0 0' }, { transform: 'none', transformOrigin: '0 0' }], timing));
                });
            }
            // Phone: the art morphs between the big cover and the header thumbnail. The copy is drawn at the big
            // size and scaled down, so it stays sharp; the real images are hidden while it travels.
            if (phone && playingUrl) {
                var nowCover = cover && cover.offsetWidth ? cover.getBoundingClientRect() : null;
                var nowThumb = thumb && thumb.offsetWidth ? thumb.getBoundingClientRect() : null;
                var opening = coverBox && nowThumb && !thumbBox, closing = thumbBox && nowCover && !coverBox;
                if (opening || closing) {
                    var big = opening ? coverBox : nowCover, small = opening ? nowThumb : thumbBox, s = small.width / big.width;
                    var bigRadius = coverRadius(big.width), smallRadius = parseFloat(getComputedStyle(thumb).borderTopLeftRadius) || 8;
                    var full = { transform: 'none', borderRadius: bigRadius + 'px' };
                    var shrunk = { transform: 'translate(' + (small.left - big.left) + 'px,' + (small.top - big.top) + 'px) scale(' + s + ')',
                        borderRadius: smallRadius / s + 'px' };
                    ghost = document.createElement('div');
                    ghost.className = 'albumtint-fly';
                    place(ghost, big, bigRadius);
                    setImages(ghost, [playingUrl]);
                    ghost.style.transformOrigin = '0 0';
                    document.body.appendChild(ghost);
                    hidden = [opening ? thumb : cover];
                    hidden[0].style.visibility = 'hidden';
                    motion.push(ghost.animate(opening ? [full, shrunk] : [shrunk, full], timing));
                    // the titles trade places too: the header line shows up once the art has passed over it, the
                    // big title below the cover rises in as the art grows
                    var title = opening ? thumb.nextElementSibling : view.querySelector('.videoOsdText');
                    if (title) motion.push(title.animate([{ opacity: 0, transform: 'translateY(' + (opening ? 6 : 12) + 'px)' },
                        { opacity: 0, offset: opening ? .4 : 0 }, { opacity: 1, transform: 'none' }], timing));
                }
            }
            Promise.allSettled(motion.map(function (animation) { return animation.finished; })).then(cleanup);
        });
    }, true);

    function setupPhonePlayer(item) {
        var bottom = document.querySelector('.view-videoosd-videoosd:not(.hide) .videoOsdBottom');
        if (!bottom) return;
        if (bottom.__albumtintItemId !== item.Id) cancelPanelMotion();
        bottom.__albumtintItemId = item.Id;
        var zh = /^zh/i.test(document.documentElement.getAttribute('lang') || navigator.language || '');
        if (!bottom.__albumtintPhone) {
            // the header of a panel (lyrics, queue), as in Apple Music: the cover, the title over the artist, and the
            // playing item's menu at the right
            var head = document.createElement('div');
            head.className = 'albumtint-phone-head';
            var identity = document.createElement('button');
            identity.type = 'button';
            identity.className = 'albumtint-phone-identity';
            identity.setAttribute('aria-label', 'Toggle playback controls');
            identity.innerHTML = '<img alt=""><span><strong></strong><small></small></span>';
            var more = document.createElement('button');
            more.type = 'button';
            more.className = 'albumtint-phone-more';
            more.setAttribute('aria-label', zh ? '更多' : 'More');
            more.innerHTML = '<i class="md-icon">more_horiz</i>';
            more.onclick = function () {
                // Emby's menu for the playing item (its ⋯ sits beside the big title, hidden while a panel is open)
                var native = bottom.querySelector('.btnOsdMore');
                if (native && !native.disabled) native.click();
            };
            head.append(identity, more);
            var modes = document.createElement('div');
            modes.className = 'albumtint-phone-modes';
            [['shuffle', 'Shuffle', '.btnOsdShuffle-bottom'], ['repeat', 'Repeat', '.btnOsdRepeatMode-bottom']].forEach(function (spec) {
                var button = document.createElement('button');
                button.type = 'button';
                button.className = 'albumtint-mode-' + spec[0];
                button.setAttribute('aria-label', spec[1]);
                var icon = document.createElement('i');
                icon.className = 'md-icon';
                icon.textContent = spec[0];
                button.appendChild(icon);
                button.onclick = function () {
                    var native = bottom.querySelector(spec[2]);
                    if (native && !native.disabled) native.click();
                };
                modes.appendChild(button);
            });
            // the queue's heading, as in Apple Music: what plays next and the album it comes from
            var queueHead = document.createElement('div');
            queueHead.className = 'albumtint-phone-queuehead';
            queueHead.innerHTML = '<strong></strong><small></small>';
            queueHead.firstChild.textContent = zh ? '继续播放' : 'Continue Playing';
            bottom.__albumtintQueueHead = queueHead;
            bottom.prepend(head, modes, queueHead);
            var idle, holdingControls = false;
            function lyricsOpen() {
                return root.classList.contains('albumtint-osd') &&
                    matchMedia('(max-width: 40em)').matches &&
                    !(window.BetterTheEmbySettings && window.BetterTheEmbySettings.phoneLayout === false) &&
                    !!bottom.querySelector('.lyricsSection:not(.hide)');
            }
            function showControls(show) {
                clearTimeout(idle);
                var open = lyricsOpen();
                var hidden = !show && open && !holdingControls;
                var controls = bottom.querySelector('.videoOsdBottom-maincontrols');
                if (controls) {
                    if (!bottom.classList.contains('albumtint-lyrics-full')) {
                        bottom.style.setProperty('--albumtint-controls-height', Math.ceil(controls.scrollHeight) + 'px');
                    }
                    if (hidden && controls.contains(document.activeElement)) identity.focus({ preventScroll: true });
                    controls.inert = hidden;
                }
                bottom.classList.toggle('albumtint-lyrics-full', hidden);
                if (!hidden && open && !holdingControls) idle = setTimeout(function () {
                    showControls(false);
                }, 3200);
            }
            identity.onclick = function () { showControls(bottom.classList.contains('albumtint-lyrics-full')); };
            var touchY, touchHandled;
            bottom.addEventListener('touchstart', function (e) {
                touchHandled = false;
                touchY = e.touches.length === 1 && e.target.closest('.lyricsSection') ? e.touches[0].clientY : null;
                if (touchY != null) clearTimeout(idle);
            }, { passive: true });
            bottom.addEventListener('touchmove', function (e) {
                if (touchHandled || touchY == null || !lyricsOpen() || !e.touches.length) return;
                var dy = e.touches[0].clientY - touchY;
                if (Math.abs(dy) < 24) return;
                touchHandled = true;
                showControls(dy > 0);
                clearTimeout(idle);
            }, { passive: true });
            function endTouch() {
                if (touchY != null) showControls(!bottom.classList.contains('albumtint-lyrics-full'));
                touchY = null;
            }
            bottom.addEventListener('touchend', endTouch, { passive: true });
            bottom.addEventListener('touchcancel', endTouch, { passive: true });
            bottom.addEventListener('wheel', function (e) {
                if (lyricsOpen() && e.target.closest('.lyricsSection') && Math.abs(e.deltaY) > 4) showControls(e.deltaY < 0);
            }, { passive: true });
            bottom.addEventListener('pointerdown', function (e) {
                if (!e.target.closest('.videoOsdBottom-maincontrols') || !lyricsOpen()) return;
                holdingControls = true;
                showControls(true);
                function release(event) {
                    if (event.pointerId !== e.pointerId) return;
                    holdingControls = false;
                    window.removeEventListener('pointerup', release, true);
                    window.removeEventListener('pointercancel', release, true);
                    showControls(true);
                }
                window.addEventListener('pointerup', release, true);
                window.addEventListener('pointercancel', release, true);
            }, { passive: true });
            var wasLyricsOpen = false;
            new MutationObserver(function () {
                var open = lyricsOpen();
                if (open !== wasLyricsOpen) { wasLyricsOpen = open; showControls(true); }
                modes.querySelectorAll('button').forEach(function (button, i) {
                    var native = bottom.querySelector(i ? '.btnOsdRepeatMode-bottom' : '.btnOsdShuffle-bottom');
                    if (!native) return;
                    var pressed = String(native.classList.contains('toggleButton-active'));
                    if (button.getAttribute('aria-pressed') !== pressed) button.setAttribute('aria-pressed', pressed);
                    var glyph = native.querySelector('.md-icon');
                    if (glyph && button.firstChild.textContent !== glyph.textContent) button.firstChild.textContent = glyph.textContent;
                });
            }).observe(bottom, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] });
            bottom.__albumtintPhone = identity;
            showControls(true);
        }
        var identity = bottom.__albumtintPhone;
        var image = identity.querySelector('img');
        if (playingUrl && image.getAttribute('src') !== playingUrl) image.src = playingUrl;
        else if (!playingUrl) image.removeAttribute('src');
        identity.querySelector('strong').textContent = item.Name || '';
        identity.querySelector('small').textContent = (item.Artists || []).join(' · ') || item.AlbumArtist || '';
        var from = bottom.__albumtintQueueHead && bottom.__albumtintQueueHead.querySelector('small');
        if (from) from.textContent = item.Album ? (zh ? '来自 ' : 'From ') + item.Album : '';
    }

    function isDisabled() {
        // turned off in the plugin's settings
        if (window.BetterTheEmbySettings && window.BetterTheEmbySettings.albumTint === false) return true;
        try { return localStorage.getItem(DISABLED_KEY) === '1'; } catch (e) { return false; }
    }

    // ---------- the player's moving background ----------
    // On the music player the cover's colours flow slowly into each other, like light under water (NetEase Cloud
    // Music's player does the like): five colour fields taken from the cover drift on slow paths through a gently
    // warped plane. WebGL on a canvas of up to 1.6 million pixels (the screen's own on a smaller screen, about half of them on a large
    // high-DPI one; nothing in it is sharp), about 30 frames a second and only while the player shows; one still frame
    // with reduced motion. Every pixel gets a triangular dither of about 1.5 8-bit steps that changes with each frame,
    // so the dark gradients have no bands (at a third of the window's size, as at first, the scaling smoothed the
    // dither away and they showed). When the
    // cover changes, the new cover's colours spread from where the cover is: a soft rippling front with a faint light
    // along it passes over the screen in 3 s (both palettes go through the same fields, so the shapes stay put and
    // only the colours change). Without WebGL the cover's gradient under it stays.
    var FLOW_WAVE_MS = 3000;
    var FLOW_FS = [
        '#ifdef GL_FRAGMENT_PRECISION_HIGH', 'precision highp float;', '#else', 'precision mediump float;', '#endif',
        'uniform vec2 res;uniform float t;uniform vec3 c[5];uniform vec3 d[5];uniform float w;uniform vec2 o;',
        'uniform vec4 bx;uniform float br;uniform vec4 g1;uniform vec4 g2;uniform vec3 gs;',
        'void main(){',
        'vec2 uv=gl_FragCoord.xy/res;float a=res.x/res.y;vec2 p=vec2(uv.x*a,uv.y);',
        'p+=.14*vec2(sin(p.y*2.1+t*.23),cos(p.x*1.7-t*.19));',
        'p+=.05*vec2(sin(p.y*4.3-t*.31+1.7),cos(p.x*3.9+t*.27+.4));',
        'vec3 cn=vec3(0.),co=vec3(0.);float ws=0.;',
        'for(int i=0;i<5;i++){float f=float(i);',
        'vec2 q=vec2(a*(.5+.48*sin(t*(.07+.018*f)+f*1.9)),.5+.48*cos(t*(.06+.015*f)+f*2.6));',
        'float e=distance(p,q);float k=exp(-e*e*3.);cn+=c[i]*k;co+=d[i]*k;ws+=k;}',
        'cn/=max(ws,1e-4);co/=max(ws,1e-4);',
        'vec3 col=cn;',
        // a cover change: the new colours (c) spread from the cover (o) over the old ones (d), w from 0 to 1
        'if(w<1.){',
        'float r=distance(vec2(uv.x*a,uv.y),vec2(o.x*a,o.y))+.07*sin(p.y*6.+t*.8)+.05*sin(p.x*8.-t*1.1);',
        'float fr=w*(a+1.5);',
        'col=mix(cn,co,smoothstep(fr-.45,fr+.05,r));',
        'col+=.06*(cn+.1)*exp(-(r-fr)*(r-fr)/.02)*sin(3.14159*w);}',
        'col*=1.-.3*distance(uv,vec2(.5,.6));',
        // the cover's halo (bx: its box in canvas pixels, br: corner radius): the CSS box-shadows it replaces, 0 0 22px
        // and 0 0 56px 8px, as a rounded box blurred by a Gaussian (sigma half the blur; erfc as a logistic)
        'if(bx.z>bx.x){vec2 cc=(bx.xy+bx.zw)*.5,hs=(bx.zw-bx.xy)*.5,q=abs(gl_FragCoord.xy-cc)-(hs-br);',
        'float dd=length(max(q,0.))+min(max(q.x,q.y),0.)-br;',
        'col=mix(col,g2.rgb,g2.a/(1.+exp(1.702*(dd-gs.z)/gs.y)));',
        'col=mix(col,g1.rgb,g1.a/(1.+exp(1.702*dd/gs.x)));}',
        // triangular dither of about 1.5 8-bit steps, new every frame, against bands in the dark gradients
        'vec2 g=gl_FragCoord.xy+fract(t*7.13)*vec2(97.,57.);',
        'col+=(fract(sin(dot(g,vec2(12.9898,78.233)))*43758.5453)+fract(sin(dot(g,vec2(39.3468,11.1353)))*24634.6345)-1.)*1.5/255.;',
        'gl_FragColor=vec4(col,1.);}'
    ].join('\n');
    var flow = null, flowToken = 0, flowUrl = null;
    function flowInit() {
        if (flow !== null) return flow;
        if (!ensureDom()) return false;
        flow = false;
        var cv = document.createElement('canvas'), gl = null;
        try { gl = cv.getContext('webgl', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'low-power' }); } catch (e) { }
        if (!gl) return flow;
        function shader(type, src) {
            var s = gl.createShader(type);
            gl.shaderSource(s, src);
            gl.compileShader(s);
            return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null;
        }
        var vs = shader(gl.VERTEX_SHADER, 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}'), fs = shader(gl.FRAGMENT_SHADER, FLOW_FS);
        if (!vs || !fs) return flow;
        var prog = gl.createProgram();
        gl.attachShader(prog, vs);
        gl.attachShader(prog, fs);
        gl.linkProgram(prog);
        if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return flow;
        gl.useProgram(prog);
        gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
        // one triangle that covers the screen
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
        var at = gl.getAttribLocation(prog, 'p');
        gl.enableVertexAttribArray(at);
        gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
        cv.id = 'albumtint-flow';
        cv.setAttribute('aria-hidden', 'true');
        cv.addEventListener('webglcontextlost', function () {
            if (flow) cancelAnimationFrame(flow.frame);
            cv.remove();
            flow = false;
            root.classList.remove('albumtint-flowglow');
        });
        function u(name) { return gl.getUniformLocation(prog, name); }
        flow = {
            cv: cv, gl: gl, ures: u('res'), ut: u('t'), uc: u('c'), ud: u('d'), uw: u('w'), uo: u('o'),
            ubx: u('bx'), ubr: u('br'), ug1: u('g1'), ug2: u('g2'), ugs: u('gs'),
            cur: null, old: null, glow: null, glowOld: null, wave: 1, waveAt: 0, origin: [0.3, 0.55], on: false, frame: 0, last: 0,
            clock: 60 + Math.random() * 300
        };
        return flow;
    }
    function flowAttach() {
        if (flow && !flow.cv.isConnected && ensureDom()) document.getElementById('albumtint-bg').appendChild(flow.cv);
    }
    function flowEase(w) { return w >= 1 ? 1 : 0.5 - 0.5 * Math.cos(Math.PI * w); }
    function flowFrame(now) {
        var f = flow;
        if (!f || !f.on) { if (f) f.frame = 0; return; }
        var waving = f.wave < 1;
        f.frame = reduceMotion && !waving ? 0 : requestAnimationFrame(flowFrame);
        if (f.last && now - f.last < 30) return;
        var dt = f.last ? Math.min(0.1, (now - f.last) / 1000) : 0;
        f.last = now;
        f.clock += dt;
        if (waving) f.wave = Math.min(1, (now - f.waveAt) / FLOW_WAVE_MS);
        var dpr = window.devicePixelRatio || 1, dw = innerWidth * dpr, dh = innerHeight * dpr, k = Math.min(1, Math.sqrt(1.6e6 / Math.max(1, dw * dh)));
        var gl = f.gl, w = Math.max(64, Math.round(dw * k)), h = Math.max(48, Math.round(dh * k));
        if (f.cv.width !== w || f.cv.height !== h) { f.cv.width = w; f.cv.height = h; gl.viewport(0, 0, w, h); }
        gl.uniform2f(f.ures, w, h);
        gl.uniform1f(f.ut, f.clock);
        gl.uniform3fv(f.uc, f.cur);
        gl.uniform3fv(f.ud, f.old);
        gl.uniform1f(f.uw, flowEase(f.wave));
        gl.uniform2f(f.uo, f.origin[0], f.origin[1]);
        // the cover's halo where the cover is now (it moves with the panels), in the new cover's colours as the wave goes
        var box = f.glow && flowHalo(), sx = w / Math.max(1, innerWidth);
        if (box) {
            var e = flowEase(f.wave), g1 = flowMix(f.glowOld[0], f.glow[0], e), g2 = flowMix(f.glowOld[1], f.glow[1], e);
            gl.uniform4f(f.ubx, box.left * sx, (innerHeight - box.bottom) * sx, box.right * sx, (innerHeight - box.top) * sx);
            gl.uniform1f(f.ubr, coverRadius(box.width) * sx);
            gl.uniform4f(f.ug1, g1[0], g1[1], g1[2], g1[3]);
            gl.uniform4f(f.ug2, g2[0], g2[1], g2[2], g2[3]);
            gl.uniform3f(f.ugs, 11 * sx, 28 * sx, 8 * sx);
        } else gl.uniform4f(f.ubx, 0, 0, 0, 0);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    function flowShow(on) {
        if (!flow) return;
        flow.on = on;
        flow.cv.classList.toggle('albumtint-on', on && !!flow.cur);
        root.classList.toggle('albumtint-flowglow', on && !!flow.cur);
        if (!on) { cancelAnimationFrame(flow.frame); flow.frame = 0; }
        else if (flow.cur && !flow.frame) { flowAttach(); flow.last = 0; flow.frame = requestAnimationFrame(flowFrame); }
    }
    function flowMix(a, b, e) { return [a[0] + (b[0] - a[0]) * e, a[1] + (b[1] - a[1]) * e, a[2] + (b[2] - a[2]) * e, a[3] + (b[3] - a[3]) * e]; }
    // the player's cover, for its halo (none while a copy of it flies between the page and the player)
    function flowHalo() {
        if (root.classList.contains('albumtint-hide-osdcover')) return null;
        var el = document.querySelector('.view-videoosd-videoosd:not(.hide) .albumtint-cover');
        var r = el && el.getBoundingClientRect();
        return r && r.width > 8 ? r : null;
    }
    // the middle of the player's cover, in the canvas' terms (y up)
    function flowOrigin() {
        var img = document.querySelector('.view-videoosd-videoosd:not(.hide) .albumtint-cover') ||
            document.querySelector('.view:not(.hide) .osdRemoteControlImageCardContent, .view:not(.hide) .osdRemoteControlImageCardBox');
        var r = img && img.getBoundingClientRect();
        if (!r || !r.width || !innerWidth || !innerHeight) return [0.3, 0.55];
        return [(r.left + r.width / 2) / innerWidth, 1 - (r.top + r.height / 2) / innerHeight];
    }
    function flowCover(url) {
        if (url === flowUrl) return;
        flowUrl = url;
        var token = ++flowToken;
        if (!url) return;
        schemeFor(url).then(function (s) {
            if (token !== flowToken) return;
            if (!flowInit()) { if (flow === null) flowUrl = null; return; }
            var tgt = new Float32Array(15);
            s.flow.forEach(function (c, i) { tgt.set(c, i * 3); });
            var glow = [s.glowN, s.glowSoftN];
            if (!flow.cur || reduceMotion || !root.classList.contains('albumtint-osd')) {
                flow.cur = flow.old = tgt;
                flow.glow = flow.glowOld = glow;
                flow.wave = 1;
            } else {
                var ge = flowEase(flow.wave);
                flow.glowOld = [flowMix(flow.glowOld[0], flow.glow[0], ge), flowMix(flow.glowOld[1], flow.glow[1], ge)];
                flow.glow = glow;
                // what is on screen now (roughly, while a change is still under way) gives way to the new cover's colours
                var e = flowEase(flow.wave), old = new Float32Array(15);
                for (var i = 0; i < 15; i++) old[i] = flow.old[i] + (flow.cur[i] - flow.old[i]) * e;
                flow.old = old;
                flow.cur = tgt;
                flow.wave = 0;
                flow.waveAt = performance.now();
                flow.origin = flowOrigin();
            }
            flowAttach();
            flowShow(root.classList.contains('albumtint-osd'));
        }, function () { if (token === flowToken) flowUrl = null; });
    }

    // ---------- music: fades and transitions between songs ----------
    // Emby's web player plays music through one <audio> element and starts, stops and changes songs abruptly, with a
    // pause between songs while it loads the next. With the setting on (EnableAudioFades), that element is routed
    // through Web Audio and only a gain node after it changes, never the element's volume (Emby shows and keeps that):
    // a song started by hand or resumed fades in, a pause, stop or change by hand fades out, a seek dips for a moment.
    // Between songs (TransitionMode) a second element, the tail, goes on with the end of the old song, from the same
    // file and lined up with it, while Emby already loads the next, so nothing stops; when the next song plays the two
    // cross. How is decided on the device for each change ('auto'):
    //  - the next track of the same album: a seam. The hand-over is timed so the next song starts as the old one ends
    //    (how long Emby takes to start the next song is measured on every change and kept for the browser); the next
    //    song comes in at once and the tail's last moment fades;
    //  - another song: a crossfade over CrossfadeSeconds with equal-power curves (sine against cosine);
    //  - an end that fades out (fxFading: the old song's level keeps falling for 2.5 s, or is 20 dB under its usual
    //    level) or falls silent (below -42 dB for 1.2 s): handed over at once in its last tenth, the
    //    fade or the silence skipped, also within an album; the next song is up within 0.3 s, the old one gone in 1.5 s.
    //    The level comes from an analyser, the player's volume taken out.
    // A song changed by hand (next, previous, one from the queue or a list) crosses too (fxManual): the tail goes on with
    // the old song while Emby starts the new one, over at most 2 s.
    // 'crossfade' crosses every change, 'gapless' only joins the songs (no crossing, no fade or silence skipped), 'off' leaves
    // Emby's changes alone. A song that follows the last one on its own starts at full level (a fade-in would sound like
    // a pause). Nothing with repeat one, before 90% of a song (so it still counts as played), for songs under 30 s, or for
    // streams the tail can't seek to the same place (HLS, transcoding).
    // Desktop browsers only: iOS Safari and Android's browsers may stop Web Audio in the background. Not in Emby's
    // apps, not for audio from another origin (Web Audio would only get silence), and not before the page has been
    // used (an AudioContext that isn't allowed to run would silence the song).
    var FX = (function () {
        var s = window.BetterTheEmbySettings || {}, x = s.crossfadeSeconds == null ? 6 : Number(s.crossfadeSeconds);
        return {
            on: s.audioFades !== false, cross: isFinite(x) ? Math.max(0, Math.min(12, x)) : 6,
            mode: /^(auto|crossfade|gapless|off)$/.test(s.transitionMode) ? s.transitionMode : 'auto'
        };
    })();
    function fxLoadSaved() {
        try { var v = parseFloat(localStorage.getItem('albumtint.nextLoad')); return isFinite(v) && v > 0 ? v : 0.4; } catch (e) { return 0.4; }
    }
    var FX_MOBILE = /Android|iP(hone|ad|od)|Mobile/i.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
    var fxCtx = null, fx = null;
    function fxRoute(el) {
        if (fx) return fx.el === el;
        if (!FX.on || FX_MOBILE || window.NativeShell) return false;
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!AC || (navigator.userActivation && !navigator.userActivation.hasBeenActive)) return false;
        try {
            if (new URL(el.currentSrc || el.src, location.href).origin !== location.origin) return false;
            fxCtx = fxCtx || new AC({ latencyHint: 'playback' });
            if (fxCtx.state !== 'running') { fxCtx.resume().catch(function () { }); return false; }
            var src = fxCtx.createMediaElementSource(el), an = fxCtx.createAnalyser(), gain = fxCtx.createGain();
            an.fftSize = 2048;
            src.connect(an);
            an.connect(gain);
            gain.connect(fxCtx.destination);
            fx = { el: el, gain: gain, an: an, buf: new Float32Array(an.fftSize), timer: 0, pend: 0, quiet: 0, skip: null, tail: null, tailEl: null,
                load: fxLoadSaved(), endedAt: 0, auto: false, lv: [], body: null, hist: [], fall: 0, fallLast: 0, deep: 0 };
            return true;
        } catch (e) {
            console.warn('[AlbumTint] music fades unavailable', e);
            FX.on = false;
            return false;
        }
    }
    // Where a gain is now, from what was scheduled on it (cancelAndHoldAtTime holds a wrong value in Chromium once a
    // ramp or curve has long ended, and Firefox's value doesn't follow automation)
    function fxNow(g) {
        var a = g.__fx, t = fxCtx.currentTime;
        if (!a) return g.gain.value;
        if (t <= a.t0) return a.from;
        if (t >= a.t1) return a.to;
        var x = (t - a.t0) / (a.t1 - a.t0);
        return a.curve ? (a.curve > 0 ? Math.sin(x * Math.PI / 2) : Math.cos(x * Math.PI / 2)) : a.from + (a.to - a.from) * x;
    }
    function fxRamp(g, to, sec) {
        var p = g.gain, t = fxCtx.currentTime, v = fxNow(g);
        p.cancelScheduledValues(t);
        if (sec > 0) {
            p.setValueAtTime(v, t);
            p.linearRampToValueAtTime(to, t + sec);
            g.__fx = { from: v, to: to, t0: t, t1: t + sec };
        } else {
            p.setValueAtTime(to, t);
            g.__fx = { from: to, to: to, t0: t, t1: t };
        }
    }
    // equal power: one song's sine against the other's cosine
    function fxCurve(g, rise, sec) {
        var n = 64, v = new Float32Array(n), p = g.gain, now = fxCtx.currentTime, t0 = now + 0.01;
        for (var i = 0; i < n; i++) { var x = i / (n - 1) * Math.PI / 2; v[i] = rise ? Math.sin(x) : Math.cos(x); }
        var from = fxNow(g);
        p.cancelScheduledValues(now);
        p.setValueAtTime(from, now);
        p.setValueCurveAtTime(v, t0, sec);
        g.__fx = { from: rise ? 0 : 1, to: rise ? 1 : 0, t0: t0, t1: t0 + sec, curve: rise ? 1 : -1 };
    }
    function fxEvent(e) {
        var el = e.target;
        if (!el || !el.classList || !el.classList.contains('mediaPlayerAudio')) return;
        if (e.type === 'timeupdate') { if (fx && fx.el === el) { fxSample(); fxTick(); } return; }
        if (!fxRoute(el)) return;
        var tail = fx.tail;
        if (e.type === 'ended') {
            fx.endedAt = Date.now();
        } else if (e.type === 'loadstart') {
            // a new song: one that follows the last one on its own starts at full level, one started by hand fades in;
            // during a transition it waits for the crossing (fxCross) while the tail goes on
            if (tail && !tail.handed) fxEndTail(0);
            fxIdle();
            fx.quiet = 0;
            fx.lv = [];
            fx.body = null;
            fxFadeReset();
            fx.auto = !!(fx.tail && fx.tail.handed) || Date.now() - fx.endedAt < 4000;
            fxRamp(fx.gain, fx.auto && !fx.tail ? 1 : 0, 0);
        } else if (e.type === 'playing') {
            if (tail && tail.handed && !tail.crossing) fxCross(tail);
            else if (!tail) fxRamp(fx.gain, 1, fx.auto ? 0 : 0.3);
            fx.auto = false;
        } else if (e.type === 'seeking') {
            fxFadeReset();
            if (!el.paused && !tail) fxRamp(fx.gain, 0, 0.03);
        } else if (e.type === 'seeked') {
            if (tail && tail.handed && !tail.crossing && !el.paused) fxCross(tail);
            else if (!el.paused && !tail) fxRamp(fx.gain, 1, 0.12);
        }
    }
    function fxIdle() { if (fx && fx.timer) { clearInterval(fx.timer); fx.timer = 0; } }
    // the song's level over the last 40 ms or so in dB, without the player's volume
    function fxLevel(el) {
        fx.an.getFloatTimeDomainData(fx.buf);
        for (var i = 0, sum = 0; i < fx.buf.length; i++) sum += fx.buf[i] * fx.buf[i];
        return 10 * Math.log10(sum / fx.buf.length + 1e-10) - 20 * Math.log10(Math.max(el.volume, 0.01));
    }
    // how the song sounds before its end, for telling a fade-out from it: a level about 4 times a second
    function fxSample() {
        var el = fx.el;
        if (fx.tail || el.paused || el.seeking || el.muted || el.currentTime < 5 || el.duration - el.currentTime <= 22 || fx.lv.length > 5000) return;
        fx.lv.push(fxLevel(el));
    }
    // its usual level: the median of those samples, silence left out (none before 10 s of the song were heard)
    function fxBody() {
        var v = fx.lv.filter(function (x) { return x > -60; }).sort(function (a, b) { return a - b; });
        return v.length < 40 ? NaN : v[v.length >> 1];
    }
    function fxFadeReset() { fx.hist = []; fx.fall = 0; fx.fallLast = 0; fx.deep = 0; }
    // A fade-out, from the levels of the last 3 s (one per tick): the medians of six 0.4 s stretches, 0.5 s apart, each
    // 0.6 dB or more under the one before, 5 dB or more in all, the last 6 dB or more under the song's usual level; or
    // the level 20 dB or more under it for 0.6 s. A drop into a quieter part falls for a moment and then stays, a dip
    // comes back up; neither falls on for 2.5 s. (Tried offline on albums from the library, with steps and fades laid
    // over their music.)
    function fxFading(db, now) {
        var h = fx.hist, last = h[h.length - 1];
        if (last && now - last.t > 500) { fxFadeReset(); h = fx.hist; }
        h.push({ t: now, db: db });
        while (now - h[0].t > 2960) h.shift();
        if (fx.body === null) fx.body = fxBody();
        if (now - h[0].t < 2840 || !isFinite(fx.body)) return false;
        var lv = [], i, j;
        for (i = 0; i < 6; i++) {
            var end = now - i * 500, v = [];
            for (j = 0; j < h.length; j++) if (h[j].t >= end - 401 && h[j].t <= end + 1) v.push(h[j].db);
            v.sort(function (x, y) { return x - y; });
            lv.push(v[v.length >> 1]);
        }
        if (lv[0] <= fx.body - 20) { fx.deep = fx.deep || now; if (now - fx.deep >= 600) return true; }
        else fx.deep = 0;
        for (i = 1; i < 6 && lv[i] - lv[i - 1] >= 0.6; i++);
        if (i === 6 && lv[0] <= fx.body - 6 && lv[5] - lv[0] >= 5) { fx.fall = fx.fall || now; fx.fallLast = now; }
        else if (fx.fall && now - fx.fallLast > 150) fx.fall = 0;
        return !!fx.fall && now - fx.fall >= 200;
    }
    function fxTick() {
        var el = fx.el, d = el.duration, left = d - el.currentTime, now = Date.now(), mode = FX.mode;
        if (mode === 'off' || fx.tail || el.paused || el.seeking || !isFinite(d) || d < 30 || left > 22 || left < 0.3 || fx.skip === el.currentSrc) return fxIdle();
        if (!fx.timer) fx.timer = setInterval(fxTick, 50);
        var next = fxNext();
        if (!next) return;
        // how long before the end Emby has to be told, for the next song to play as this one ends
        var lead = Math.min(2.5, fx.load * 1.25 + 0.15), cross = mode === 'gapless' ? 0 : Math.min(FX.cross, d * 0.08 - lead);
        if (mode !== 'gapless' && !el.muted) {
            // a fade-out or silence at the end, skipped once the song counts as played (its last tenth)
            var db = fxLevel(el), played = left < d * 0.1;
            fx.quiet = db < -42 ? fx.quiet || now : 0;
            if (fx.quiet && now - fx.quiet >= 1200 && played && left < 12) return fxHand('quiet', 0, 0);
            if (fxFading(db, now) && played) return fxHand('fade', 0, 0);
        }
        if (mode === 'gapless' || cross < 1.5 || (mode === 'auto' && next.album)) {
            // a seam: the tail waits where the hand-over has to be
            if (left <= lead + 1.2) fxHand('seam', d - lead, 0);
        } else if (left <= cross + lead) fxHand('cross', 0, cross);
    }
    function fxNext() {
        var q = pm && pm._playQueueManager, cur = playingAudioItem(), info;
        try {
            if (!cur || !q || !q.getNextItemInfo || pm.getRepeatMode() === 'RepeatOne') return null;
            info = q.getNextItemInfo();
        } catch (e) { return null; }
        var next = info && info.item;
        if (!next || next.Id === cur.Id || (next.MediaType && next.MediaType !== 'Audio')) return null;
        return {
            item: next,
            album: !!next.AlbumId && next.AlbumId === cur.AlbumId && (next.ParentIndexNumber || 1) === (cur.ParentIndexNumber || 1) &&
                next.IndexNumber === (cur.IndexNumber || 0) + 1
        };
    }
    function fxTailEl() {
        if (!fx.tailEl) {
            var a = document.createElement('audio'), g = fxCtx.createGain();
            fxCtx.createMediaElementSource(a).connect(g);
            g.connect(fxCtx.destination);
            // the tail ran out before the next song came: nothing left to cross with
            a.addEventListener('ended', function () { if (fx.tail && fx.tail.el === a) fxEndTail(0); });
            fx.tailEl = { el: a, gain: g };
        }
        return fx.tailEl;
    }
    // the tail takes over the old song (where it is, or at a given place), then Emby moves on to the next
    function fxHand(kind, at, sec, go) {
        fxIdle();
        var el = fx.el, url = el.currentSrc;
        if (!url || /^blob:|\.m3u8/i.test(url)) { fx.skip = url; return; }
        var t = fxTailEl(), a = t.el;
        var tail = fx.tail = { el: a, gain: t.gain, kind: kind, sec: sec, handed: false, crossing: false, timer: 0, guard: 0, next: 0, go: go || fxNextTrack };
        function mine() { return fx && fx.tail === tail; }
        a.muted = el.muted;
        a.volume = el.volume;
        a.playbackRate = el.playbackRate || 1;
        fxRamp(t.gain, 0, 0);
        a.addEventListener('loadedmetadata', function () {
            if (!mine()) return;
            var pos = Math.max(el.currentTime + (kind === 'manual' ? 0.3 : 0.35), at || 0);
            if (el.paused || pos >= el.duration - 0.05) return fxGiveUp();
            a.addEventListener('seeked', function () {
                if (!mine()) return;
                // a stream that can't seek (transcoding) lands somewhere else
                if (Math.abs(a.currentTime - pos) > 0.25 || el.paused) return fxGiveUp();
                var wait = (pos - el.currentTime) / (el.playbackRate || 1) * 1000 - 15;
                if (wait < -120) return fxGiveUp();
                tail.timer = setTimeout(function () {
                    if (!mine()) return;
                    if (el.paused) return fxGiveUp();
                    a.play().catch(function () { if (mine()) fxGiveUp(); });
                }, Math.max(0, wait));
            }, { once: true });
            a.currentTime = pos;
        }, { once: true });
        a.addEventListener('playing', function () {
            if (!mine() || tail.handed) return;
            // over to the tail; the next song comes in against it once it plays (fxEvent, fxCross)
            tail.handed = true;
            tail.next = Date.now();
            clearTimeout(tail.guard);
            fxRamp(t.gain, 1, 0.012);
            fxRamp(fx.gain, 0, 0.012);
            // nothing came in time: the old song back (a restart by "previous" is a seek, see fxEvent)
            tail.guard = setTimeout(function () { if (mine() && !tail.crossing) { fxEndTail(0.4); fxRamp(fx.gain, 1, 0.4); } }, 6000);
            try { tail.go(); } catch (e) { fxEndTail(0.3); fxRamp(fx.gain, 1, 0.3); }
        }, { once: true });
        a.addEventListener('error', function () { if (mine()) fxGiveUp(); }, { once: true });
        // nothing lined up in time: the song ends as it would have
        tail.guard = setTimeout(function () { if (mine() && !tail.handed) fxGiveUp(); }, 8000);
        a.preload = 'auto';
        a.src = url;
    }
    function fxCross(tail) {
        tail.crossing = true;
        var a = tail.el, left = Math.max(0, (a.duration - a.currentTime) / (a.playbackRate || 1)), rise, fall;
        if (tail.next) {
            fx.load = Math.max(0.1, Math.min(3, fx.load * 0.6 + (Date.now() - tail.next) / 1000 * 0.4));
            try { localStorage.setItem('albumtint.nextLoad', fx.load.toFixed(2)); } catch (e) { }
        }
        if (tail.kind === 'cross') { rise = fall = Math.max(0.3, Math.min(tail.sec, left)); }
        else if (tail.kind === 'quiet') { rise = 0.3; fall = Math.max(0.12, Math.min(2.5, left)); }
        else if (tail.kind === 'fade') { rise = 0.3; fall = Math.max(0.3, Math.min(1.5, left)); }
        else if (tail.kind === 'manual') {
            if (FX.mode === 'gapless') { rise = 0.08; fall = 0.3; }
            else rise = fall = Math.max(0.6, Math.min(2, FX.cross || 1));
        }
        else { rise = 0.08; fall = Math.max(0.12, Math.min(3, left)); }
        fxCurve(fx.gain, true, rise);
        fxCurve(tail.gain, false, fall);
        tail.timer = setTimeout(function () { if (fx && fx.tail === tail) fxEndTail(0); }, Math.max(rise, fall) * 1000 + 60);
    }
    function fxEndTail(sec) {
        var tail = fx && fx.tail;
        if (!tail) return;
        fx.tail = null;
        clearTimeout(tail.timer);
        clearTimeout(tail.guard);
        fxRamp(tail.gain, 0, sec || 0);
        setTimeout(function () {
            if (fx && fx.tail && fx.tail.el === tail.el) return; // already lined up again
            tail.el.pause();
            tail.el.removeAttribute('src');
            tail.el.load();
        }, (sec || 0) * 1000 + 30);
    }
    function fxGiveUp() {
        var tail = fx && fx.tail;
        if (!tail || tail.handed) return;
        if (tail.kind !== 'manual') fx.skip = fx.el.currentSrc;
        fxEndTail(0);
        fxRamp(fx.gain, 1, 0.05);
        // a change by hand still happens, as Emby does it
        if (tail.kind === 'manual') { try { tail.go(); } catch (e) { } }
    }
    // Emby's own "next" (fxPatchManager wraps the one everybody calls)
    var fxOrig = {};
    function fxNextTrack() { return (fxOrig.nextTrack || pm.nextTrack).call(pm, pm.getCurrentPlayer()); }
    // A change by hand: the tail takes over the song where it is and Emby's change follows once it plays (a fraction of
    // a second later), so the two cross instead of the old song stopping. As Emby does it when nothing plays here,
    // with transitions off, during another transition or on a stream the tail can't follow.
    function fxManual(go) {
        var el = fx && fx.el;
        if (!el || FX.mode === 'off' || fx.tail || el.paused || el.seeking || !isFinite(el.duration) || el.currentTime < 0.3 ||
            el.duration - el.currentTime < 1 || !playingAudioItem() || /^blob:|\.m3u8/i.test(el.currentSrc || '')) return go();
        return new Promise(function (resolve, reject) {
            fxHand('manual', 0, 0, function () {
                var r;
                try { r = go(); } catch (e) { reject(e); return r; }
                Promise.resolve(r).then(resolve, reject);
                return r;
            });
        });
    }
    function fxPatchManager(m) {
        if (!m || m.__albumtintFx) return;
        m.__albumtintFx = true;
        ['nextTrack', 'previousTrack', 'setCurrentPlaylistItem'].forEach(function (name) {
            var orig = m[name];
            if (typeof orig !== 'function') return;
            fxOrig[name] = orig;
            m[name] = function () { var self = this, args = arguments; return fxManual(function () { return orig.apply(self, args); }); };
        });
        var play = m.play;
        if (typeof play === 'function') {
            // only music for music: a video started over a song goes as Emby does it
            m.play = function (options) {
                var self = this, args = arguments, items = options && options.items;
                if (!items || !items.length || !items.every(function (it) { return it.MediaType === 'Audio'; })) return play.apply(self, args);
                return fxManual(function () { return play.apply(self, args); });
            };
        }
    }
    // Emby's audio player: pause, resume, stop and another song by hand go through the fades
    function fxPatch(player) {
        if (!player || player.id !== 'htmlaudioplayer' || player.__albumtintFx) return;
        player.__albumtintFx = true;
        var play = player.play, pause = player.pause, unpause = player.unpause, stop = player.stop;
        function live(self) { var el = self._mediaElement; return fx && el && fx.el === el && !el.paused ? el : null; }
        function later(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
        player.play = function () {
            var self = this, args = arguments, tail = fx && fx.tail;
            // a transition's own next song goes straight on
            if (tail && tail.handed && !tail.crossing) return play.apply(self, args);
            if (tail) fxEndTail(tail.crossing ? 0.3 : 0);
            var el = live(self);
            if (!el || el.currentTime < 0.3) return play.apply(self, args);
            fxRamp(fx.gain, 0, 0.15);
            return later(160).then(function () { return play.apply(self, args); });
        };
        player.pause = function () {
            var self = this, args = arguments;
            if (!live(self)) return pause.apply(self, args);
            fxEndTail(0.15);
            fxRamp(fx.gain, 0, 0.22);
            clearTimeout(fx.pend);
            fx.pend = setTimeout(function () { fx.pend = 0; pause.apply(self, args); }, 230);
        };
        player.unpause = function () {
            var el = this._mediaElement;
            if (fx && fx.el === el) {
                // pressed again while it fades out: it comes back without having stopped
                if (fx.pend) { clearTimeout(fx.pend); fx.pend = 0; fxRamp(fx.gain, 1, 0.2); return; }
                if (el.paused) fxRamp(fx.gain, 0, 0);
            }
            return unpause.apply(this, arguments);
        };
        player.stop = function () {
            var self = this, args = arguments, tail = fx && fx.tail;
            if (fx && fx.pend) { clearTimeout(fx.pend); fx.pend = 0; }
            // Emby stops the old song on its way to the next one: the tail goes on with it
            if (tail && tail.handed && !tail.crossing && Date.now() - tail.next < 4000) return stop.apply(self, args);
            if (!live(self)) { fxEndTail(0); return stop.apply(self, args); }
            fxEndTail(0.2);
            fxRamp(fx.gain, 0, 0.3);
            return later(310).then(function () { return stop.apply(self, args); });
        };
    }

    function hookPlayback(attempt) {
        // Emby's own startup has to finish first: the AMD loader exists a moment before app.js has set up the
        // modules, and requiring playbackManager in that gap loads it half-configured so the app never starts
        if (typeof window.require !== 'function' || !window.ConnectionManager || !document.querySelector('.view')) {
            if ((attempt || 0) < 240) setTimeout(function () { hookPlayback((attempt || 0) + 1); }, 250);
            return;
        }
        hookBackdrop();
        hookSettingsMenu();
        window.require(['playbackManager', 'events'], function (p, ev) {
            pm = p && p.default ? p.default : p;
            events = ev && ev.default ? ev.default : ev;
            ['playbackstart', 'playbackstop', 'playerchange', 'trackchange'].forEach(function (name) { events.on(pm, name, update); });
            ['playbackstart', 'playerchange'].forEach(function (name) { events.on(pm, name, function () { fxPatch(pm.getCurrentPlayer()); }); });
            fxPatch(pm.getCurrentPlayer());
            fxPatchManager(pm);
            update();
        }, function (e) { console.warn('[AlbumTint] playback hook unavailable', e); });
    }

    function hookSettingsMenu() {
        if (!window.Emby || typeof Emby.importModule !== 'function') return;
        Emby.importModule('./modules/actionsheet/actionsheet.js').then(function (mod) {
            var menu = mod.default || mod;
            if (menu.__albumtintSettingsMotion) return;
            menu.__albumtintSettingsMotion = true;
            var show = menu.show;
            menu.show = function (options) {
                var anchor = options && options.positionTo;
                if (root.classList.contains('albumtint-osd') && anchor && anchor.closest &&
                    anchor.closest('.btnVideoOsdSettings') && !matchMedia('(max-width: 40em), (prefers-reduced-motion: reduce)').matches) {
                    options = Object.assign({}, options, { dialogClass: 'albumtint-settings' });
                }
                return show.call(this, options);
            };
        }).catch(function (error) { console.warn('[AlbumTint] settings motion unavailable', error); });
    }

    function start() {
        var style = document.createElement('style');
        style.id = 'albumtint-style';
        style.textContent = STYLE;
        document.head.appendChild(style);
        document.addEventListener('viewshow', update, true);
        document.addEventListener('viewshow', onViewShow, true);
        document.addEventListener('viewbeforeshow', onViewBeforeShow, true);
        document.addEventListener('pointerdown', onPointerDown, true);
        ['loadstart', 'playing', 'seeking', 'seeked', 'timeupdate', 'ended'].forEach(function (name) { document.addEventListener(name, fxEvent, true); });
        document.addEventListener('timeupdate', ownLyricsCheck, true);
        document.addEventListener('click', onLyricsToggle, true);
        window.addEventListener('hashchange', update);
        window.addEventListener('popstate', update);
        hookPlayback();
        update();
    }

    window.AlbumTint = {
        refresh: update,
        enabled: function () { return !isDisabled(); },
        disable: function () { try { localStorage.setItem(DISABLED_KEY, '1'); } catch (e) { } update(); },
        enable: function () { try { localStorage.removeItem(DISABLED_KEY); } catch (e) { } update(); },
        _schemeFor: schemeFor,
        // for checks: where the music fades and transitions are
        _audio: function () {
            return fx && { gain: fx.gain.gain.value, tail: !!fx.tail, kind: fx.tail && fx.tail.kind, handed: !!(fx.tail && fx.tail.handed),
                crossing: !!(fx.tail && fx.tail.crossing), tailGain: fx.tailEl ? fx.tailEl.gain.gain.value : null, cross: FX.cross, mode: FX.mode, load: fx.load };
        }
    };

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
    else start();
})();
