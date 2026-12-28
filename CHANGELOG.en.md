# Changelog

[中文](CHANGELOG.md) · **English**

## 1.0.5 — 2026-12-28

Lyrics without Emby Premiere, NetEase lookups that no longer fail now and then, and smaller web files; the phone layout is gone.

- **The phone layout is removed**, with its switch in the settings. It was never finished and has been off by default since 1.0.3. Phones show Emby's own pages, and the external player, Open in, title and pinyin search still work there.
- **Installing with Docker**: the official image runs Emby as an ordinary user that may not write to the web folder, so the plugin loads but nothing looks different. Give the container `UID=0` and `GID=0`, or give the web folder to Emby's user; see Install in the README. The log and the settings page now say so when it happens.
- Fixed: with *Rotate client address* on, some NetEase lookups failed and artists and albums went without photos and descriptions. NetEase sometimes took the made-up address for one abroad and answered with encrypted content; the lookup is now made again under the server's own address.

- The Series and Artists tabs and artist pages now look like the rest of the pages: the series panel's box and blurred colour wash, the glow behind each artist and the About card's box are gone, replaced by unboxed rows divided by hairlines; covers and photos use the detail page poster's corner; genres are a line of text separated by "·" instead of pill tags; titles and text are set lighter. A row's first cover lines up with the text above it, and card titles too long for the card end in an ellipsis. Artist pages take the album page's colouring: the background is tinted from the artist's photo (or, without one, the newest album cover), and the photo is round, as in Apple Music, with a halo in its colour; the songs' little covers have rounded corners; About keeps only the source line instead of repeating the album count and genres. The Artists tab is removed, with its switch in the settings; music libraries are still browsed by album, and artists are reached from their albums.
- Performance: an idle home page keeps the browser's main thread at about 3.7% instead of 8–11% (what is left is the banner's own crossfade). Every card's hover buttons — a few hundred on a page, unseen — had a backdrop blur that was recomputed whenever the banner moved; they are blurred only under the pointer now, which looks the same. The banner's slow zoom also pauses when the banner is scrolled away.
- Size: the build minifies the web files, and the phone layout is gone: about 190 KB on a first load instead of 506 KB, and a 396 KB DLL instead of 696 KB.
- Lyrics: also from M4A and Ogg/Opus lyrics tags and from older GB18030 `.lrc` files; a song with no lyrics in its files can get them from NetEase Cloud Music by title, artists and length (with the translation), kept in Emby's cache folder — setting *Lyrics from NetEase when there are none*, on by default. When they are the wrong ones, *Wrong? Try others* under the last line gets those of the next song on NetEase that fits as well.
- Security: the folder tabs (which name libraries and folders) are no longer in `bettertheemby.settings.js`, which anyone can load; a signed-in user gets them from `/BetterTheEmby/FolderTabs`, kept in the browser.
- Compatibility: Emby 4.10.2.0 and 4.10.3.0 (and the 4.11.0.21 beta, tried). On an Emby version not tried, the log and the settings page say so.
- Settings: the Series tab moves to a new *Experimental* card, off on a new install (saved settings stay as they are).
- Project: Modern UI's script and styles are split by feature and joined by the build; the fourth version number is set by the build, so a deploy needs no commit for it; unit tests, a GitHub Actions build with draft releases, and a smoke test.
- Lyrics without Emby Premiere. Emby's own lyrics need Premiere, and without it the player only asks for a subscription. Now the plugin reads the `.lrc` file beside the song, or the lyrics tag in it (LYRICS in FLAC, USLT in MP3), into the same lyrics panel: Emby times, highlights and scrolls them, a click seeks, and the plugin's Apple-Music style applies, also to songs without art. When Emby has lyrics, Emby's are used; Emby's Premiere check is left as it is. The endpoint answers only a signed-in user who can see the song. New setting *The plugin's own lyrics*, on by default.
- Music transitions: *Auto* and *Crossfade* now tell a fade-out at the end of a song and skip it to the next song, also the next track of the same album (before, only a silent end was skipped and a fade-out played to the end). They go by the level of the song's last 3 seconds or so: falling on for about 2.5 seconds to 6 dB or more under the song's usual level, or 20 dB or more under it. A part that gets quieter or a dip that comes back up doesn't count. Once a fade is found the next song comes in within 0.3 seconds and the old one is gone in 1.5 seconds. It is only skipped in a song's last tenth, so the song still counts as played. *Gapless* keeps fade-outs.

## 1.0.4.2 — 2026-11-29

A security fix; everyone should update.

- Security: overviews are stripped of HTML in an inert document of their own. They were parsed in an element of the page, where an `<img src=x onerror=...>` in metadata ran (the home banner, artist pages, episode lists and more show overviews), which could steal the signed-in token.
- Security: the folder tabs' album cache and Album Tint's item cache are kept per server and account and emptied when the account changes (the same kind as issue #1: a restricted account signed in on the same tab still got the previous account's results).

## 1.0.4.1 — 2026-11-28

- Fixed home and library Suggestions banners and page backgrounds reusing content from a previous Emby account. Spotlight favorites and search caches are also scoped to the server and account. [Issue #1](https://github.com/Plantforlife/BetterTheEmby/issues/1)
- The README and the changelog are in Chinese first, with the English in `README.en.md` and `CHANGELOG.en.md`. The README has more and sharper screenshots from a real library: the home page's rows, further down the details, the pickers, a season's episodes, the kinds of libraries, folder tabs, search suggestions, the queue, the docked player bar and the settings page.

## 1.0.4 — 2026-11-28

Music: a flowing player background, and fades and smart transitions between songs; a new settings page. The phone layout, the music library's artist pages and the Series tab are still in development.

- Music player: the background flows. Five colours from the cover drift slowly into each other (WebGL at up to 1.6 million pixels with a dither of about 1.5 8-bit steps that changes every frame, so the dark gradients don't band; the cover's halo is drawn in it too, since the two big soft box-shadows it was made of showed rings; about 30 frames a second, only while the player shows; still with reduced motion), under a light film grain drawn at the screen's own pixels, which also breaks up the 8-bit steps that showed as bands in the dark gradients; its strength is a setting (**Film grain on the background**, 0–100, 20 by default). When the song changes, the new cover's colours spread from the cover over the screen as a soft rippling front.
- Music in desktop browsers: songs fade in and out when they are started by hand, resumed, paused, stopped, changed by hand or sought, and the change to the next song no longer stops: a second player goes on with the end of the old song while Emby loads the next. New setting **Transition between songs**: *Auto* (default) joins the next track of the same album seamlessly (the hand-over is timed by how long Emby takes to start the next song, measured on every change), crosses into other songs over **Crossfade length** (6 seconds), and hands an end that fades out or falls silent over early; *Crossfade*, *Gapless* and *Off* do one thing each. A song changed by hand (next, previous, one from the queue or a list) crosses too, over at most 2 seconds. A song that follows the last one on its own starts at full level. **Music fades and smart transitions** (on) turns all of it off. The settings page is also in the dashboard's menu, under Advanced, and is laid out in cards by part (look, music, libraries, playback, search, NetEase) with a jump bar at the top; fields that depend on another switch dim while it is off.

## 1.0.3 — 2026-11-28

A public release on top of 1.0.2.1. The phone layout is still a work in progress, and it is off by default.

- Android: videos can play in an external player, REX Player by default. New settings **External player on Android** (off by default) and **Package of the external player** (`xyz.mpv.rex`; empty lets Android ask). With it on, in an Android browser or the web client added to the home screen, every way of playing a video (play and resume buttons, episode and Continue Watching cards, the phone layout's buttons, the context menu) opens the file itself in that player, not transcoded, in the chosen version, with its title and from where Emby would have started. Music, Live TV, remote files and casting stay with Emby.
- Android browsers showing the desktop site (Edge on Android, whose user agent then reads "X11; Linux x86_64") count as Android too, by a touch screen as the main pointer; they played videos in the browser.
- An empty package means REX Player: browsers open a web link to a video without a named app in the browser itself, never in Android's app chooser.
- An open web client reloads itself when it comes back to the foreground after the plugin was updated or its settings saved (unless something plays). It used to go on with the old scripts and settings until reloaded by hand.
- Touch screens: the video player's play and skip buttons in the middle of the screen no longer jump down while the controls hide or come back (paused videos included).
- The automatic reload also notices an update that only changes styles (a new modernui.css) or Album Tint.
- New setting **Open in button** (off by default): the detail page of a video, series or season gets a button listing the players this device has links for (PotPlayer on Windows; IINA on a Mac; Infuse on Apple devices; REX Player, mpv and MX Player on Android; VLC, nPlayer, Stellar Player, DanDanPlay and others), plus copying the stream URL. It opens the file itself in the picked version with the picked external subtitle and the resume position. The player list is adapted from embyLaunchPotplayer (MIT, bpking1 and chen3861229).
- Phones take the desktop's look: the header's buttons are separate dark frosted circles (no capsule, no light along the top, no colour taken up from the picture under them), the round buttons of details are the desktop's clear ones with their names under them, the Play button is white on every video page, and 更多, the season heading and the chosen episode are white or grey instead of blue. Menus open like the desktop's, without a spring.
- The **Liquid glass** option is gone, with its refraction and springs.
- Phones: one 16px page edge, rows 32px apart with their heading 12px over the cards, grids with 16px between rows, headings at 22px, a quieter background wash, and card pictures that only fade in.
- Phones: pages no longer slide over a snapshot of the last page. The browser stopped drawing until the next page was built, so taps and back swipes stalled, and after a back swipe the page could stop responding. A page now fades in, a detail page shows after at most 600ms (its artwork fades in when it comes), and a page you go back to shows at once.
- Phones rebuilt after Emby's iOS app on Emby's own pages and scrolling: a fixed header with search on the right; compact rows with blue 更多, resume lines and counts; movie, show and episode details drawn as a layer at the top of the page (artwork behind the header fading into a tinted page, centred logo and facts, a blue 继续/播放 pill, round buttons), inserted before the page shows so it never flashes; an episode row on shows that picks what Play plays; details slide in from the right over the page they were opened from.
- Phones: the old rebuilt detail page and its scroll-linked artwork, the entrance hold, the popover menus, the blurred page art and the backdrop filters are gone. Pages flashed on the way in, scrolling stuttered and a back swipe on a real phone could freeze the page.
- Fixed: PotPlayer resumed at the wrong position (a clock() name clash).
- Phones, closer to Emby's iOS app: on details the header's search and a ⋯ (Emby's item menu) share a capsule; framed round buttons with audio, subtitle and version pickers whose choice goes to Play (versions list picture, codec, bit rate and size), a wider Play pill, the rating in a small frame, 4:5 cast photos, larger episode cards. Libraries lose their tab row and toolbar for a ⋯ menu of their views, sort, filter and display options, with left-aligned grids. Home rows take the reference's sizes, with Emby's mark in the header. A season opens as a plain episode list under a header with its name. The page under a sliding details page drifts left and dims.
- Phones, after the rest of the reference: stills after the cast (a film's or show's backdrops, else its chapter pictures); once Play scrolls under the header a small Play shows there on the page's tint; 其他类似 is called 相似作品; the sliding details page has rounded corners; versions open a bottom panel with each version's size, bit rate, resolution, range and codec and a green button that plays it; a season's episodes show their overview beside the picture with ↑ in the header; a person opens as a grid of their films and shows with ♡ and ⋯ in the header.
- Phones: the document scrolls again, as in 1.0.2, so pages run on under Safari's status bar and toolbar instead of ending in bands of solid colour (Safari filled both strips with the colour of the header, of Emby's full-screen background layer and of the tab bar). No tab bar: search is on the right of the header on home and in libraries. The header has no band; its buttons have dark fills of their own. On details the status bar above the page takes the colour of the artwork's top edge.
- Phones, as agreed in a mockup: details sit on a blurred, dimmed copy of their artwork that fades into a tint taken from it (bright pictures are dimmed more); the header gets a band once the page scrolls (dark on lists, seasons and people; the page's tint on details once Play is in the header); libraries lose the letter index; row headings 16px, card titles 12px, 更多 13px, overviews 13px, slightly smaller cast cards and larger episode cards.
- Phones: bigger round buttons on details (42px). Switching episodes no longer makes the buttons and the facts flash: the version button and the picture size wait for the full episode instead of disappearing for a moment, unchanged values aren't rewritten, and episodes already fetched show at once. The logo and the title take the same height, so the page doesn't jump when the logo loads; a show keeps room for its episode line; the season picker and 更多 are easier to tap; genres and overviews from an earlier item no longer stay.
- Phones: the phone layout is off by default. With it off, a phone keeps Emby's own pages, held upright or sideways, with the plugin's functions that leave the look alone: the external player on Android, Open in on details, title and pinyin search and the pinyin A–Z index. Turn on **Phone layout** on the settings page for the phone layout described above. In Safari on the iPhone a back swipe can leave a page frozen for a few seconds; Emby's own web client does this too.

## 1.0.2.1 — 2026-11-07

A small fix release on top of 1.0.2. The phone layout is still a work in progress.

- Desktop: no strip along the window's bottom edge on the player, under a video, or on any page once playback stopped. The gap kept below the docked bar stayed after the bar was hidden, in Emby's footer colour. The shade under the bar now fades out with it as the player opens.
- Drawer search: the suggestions under the search box show again (the list stayed empty). Emby calls the box's suggestion source on its menu's options, not on the box, so it read no text.

## 1.0.2 — 2026-11-06

> **The phone layout is still a work in progress.** It is usable on the iPhone (Safari) and on Android, but unfinished: expect rough edges, and it may change a lot in the next versions. The desktop layout is the finished part.

- Phones: pages scroll like an ordinary site, so Safari's toolbar shrinks away and pages run on under the status bar; pages slide in and out; the header's controls, the tabs and the detail buttons are frosted glass (iOS 26 style liquid glass is an option on the settings page) and turn light with dark glyphs over a bright picture; menus open from their button; a floating mini player; video details with full-width artwork, an episode strip and five controls; album pages with the cover beside the title; a library letter index you can scrub; Apple Music style player panels.
- Desktop: a docked frosted player bar; the lyrics and queue panels glide in and out; detail buttons in one clear glass; version, audio and subtitle menus open at their select, and versions show short names.
- Music and search: search finds album artists and their albums, also by pinyin; album colours are sampled the same way on phones and desktops.
- Settings page in Chinese, with English to pick; a new **Liquid glass** option.

The builds deployed while 1.0.2 was made follow, newest first.

### 1.0.2.54

- Phone (Safari too): no square blocks behind the header's round buttons and capsule, and no leftover block where the tabs were, while pages slide. The browsers drew the glass's blur in the pictures they take for the slide without its rounded corners; while pages slide the header glass is a denser tint instead.
- Phone player, as in Apple Music: the lyrics and queue panels open with a 70px cover, the title over the artist and the playing item's ⋯ at the right; shuffle and repeat are translucent pills that turn white while on; the queue has a "Continue Playing" heading with the album it comes from, and a lighter grabber.

### 1.0.2.53

- Phone glass is now the frosted glass of the desktop's detail buttons: the page under it blurred behind a faint veil, a hairline edge and a soft light along the top, on the header, the tabs and the detail buttons; menus and the mini player are the desktop's darker menu glass, with rounded corners instead of capsules. The iOS 26 style liquid glass is still there: turn on 「液态玻璃」 / "Liquid glass" on the plugin's settings page.
- Phone: the header's capsule no longer scales on the way into a show and back (it holds three buttons on most pages and two on video details); it crossfades at its own size.
- Desktop details: the round played, favourite and more buttons are the same clear glass as the pill next to them (Emby drew them solid grey).
- Phone player: shuffle and repeat have the corners of the cover above them instead of capsule ends; in the queue, remove is a light × and reorder three fine lines, in the muted text colour (they were a circled minus and a heavy double bar).

### 1.0.2.52

- Phone settings (and Emby's other dashboard pages, which use the light theme) are readable again: white, as Emby has them, with the header in light glass with dark glyphs and a frosted white band under it once the page scrolls. They had black text on a near-black page.
- Phone header over a bright picture (an artist's backdrop, light artwork on show and film pages): the back button and the capsule each turn to light glass with dark glyphs while the part of the picture under them is bright, until it has scrolled away, as iOS glass does. White glyphs on white glass used to vanish.
- Phone artist pages: no small logo next to the back button repeating the big one.
- Phone: the search button no longer disappears from the header after the drawer has been opened and closed.
- Phone: the cast and user menus spring out of their own button (they grew from a point to the left of it).
- Phone: Escape on a keyboard closes a menu instead of throwing an error.
- Chromium phones (Android): no square blocks behind the header's round buttons, and no blurred block where the tabs were, while pages slide.
- Phone search field is a glass capsule, without Emby's thick green outline.
- Phone album pages: the disc headings line up with the cover. Card titles that don't fit end in an ellipsis instead of being cut off.
- Phone show pages: a logo drawn in black is shown white, so it reads over the art.
- Phone player: the ⋯ next to the title has a full-size touch area.
- Phones held sideways and other short windows: the banner's logo and text no longer run up over the header and its tabs.
- Desktop: the page fades out under the docked player bar instead of showing a cut-off strip in the gap below it.

### 1.0.2.51

- Phone show and film pages: the artwork shrinks again as the page scrolls, toward its top edge (about 78% after a quarter of a screen width, 66% after a third), then fades out, as in the reference; it stays smooth, since the scroll position still drives it on the compositor.
- Phone show and film pages are edge to edge: the artwork first scrolls up under Safari's status bar and holds still from there, and at the top of the page the status bar takes the colour of the top of the artwork instead of a dark band.
- Opening a show or film no longer makes the page jump up a moment later: its spacing depended on the screen height, which changes when Safari's toolbar shows or hides.
- Opening a page from a scrolled list no longer flashes the list's top (with blank rows) before the new page slides in.
- The header no longer goes missing on a page opened after scrolling far down another one.
- Phone show and film pages: no small title logo next to the back button once the page scrolls (it repeated the big one).
- Phone: the cast and user menus open under the header capsule, flush with its right edge, instead of near the left edge of the screen.
- Phone glass is calmer over strongly coloured art: a red poster no longer turns the buttons solid red.
- The letter index of phone libraries keeps its size while Safari's toolbar shows or hides.

### 1.0.2.50

- Phone show and film pages scroll smoothly: the artwork holds still at the top while the page slides over it, and dims as the content covers it, as in the iOS app. It used to be moved by script from scroll events, a frame behind Safari's scrolling, and it switched from following to scrolling away part-way down, so it twitched.

### 1.0.2.49

- Phone libraries: the A–Z index sits in a gutter of its own along the right edge instead of over the right-hand column of posters. The grid stops 28 px short of the edge; the index is 24 px wide with smaller letters, and its letter readout is glass like the other phone panels.

### 1.0.2.48

- Phone tabs: the glass track is no longer cut off at its top and bottom edges (Emby's tab row clipped it), and the glass rim is a soft, continuous top light instead of an offset arc that read as a second outline at the rounded ends.

### 1.0.2.47

- Phone liquid glass now refracts: in Chrome and Edge the page under the header buttons, tabs, detail buttons and mini player bends toward their rims with a slight colour split, the way iOS glass does. Safari (which can't bend what lies behind an element yet) gets the same light, rim and colour fringe without the bending.
- The header glass really blurs the page now. Emby names the header for page transitions, which kept its buttons from seeing the page behind them: they were merely see-through.
- Menus spring out of the button that opened them (from its size and place, overshooting a little), and close back toward it. Glass buttons swell and brighten under the finger and spring back.
- Corners follow iOS: concentric radii (the tab lens inside its track, the mini player capsule), and continuous corners on menus and panels where the browser supports them (Chrome and Edge).
- The header capsule now holds all three buttons in narrow desktop windows; the cast button used to spill out of it.

### 1.0.2.46

- Desktop now-playing bar: a docked player with rounded frosted glass. The track sits on the left, the transport in the middle with a slim progress bar under it between the elapsed time and the duration, and shuffle, repeat, volume and the queue on the right. The progress takes the playing album's colour, and the slider thumbs only show on hover.
- Phone now-playing bar: a floating mini player (cover, title, play/pause, next) with a hairline of progress.
- Phone controls use iOS-style liquid glass: one clear-glass style for the back/menu button, the capsule of header buttons on the right (the same on every page), the Home/Favorites tabs and the detail buttons. Menus open from the button that asked for them as glass popovers, including the user menu.
- Phone menus only keep what a phone needs: playing, favourites, played state and going to the item. Editing, identifying, converting, downloading, deleting and similar desktop tools are gone from them, and the library view settings are hidden. Desktops keep everything.
- Phone album pages: Play and Shuffle are two pills with their labels instead of icons with overlapping text. A film that shows its logo no longer repeats its name under it.

### 1.0.2.45

- Audio player: when the lyrics or queue panel opens or closes on the desktop, the timeline, buttons and volume now glide with the cover instead of jumping to their new place, and the cover is no longer cut off at the column edge while it moves. The old panel fades out by mid-way and the new one fades in over the first stretch, so they no longer overlap. On phones the big cover morphs into the small cover beside the title (and back) instead of vanishing.

### 1.0.2.44

- Audio player: the lyrics and queue toggle now uses the curve and duration of the interface's page slides (300 ms, ease-out) for every part, and the desktop panel slides in solid instead of half transparent.

### 1.0.2.43

- Audio player: the lyrics and queue toggle now moves every part — panel, cover, title lines and controls — on one 360 ms curve, so the whole player switches in step instead of trailing behind.

### 1.0.2.42

- Desktop audio player: opening or closing the lyrics (and queue) panel now glides the cover, the title and the controls to their new places with the panel, instead of jumping there while only the panel moved.

### 1.0.2.41

- Audio player: the lyrics and queue panels now slide in and out over 640 ms on an evenly decelerating curve — a smooth scroll into place rather than a fade, on the desktop (96 px) and the phone (24 px).

### 1.0.2.40

- Desktop audio player: the lyrics (and queue) panel now slides in and out 64 px, so the transition is visible on a wide screen.

### 1.0.2.39

- Phone audio player: opening and closing the lyrics (and play queue) panel fades and rises it over 420 ms, as on the desktop player; closing no longer snaps shut.

### 1.0.2.38

- Phone home: no banner, so the page opens on My Media. Library tiles sit three to a screen, Continue Watching cards at two to a screen, and each row heading shows the library's own name with a blue 更多 link, as in the reference.

### 1.0.2.37

- Phone episode rail: the blue outline jumps straight onto the tapped episode instead of sliding across the strip; only the strip scrolls to center it. The season heading now opens the same picker as the version selector — the native one on Safari, the anchored menu elsewhere. The header buttons on video details are one pane of light glass, aligned as in the reference.

### 1.0.2.36

- Phone episode rail: the blue outline and the strip scroll now move on one eased 400 ms curve, so the outline glides straight to the new episode instead of overshooting and being dragged back. Rapid taps continue from the current position, a swipe during the motion keeps the finger in control, and a new width keeps the outline on its card. Switching seasons slides the new episodes in from the side of the season order.

### 1.0.2.35

- Suppress duplicate phone card navigation and recover artwork after scrolling or returning to a cached page.
- Open phone shows directly to the episode rail. Switch seasons and specials in place, with a moving blue outline for the selected episode.

### 1.0.2.34

- Apply the detail button reflections on desktop over Emby's native shadow reset.

### 1.0.2.33

- Give detail playback and secondary buttons a soft inset reflection.
- Use separate season and episode pages for multi-season shows on phones, with in-place previews for single-season shows.
- Extend phone slides across media browsing and details. Start once the title is ready without waiting for artwork or classifying the clicked item.

### 1.0.2.32

- Slide the full phone series route in from the right and back out over the previous page.
- Drive artwork directly from scroll position on supported browsers. Keep episode cards and the series artwork steady while tapping through episodes.

### 1.0.2.31

- Match the reference phone series scroll: the backdrop stays anchored as it zooms out and fades, and the logo and episode controls scroll at full size.

### 1.0.2.30

- Keep the phone episode strip in place when switching to an episode with a longer or shorter synopsis.
- Put item commands in the floating header for all phone video details. Use quieter controls for unavailable playback options.

### 1.0.2.29

- Close the phone synopsis reader with browser Back while keeping the episode page, selection and scroll position.

### 1.0.2.28

- Use the phone episode strip on single-season series pages while retaining Emby's season navigation for multi-season series.

### 1.0.2.27

- Keep episode card resizing smooth when another episode is selected mid-animation, and center the latest selection using the rail's layout coordinates.

### 1.0.2.26

- Continue interrupted desktop lyrics and queue transitions from the current position instead of jumping to the old destination.

### 1.0.2.25

- Let a late phone spotlight logo fade in after the swipe settles, keeping the title and metadata aligned throughout.

### 1.0.2.24

- Commit a phone alphabet index tap once when WebKit also emits a native click after touch.

### 1.0.2.23

- Phone season details start on the first episode. An episode switch updates the title, technical information, track options and selection together.

### 1.0.2.22

- Match the phone season and episode layout to the reference, with a blue play button, a compact floating header and blue season and episode controls.
- Show the current letter in the center of the screen while scrubbing the library index. Safari's native selectors retain keyboard focus feedback without drawing a ring on touch.

### 1.0.2.21

- Keep the phone player's artwork centered at its intended square size when lyrics and the queue are closed.

### 1.0.2.20

- The phone episode strip shows two and a half cards at the start and centers later selections with half of each neighbouring card visible.
- Phone video details share five controls across video types, keep the header within reach during scrolling, and clamp the synopsis inside its own text container. Episode selections use a blue outline, a soft title transition, and a backdrop fade matching the home banner.
- The phone library index supports touch scrubbing. Album actions are four circles in a row, and the player gives artwork more space when its side panels are closed.
- The rounded audio bar keeps its frosted backdrop. Desktop lyrics, queue and playback settings slide and fade. Fast phone home swipes finish the current movement before starting the next.

### 1.0.2.19

- Compact phone video details keep the episode strip in view and open long descriptions in a reader. Season and episode entrances move right in one 480 ms transition.
- Phone Safari uses native track pickers. Other browsers use a compact anchored menu. Watched and favourite controls respond immediately and restore their prior state on failure.
- The audio footer blurs the page behind it. Desktop lyrics animate out, and phone transport controls slide and resize the lyrics area.

### 1.0.2.18

- Phone show and episode details use a full-width backdrop, centered playback, and five circular controls. Episode selection updates the detail panel without navigation. Version, audio, and subtitle menus use the browser's native select control.
- Phone home banners slide horizontally. The drawer and bottom audio bar use neutral frosted glass.
- The phone music player puts shuffle and repeat above the queue and lets lyrics expand after inactivity or a downward scroll.

### 1.0.2.17 — 2026-11-03

- Phone album details place a larger cover beside the left-aligned title, artist and metadata. The existing play/shuffle buttons and favourite/more controls remain underneath across the full width. Long titles and genres wrap without clipping; the layout also works with Album Tint off and leaves desktop and other detail types unchanged.

### 1.0.2.16 — 2026-11-02

- Top-level library tabs use a clearer directional slide and fade: right-hand tabs enter from the right and left-hand tabs from the left. Motion scales with the viewport, waits for custom content/native scroll bodies, and cancels cleanly on rapid switches.
- Series covers and titles now use the same poster transition into collection details and back as normal cards. Returning hides only the series cover, keeping its title rows visible. Phone and reduced-motion behaviour is retained.

### 1.0.2.15 — 2026-11-02

- Video option selectors and menus share the detail artwork's 12px corners. Selected rows have a persistent light-grey background with dark text and fill the menu width without dark inset strips; the outer menu clips the row at its rounded edges.

### 1.0.2.14 — 2026-11-02

- Video option menus remove their top and bottom inset so the first and last option highlights meet the menu edges. Side inset, small corners, selection dot and text padding are retained.

### 1.0.2.13 — 2026-11-02

- Video detail options use smaller corners: 6px on the selectors, 8px on their desktop menus and 4px on entries. The selected dot, spacing and alignment stay the same.

### 1.0.2.12 — 2026-11-02

- Search includes album artists and finds their albums by album-artist name, full pinyin or initials. Artist results use the existing cards and also appear in drawer suggestions. Artist catalogues are cached per library, and an unavailable artist lookup does not hide title results.

### 1.0.2.11 — 2026-11-02

- Select menus on desktops: the chosen entry has a dot in front of its first line instead of a check mark at the right end, and every entry has the same 10px on all four sides (the menu 6px around its entries).

### 1.0.2.10 — 2026-11-02

- Select menus (version, audio, subtitles) open at the select's own left edge, with each entry's text in line with the select's text and the check mark at the right end. Emby placed them 26px to the left of the select, for a check-mark column in front of every entry, so the text lined up with nothing. This replaces 1.0.2.9's narrower column. Phones keep Emby's bottom sheets.

### 1.0.2.9 — 2026-11-02

- Option menus of selects (version, audio, subtitles): the strip in front of each entry, kept free for the check mark, is 2.6em wide instead of Emby's 3.99em, so the text starts closer to the left edge.

### 1.0.2.8 — 2026-11-02

- Detail pages: the **Version** picker shows what comes after the first " - " of each version's name ("天气之子 - 4K BluRay-Remux … - Xcat" becomes "4K BluRay-Remux … - Xcat"), leaving off the title the name starts with and the page shows already. It covers the closed picker and its menu. New setting **Short version names** (on by default). A name with no " - ", or with nothing after it, stays as it is.

### 1.0.2.7 — 2026-11-02

- Phones: smaller full-screen lyrics and translations leave room for whole phrases; desktop sizes stay the same.
- Album colours: phones and desktops sample the same 160 px cover at quality 90. Inherited artist backdrops stay hidden on phones too, and the document behind Safari's bars uses the gradient's actual base colour.
- Phones: floating header buttons and tab tracks have more opaque dark surfaces, less blur and clearer text over cards and artwork.
- Home album rows follow their music library's `stripPrefix` setting, matching folder tabs without changing album metadata or other libraries.

### First 1.0.2 builds — 2026-11-02

- Phones: pages scroll the document, like an ordinary site, so Safari shrinks its toolbar as you scroll, shows the page under the status bar and the toolbar, and goes back to the top on a tap on the status bar. Emby scrolls a container per page inside a locked document, which Safari never does any of that for; on phones that container is now let out into the document and Emby's scroller reads and moves the document instead (its virtual grids and header keep working). Each page and each tab keeps its own place. This replaces 1.0.1's containers stretched past the screen's edges, which didn't work. Emby's full-screen background layer and the empty footer are transparent now: Safari painted its status bar and toolbar solid in their colour (it does that for any fixed element with a background at the screen's edge) instead of showing the page under them. And a hidden header now leaves the screen completely: Emby keeps the strip of it under the status bar on screen, frosted, which stood over the status bar as a band nothing scrolled under.
- Phones: the page now scrolls on behind the clock. Safari 26 (WebKit's `fixedContainerEdges`) fills the area behind the status bar with an opaque colour whenever a full-width fixed box sits at the top edge, and once found, that box keeps the status bar until it is hidden; the top edge isn't looked at again after the first scroll or tap. Emby's header was that box from the start, so in this single-page app the status bar was a band for the whole session, and the toolbar likewise picked up a band after the page art changed. The header box and the full-screen background layers are now `visibility: hidden` on phones (which WebKit skips), with their rows and pictures still visible and the header's glass drawn by a pseudo-element.
- Phones: Safari 26 clips fixed boxes to the screen between its bars, so the blurred art behind the page stopped at the toolbar's edge and left a band of the page's colour that grew and shrank with the toolbar; the art now fades into that colour toward both edges.
- Phones: the header has no frosted band any more (a fixed box can't reach behind the status bar, so the band started under it, as a dark strip below the page showing there); its buttons float on glass circles of their own and its title has a shadow.
- Phones: opening the drawer no longer turns Safari's bars black. WebKit extends a dimming layer behind the bars in its background colour, opacity aside, and Emby's was black at opacity .3; it is now `rgba(0,0,0,.3)` at full opacity, so the bars take the page's colour dimmed as much.
- Phones: a tab bar wider than the screen (a music library's folder tabs) scrolls sideways over a glass track, its tabs fading out on the side(s) with more of them, and the active tab slides to the middle.
- Phones: albums three to a row in the home page's rows too (Emby fitted two and a bit).
- Page changes (Anime → Movies and so on) no longer twitch: cards no longer flash for one frame before rising in (Emby fills its grids inside an animation frame, and the reveal started a frame late); a page that Emby is still filling in (its tabs, a detail page's facts, the home page's rows and banner) waits, invisible, until it is in place and comes in once instead of shifting under its own fade (at most 450 ms); cards already there come in with the page instead of rising in after it; a header title or tab bar that is fading in isn't thrown back to transparent when Emby sets it again.
- Phones: no cards rise in at all (a grid's first fill counted as a new sort and still made them rise).
- A tab switch slides the tab's content, not the tab, so the A–Z index stays put.
- Settings page: Chinese only, with English to pick at the top (remembered in the browser), instead of both languages on every line.

## 1.0.1 — 2026-11-02

- iPhone / Safari: the status bar and toolbar take the colour of the page's art instead of showing black bands (Safari 26 extends the colour of the page and of edge elements into its bars).
- Phones: pages scroll under Safari's status bar and toolbar like an ordinary site. Each page's scroll container reaches past both edges into the strips iOS leaves outside the viewport (with as much padding inside, so content starts where it did); the home banner and detail backdrops reach up under the status bar, and the blurred page art fills the rest.
- Added to the Home Screen, Emby now runs full screen under the status bar (`apple-mobile-web-app-status-bar-style: black-translucent`).
- Phones: the header keeps Emby's own notch padding again (1.0.0 replaced it and sat too high on screens without a notch).

## 1.0.0 — 2026-11-02

First public release, as **BetterTheEmby** (formerly *Album Tint & Modern UI*, `AlbumTint.dll`).

- Settings page for every part: Modern UI, album colours, phone layout, web cache, library tabs, folder tabs, search, pinyin, NetEase.
- Library tabs: simpler tab bars, **Series** (from collections), **Artists** (one row per artist), configurable **folder tabs** for music libraries.
- Artist pages: photo or blurred cover, tinted page, *About* card; artists without a biography are looked up when an administrator opens them.
- Search: shows, films and albums; episodes and songs only by their own name; pinyin and pinyin initials with n/l alike; titles matched in the browser; the drawer's search box uses the same search.
- Pinyin A–Z index for library grids, with every letter.
- Phone layout: no bottom tab bar, search in the header, three albums to a row, calmer motion, browser bars in the page's colours.
- NetEase Cloud Music provider (artists and albums) with pacing, refusal pauses, an optional signed-in session and opt-in address rotation; Apple Music album provider.
- Faster tab switches without the double animation; dashboard pages no longer keep the previous page's art; the search page keeps its art when you come back to it.
- Text of the added parts in Chinese or English, following Emby's interface language.
