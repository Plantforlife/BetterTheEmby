    // ---------- now-playing bar: a docked player on the desktop, a floating mini player on phones ----------
    // Emby lays the bar out as one row, with the position slider pinned along its top edge and only the elapsed time
    // shown. The stylesheet turns it into a grid with the slider under the transport; here the elapsed time moves out
    // of the transport group to sit before the slider, and a duration of our own follows it. Nothing else moves: the
    // sliders are custom elements that drop their parts when they are taken out of the page and never get them back.
    function arrangeBar(bar) {
        if (!bar || bar.__muiBar) return;
        var top = bar.querySelector('.nowPlayingBarTop'), slider = bar.querySelector('.nowPlayingBarPositionContainer');
        var time = bar.querySelector('.nowPlayingBarCurrentTime');
        if (!top || !slider || !time || slider.parentNode !== top) return;
        bar.__muiBar = true;
        var duration = el('div', 'mui-bar-duration');
        top.append(time, duration);
        bar.classList.add('mui-bar');
        // Emby rewrites the elapsed time on every tick; the duration follows it from the same player.
        function showDuration() {
            var ticks = 0;
            try { ticks = pm && pm.duration ? pm.duration() : 0; } catch (e) { }
            var text = ticks > 0 ? clock(ticks / 1e7) : '';
            if (duration.textContent !== text) duration.textContent = text;
        }
        new MutationObserver(showDuration).observe(time, { childList: true, characterData: true, subtree: true });
        showDuration();
    }
    function clock(seconds) {
        seconds = Math.round(seconds);
        var h = Math.floor(seconds / 3600), m = Math.floor(seconds % 3600 / 60), s = seconds % 60;
        return (h ? h + ':' + (m < 10 ? '0' : '') : '') + m + ':' + (s < 10 ? '0' : '') + s;
    }


    // ---------- video player: play / pause feedback ----------

    var lastInput = 0;
    function bindPlayer() {
        if (!events || !pm) return;
        var p = pm.getCurrentPlayer ? pm.getCurrentPlayer() : null;
        if (p === player) return;
        if (player) { events.off(player, 'pause', onPause); events.off(player, 'unpause', onUnpause); }
        player = p;
        if (player) { events.on(player, 'pause', onPause); events.on(player, 'unpause', onUnpause); }
    }
    function onPause() { flash('pause'); }
    function onUnpause() { flash('play_arrow'); }
    function flash(name) {
        // only right after a click or key press in the video player, not when playback pauses by itself
        if (Date.now() - lastInput > 700 || !/^videoosd/.test(routeInfo().path) || playingAudio()) return;
        var old = document.querySelector('.mui-osd-flash');
        if (old) old.remove();
        var f = el('div', 'mui-osd-flash');
        f.appendChild(el('i', 'md-icon md-icon-fill', name));
        f.addEventListener('animationend', function () { f.remove(); });
        document.body.appendChild(f);
        setTimeout(function () { if (f.isConnected) f.remove(); }, 1200);
    }
    function onInput(e) {
        if (e.type === 'keydown') {
            if (e.key !== ' ' && e.key !== 'k' && e.key !== 'K' && e.key !== 'MediaPlayPause') return;
        } else if (e.target && e.target.closest && e.target.closest('.videoOsdBottom, .skinHeader, .dialogContainer, button')) {
            return; // the control bar has its own play button; the feedback is for clicks on the picture
        }
        lastInput = Date.now();
    }

