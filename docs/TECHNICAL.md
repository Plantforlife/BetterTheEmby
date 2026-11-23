# BetterTheEmby — technical notes

[README](../README.md) · [中文说明](../README.zh-CN.md)

A server plugin for Emby 4.9.5.0 that restyles and extends the bundled web client. Its parts:

- **Modern UI** (`modernui.css` + `modernui.js`): a modernized look and motion, the library tabs (series, artists, folder tabs), title and pinyin search, the pinyin A–Z index and the phone layout.
- **Album Tint** (`albumtint.js`): an Apple-Music-style background, covers and lyrics that follow the album art.
- **Web client cache** (`serviceworker.js`): makes page loads much faster, especially away from home.
- **Metadata providers** (`NetEase.cs`, `AppleMusic.cs`): artist and album facts from NetEase Cloud Music and Apple Music.
- **Settings** (`Plugin.cs`, `web/config.html` + `web/config.js`): every part can be turned off in the plugin's settings page.

Earlier versions were called *Album Tint & Modern UI* (`AlbumTint.dll`); see [Upgrading from AlbumTint](#upgrading-from-albumtint).

## Settings

Dashboard → Plugins → BetterTheEmby → Settings. The server writes the web-facing ones to `bettertheemby.settings.js` (`window.BetterTheEmbySettings`), which index.html loads before the other scripts; changes apply when the web client reloads. The page is in Chinese; English can be picked at its top (`config.js` holds the English and keeps the choice in that browser's localStorage, `bettertheemby.config.lang`).

| Setting | Default | What it does |
|---|---|---|
| `EnableModernUI` | on | The whole of `modernui.js` / `modernui.css` (the features below except Album Tint and the cache need it). |
| `EnableAlbumTint` | on | Album colours, covers and lyrics in the music player. |
| `EnablePhoneLayout` | on | Phones (≤ 40em): no tab bar at the bottom, search at the top right, albums three to a row, calmer motion. |
| `EnableWebCache` | on | The service worker cache; off writes a service worker that clears the cache. |
| `SimplifyLibraryTabs` | on | Libraries show only the tabs in use (see [Library tabs](#library-tabs-modernuijs-patchlibrarytabs)). |
| `EnableSeriesTab` | on | The **Series** tab in video libraries. |
| `EnableArtistFeed` | on | The **Artists** tab in music libraries. |
| `FolderTabs` | empty | Music libraries whose tabs are their folders (JSON, see [Folder tabs](#folder-tabs)). |
| `EnableShortVersionNames` | on | A detail page's version picker shows what follows the first " - " of each name (see [Short version names](#short-version-names)). |
| `EnableExternalPlayer` | off | On Android, videos play in an external player (see [External player on Android](#external-player-on-android)). |
| `ExternalPlayerPackage` | `xyz.mpv.rex` | That player's Android package (REX Player); empty is REX Player too. |
| `EnableExternalPlayerMenu` | off | The detail page's **Open in** button (see [Open in another player](#open-in-another-player)). |
| `EnableSmartSearch` | on | Title search (see [Search](#search)). |
| `EnablePinyinSearch` | on | Pinyin and pinyin initials in search. |
| `EnablePinyinIndex` | on | The A–Z index beside library grids shows pinyin initials. |
| `NetEaseSpacingMs` | 1500 | Pause between two NetEase lookups (500–10000). |
| `NetEaseRotateAddress` | off | Sends a different mainland client address with every NetEase lookup (see [NetEase](#netease-cloud-music-metadata-neteasecs)). |
| `NetEaseCookie` | empty | A signed-in music.163.com session, used when an anonymous lookup is refused. |

The interface text of the added parts is Chinese when Emby's interface is Chinese (`<html lang="zh…">`) and English otherwise.

## Modern UI

Design references: the Apple TV app, Netflix's home banner, Infuse's detail pages and Jellyfin themes such as ElegantFin.

- **Base**: a deeper, cinematic dark background (#141414 instead of Emby's #1e1e1e). Emby's dashboard pages use the light theme and keep their own look; everything theme-dependent applies to the dark theme only.
- **Spotlight banner** on the home page and on a movie or TV library's 推荐 (suggestions) tab.
  - Full-width backdrop under the transparent header, with a slow Ken Burns drift.
  - The title logo, or the title if there is no logo, plus rating, year, seasons or runtime, age rating, genres and a three-line overview.
  - Buttons: Play (or Resume with a progress bar), Details and Favorite.
  - A soft glow in the art's own color.
  - It changes every 8 s with a 1.1 s crossfade. The dot of the current slide fills up as a progress bar; dots and arrows switch slides, and you can swipe on touch screens.
  - It pauses while the pointer is over it, the tab is hidden, or the banner is scrolled out of view. Scrolled back to it, the current slide starts over.
  - On phones the logo and its text fallback share a fixed grid cell. If the image arrives during a swipe, the current slide settles before the 240 ms crossfade. With reduced motion the logo appears immediately.
  - Content: 7 picks from the 30 newest movies and shows with backdrops, preferring ones with a title logo. The set stays the same for 30 minutes within a browser tab.
  - Backdrops are requested at 960–1920 px, never more.
- **Detail pages** of movies, shows, seasons, episodes and collections (music stays with Album Tint):
  - A full-width backdrop hero with parallax that fades out as you scroll.
  - Behind the whole page, a heavily blurred copy of the art, Infuse style.
  - The title logo in place of the title text. Episodes and seasons use the show's backdrop and logo.
  - The poster gets rounded corners and a shadow. The main Play button is solid white; the other buttons and selectors are glass pills.
  - Below 50em (phones), Emby's own backdrop strip is kept and fades into the blurred art.
  - The poster and the lines of text (title, facts, buttons, overview) come in one after another.
- **Home and library pages** (the home page; a library's grid, suggestions and other tabs, its genre pages; music libraries too):
  - Art fills the background, blurred and dimmed. Where there is a banner (home, a library's suggestions tab), it is the banner's current picture and changes with it, so the banner fades out at the bottom into its own art instead of into the flat page color. Otherwise movie and TV libraries use the backdrops of the spotlight picks; music and photo libraries use covers.
  - With a mouse, the art follows the card the pointer rests on (after 0.45 s), the way Plex does. While the pointer rests on that card, the banner turning doesn't take the art back; moving onto the banner does. Library tiles are skipped (their picture is a collage). A page you come back to shows the art it had.
  - Each picture is dimmed according to its own brightness, so a white album cover doesn't turn the page grey.
- **Cards**:
  - 10 px corners; images fade in once loaded and settle from a slight zoom.
  - On hover, the card lifts 6 px and leans up to 4–5° toward the pointer, with a soft glare that follows it (Apple TV). Its image zooms 1.06× and a shadow appears. Pressing it pushes it in slightly. The play button is a glass circle that springs in; the hover buttons fade in.
  - The resume bar is inset and rounded. The unwatched count and the watched check are small dark badges with a hairline instead of solid green dots.
  - When a page first fills, the visible cards rise in, staggered in reading order (at most 260 ms). A new sort or filter in a library grid brings them in the same way.
  - **Poster flight**: clicking a card flies its poster to the poster of the detail page (0.58 s, tracked every frame, so it lands exactly). Going back flies it into its card again. Series covers and their titles use this same path, with the collection DTO on the cover; the return hides only that cover, not its title rows. It only happens when both pictures have the same shape (not from a 16:9 thumbnail to a portrait poster) and not on phones, where the detail page shows no poster.
- **Chrome**:
  - The header turns to frosted glass when it comes back over scrolled content. Its title fades over when it changes; its buttons fade in when a page shows them and give under the pointer.
  - The header tabs are a glass segmented control with a pill that slides to the active tab. A page's new set of tabs fades in.
  - The side drawer is translucent. One highlight slides to the selected entry, instead of Emby's solid green block (which the previous version didn't fully remove). Hover highlights fade in.
  - Row arrows and library toolbar buttons are glass.
  - The letter bar of a library swells under the pointer like a dock, the letters pulling toward the grid.
- **Menus and dialogs**: menus (sort, "more", selects) are dark glass, and grow out of the button that opened them (0.26 s) and shrink away (0.15 s). Centered dialogs rise in; the page behind a modal dialog blurs slightly as it dims. Hover highlights in menus fade. Phones keep Emby's bottom sheets.
- **Page transitions**: a new page fades and rises in (300 ms). Back navigation only fades. Leaving the video player fades the page, header and drawer in together; so does the first page after the app starts. A tab switch slides and fades the new content in from the selected tab's side: 360 ms on desktop, 260 ms on phones. Desktop distance is 6% of the tab width, clamped to 40–96px; phones use 7%, clamped to 20–32px. The cards come with it instead of rising in a second time. Album Tint keeps handling the music player.
  - A page Emby is still filling in would move under its own fade: its tabs arrive a frame after it shows, a detail page's facts and buttons when the item arrives, the home page's rows and banner after that. So the entrance is held at its first frame (invisible) until the page is ready (a detail page: its title is in; a page with tabs: a tab is active and its custom content is ready, and a page with a banner has it) and its size has stayed the same for 70 ms; at most 450 ms for libraries or 1200 ms for details. Pages Emby brings back from its cache come in at once. The detail choreography starts with the page; when metadata exceeds the limit, it does not restart on already-visible content. Leaving a waiting page cancels its entrance.
  - A new custom tab can finish rendering before or after Emby activates it. Its body stays hidden until rendering completes; the slide waits for both signals and runs once, including Series. Native tabs also wait for their scroll body to exist. Rapid switches cancel running slides and pending readiness listeners; leaving the view cleans them up too. Track previews reserve their row heights, so their later responses do not move the album tiles. The wide album tiles share the same poster flight and return path as normal album cards.
  - Person pages use one content fade, without the extra stagger on each biography field. Their header releases as soon as its metadata is present, independently of filmography rows below it. When opening a person card, an invisible portrait slot using Emby's own card classes gives the flight its destination immediately; the real native card replaces it when the person query finishes. Person/album cards do not inherit a video's hero, and clearing a non-video detail also clears the hero's layout class, preventing leftover spacing and changes to the flight's destination. This preserves the normal flight timing, handoff, and back navigation.
  - A fade without movement animates opacity only: any transform on the page would make it the frame of its `position: fixed` children (the A–Z index) while it runs. For the same reason a tab switch slides the tab's content (`.scrollSlider`), not the tab.
  - The header title and a new tab bar fade in, but a fade already running isn't started over when Emby sets them again.
- **Dashboard pages** (settings, plugins) get no art; the previous page's art goes when one opens.
- **Video player**:
  - Smoother top and bottom gradients; the controls slide slightly as they show and hide.
  - Bolder title; a thicker seek bar that grows on hover, with a glowing fill.
  - Glass pill tabs and buttons, including Skip Intro and Up Next. Skip Intro slides up into view.
  - A play/pause pulse in the middle of the picture after a click on it or Space / K.
- `prefers-reduced-motion` turns all of the motion off.

## Album Tint

- **Album page** (MusicAlbum, or a single track's page): the page background turns into a dark gradient built from the 3 dominant colors of the album's Primary image. Header, side drawer, buttons and accent text pick up the tint too.
  - When Album Tint is enabled and cover art is available, Emby's native backdrop module skips the album's inherited artist backdrop. It is neither requested nor shown while the cover palette loads. `.backdropContainer` and all its descendants are hidden: the phone layout explicitly makes native backdrop children visible, so hiding only their parent would reveal inherited artwork. With Album Tint disabled, native backdrop behavior is kept.
  - Palette extraction requests a fixed `maxWidth=160`, `quality=90` Primary image through `getUrl`. This keeps the same source pixels across screen densities; `getImageUrl` scales the width by device pixel ratio and can rewrite quality.
- **Full-screen player** (`#!/videoosd`, audio only): the background follows the track that is playing.
- **Now-playing bar**: while music plays, the bar takes on the playing album's color on every page.
- Changing album or track crossfades over 0.9 s.
- **Cover** (album page and full-screen player): image, frame and glow share one Apple-Music-style corner radius (3% of the art, kept between 6 and 10 px). There is a 1px light hairline edge, and an even halo in a light tone of the album's main color.
  - Emby clips the area around the cover: `contain: paint` on the card, and `overflow: hidden` on `.osdPosterContainer` and `.topDetailsMain`. The script unclips the card. The two containers' clip boxes grow by padding plus an equal negative margin, so nothing moves.
- **Lyrics** (full-screen player → Lyrics):
  - Look: larger, bold lines that fade out at the top and bottom edges. The blur grows with distance from the current line. The current line is scaled 1.09× with a contour glow (a 3px white rim plus a 10px halo in the album's hue). Emby's `overflow:hidden` on the text box is lifted, since it clipped any glow into a rectangle.
  - Below 40em, original lines use `clamp(1.125rem, 5.6vw, 1.5rem)` and translations `clamp(.875rem, 3.8vw, 1rem)`, both with line-height 1.4. The current line scales to 1.04×; desktop sizing stays unchanged.
  - Scrolling: a 750 ms eased glide instead of Emby's jump. Lyrics start at the top; the current line moves down until it reaches the optical middle (42% of the panel height), and from there the list follows it. Scrolling the panel by hand removes the blur and pauses auto-follow for 3 s. The panel's scrollbar is hidden.
  - **Jump to a line** (Emby seeks when a line is clicked): every line shows a pointer cursor. A soft plate slides under the line the pointer is on, with that line's start time (▶ 1:19) at its end, and the line sharpens and brightens. Pressing pushes the plate in; a click flashes it, and the line glides to the middle as soon as playback gets there (Emby doesn't scroll to a line that has focus, which a clicked line does). During a glide the plate rides with its line and catches up with the pointer afterwards. On touch screens, scrolling the lyrics with a finger puts the plate on the line at the reading position; tap the line to jump there.
- **Bilingual lyrics**: lines that share an LRC timestamp (original + translation) form one group, NetEase style. The group highlights, blurs and centers as a unit. The original keeps the large size; the translation sits tightly underneath at about 70% size.
- **Page ↔ player transition**: when you open the full-screen player from the now-playing bar (or the playing album's page), a copy of the cover flies from that spot to the player cover. The player and its header fade in and the lyrics panel rises in.
  - Going back: the cover flies to the album page cover or the now-playing bar, and the page, header and side drawer fade in together.
  - Reduced motion: no flight.
  - Only one copy is in the air at a time: navigating again mid-flight makes it turn around from where it is. If the destination doesn't appear within 0.6 s, the copy fades out.
- **Now-playing bar (desktop)**: a docked frosted-glass player, 16 px from the edges. `modernui.js` marks the bar `.mui-bar`, moves the elapsed time out of the transport group and adds a duration (from `playbackManager.duration()`, updated with each tick of the elapsed time); the stylesheet lays `.nowPlayingBarTop` out as a grid: track on the left, transport in the middle with the position slider under it between the two times, shuffle, repeat, volume and queue on the right. Emby's sliders are custom elements whose `disconnectedCallback` drops their parts and whose `connectedCallback` never rebuilds them, so the sliders (and Emby's buttons) are never moved, only placed by the grid. The fill of the position slider is `--albumtint-playing`, the playing album's accent set by Album Tint on every page. Emby names `.appfooter` for view transitions; a named element is a backdrop root, so a blur inside it saw only the empty footer: the name moves to the bar, whose own backdrop filter still sees the page. Below the bar the page fades out into the window's edge (the footer's `::before`: an 8px blur and a light shade, masked in over 24px above the bar), instead of showing as a cut-off strip in the gap. The gap (the footer's 16px padding) and the footer's transparency hold only while the bar is not `.hide`, its fade-out included: the bar stays in the footer once hidden (on the player, under a video, after playback stops), and the kept gap painted Emby's `--footer-background` as a strip along the window's bottom edge. The shade fades out with the bar (260 ms) while it has `.nowPlayingBar-hidden`.
- **Now-playing bar**: the bar fades out and in in place (260 ms) instead of Emby's slide. The footer is held at its position until the fade ends; otherwise it would jump sideways when the player removes the side drawer.
- **Hover overlay**: Emby's cover hover overlay is a sibling of the cover, not a child. It now has the same rounded corners and only a light gradient at the bottom behind the buttons.

## Web client cache (loading speed)

Emby serves its ~200 web client files with `Cache-Control: public` and no lifetime. Every page load therefore asks the server about each file again (about 110 conditional requests on the login page alone). Through the reverse proxy, from outside, or on a phone that costs many round trips.

Emby registers `serviceworker.js` but ships it empty. The plugin writes a small service worker there:

- Web client files that carry a version (`?v=4.9.5.0`, or `?v=<hash>` for this plugin's own files) are kept until that version changes.
- Fonts and theme images are served from the cache and refreshed in the background.
- index.html, the API, artwork, video and audio go to the network as before. Artwork already has a one-year lifetime from Emby, so the browser's normal cache keeps it.

Measured on the login page over HTTPS, repeat visit (headless Edge):

| | requests to the server | time until the page shows |
|---|---|---|
| before (LAN) | 109 | ~220 ms |
| with the cache (LAN) | 7–9 | ~120 ms |
| before (60 ms latency, like mobile data) | 109 | ~1.8 s |
| with the cache (60 ms latency) | 7–9 | ~0.4 s |

Service workers only run on HTTPS (or localhost), so plain `http://<server>:8096` doesn't use the cache. If your reverse proxy can compress responses (gzip/brotli), turning that on also shrinks first visits.

## How it works

`BetterTheEmby.dll` is a small server plugin (`IServerEntryPoint`). Each time the server starts, and each time its settings are saved, it:

1. writes `bettertheemby.settings.js` from the settings, and the embedded `web/modernui.css`, `web/albumtint.js`, `web/modernui.js` and `web/pinyin.js` to `/system/dashboard-ui/`;
2. writes `web/serviceworker.js` over Emby's empty `/system/dashboard-ui/serviceworker.js` (or, with the cache off, a service worker that clears it);
3. adds four lines before `</head>` in `/system/dashboard-ui/index.html`, each marked `<!--bettertheemby-->`:
   - `<script src="bettertheemby.settings.js?v=<hash>" defer>`
   - `<link rel="stylesheet" href="modernui.css?v=<hash>">`
   - `<script src="albumtint.js?v=<hash>" defer>`
   - `<script src="modernui.js?v=<hash>" defer>`

   `pinyin.js` is not referenced; `modernui.js` loads it when search or the A–Z index first needs it. Before the first change the plugin saves an untouched copy to `/config/plugins/BetterTheEmby/index.html.orig-<server version>`. Lines marked `<!--albumtint-->` (versions before 1.0) are removed.

The web client lives inside the container image. An image update or `docker compose up --force-recreate` therefore resets it, and the plugin adds everything again on the next start. Only the DLL in `/config/plugins` is persistent.

The scripts use Emby's own modules (`playbackManager`, `events`, `appRouter` through the AMD `require`), `ConnectionManager.currentApiClient()` and Emby's theme variables. They hook into Emby only after its own startup has finished (`ConnectionManager` and a first view exist). Requiring `playbackManager` while app.js is still setting up the loader loads it half-configured, and the app never leaves the splash screen. Album Tint used to have this race, and it is fixed.

Images for the banners and detail pages are requested through `ApiClient.getUrl` with an exact width. `getImageUrl` multiplies the width by `devicePixelRatio` and forces quality 70; on a 1.75× screen that asked for 4480 px, 1.5 MB backdrops. The blurred page art is fetched at 320 px (backdrops) or 240 px (covers).

Some Emby details the motion relies on:

- Library grids are virtual: Emby reuses about 50 card elements and refills them while you scroll. The item behind a card comes from its container's `getItemFromElement(card)`; the cards carry no `data-id`. A batch of at least 6 cards refilled while nothing scrolled is a new sort or filter, so those rise in again; refills during scrolling don't (nor on phones, nor while a page is held).
- The virtual grids render inside `requestAnimationFrame`. Card reveals therefore start synchronously in the DOM observer's callback (a microtask, before that frame paints); started from a frame of their own, the cards were painted fully shown once, then dropped to transparent and rose.
- A cached tab can activate between `beforetabchange` and `tabchange`; a new custom controller may complete later. `mui:tabready` and the active class jointly release its single slide before the completed content paints. A new switch or leaving the page cancels the pending listener.
- The drawer's selected entry is painted on `.listItem-content-bg` (solid green, `!important`), with the hover as its `::before`.
- Detail pages are animated from the DOM observer as soon as Emby fills in the title, before that state is first painted.
- Both scripts reuse the native detail controller's `dataPromise` and `currentItem`, avoiding duplicate metadata requests. Actor hover (120 ms), focus, or pointer-down can start the native detail query early. A matching query for the same user and actor consumes that result once within 15 seconds; explicit refreshes subsequently fetch fresh data. The query options are those of the pinned Emby 4.9 client.
- On servers older than 4.10.0.1, the API client's unsupported `getPersonCredits` fallback is an empty items envelope, while the person renderer expects an array. Only that empty fallback is normalized to `[]`, preventing the native `.map()` error without requesting unsupported credits.

## Library tabs (modernui.js, `patchLibraryTabs`)

Emby 4.9 builds a library's tab bar from `getTabs()` of the view module (`./tv/tv.js`, `./videos/videos.js`, `./music/music.js`). Every tab has an `id` and an `enabled` flag, and Emby itself hides tabs without content through that flag. The script imports those ES modules with `Emby.importModule` and wraps `getTabs` and `loadTabController` on their prototypes:

- The page template has one tab slot per position, each with a fixed `data-swapnode` (itemstab/sectionstab). Tabs are therefore switched off in place (`enabled: false`), never removed, and a custom tab takes over the slot of a tab that goes away.
- `tabPlan(item)` decides per library: video libraries keep `series`/`videos`, `suggestions`, `favorites` and get **Series** (系列); music libraries keep `albums` and get **Artists** (艺人); a library listed in `FolderTabs` gets its folder tabs instead. With `SimplifyLibraryTabs` off, Emby's tabs all stay and ours only take the slot of the one they replace (Series: `folders`, Artists: `albumartists`).
- A custom tab controller follows Emby's life cycle: `new Controller(tabContent, params, options)` → `onTemplateLoaded()` (the slot arrives filled with Emby's template for that slot, which the controller replaces) → `onResume()` on every show, `onPause()`, `destroy()`.
- Cards are built with Emby's own `cardBuilder.buildCards` inside an `emby-itemscontainer`, so clicks, context menus and play buttons behave as everywhere else. In 4.9 the card text comes from `fields: ['Name', 'ProductionYear']` (`showTitle` no longer exists).
- Emby hides inactive tabs with `.tabContent:not(.is-active) { display: none }`; a custom tab may only set `display` while it is `.is-active`, or it stays on top of the other tabs.

### Series

Series are Emby collections (BoxSets). The tab lists the collections that have at least one entry in the current library. Each one shows the collection's cover (or the first entry's poster), the number of entries, the years, how many are TV series and films, genres and an overview (the collection's, else the earliest entry's), then the entries sorted by release date. The newest entry's backdrop tints the panel.

### Artists

One row per album artist, from `Artists/AlbumArtists` (fetched 20 at a time until all are in); each artist's albums load when the row scrolls near (`IntersectionObserver`, 600 px ahead). On the left the photo, a square with soft corners (no photo: the newest album's cover, blurred, with the name's first character); on the right the name, album count and genres, the biography (three lines, *More* opens it) and the albums. The photo's colours glow behind the row. Photo and name open the artist page.

### Artist pages

On a MusicArtist page the photo becomes a square with soft corners (no photo: the newest cover, blurred, with the initial), the photo's colours tint the page, and an *About* card under the albums shows the whole biography (in two columns when long), the album count, genres and a link to NetEase. When an administrator opens an artist that has no biography yet, the page asks the server to refresh that artist (fill-in only) and takes the result in when it arrives.

### Folder tabs

`FolderTabs` is a JSON array; each entry turns one music library's tabs into its folders:

```json
[
  {
    "library": "Genshin OST",
    "allTab": "全部",
    "hide": "精选原声带",
    "stripPrefix": "原神 - ",
    "shelves": [
      { "folder": "场景OST", "tab": "地区OST" },
      { "folder": "版本OST", "tab": "流星的轨迹" },
      { "folder": "EP", "tab": "EP" }
    ]
  }
]
```

- `library`: the library's name, or `/a regular expression/flags`.
- `shelves`: a folder at the top of the library and the tab that shows it (up to about ten tabs: they take over Emby's tab slots).
- `allTab` (optional): a first tab with every shelf, each under its name, as a grid of covers.
- `hide` (optional): a regular expression; albums whose name matches are left out.
- `stripPrefix` (optional): what all album titles start with, left off in folder-tab tiles and that music library's home album rows.

Home rows resolve their library from the section heading's `parentId` before applying `stripPrefix`. Only album title text and matching title tooltips change; album metadata, artist labels and other libraries stay intact. The change is reapplied when Emby refills virtual cards.

A shelf of its own shows a header (name, album count, years, track total, *Play all*, the covers fanned out) and the albums as wide tiles with their first four tracks.

Music albums have no path in the API (Emby builds them from tags), and `SortBy=Path` doesn't follow folder names. The tab lists the shelf folder's sub folders, sorts them with `Intl.Collator('zh-Hans-CN', { numeric: true })` (numbers by value, Chinese by pinyin — the order Windows Explorer shows) and matches each album to its folder by title (`"02.蒙德 - 风与牧歌之城"` and `"原神 - 风与牧歌之城"` both read `风与牧歌之城`). A folder whose name doesn't read like its album is asked for its album directly.

## Short version names

A video with several files (versions) has a *Version* picker on its detail page: `select.selectSource` (`emby-select`, `data-menu="custom"`), one `<option>` per media source, whose text is the source's name, usually the file name: `天气之子 - 4K BluRay-Remux HEVC_10bit DTS-HD MA_5.1ch HDR_HDR10 - Xcat`. With `EnableShortVersionNames`, `shortVersionNames()` in `modernui.js` rewrites each option's text to what follows the first `" - "` (`4K BluRay-Remux … - Xcat`), because the title in front is the page's heading already.

- Emby draws the closed picker and builds its action-sheet menu from the options' text, so rewriting the options covers both; the option values (`mediasource_<id>`) are untouched.
- Video detail selectors (`select.detailTrackSelect`) and their desktop menus use the same 12px radius as detail artwork. Menus receive `.mui-video-select-menu`, clip overflow and have no scroller inset; rows have square internal corners and keep 10px text padding. This lets a highlight fill the menu width and be clipped by its outer corners without dark edge strips. The actual selected row (Emby's nonempty check-icon container, also used for the dot) stays light grey with dark text independently of hover/focus. Other select menus keep their own styling; phone menus remain native bottom sheets.
- The picker's options are filled in when the page is built, so the global DOM observer rewrites them as they are added (before they are first painted), and `afterShow` covers a page already built. Choosing another version doesn't rebuild the options.
- A name without `" - "`, or with nothing after it, is left as it is; only the first `" - "` counts (`HDR_HDR10 - Xcat` keeps its own). Titles that themselves contain `" - "` keep the rest of the title. Only the detail page's picker is changed, not the video player's own version menu.

## External player on Android

With `EnableExternalPlayer`, `patchExternalPlayer()` in `modernui.js` wraps `playbackManager.play` on Android (`/Android/` in the user agent, or a Linux user agent with a touch screen as the main pointer, `(pointer: coarse)` and `maxTouchPoints`, for Android browsers showing the desktop site, such as Edge, which say `X11; Linux x86_64`; not in Emby's own apps, which set `window.NativeShell`). Everything that plays something ends there: the detail page's play and resume buttons, episode and Continue Watching cards, the phone layout's play button (it clicks Emby's own button or calls `playbackactions.play`) and the context menu.

- For a video it fetches the item (`/Users/{user}/Items/{id}`), takes the media source asked for (`mediaSourceId`, the version picked on the page) among those with `Protocol: File`, and opens an intent: link instead of starting Emby's player:
  `intent://<server>/emby/Videos/{id}/stream.{container}?Static=true&MediaSourceId=…&api_key=…#Intent;scheme=http;action=android.intent.action.VIEW;type=video/*;package=xyz.mpv.rex;S.title=…;i.position=…;end`
- `Static=true` streams the file itself with range requests (seeking works, no transcoding). `S.title` is the item's name (`Series S01E02 Name` for an episode); `i.position` is `startPositionTicks` in milliseconds, so resume starts where Emby would have. REX Player (an mpv-android fork, `xyz.mpv.rex`) reads both extras; its `PlayerActivity` takes `http`/`https` with `video/*` and the `BROWSABLE` category, which Chrome requires for intent: links.
- Anything else goes on to Emby's own `play`: audio, photos, Live TV (`TvChannel`, `Program`), remote sources, items that can't be fetched, and playback while a remote player (casting) is selected.
- Chrome follows an intent: link only within a few seconds of a tap; the item lookup takes well under that. The link always names a package (`xyz.mpv.rex` when the setting is empty): Chromium opens an http(s) intent: link without one in the browser itself and never shows Android's app chooser, because players accept any http address and Chromium only counts apps registered for particular hosts or paths. With a package that isn't installed, Chrome opens its Play Store page.
- An open web client keeps running the scripts it loaded: after a server restart Emby reconnects without reloading the page. `checkAssets()` asks for `index.html` again whenever the page comes back to the foreground (at most once a minute) and reloads the page when it names another `modernui.js`, `modernui.css`, `albumtint.js` or settings file (a plugin update or saved settings), unless something is playing.
- The external player doesn't report progress back, so Emby's resume position and played state aren't updated by it. Audio and subtitle choices on the page aren't passed on (the intent can't carry mpv's track options); the player picks the file's default tracks and lists the others. Subtitles in separate files aren't passed on either.

## Open in another player

With `EnableExternalPlayerMenu`, the detail page of a movie, episode, video, series or season gets a round **Open in** button beside Played and Favorite (`externalDetailButton()`; on phones, a control beside Watched and Favorite in the phone layout's panel). It opens Emby's action sheet with the players this system has links for, the last one used first, and **Copy stream URL**. The player table is adapted from [embyLaunchPotplayer](https://github.com/bpking1/embyExternalUrl) (MIT, bpking1 and chen3861229).

| System | Players |
|---|---|
| Android | the player in `ExternalPlayerPackage` (REX Player), mpv, VLC, MX Player, MX Player Pro, nPlayer, Stellar Player, DanDanPlay |
| Windows | PotPlayer, VLC, mpv, Stellar Player, DanDanPlay |
| macOS | IINA, Infuse, VLC, mpv, nPlayer, Fileball, Stellar Player, OmniPlayer, FigPlayer |
| iOS, iPadOS | Infuse, VLC, nPlayer, SenPlayer, Fileball |
| Linux | VLC, mpv |

- Every link carries the same file the Android hand-off uses (`Videos/{id}/stream.{container}?Static=true&MediaSourceId=…&api_key=…`) in the version picked on the page. A series opens its next episode (`Shows/NextUp`), a season its first.
- Where the player takes one (Infuse, VLC, PotPlayer, mpv), an external subtitle file goes along: the one picked on the page, else the first Chinese one, else the first one (`Videos/{id}/{mediaSourceId}/Subtitles/{index}/Stream.{srt|ass|vtt}`). Picking **Off** sends none; an embedded track is in the file anyway.
- PotPlayer's command line (stream, subtitle, `/seek`, `/title`) goes to the clipboard and `potplayer:///current/clipboard` starts it, as newer Chrome versions break the long link; without clipboard access the link carries it. Android players get an intent: link with `S.title` and `i.position`.
- Desktop VLC and mpv have no link handler of their own: they need [vlc-protocol](https://github.com/northsea4/vlc-protocol) and [mpv-handler](https://github.com/akiirui/mpv-handler).
- Like the Android hand-off, these players don't report progress back to Emby.

## Search

`SearchView.prototype.fetchSections` (`./search/search.js`) is replaced for any search with text:

- Shows, films and albums come from a list of them fetched once (per library, kept 10 minutes) and matched in the browser: name or original title contains the search (best), then pinyin initials, then full pinyin. Albums also match their `AlbumArtists` names (`AlbumArtist` as a fallback), with a lower score than an equivalent title match. Track performers do not expand album results. `n` and `l` count as the same sound on both sides. Typing `gdyg` or `guduyaogun` finds 孤独摇滚.
- Album artists come from `Artists/AlbumArtists` with the current user and optional library `ParentId`, rather than the general item query. Their names use the same pinyin matching. This catalogue has its own 10-minute cache; a failed request can retry and does not discard successful title results.
- Episodes and songs are asked from the server (`SearchTerm`, 80 at most) and kept only when their own name contains the search; Emby also finds them by their show's, album's or artist's name.
- The page lists one section per kind (Shows, Movies, Albums, Album artists, Episodes, Songs) with large headings; empty kinds are left out. The first match's art lights the page, and comes back with the page.
- One search costs at most two server requests (plus the title and artist catalogues once), instead of Emby's search request and one request per kind.
- The drawer's search box (`.txtNavDrawerSearch`) suggests from the same search; album artists precede their albums so a long discography does not fill all suggestion slots. Its `getItems` reads the box through a closure, not `this`: `emby-input` passes it to the action sheet as `options.getItems` and the sheet calls it on those options (Emby's own is a bound function), so `this.value` was always empty and the list stayed empty. Enter opens this search page (Emby would open its list view in search mode).
- `pinyin.js` maps 20,924 CJK characters to their most common pinyin (generated with pypinyin).

## Pinyin A–Z index

Emby's `AlphaPicker` lists the first character of each group of titles, at most 27 of them. `setPrefixes` is wrapped: for each pinyin initial the first character stays, labelled with the letter, in A–Z order; a click still asks the server for the titles from that character on (`NameStartsWithOrGreater`). `setCurrentFromItem` lights the letter of the current title. Without the pinyin table loaded yet, `Intl.Collator('zh-Hans-CN')` and the first character of each letter decide.

## Phone layout

- The phone season and episode strip keeps each card at 42% of the container width. A tap marks the card immediately and uses native smooth scrolling to center it. The first card returns to the leading inset. Reserved synopsis space keeps the strip steady across different descriptions. Scroll compensation covers remaining metadata height changes if the strip is already in view.
- A phone series opens on the first regular season. Direct season and episode links keep their own season. The season menu includes season zero and replaces the rail in place. Episode IDs identify cards, including specials with duplicate episode numbers. Only the custom rail intercepts episode clicks. Superseded responses cannot replace newer selections, and a failed initial request leaves Emby's native navigation available.
- The phone detail artwork first scrolls up 64px with the page, enough to sit under Safari's status bar, then holds its top edge still while the page scrolls over it, shrinks toward it (78% about 23vw further, 66% at 35vw) and fades out by 55vw. While it shows, the browser bars take the colour of its top edge at the brightness it is shown at (`barArt` in `barColour`), so at the top of the page the status bar runs on into it. The detail body's spacing uses only `svh`: a `max-height` media query switched it when Safari's toolbar resized the viewport, and the page jumped up a moment after opening. A scroll timeline on the root scroller drives it, on separate properties so they compose: `mui-art-pin` (`translate`, 6000px over 6000px of scroll), `mui-art-shrink` (`scale`, origin at the top) and `mui-art-dim` (`opacity`), so it runs on the compositor in step with Safari's scrolling; the artwork stays a page element because Safari 26 clips `position: fixed` boxes below the status bar. The detail panel clips only sideways so the artwork can stay in view below it. Without scroll timelines, or with reduced motion, it scrolls with the page. No script runs on scroll for it.
- The phone alphabet index (24 px wide, 2 px from the edge) has a gutter of its own: while it shows, the library's scroll slider gets 28 px of right padding, so the grid no longer runs under it. It previews the letter in a centered, non-interactive overlay and commits on release, so dragging does not enqueue a request for each letter passed. All supported video detail types group search and native item commands in the floating header. More acts on the current episode when one is selected. Unavailable track controls keep their place but have no button fill. The rail opens season selection or a full episode menu through Emby's action sheet.

- Phone home, library, search and item routes wrap Emby's normal view load and restore with a document view transition. The incoming page slides from the right in 300 ms. On Back, the outgoing page slides right in 280 ms while the page underneath moves back from a 30% offset. The route identifies the transition without an item lookup. New details wait up to 72 ms for a title, while artwork and secondary lists load independently. Browser-owned navigation gestures and reduced motion bypass the custom transition. The description reader uses Emby's dialog history. Track options share their state across native Safari selects and anchored menus elsewhere.
- The audio footer owns the backdrop filter so it samples the page underneath. Desktop lyric and queue exit uses a transient inert visual copy. When another toggle interrupts the motion, the controls and any returning panel start from their current position and opacity. The playback settings action sheet is identified by its native settings button anchor and keeps Emby's dialog lifecycle. Phone lyric gestures animate the transport height, opacity and offset over 420 ms. The lyrics and play queue panels themselves slide in and out over 300 ms on the page-slide curve of the routes (`cubic-bezier(.22,.75,.22,1)`; 72 px on the desktop, 16 px on phones). The desktop panel is solid after the first 40% instead of appearing at full strength off its place; phones fade it from 40%. The click handler keeps a pinned copy of the panel Emby hides at once, and the copy is fully faded by mid-way so it never lies across the cover or the new panel. On the desktop the player column only changes width (its left edge stays), so the handler records every box inside it, up to four levels deep: a box that moved is flipped back, a box that changed size hands the move to its children, and a slider (track, fill and thumb are separate boxes) moves and stretches as one. `.osdPosterContainer` clips sideways, so it is unclipped (`albumtint-panel-moving`) while the cover travels through its edge. On phones a panel swaps the big cover for the header thumbnail and back; a copy of the art drawn at the big size morphs between the two (scaled down, so it stays sharp) while the real images are hidden, and the header line or the big title fades in with it. Every part uses the same curve and duration, so they start and finish together.

- Phone episode previews are bound to the current view. A single outline jumps straight onto the tapped episode (`centerEpisode` sets its offset at once) while the strip glides to center that card, so the outline travels only with its card and never overshoots. A new selection restarts from the tapped card. A `ResizeObserver` keeps the outline on its card when the strip width changes. A season switch slides the new strip in by 28 px from the side of the season order (300 ms). The season heading opens the same picker as the version selector: Safari gets a transparent native `<select>` (`safariPicker`) and its own picker, other browsers the anchored `.mui-phone-track-menu` (`openListMenu`).
On video details the floating header is one pane of light glass: the back button keeps its circle, the search and more buttons share a 100 × 54 px capsule 12 px from the edge, both on the same centre line.
- The audio bar uses neutral glass. The phone player keeps the Emby queue and transport, surfaces shuffle and repeat beside the queue, and expands the lyrics after inactivity.

- **Glass sets**: phone glass comes in two sets, chosen with `EnableLiquidGlass` on the settings page (`window.BetterTheEmbySettings.liquidGlass`, off by default; on, `modernui.js` puts `.mui-liquid` on `html`). Both are the same tokens (`--mui-lg-fill`, `-filter`, `-edge`, `-panel`, `-panel-filter`, `-panel-edge`, `--mui-panel-radius`) with different values. The usual set is the frosted glass of the desktop's detail buttons: `rgba(255,255,255,.07)` over `blur(18px) saturate(170%)`, a 1px hairline, a soft inner light along the top and a 3px shadow; panels (menus, the version pickers, the mini player) are the desktop's menu glass (`rgba(30,30,34,.76)`, `blur(30px) saturate(180%)`) with 14px corners, the mini player a 16px-cornered bar like the desktop's player bar. Presses dip to 0.96. Fills are gradients so the tab track's veil can sit under them (a colour is only allowed in the last background layer). Liquid glass overrides the tokens with the recipe below, adds the swelling springs on press, the refraction (`glassify` runs only with it), squircle corners and the capsule mini player.
- **Liquid glass**: phone controls use two glass recipes (`--mui-lg-*` on `html.mui-phonelayout.mui-liquid`). The clear one (white gradient fill, `blur(8px) saturate(150%)`, a top highlight, a half-pixel rim) is for the back or menu button, the capsule that holds the header's right-hand buttons on every page, the tabs and the detail buttons. The darker one (`blur(28px)`) is for surfaces with text: popover menus, the track pickers and the floating mini player. A page with a back button hides the menu button. Desktops keep frosted glass.
- **Refraction**: where `backdrop-filter: url()` works (Chromium; WebKit does not render it yet), `modernui.js` gives each glass element (`GLASS`) an SVG filter made for its size and corner radius and points `--mui-refract` at it. The filter is a displacement map drawn on a canvas from the rounded rectangle's signed distance: inside a band along the rim the backdrop is sampled from further in, most strongly at the edge, so content near the rim is drawn toward it; red, green and blue are displaced by 1, 1.07 and 1.14 times and added back together, a slight colour split. A `ResizeObserver` keeps the filter matched to the element. Chromium runs backdrop SVG filters in CSS pixels (scaling the map by device pixel ratio breaks it). With refraction the blur drops to 1.5 px; without it, a 6 px blur and the same rim light and fringe stand in.
- **Header and backdrop roots**: Emby names `.skinHeader` for view transitions (`header-transition`). A named element is a backdrop root, so the header glass saw only the empty header and showed the page unfiltered. On phones the header loses the name and its parts carry their own (`mui-header-back`, `-menu`, `-title`, `-right`, `-tabs`), so they still stay put during transitions while their own backdrop filters see the page.
- **Menu spring**: an anchored phone menu is invisible (`:not(.mui-pop-run)`, revealed after 0.5 s as a fallback) until Emby has placed it; `morphPopover` then scales it from the anchor's size, with the transform origin on the anchor, to full size on a spring (`linear()` sampled from a damped spring, ζ = 0.62, 8 % overshoot, 560 ms), fading its content in. Emby places the menu after adding it and places it again once it has sized it to its items (a wide menu moves left), so the spring starts once the box has held still for a frame; it used to grow from where the narrower first box put the anchor. Escape closes the menu (`dialogHelper.close`): Emby took it for the app's back command, which threw on a page with no history behind it, since the menu has no history entry of its own. Closing shrinks it toward the same origin. Glass buttons scale to 1.12 on press and spring back on the same curve; the tab lens moves on it too.
- **Header parts in slides**: the capsule holds three buttons on most pages and two on video details, so its view-transition group morphed between two widths and stretched both pictures with it: the capsule visibly scaled on the way into a show and back. Its old and new pictures keep their own size (`inline-size: auto`) and only crossfade, pinned to the capsule's right end; the title is pinned to its left and the tabs to their middle.
- **Glass in slides**: the browser takes a picture of each named element for a view transition, and both Safari and Chromium drew a named header control's backdrop filter in it as a square block, its radius ignored; the tab track's stayed as a blurred block over the new page. (With the frosted glass's 18px blur and 170% saturation it became plain to see on the iPhone.) While `mui-phone-push` / `mui-phone-pop` is on, the header controls and the mini player (named `footer-transition`) have no backdrop filter, and the header controls a denser tint of their glass (`--mui-lg-still`: dark, or light with the light ink).
- **Rim light**: a top edge (`inset 0 1px 1px -.5px`) that fades toward the sides, a faint lower edge, a hairline and an inner glow; offset arcs read as a second outline at the rounded ends of capsules. The header row and a tab bar that fits the screen let the 40 px track overflow them (`overflow: visible`); Emby's 36 px row clipped its edges.
- **Corners**: radii are concentric (tab track 20 around a 16 lens with 4 of padding; the mini player is a capsule). Under `@supports (corner-shape: squircle)` the menus, pickers, overview reader and mini player artwork use continuous corners with a larger radius.
- **Route transitions hold the old page**: WebKit showed the captured old page from the top of the document while it waited for the new one, so a list scrolled down flashed its top (with rows it had never drawn) before sliding away. Before `startViewTransition` the old page frame is offset by `top: -scrollY` (not a transform, which would move its fixed parts such as the letter index) with the document at its top; scroll events are not passed on to Emby meanwhile (`onDocScroll` stops while `frozenPage` is set, or its grids would redraw for the top) and scroll-driven animations are paused. Once the update callback has run (the old page is hidden) or the transition is skipped, the offset goes and the page keeps `__muiDocY` for coming back; a page that stayed visible gets its scroll back at once. Playwright's WebKit on Windows crashes in view transitions, so this is checked in Chromium and on the iPhone.
- **Header on phones**: Emby hides the header with an inline `translate` and removes its class on the next page without clearing it; on phones (document scroll) the translate is always cancelled, so the header stays like an iOS navigation bar. The item logo Emby puts into the header (`.pageTitleWithLogo`: at once on an artist's details, on scroll on a video's) is hidden; it repeated the big logo or picture below. The search button is always shown: Emby also hides it while `html` lacks `.withFullDrawer`, which it drops when the drawer opens and doesn't put back.
- **Header ink**: the header's glyphs, title and their shadows use `--mui-ink`, `--mui-ink-shadow`, `--mui-ink-text-shadow` and `--mui-press` (white by default). Over light content they switch, with `--mui-lg-fill` and `--mui-lg-edge`, to light glass with dark glyphs, as iOS glass does: on light pages (`html.theme-light`, Emby's dashboard) for the whole header, and on `.headerLeft` or `.headerRight` carrying `.mui-ink-dark`. `modernui.js` sets that class from the picture under each side (`measureInk`): it draws the picture as it is shown (cover, its focus, its brightness filter) into a canvas at 1/8 scale and averages the luminance under the back or menu button and under the capsule, with the page at its top. Above .55 that side turns dark until the document has scrolled past where it is clear: for a video's artwork (held under the header after 64px, dimmed by `mui-art-dim`) once the part under it shows darker than .5, for the backdrop Emby shows on other details (an artist's, `.itemBackdrop`, which scrolls with the page) at 60% of its height. A page keeps its result (`__muiInk`) for coming back; `onDocScroll` updates the classes.
- **Light pages**: Emby switches its dashboard pages (settings) to the light theme. On phones they stay white (`html.theme-light` overrides the dark `--mui-bar` page colour, which left their dark text on a near-black page), the header controls are the same glass shapes in the light ink, and once the document is scrolled (`html.mui-scrolled`, set from `onDocScroll` and on each page) the header's `::after` becomes a frosted white band that runs on from the white strip behind the status bar.
- **Phone menus**: `actionsheet.show` is wrapped. On phones, item commands outside playing, favourites, played state and navigation (`PHONE_DROPPED`: edit, identify, convert, download, delete, add to playlist or collection...) are dropped, and a menu with an anchor, or one opened from a header button without one (the user menu), opens from that button as a `.mui-popover` instead of a bottom sheet. A menu from the header capsule hangs below the capsule, flush with its right edge (Emby right-aligned it to the button, and a menu wider than the room left of it was pushed to the screen's left edge); it still grows out of the button. The library view settings button is hidden.
- **Mini player**: on phones the footer is `visibility: hidden` (WebKit skips it, so Safari's toolbar shows the page) and the bar floats inside it 8 px from the edges: cover, title, play/pause and next, with a 2 px progress line that is not a control.

Below 40em, with `EnablePhoneLayout`:

- **Home**: phones have no banner (`spotlightTarget` returns null; the home's blurred art still comes from the library's picks). Library tiles in My Media are 36.5vw, Continue Watching's wide cards 62vw, and `decorateSectionTitles` drops the server's "最新" / "Latest" prefix from row headings and puts a blue 更多 link at the end of the heading in place of the chevron.
- **Album header**: `updateItemPage` marks only `MusicAlbum` views `.mui-albumpage`, independently of Album Tint or artwork availability. The native detail container becomes a two-column grid: a 35vw cover clamped to 108–160px, then flexible title/artist and bottom-aligned metadata, with a 14px column gap. `display: contents` on the text wrapper lets the existing controls span both columns below without moving native nodes or changing focus/reading order. Title, artist and genres wrap; play/shuffle buttons have a 48px minimum height. The rules require `.mui-phonelayout` and the 40em media query, so larger screens and other item types keep their existing layout. Header/background visibility, document scrolling, palette extraction and animations are unchanged.
- The docked tab bar (`.appfooter .dockedtabs`) is hidden; the footer stays for the now-playing bar. Emby's header search button is shown.
- Phone player, as in Apple Music: the lyrics and queue panels open with `.albumtint-phone-head` (built by Album Tint): a 70px cover with 10px corners, the title over the artist at 17px, and a ⋯ that clicks Emby's own `.btnOsdMore` (hidden beside the big title while a panel is open; `phoneMenu` anchors a menu whose anchor is hidden to the button that was tapped). Shuffle and repeat (`.albumtint-phone-modes`) are 40px translucent pills, white with a dark glyph while on. The queue gets a heading (`.albumtint-phone-queuehead`: "Continue Playing", and the playing track's album). In the queue the remove button and the drag handle lose their glyphs (transparent) for a 14px × and three 22px lines drawn as 1.5px gradients, lighter than the titles.
- Desktop details: Emby draws the round played, favourite and more buttons (`.detailButton.fab`) solid grey; they get the clear glass of the raised pill beside them.
- Small fixes: an album's disc headings (`.trackList > .listGroupHeader`) are indented to the cover's edge; a card's title (a button inside `.cardText`) ends in an ellipsis; the search field is a glass capsule; a video logo whose drawn pixels average below .2 luminance (`logoLuma`) is shown white (`.mui-logo-dark`); the full player's title ⋯ (`.btnOsdMore-title`, 29px) gets a 44px touch area through `min-width` / `min-height` and a negative margin.
- Short windows (desktop layout, at most 32em tall, such as a phone held sideways): the banner's logo (4.5em), title, facts and one line of overview fit under the header and its tabs.
- Square cards in vertical grids are a third of the width (the virtual grid measures their CSS width); in the horizontal rows of the home page, three square cards fit across the screen like three posters (`.squareCard-horiz`: `93vw / max(--square-cards, 3)` instead of Emby's minimum of two).
- Motion: a 200 ms fade when a route has no full-page slide. Phone pages skip poster flights and desktop card reveals.
- **The document scrolls** (`html.mui-docscroll`). Safari shrinks its toolbar as a page scrolls, composites the page under the status bar and the toolbar, and scrolls to the top on a tap on the status bar only while the document itself scrolls; Chrome on Android hides its address bar the same way. Emby locks the document (`html.noScrollY`, `body.skinBody { contain: size }`) and scrolls a container per page: the page itself (`.itemView`, search, lists) or its active tab, an `emby-scroller` marked `data-bindheader="true"` (`.page { position: absolute; inset: 0; contain: strict }`, `.tabContent-positioned` likewise). On phones:
  - CSS unlocks `html` and `body` and lets the visible page and its scrolling container (or our own tab, `.tabContent.mui-tab`) into the flow of the document: `position: relative`, `height: auto`, `overflow: visible`, `contain: none`, the page at least `100svh` tall. Hidden pages (`.hide`), inactive tabs (`display: none`) and dialogs are left alone, and Emby's dialog lock (`html.withDialogOpen`) still applies.
  - Emby's scroller (`modules/scroller/smoothscroller.js`) is patched on its prototype, only for those containers: `getScrollTop` / `getLastScrollTop` read the document, `getScrollHeight` is the document's, `getScrollContainerBoundingClientRect` is the screen (where the container's box used to be; the virtual grids measure what is in view against it), `scrollToPosition` and `scrollBy` move the document. Focus scrolling (`slideTo`, for keyboards and remotes) does nothing there.
  - The document's `scroll` events are dispatched again on the visible container, where Emby's virtual grids (`VirtualScroller.handleScroll`), its header (`headroom`) and the detail parallax listen, so none of them had to be rewired.
  - Each page and each tab keeps its place: saved on `viewbeforehide` / `beforetabchange`, restored on `viewshow` (pages Emby brings back from its cache, `isRestored`) / `tabchange`; new pages start at the top.
  - Doc scrolling starts once the scroller is patched (right after Emby's first page) and follows the 40em query: a phone turned sideways leaves the phone layout, and the position moves between the document and the container both ways; Emby's scrollers and virtual grids then measure again (`notifyResized`, `_scrollTargetSizeChanged`).
- **What Safari 26 puts behind its bars** (WebKit source: `LocalFrameView::fixedContainerEdges`, `Page::updateFixedContainerEdges`, `WKWebView _updateFixedColorExtensionViews`). For each edge with a bar, WebKit hit-tests the midpoint 4px inside the edge of the fixed-position rect, *ignoring `pointer-events`*, and walks up from what it hits to the first `position: fixed` or `sticky` box. That box becomes the edge's "fixed container" unless it counts as hidden (`visibility: hidden` with nothing visible of its own, opacity under 0.1, or no background, no backdrop filter and no children), is narrower than 90% of the screen (unless it is a full-height sidebar), or is more than 5% taller than the screen. With a container, an opaque view (`WKColorExtensionView`) fills the area behind the bar in the container's background colour (translucent colours count as opaque; with a backdrop filter, the page's own colour; with no colour, one sampled from the page and then reused); only without one does the scrolled page show behind the clock and the toolbar. Two rules make a container stick: the top edge is sampled only until the user first scrolls or touches the page, and an edge's last container is kept whenever a new sample finds none, for as long as its box is rendered and `visibility: visible`. Edges are recomputed whenever a fixed layer repaints or moves (a header sliding, the page art crossfading).
  Emby's header (fixed, full width, with children, so not "hidden" even when transparent) was the top container from the first moment, and in a single-page app it held the status bar for the whole session. On phones the header box and the full-screen background layers (`.backgroundContainer`, `.backdropContainer`, `#mui-bg`, `#albumtint-bg`) are therefore `visibility: hidden`: a hidden box is not hit, counts as hidden, and is dropped as a kept container. What they show stays visible on layers of its own: the header's three rows (`visibility: visible; position: relative`; a positioned box has its own self-painting layer, so it is not the header's content) and the art layers (absolutely positioned). The header's background (Emby's `--header-background` / `--header-blur-background`, or the frosted dark glass) is drawn by its `::after`, which fades in with `headroom-scrolling`. The footer, transparent and without children while nothing plays, counts as hidden; with `pointer-events: none` WebKit then hit-tests again honouring `pointer-events` and finds the page. (`pointer-events: none` alone does nothing: the first hit test ignores it.)
- **The header floats.** On dark pages the header has no background at all on phones: a fixed box is clipped below the status bar, so a frosted band could only start under it, a darker strip below the page that shows behind the clock. The header's buttons get glass circles of their own (`rgba(20,20,22,.82)`, `blur(10px) saturate(120%)`) and its white title has a tight shadow for contrast over artwork. Light (dashboard) pages keep Emby's header background, drawn by `::after`.
- **The drawer's dimming layer** is `rgba(0,0,0,.3)` at opacity 1 instead of Emby's black box faded to opacity .3: WebKit extends a dimming layer behind the bars in its background colour, ignoring opacity, so Emby's turned them black; with the dimness in the colour it extends the page's colour blended with it (`PageColorSampler::finishedFixedContainerColor`), what the page under the drawer looks like. Menus and dialogs already dim with an rgba colour.
- **Tab bars wider than the screen** (a music library's folder tabs): `syncTabs` marks the bar `.mui-tabs-overflow` when its scroll width exceeds its width, and `-start` / `-end` from its scroll position. The bar keeps scrolling sideways (it already did), now over a glass track drawn by the bar's parent (`.headerMiddle::before`, so it stays put while the tabs move), with the tabs masked to fade out on the side(s) with more of them. On dark pages both overflowing and shorter header tab tracks use `rgba(24,24,28,.82)` with `blur(10px) saturate(120%)`. Emby snaps every tab to the start (`scroll-snap-type: x mandatory`); an overflowing bar snaps gently to the centre instead, and the active tab is scrolled to the middle when it changes (at once when the page shows).
- **Pinned boxes stop at the bars.** Safari 26 clips fixed boxes to the screen between its bars, whatever their offsets, so the blurred art (`#mui-bg`, and Album Tint's `#albumtint-bg`) can't reach behind them; there the page's own colour shows, with the content scrolling over it, in a strip that grows and shrinks with the toolbar. The art therefore fades into that colour toward both edges (a mask: clear through the status bar's inset, full from 16vh below it to 18vh above the bottom), and the strips carry on from it. The page's colour is `--mui-bar`, or on an album page `--albumtint-base`: the gradient palette's actual main colour, rather than the darker, less saturated Emby control tint. Emby hides it by sliding it up all but the strip under the status bar (`translate: 0 calc(-100% + env(safe-area-inset-top))`, set inline by `headroom.js`), and that frosted strip was a band over the status bar that nothing scrolled under; with the document scrolling, the phone header rows stay in place while the wrapper keeps its transparent, hidden painting state. The colour of the top strip of the page's art, dimmed like the page (`--mui-bar`), goes to `theme-color` (which Safari 26 no longer uses for the bars) and to the page itself.
- With the phone layout on, the plugin adds `<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">`: added to the iOS Home Screen, Emby runs without Safari's bars and the page reaches under the status bar (Emby's header already keeps clear of the notch with `env(safe-area-inset-top)`).

## NetEase Cloud Music metadata (NetEase.cs)

A metadata and image provider named **NetEase Music**, for music artists and albums:

| Item | From NetEase | Endpoint |
|---|---|---|
| Artist | biography (summary plus the sections of the artist wiki) | `api/artist/introduction?id=` |
| Artist | photo (the square avatar, the main photo as an alternative) | `api/search/get/web?type=100`, `api/v1/artist/{id}` |
| Album | description, release date, label | `api/search/get/web?type=10`, `api/album/{id}` |
| Album | cover | same |

- The endpoints are the ones the NetEase web player uses; they need no login and no request encryption, only a browser User-Agent and `Referer: https://music.163.com/`. They are not an official API and may change.
- Matching is strict: an artist is matched only on its exact name or a NetEase alias/translation (`路南 Lunan (HOYO-MiX)` matches 路南 with the alias Lunan). Names that stand for several artists (`A & B`, `A, B`, `feat.`) are skipped. An album needs its exact title plus one of its album artists among the NetEase credits.
- NetEase rate-limits: after ten to a few dozen lookups it answers `{"code":405|406,"message":"操作频繁，请稍候再试"}` for minutes. Requests go out one at a time, `NetEaseSpacingMs` apart (1.5 s); a refusal is never cached, and NetEase is left alone for 5 minutes after one. A whole-library refresh therefore fills the first dozens of items at once and the rest on later refreshes.
- NetEase counts lookups by the client address given in `X-Real-IP` / `X-Forwarded-For`, not by the connection's: in a test the plain endpoints refused a server after ten lookups and kept answering the same requests carrying another address. With `NetEaseRotateAddress` (off by default) every lookup names a different mainland address. NetEase does not offer this, and it may stop working; turn it on at your own discretion.
- Optional signed-in session (`NetEaseCookie`): the whole Cookie header of a signed-in music.163.com tab, or just its `MUSIC_U` value. When an anonymous lookup is refused, the same lookup goes to the encrypted endpoints the web player itself uses (`weapi/…`, AES + RSA as the player does it) with that cookie; those have a limit of their own and refuse anonymous callers. A signed-out cookie (code 301 / 50000005) is set aside until a new one is saved. The cookie goes to music.163.com only, never to the image hosts.
- Answers are cached for six hours.

## Apple Music album facts (AppleMusic.cs)

A metadata and image provider named **Apple Music** for albums, built on the public iTunes Search API (`itunes.apple.com/search?entity=album`, no key; about 20 requests a minute, so 3 s apart). It fills release date, genre, label (from the copyright line, "℗ 2012 Warner Music Hong Kong Ltd" → "Warner Music Hong Kong Ltd") and a 1200 px cover. It searches the Taiwan, Hong Kong and US stores (the China store answers searches with nothing). Their titles use traditional characters, so a title matches with simplified/traditional variants (same length, only Chinese characters differ, at most half of them), but only together with a matching album artist and a release year within one year. The public API has no artist photos or biographies.
- The provider ids `NetEaseArtist` / `NetEaseAlbum` are stored on the item; the item page links to music.163.com. Emby's "Identify" dialog lists NetEase candidates, so a wrong match can be corrected by hand.
- Emby merges provider results into what the item already has. A refresh with "replace existing metadata" off only fills empty fields, so tags written by your ripping/tagging tool stay.

## Build

```bash
# copy MediaBrowser.Common/Controller/Model.dll from the container's /system into ./ref first
dotnet build -c Release
# -> bin/Release/netstandard2.0/BetterTheEmby.dll
```

To regenerate `web/pinyin.js`: `pip install pypinyin`, then map U+4E00–U+9FFF with `pypinyin.pinyin(ch, style=Style.NORMAL)` and write `window.MuiPinyinData = 'syllable:characters,…'`.

## Install

```bash
cp bin/Release/netstandard2.0/BetterTheEmby.dll <emby-config>/plugins/
# then restart Emby
```

Then reload the browser page (Ctrl+F5).

## Upgrading from AlbumTint

1. Stop Emby, delete `<emby-config>/plugins/AlbumTint.dll` and copy `BetterTheEmby.dll` in (the plugin id is the same, so both must not be there at once).
2. Optionally rename `<emby-config>/plugins/configurations/AlbumTint.xml` to `BetterTheEmby.xml` to keep the NetEase cookie.
3. Start Emby. The old `<!--albumtint-->` lines in index.html are replaced. The library's metadata fetchers keep their names (NetEase Music, Apple Music), so nothing changes there.
4. The Genshin OST tabs of earlier versions are now a `FolderTabs` entry (the example above).

## Turn off / uninstall

- **For one browser only**: run one of these in the DevTools console. The setting is stored in localStorage.
  - `ModernUI.disable()` turns the modern look off (the page reloads); `ModernUI.enable()` turns it back on.
  - `AlbumTint.disable()` / `AlbumTint.enable()` do the same for the album colors.
- **For everyone**: turn parts off in the plugin's settings page.
- **Uninstall (recommended)**: go to Emby Dashboard → Plugins → BetterTheEmby → Uninstall. This removes the lines from index.html at once and deletes the files. It replaces `serviceworker.js` with a version that deletes the cache and stops handling requests. No restart is needed; reload the page.
- **Manual**: Emby does not call the plugin on shutdown, so deleting only the DLL leaves the injected lines in place until the container is recreated. Do this instead:
  ```bash
  rm <emby-config>/plugins/BetterTheEmby.dll
  docker exec Emby sh -c "sed -i '/<!--bettertheemby-->/d' /system/dashboard-ui/index.html; cd /system/dashboard-ui && rm -f albumtint.js modernui.js modernui.css pinyin.js bettertheemby.settings.js"
  docker restart Emby
  ```
  `docker compose up -d --force-recreate` also restores a clean web client, including the empty `serviceworker.js`.
- A leftover backup you can delete: `<emby-config>/plugins/BetterTheEmby/` (the untouched index.html).

## Known limitations

- The add-on targets Emby 4.9.5.0's web client class names (cardBox, itemsContainer, emby-tabs-slider, videoOsdBottom, lyricsItem, scrollSlider, detailImage, nowPlayingBarImage...). Pin the image to `emby/embyserver:4.9.5.0` so an automatic update doesn't change them under you.
- Every non-current lyric line uses a CSS blur filter; very weak GPUs may stutter while lyrics scroll. The blurred page art behind library and detail pages is one more blurred full-screen layer (two while they crossfade).
- The tab slide, the dock-like letter bar, fading hover buttons and Skip Intro's slide-in use current CSS (`@starting-style`, `:has()`); older browsers simply show them without the motion.
- Bilingual grouping needs the original and translation lines to share the exact same LRC timestamp.
- The web client cache needs HTTPS. After an Emby upgrade the new version's files are fetched once and cached again; old entries are dropped as the cache fills (at most 1500 files).
- Deleting only the DLL leaves the injected lines in place; use Dashboard → Plugins → Uninstall (see above).
- The added parts work in Emby's bundled web client (browsers, and apps that open the server's web page), not in Emby's native apps.
- The metadata providers use NetEase's and Apple's public web endpoints, which are not official APIs and may change.
