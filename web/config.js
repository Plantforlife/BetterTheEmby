define(['loading', 'emby-input', 'emby-button', 'emby-checkbox', 'emby-textarea', 'emby-select'], function (loading) {
    'use strict';

    var pluginId = '6f3c2a8e-4b7d-4e1a-9c55-a1b7d0e2f4c3';

    // The page is written in Chinese (config.html); this is its English, for whoever picks English at the top.
    // The choice is kept in this browser.
    var LANG_KEY = 'bettertheemby.config.lang';
    var EN = {
        language: 'Language',
        heroDesc: 'A better-looking, easier Emby web client. Changes apply after reloading the web client.',
        music: 'Music',
        lookDesc: 'The overall style and loading speed',
        musicDesc: 'The player\'s colours, background and lyrics, and the transitions between songs',
        librariesDesc: 'Library tabs, folder tabs and version names',
        playbackDesc: 'Videos in other players',
        searchDesc: 'Better search results, and pinyin',
        netEaseDesc: 'Artist and album facts for music libraries',
        inDev: 'In development',
        grainStrength: 'Film grain on the background',
        grainStrengthDesc: '0 turns it off (an invisible fine noise stays, which keeps the background from banding); 20 by default.',
        crossfadeSecondsDesc: 'How long different songs cross; a change by hand crosses for at most 2 seconds.',
        reloadNote: 'Changes apply after reloading the web client.',
        look: 'Look',
        modernUI: 'Modern UI',
        modernUIDesc: 'Banners, art behind pages, detail backdrops, motion, glass header.',
        albumTint: 'Album colours and lyrics',
        albumTintDesc: 'The player takes its colours from the cover, on a background that flows slowly; when the song changes, the new cover\'s colours spread from the cover. Lyrics in the style of Apple Music.',
        pluginLyrics: "The plugin's own lyrics",
        pluginLyricsDesc: "Emby's own lyrics need Emby Premiere. When the player has none, the plugin reads the .lrc file beside the song or the lyrics tag in the song (FLAC, MP3, M4A, Ogg) and shows those, styled and scrolled the same; when Emby has lyrics, Emby's are used.",
        onlineLyrics: 'Lyrics from NetEase when there are none',
        onlineLyricsDesc: "When the song's files have no lyrics either, the plugin finds the same song on NetEase Cloud Music by title, artists and length and downloads its lyrics (with a translation when there is one), kept in Emby's cache folder. The title and artists are sent to NetEase.",
        audioFades: 'Music fades and smart transitions',
        audioFadesDesc: 'In desktop browsers songs fade in and out when they are started by hand, resumed, paused, stopped or sought, and changing songs (on its own or by hand) no longer stops; how is set under Transition between songs.',
        transitionMode: 'Transition between songs',
        transitionAuto: 'Auto (recommended): seamless within an album, a crossfade between other songs, a fade-out or silence at the end skipped',
        transitionCrossfade: 'Crossfade: every change crosses over the length below',
        transitionGapless: 'Gapless: only the pause between songs goes, no crossing, fade-outs play to the end',
        transitionOff: 'Off: Emby\'s own changes',
        crossfadeSeconds: 'Crossfade length (seconds)',
        webCache: 'Web client cache',
        webCacheDesc: 'Caches the web client\'s files in the browser (HTTPS only), so it opens faster.',
        libraries: 'Libraries',
        simplifyTabs: 'Simpler tabs',
        simplifyTabsDesc: 'Video libraries keep shows/films, suggestions and favourites; music libraries keep albums.',
        seriesTab: 'Series tab',
        seriesTabDesc: 'Lists the franchises of a video library, from Emby collections.',
        folderTabs: 'Folder tabs (JSON)',
        folderTabsDesc: 'Music libraries whose tabs are their folders; see the README for the format. Empty: none.',
        shortVersionNames: 'Short version names',
        shortVersionNamesDesc: 'A detail page\'s version picker shows what comes after the first " - " of each name, leaving off the title it starts with.',
        playback: 'Playback',
        externalPlayer: 'External player on Android',
        externalPlayerDesc: 'In Android browsers and the web client added to the home screen, videos go to the player below (the file itself, not transcoded, from where Emby would have started). Music, Live TV and casting stay as they are.',
        externalPlayerPackage: 'Package of the external player',
        externalPlayerPackageDesc: 'REX Player is xyz.mpv.rex, mpv is is.xyz.mpv, VLC is org.videolan.vlc, MX Player is com.mxtech.videoplayer.ad. Empty: REX Player (browsers do not offer the Android app chooser for a web link, so one has to be named).',
        externalPlayerMenu: 'Open in button',
        externalPlayerMenuDesc: 'The detail page gets a button that lists the players this device can open: PotPlayer on Windows, IINA on a Mac, Infuse on Apple devices, REX, mpv and MX Player on Android, plus VLC, nPlayer and others, and copying the stream URL. VLC and mpv on a computer need a link handler installed first (vlc-protocol, mpv-handler).',
        search: 'Search',
        smartSearch: 'Title search',
        smartSearchDesc: 'Shows, films, albums and album artists; albums also match their album artist. Episodes and songs match only their own name.',
        pinyinSearch: 'Pinyin search',
        pinyinSearchDesc: 'Full pinyin or initials (gdyg → 孤独摇滚), with n and l alike.',
        pinyinIndex: 'Pinyin A–Z index',
        pinyinIndexDesc: 'The index beside library grids shows A–Z instead of characters.',
        lab: 'Experimental',
        labDesc: 'Still in development and off on a new install; they may be incomplete, and can be turned off again any time',
        netEase: 'NetEase Cloud Music',
        netEaseSpacing: 'Pause between lookups (ms)',
        rotateAddress: 'Rotate client address',
        rotateAddressDesc: 'Sends a different mainland address in X-Real-IP with every lookup, which gets past NetEase\'s per-address limit; when that address is taken for one abroad, the lookup is made again under the server\'s own. NetEase does not offer this and it may stop working; turn it on at your own discretion.',
        netEaseCookie: 'NetEase cookie (optional)',
        netEaseCookieDesc: 'Used only when an anonymous lookup is refused. The whole Cookie header or just the MUSIC_U value; a spare account is best.',
        save: 'Save'
    };

    function savedLang() {
        try { return localStorage.getItem(LANG_KEY) === 'en' ? 'en' : 'zh'; } catch (e) { return 'zh'; }
    }
    var lang = savedLang();
    function t(zh, en) { return lang === 'en' ? en : zh; }

    // The text emby-input / emby-textarea / emby-select drew from their label attribute. Only that text: the
    // <label> of a select or a textarea holds the field itself.
    function setLabel(field, text) {
        field.setAttribute('label', text);
        var box = field.closest('.inputContainer, .selectContainer');
        var holder = box && box.querySelector('.selectLabelText, .emby-textarea-labeltext, label.inputLabel');
        if (holder && !holder.contains(field)) holder.textContent = text;
    }
    function applyLang(view) {
        view.querySelectorAll('[data-i18n]').forEach(function (el) {
            if (el.__zh == null) el.__zh = el.textContent;
            el.textContent = lang === 'en' ? EN[el.getAttribute('data-i18n')] || el.__zh : el.__zh;
        });
        view.querySelectorAll('[data-i18n-label]').forEach(function (field) {
            if (field.__zh == null) field.__zh = field.getAttribute('label');
            setLabel(field, lang === 'en' ? EN[field.getAttribute('data-i18n-label')] || field.__zh : field.__zh);
        });
        var picker = view.querySelector('#configLanguage');
        if (picker) picker.value = lang;
    }
    // the language never stands in the way of the settings themselves
    function tryApplyLang(view) {
        try { applyLang(view); } catch (e) { console.warn('[BetterTheEmby] settings language', e); }
    }

    function folderTabsProblem(text) {
        if (!text.trim()) return null;
        try {
            var value = JSON.parse(text);
            if (!Array.isArray(value)) return t('应为数组', 'should be an array');
            for (var i = 0; i < value.length; i++) {
                if (!value[i] || !value[i].library || !Array.isArray(value[i].shelves)) return t('第 ' + (i + 1) + ' 项缺少 library 或 shelves', 'entry ' + (i + 1) + ' needs library and shelves');
            }
            return null;
        } catch (e) {
            return t('JSON 格式错误：', 'not valid JSON: ') + e.message;
        }
    }

    return function (view) {
        var picker = view.querySelector('#configLanguage');
        if (picker) picker.addEventListener('change', function () {
            lang = this.value === 'en' ? 'en' : 'zh';
            try { localStorage.setItem(LANG_KEY, lang); } catch (e) { }
            tryApplyLang(view);
        });

        // the grain's number beside its slider
        var grain = view.querySelector('#grainStrength'), grainOut = view.querySelector('#grainStrengthValue');
        function showGrain() { if (grain && grainOut) grainOut.textContent = grain.value; }
        if (grain) grain.addEventListener('input', showGrain);
        // fields that only matter with another one on (and the crossfade length with a mode that crosses) look off
        function syncDeps() {
            view.querySelectorAll('[data-depends]').forEach(function (box) {
                var on = box.getAttribute('data-depends').split(' ').every(function (key) {
                    var c = view.querySelector('input[data-key=' + key + ']');
                    return !c || c.checked;
                });
                var modes = box.getAttribute('data-modes'), mode = view.querySelector('#transitionMode');
                if (on && modes && mode) on = modes.split(' ').indexOf(mode.value || 'auto') >= 0;
                box.classList.toggle('bte-off', !on);
            });
        }
        view.addEventListener('change', syncDeps);
        view.querySelectorAll('.bte-chip').forEach(function (chip) {
            chip.addEventListener('click', function () {
                var card = view.querySelector('#' + chip.getAttribute('data-target'));
                if (card) card.scrollIntoView({ behavior: 'smooth', block: 'start' });
            });
        });

        view.addEventListener('viewshow', function () {
            tryApplyLang(view);
            loading.show();
            ApiClient.getPluginConfiguration(pluginId).then(function (config) {
                view.querySelectorAll('input[type=checkbox][data-key]').forEach(function (box) {
                    box.checked = !!config[box.getAttribute('data-key')];
                });
                view.querySelector('#folderTabs').value = config.FolderTabs || '';
                view.querySelector('#externalPlayerPackage').value = config.ExternalPlayerPackage == null ? 'xyz.mpv.rex' : config.ExternalPlayerPackage;
                view.querySelector('#netEaseSpacing').value = config.NetEaseSpacingMs || 1500;
                view.querySelector('#crossfadeSeconds').value = config.CrossfadeSeconds == null ? 6 : config.CrossfadeSeconds;
                view.querySelector('#transitionMode').value = config.TransitionMode || 'auto';
                if (grain) grain.value = config.GrainStrength == null ? 20 : config.GrainStrength;
                showGrain();
                syncDeps();
                view.querySelector('#netEaseCookie').value = config.NetEaseCookie || '';
                loading.hide();
            });
            // the version in the heading
            ApiClient.getInstalledPlugins().then(function (list) {
                var id = pluginId.replace(/-/g, ''), me = (list || []).filter(function (p) { return String(p.Id).replace(/-/g, '').toLowerCase() === id; })[0];
                var v = view.querySelector('#bteVersion');
                if (me && v) v.textContent = 'v' + me.Version;
            }, function () { });
            // a warning on an Emby version the plugin hasn't been tried on
            ApiClient.getSystemInfo().then(function (info) {
                var tried = (window.BetterTheEmbySettings || {}).testedEmby || [], box = view.querySelector('#bteCompat');
                if (box && !window.BetterTheEmbySettings) {
                    box.textContent = t('网页端还没有加载插件的文件。先按 Ctrl+F5 刷新；刷新后仍有这条提示，说明 Emby 没有权限写网页目录，做法见 README 的「安装」。', 'The web client has not loaded the plugin\'s files. Reload it with Ctrl+F5; if this stays, Emby may not write to its web folder: see Installation in the README.');
                    box.hidden = false;
                    return;
                }
                if (!box || !info || !info.Version || !tried.length || tried.indexOf(info.Version) >= 0) return;
                box.textContent = t('当前 Emby {0} 未经本插件测试（已测试：{1}），个别页面可能显示异常；有问题时可在下面关掉对应功能。', 'Emby {0} has not been tried with this plugin (tried: {1}); some pages may look wrong, and each part can be turned off below.').replace('{0}', info.Version).replace('{1}', tried.join(', '));
                box.hidden = false;
            }, function () { });
        });

        view.querySelector('.betterTheEmbyConfigForm').addEventListener('submit', function (e) {
            e.preventDefault();
            var form = this, folderTabs = form.querySelector('#folderTabs').value;
            var problem = folderTabsProblem(folderTabs);
            if (problem) {
                Dashboard.alert({ message: problem });
                return false;
            }
            loading.show();
            ApiClient.getPluginConfiguration(pluginId).then(function (config) {
                form.querySelectorAll('input[type=checkbox][data-key]').forEach(function (box) {
                    config[box.getAttribute('data-key')] = box.checked;
                });
                config.FolderTabs = folderTabs.trim();
                config.ExternalPlayerPackage = form.querySelector('#externalPlayerPackage').value.trim();
                config.NetEaseSpacingMs = parseInt(form.querySelector('#netEaseSpacing').value, 10) || 1500;
                var crossfade = parseInt(form.querySelector('#crossfadeSeconds').value, 10);
                config.CrossfadeSeconds = isNaN(crossfade) ? 6 : Math.max(0, Math.min(12, crossfade));
                config.TransitionMode = form.querySelector('#transitionMode').value || 'auto';
                if (grain) config.GrainStrength = Math.max(0, Math.min(100, parseInt(grain.value, 10) || 0));
                config.NetEaseCookie = form.querySelector('#netEaseCookie').value.trim();
                ApiClient.updatePluginConfiguration(pluginId, config).then(function (result) {
                    Dashboard.processPluginConfigurationUpdateResult(result);
                });
            });
            return false;
        });
    };
});
