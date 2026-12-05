    // ---------- phones: the document scrolls, the way an ordinary site does ----------

    // Safari shrinks its toolbar as a page scrolls, shows the page under the status bar and the toolbar, and goes
    // back to the top on a tap on the status bar, but only while the document itself scrolls (Chrome on Android
    // hides its address bar the same way). Emby locks the document and scrolls a container per page instead: the
    // page itself or its tab, an emby-scroller marked data-bindheader. On phones that container is let out into the
    // document (modernui.css, html.mui-docscroll) and its scroller is told so: positions, sizes and scrolling go to
    // the document, and the document's scroll events go on to the container, where Emby's virtual grids and its
    // header listen. Each page and each tab keeps its own place, as it did in its own container.
    var FRAME = '.scrollFrameY[data-bindheader="true"]';
    var docEl = document.scrollingElement || document.documentElement, docScroll = false, docReady = false;
    function docY(includeOverscroll) {
        var y = docEl.scrollTop;
        return includeOverscroll === true ? y : Math.max(0, y);
    }
    function docScrollTo(y, behavior) {
        y = Math.max(0, Math.round(y || 0));
        try { docEl.scrollTo({ top: y, behavior: behavior || 'instant' }); } catch (e) { docEl.scrollTop = y; }
    }
    function docSave(frame) { if (frame) frame.__muiDocY = docY(); }
    function docRestore(frame) { docScrollTo(frame && frame.__muiDocY || 0); }
    // what scrolls a page: the page itself, or its active tab (one of Emby's or one of ours)
    function pageFrame(page) {
        page = page || document.querySelector('.page:not(.hide):not(.dialog)');
        if (!page || !page.matches) return null;
        if (page.matches(FRAME)) return page;
        return page.querySelector(':scope > .tabContent.is-active') || page.querySelector(':scope > ' + FRAME);
    }
    function isDocScroller(s) {
        var f = s && s.frame;
        return docScroll && !!f && !(s.options && s.options.horizontal) && f.getAttribute('data-bindheader') === 'true' && !f.closest('.dialog');
    }
    // Emby's scroller (smoothscroller.js), for the containers that scroll pages. Scrolling to an element (focus
    // scrolling, for keyboards and remotes) goes through slideTo and does nothing there; touch doesn't use it.
    function patchScroller() {
        return Emby.importModule('./modules/scroller/smoothscroller.js').then(function (m) {
            var proto = (m && m.default || m).prototype;
            if (!proto || typeof proto.getScrollTop !== 'function') return false;
            if (proto.__muiDoc) return true;
            proto.__muiDoc = true;
            function over(name, fn) {
                var own = proto[name];
                if (typeof own === 'function') proto[name] = function () { return isDocScroller(this) ? fn.apply(this, arguments) : own.apply(this, arguments); };
            }
            over('getScrollTop', docY);
            over('getLastScrollTop', docY);
            over('getScrollHeight', function () { return docEl.scrollHeight; });
            // the screen, where the container's box was: Emby's virtual grids measure what is in view against it
            over('getScrollContainerBoundingClientRect', function () {
                var f = this.frame.getBoundingClientRect(), h = Math.max(window.innerHeight, docEl.clientHeight);
                return { left: f.left, right: f.right, width: f.width, x: f.left, top: 0, y: 0, bottom: h, height: h };
            });
            over('scrollToPosition', function (pos) {
                var top = pos && (pos.position != null ? pos.position : pos.top);
                if (top != null) docScrollTo(top, pos.behavior || 'smooth');
                return Promise.resolve();
            });
            over('scrollBy', function (delta) { if (delta) docScrollTo(docY() + delta); });
            return true;
        });
    }
    // html.mui-scrolled while the document is scrolled away from its top (the header's band on lists, seasons and people)
    function markScrolled() {
        var s = docScroll && docY() > 2;
        if (root.classList.contains('mui-scrolled') !== s) root.classList.toggle('mui-scrolled', s);
    }
    function onDocScroll() {
        if (!docScroll) return;
        markScrolled();
        var f = pageFrame();
        if (f) {
            f.dispatchEvent(new Event('scroll'));
        }
    }
    // the page's scrolling moves between the document and its container (at start, and when a phone turns
    // sideways, which is no phone layout any more): it keeps its place, and Emby's scrollers and virtual grids
    // measure again
    function syncDocScroll() {
        var on = docReady && isPhone();
        if (on === docScroll) return;
        var f = pageFrame(), y = f ? (docScroll ? docY() : f.scrollTop) : 0;
        docScroll = on;
        root.classList.toggle('mui-docscroll', on);
        if (on) {
            if (f) f.scrollTop = 0;
            docScrollTo(y);
        } else {
            docScrollTo(0);
            if (f) f.scrollTop = y;
        }
        document.querySelectorAll(FRAME).forEach(function (fr) {
            if (fr.scroller && typeof fr.scroller.notifyResized === 'function') fr.scroller.notifyResized();
            fr.querySelectorAll('.itemsContainer').forEach(function (ic) {
                var vs = ic.scroller;
                if (vs && typeof vs._scrollTargetSizeChanged === 'function') vs._scrollTargetSizeChanged([]);
            });
        });
        if (f) f.dispatchEvent(new Event('scroll'));
    }

