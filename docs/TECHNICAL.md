# BetterTheEmby — technical notes

[中文说明](../README.md) · [English README](../README.en.md)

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
| `EnablePluginLyrics` | on | Lyrics read by the plugin (`GET /BetterTheEmby/Lyrics/{Id}`: the song's external `.lrc`, else its LYRICS/USLT tag) for a player whose lyrics list Emby leaves empty or fills only with its request for Emby Premiere. Emby's own lyrics come first. Needs `EnableAlbumTint`. |
| `EnableOnlineLyrics` | on | For a song with no lyrics in its files: NetEase Cloud Music by title, artists and length (`NetEaseClient.FindSong`: the same title, an artist in common, within 3 s), the translation merged after its line, kept in `<cache>/bettertheemby-lyrics/<id>.lrc` (a miss is asked again after 7 days). Needs `EnablePluginLyrics`. |
| `GrainStrength` | 20 | Film grain over the music player's background, 0 to 100 (opacity .03 + .17 × strength; 0 keeps a still .03 layer against colour bands). |
| `EnableAudioFades` | on | Music in desktop browsers: fades on start, pause, stop, seek and change by hand, and transitions between songs (see Album Tint). |
| `CrossfadeSeconds` | 6 | Length of a crossfade between songs in seconds, 0 to 12; under 1.5 s a crossfade becomes a seam. |
| `TransitionMode` | auto | How one song goes into the next: `auto`, `crossfade`, `gapless` or `off` (see Album Tint). |
| `EnablePhoneLayout` | off | On: the phone layout (see Phone layout). Off: a phone keeps Emby's own pages, with only the external player, Open in, title and pinyin search and the pinyin index. |
| `EnableWebCache` | on | The service worker cache; off writes a service worker that clears the cache. |
| `SimplifyLibraryTabs` | on | Libraries show only the tabs in use (see [Library tabs](#library-tabs-modernuijs-patchlibrarytabs)). |
| `EnableSeriesTab` | off | The **Series** tab in video libraries (experimental, in development). |
| `EnableArtistFeed` | off | The **Artists** tab in music libraries (experimental, in development). |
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
  - Content: 7 picks from the 30 newest movies and shows with backdrops, preferring ones with a title logo. The browser tab can restore picks for up to 30 minutes from `sessionStorage` using the current server, user and library. Favorite updates write back to the entry used to build the banner.
  - When the Emby account changes, the plugin removes picks from previous accounts and legacy unscoped entries, disposes mounted banners, and clears the visible background. Pending results and saved view artwork belong to the account that requested them.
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

### The player's flowing background (albumtint.js, `flowCover`, `flowFrame`)

On the full-screen music player a WebGL canvas (`#albumtint-flow`, the last layer of `#albumtint-bg`) draws five colour fields drifting on slow paths through a gently warped plane; each pixel is the Gaussian-weighted mix of the five colours, then a light vignette and a little noise against banding. The colours are the cover's (`extract` keeps up to five distinct clusters; the fourth and fifth must cover 4% of the cover) made deep enough for white text (`flowPalette`: lightness 0.08–0.36, saturation at most 0.62); missing ones repeat the first ones a little lighter or darker. The canvas has up to 1.6 million pixels (the screen's own on a smaller screen, `k = sqrt(1.6e6 / device pixels)` of them on a large high-DPI one) and the browser scales it up; each pixel gets a triangular dither of about 1.5 8-bit steps that changes with every frame, so the dark gradients don't band after the scaling. It draws about 30 frames a second, only while `html.albumtint-osd` is set and the tab is visible, and one still frame with reduced motion. When the cover changes (with the player showing), the new cover's colours spread from the cover's middle: both palettes go through the same five fields, and a rippling front (`w`, eased over 3 s, `FLOW_WAVE_MS`) mixes the new one in by distance from the cover, with a faint light along it; a change during a change starts from roughly what is on screen. The player cover's halo is drawn in the canvas as well (`flowHalo`): the box-shadows it replaces (0 0 22px and 0 0 56px 8px in the cover's glow colours) as a rounded box blurred by a Gaussian (sigma half the blur, the edge's erfc as a logistic), at the cover's current box read every frame, so it gets the dither; as box-shadows those soft edges fell in 8-bit steps that showed as rings. While the canvas shows, `html.albumtint-flowglow` leaves the cover only its 1 px edge. Without WebGL (or after a lost context) the cover's CSS gradient and box-shadows stay.

Over it lies film grain (`#albumtint-grain`, `grainTile`): a 256 px tile of grey noise (a sum of three randoms around the middle), one texel to a screen pixel, blended with `overlay` at 0.03 + 0.17 × `GrainStrength` / 100 (0.064 by default; at 0 a still 0.03 that only dithers) so the colours stay as they are on average, and jumping to another of ten offsets ten times a second (still with reduced motion). It also helps against the 8-bit steps of the dark gradients; until 1.0.3.43 it was the only thing that did, because the canvas was drawn at a third of the window's size and scaled up (six times on a 2× screen), which smoothed its own dither away, and bands still showed under a light grain.

### Music fades and transitions (albumtint.js, `fxRoute` … `fxPatch`)

With `EnableAudioFades`, Emby's audio element (`.mediaPlayerAudio`, one for all songs) is routed through Web Audio once: source → analyser → gain → output. Only the gain changes, never the element's volume, which Emby shows and saves. Emby's audio player instance gets wrapped `play`, `pause`, `unpause` and `stop`: pause ramps the gain to 0 in 0.22 s and then pauses (pressing play during that brings it back without stopping), resume comes back in 0.3 s, stop fades for 0.3 s, a song changed by hand when the tail can't take over (see below) fades out for 0.15 s first and the new one fades in over 0.3 s. A song that follows the last one on its own (its `ended` less than 4 s before) starts at full level: a fade-in there sounds like a pause. A seek dips for 30 ms and comes back in 0.12 s. Ramps are scheduled from a value the plugin keeps itself (`fxNow`): Chromium's `cancelAndHoldAtTime` holds a wrong value once a ramp or curve has long ended, and Firefox's `AudioParam.value` doesn't follow automation.

Transitions (`TransitionMode`): in a song's last 16 s a 50 ms check (`fxTick`) looks at the next queue item (`_playQueueManager.getNextItemInfo()`; none with repeat one, the same song, or not audio). `lead` is how long before the end Emby has to be told for the next song to play as this one ends: the time from `nextTrack()` to the next song playing, measured on every change (a running average kept in `localStorage` as `albumtint.nextLoad`, 0.4 s at first), ×1.25 + 0.15 s.

- `auto` (the default): the next track of the same album (same `AlbumId` and disc, `IndexNumber` + 1) gets a seam: the tail waits at `lead` before the end, so the next song starts about as the old one ends; it comes in within 80 ms and the tail's remaining moment fades. Another song gets a crossfade over `CrossfadeSeconds` (at most 8% of the song less `lead`; under 1.5 s it becomes a seam), the next song rising on a sine and the old one falling on a cosine over the same time. Whatever comes next, an end whose level (RMS over the analyser's 2048 samples, the player's volume taken out) stays below -42 dB for 1.2 s within the song's last tenth (at most 12 s) is handed over at once: the next song is up within 0.3 s and the quiet rest fades over at most 2.5 s, so a silent end doesn't sound like a stop. An end that fades out is handed over the same way, also within an album, with the old song gone over 1.5 s: from the levels of the last 3 s (one per 50 ms tick), the medians of six 0.4 s stretches 0.5 s apart each fall by 0.6 dB or more, by 5 dB or more in all, to 6 dB or more under the song's usual level (the median of its levels, 4 a second, before its last 22 s), or the level stays 20 dB under it for 0.6 s. A drop into a quieter part or a dip that comes back doesn't fall on for 2.5 s, so it plays; tried offline on albums from the library, a fade is found 3 to 5 s after it begins.
- `crossfade`: every change crosses (a fade-out or quiet end still goes early).
- `gapless`: every change is a seam; nothing crosses and no fade-out or silence is skipped.
- `off`: Emby's own changes (the fades stay).
- A song changed by hand (`fxManual`; the playback manager's `nextTrack`, `previousTrack`, `setCurrentPlaylistItem`, and `play` with only songs are wrapped) crosses in every mode but `off`: the tail takes over at once (0.3 s ahead) and Emby's change follows when it plays, then the two cross over `CrossfadeSeconds` capped at 2 s (in `gapless` the new song comes in at once and the old one fades over 0.3 s). A restart by previous is a seek, which starts the crossing too; if nothing comes within 6 s of the hand-over, the old song comes back.

Never before 90% of a song (so it still counts as played), nor for songs under 30 s.

Handing over (`fxHand`): a second audio element, the tail, loads the same URL with its own gain (starting at 0), seeks to where the hand-over is to be (at least 0.35 s ahead) and starts when the song gets there, lined up within a few tens of ms. On its `playing` the gains swap in 12 ms and `playbackManager.nextTrack()` moves Emby on; Emby's `stop()` on the way (within 4 s) passes straight through. When the next song plays the two cross as above (`fxCross`), then the tail is emptied. A tail that can't land where it should (HLS `blob:` sources, transcoding that can't seek), an error, or nothing lined up within 8 s gives the song back as it was. Pause, stop or another song during a transition fade the tail out.

Desktop browsers only: not with Android, iPhone, iPad or `Mobile` in the user agent (their browsers may stop Web Audio in the background), not in Emby's apps (`NativeShell`), not for audio from another origin (Web Audio would only get silence), and not before the page has had a user gesture (`navigator.userActivation`): an AudioContext that isn't allowed to run would silence the song, so routing waits until it runs. `AlbumTint._audio()` reports the gains, the transition's kind and state and the measured loading time for checks.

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

### Building the web files

`web/src/modernui/` holds Modern UI in parts split by feature: `NN-name.js` and `NN-name.css`, pieces of one script (one IIFE) and one style sheet, not modules. The `BteWeb` target in the csproj joins them byte for byte in file-name order into `obj/web/modernui.js` and `.css`, copies the other web files beside them and, when `node_modules/.bin/esbuild` exists (`npm ci`), minifies the scripts and the styles into `obj/web/min/`; those files are embedded in the DLL and are what WebInjector writes into the web client (compare hashes against `obj/web/min/`, not `web/`). `BteVersion` sets the version of a working build to the csproj's first three numbers and `1000 + git rev-list --count HEAD`; `-p:BteRelease=true` builds the csproj's version as it is.

### The plugin's endpoints

- `GET /BetterTheEmby/Lyrics/{Id}` (`Lyrics.cs`, signed in, only a song the user can see): `{ Source, Lines: [{ StartPositionTicks?, Text }] }` from the song's external lyrics, its tag (`LyricsReader`) or NetEase.
- `GET /BetterTheEmby/FolderTabs` (`SettingsService.cs`, signed in): `{ FolderTabs }`, the folder-tabs JSON, kept out of `bettertheemby.settings.js` (which the sign-in page loads, so anyone can).

### Emby versions

`WebInjector.TestedEmbyVersions` lists the versions the plugin was tried on (4.9.5.0, 4.10.2.0). On another one it logs a warning at startup, and the settings page (from `testedEmby` in the settings script and `ApiClient.getSystemInfo()`) shows it at the top.

`BetterTheEmby.dll` is a small server plugin (`IServerEntryPoint`). Each time the server starts, and each time its settings are saved, it:

1. writes `bettertheemby.settings.js` from the settings, and the embedded `modernui.css`, `albumtint.js`, `modernui.js` and `pinyin.js` (as the build made them, see Building the web files) to `/system/dashboard-ui/`;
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

Off by default since 1.0.3.37. With `EnablePhoneLayout` off, `start()` runs `startPlain()` on a phone (`phoneScreen()`: `(max-width: 40em)`, or a screen under 600px on its short side, so a phone held sideways counts too): no `.mui` on `html`, so none of the stylesheet applies, and none of the look's listeners. Only the external player on Android, Open in on details, title and pinyin search (with `setPageBg` doing nothing), the pinyin A–Z index and the reload after an update run there. The server leaves out the `apple-mobile-web-app-status-bar-style` meta too. Album Tint has its own setting. With the setting on:

Below 40em (`isPhone()`: `(max-width: 40em)` and `EnablePhoneLayout`, which puts `.mui-phonelayout` on `html`) the phone pages follow Emby's iOS app. Since 1.0.3.13 they are built on Emby's own pages; the earlier phone layout (a detail page rebuilt after Emby had drawn it and held invisible until ready, full-screen blurred art, about ten backdrop filters and a scroll-timeline artwork) made pages flash, scrolling stutter and, on a real phone, a back swipe freeze the page. From 1.0.3.13 to 1.0.3.28 Emby's own containers scrolled instead of the document, which left solid bands of colour in Safari's status bar and toolbar; since 1.0.3.29 the document scrolls again, as it did before.

- **Rules**: nothing that scrolls sits under a backdrop filter; nothing moves with the scroll; no blurred art layer (`#mui-bg` and the banner are hidden, `setPageBg` does nothing on phones); new pages show at once, with no entrance hold.
- **Route classes** (`phoneRoute`, from `viewshow`): `html.mui-route-item`, `html.mui-route-home` and `html.mui-route-lib` (a library path with a parent id), set as a page shows so per-page rules apply from its first frame.
- **Header**: fixed (Emby's headroom translate and its hidden buttons are cancelled), with no band at the top of a page and a band once it scrolls (its `::after`, as the header box itself is hidden: dark on lists, seasons and people while `html.mui-scrolled`, the page's tint on details once Play is in the header, `--mui-page-tint`); 32px round buttons on dark fills, the title with a shadow; the page name centred (the word Emby on home); cast hidden; on details back on the left and search on the right. On home the header loses Emby's tab row (`.headerMiddle`) and its height for it, and its left circle shows Emby's mark (it still opens the drawer); home and libraries have search on the right. On details and libraries search and a ⋯ (`syncHeaderMore`) share a capsule on the right: on details ⋯ opens Emby's item menu (`pdMore`); in a library, whose tab row and toolbar are hidden and which shows back on the left, it lists the library's views and its toolbar's shuffle, sort, filter and display buttons (`libraryMenu`). A season shows ↑ there instead (its list back to the top), a person ♡ (their favorite) and ⋯. Emby's header styles give buttons a display of their own, so these are shown and hidden with `!important`.
- **The document scrolls** (`syncDocScroll`, `patchScroller`, `html.mui-docscroll`), as before 1.0.3.13: Safari shows the page under its status bar and toolbar, shrinks the toolbar and goes back to the top on a tap on the status bar only while the document itself scrolls. The page and what scrolls it (the page, or its active tab: an emby-scroller marked `data-bindheader`) are let out of their full-screen boxes into the document; Emby's scroller is patched so positions, sizes and scrolling go to the document, and the document's scroll events go on to the container, where Emby's virtual grids and its header listen. Each page and tab keeps its place (`docSave`/`docRestore` on `viewbeforehide`, `viewshow`, `beforetabchange`, `tabchange`).
- **Safari's bars**: Safari 26 fills the strip behind its status bar or toolbar with a solid colour whenever a fixed box at least 90% as wide as the screen sits at that edge. So the header and Emby's full-screen layers are `visibility: hidden` with what is in them visible, the header's own box paints no band (its `::after` does, see Header), and there is no tab bar (Emby's docked one is hidden too): search is in the header, the rest in Emby's menu. The document's colour shows above the page and past its ends: on details the colour of the artwork's top edge (`--mui-bar`, sampled in `pdTint`), elsewhere #141414. The mini player sits along the bottom.
- **Safari's back swipe**: on the iPhone, after a back swipe in Safari the page stays frozen for a few seconds: it scrolls and takes touches underneath, but the screen keeps Safari's picture of the page until WebKit's SnapshotRemovalTracker gives up (3s). It happens with the plugin off too (Emby's web client as it is, `?muitest=x` on the user's iPhone, 2026-11-25), with document scrolling and with Emby's containers alike. What 1.0.3.32–1.0.3.36 tried (frames after `popstate`, a padded render tree, a replaceState that changes nothing first, and the `?muitest=` switches) changed nothing and was taken out in 1.0.3.37.
- **Rows**: 16px headings with a blue 13px 更多/More (CSS `::after`, Emby's chevron hidden; `shortRowTitles` drops the "最新"/"Latest" prefix), left-aligned 12px/11px card text, blue resume lines and unwatched counts, about two and a half library tiles (names centred), one and a half Continue Watching cards (no 更多) and three and a half posters to a screen, 16px page edges; library grids are left-aligned and have no letter index.
- **Slide in** (`phoneLeave`/`pushIn`): opening a details page from another page slides it in from the right (340 ms, transform only) while the page it came from stays visible underneath (`.mui-under`, held in a fixed box, its scroll position put back) until the slide ends, drifting 25% to the left under a shade (`.mui-push-shade`); the sliding page has rounded left corners. Going back shows the page at once, where it was left.
- **Detail layer** (`pdBefore`, `pdMount`, `pdFill`): for movies, shows, episodes, videos, music videos and trailers, a `section.mui-pd` goes in at the top of Emby's `.itemMainScrollSlider` at `viewbeforeshow`, drawn from what the tapped card knew (`phoneTap`, recorded by `noteCardClick`), and Emby's own top part and episode list are hidden (`.mui-pd-on`), so the page appears once in its final shape. Emby's data (`detailItem`, shared with Emby's own request) then fills it in: the backdrop (a show's for its episodes) fading into a small blurred copy of itself behind the page's top (`.mui-pd-bg`, scrolling with the page, dimmed more for bright pictures: `--mui-bgb`), which fades into a tint sampled from the artwork's lower half, saturated and dimmed as much (`--mui-tint`; the page is its own stacking context, `isolation: isolate`); the logo or name; for an episode `第1季 · 第01集 · name`; runtime, date, rating and picture size; genres; a blue pill that says `继续 16:04` or `播放`; 42px framed round buttons for played, favourite, Open in, version (with several), audio and subtitles (`pdPick`: Emby's bottom sheet from the selected item's streams; the choice goes to `playbackManager.play` as `mediaSourceId`/`audioStreamIndex`/`subtitleStreamIndex` and to Open in; the version button opens the version panel, `pdVersions`: a bottom sheet listing each version's size, bit rate, resolution, range and codec as chips, whose green button plays that version at once); the overview. The rating sits in a small frame. Once the pill has scrolled under the header a small copy of it shows there (`pdPin`, an IntersectionObserver on the pill; `syncHeaderPlay`, `html.mui-pd-pinned`), and the header takes the page's tint. After Emby's cast row come the stills (`pdStills`: the backdrops when there are several, else a film's chapter pictures), and Emby's 其他类似 row is called 相似作品 (`pdRenameRows`). Emby's rows under it (cast, similar) stay Emby's. A page that comes back keeps its layer.
- **Episode picker** (`pdSeries`, `pdSeason`, `pdSelect`): on a show, the season of the next episode to watch is listed as a row of episode cards (lazy images, a blue progress line); the next episode starts selected. A tap selects a card: its outline, the name and facts above, the Play label and what Play plays (`playbackManager.play` with that episode and its resume point) all follow; the full episode is fetched for its picture size and current resume point. Until it comes, the version button and the picture size stay as they were (they used to disappear for a moment, and the centred rows jumped twice on every pick); values that don't change aren't written again (`pdFacts`, `pdState`, `syncHeaderPlay`, `rootVar`); episodes fetched once are kept for the page (`st.full`) and shown at once, then fetched again quietly. The logo and the title take the same 76px, and a show keeps its episode line's room from the start, so nothing moves when they arrive. The season name opens a menu of seasons; 更多 opens the season.
- **Season and person** (`pdPlainPage`): a season opens as Emby's episode list alone (`.itemView.mui-season` hides the backdrop and the details above it; each episode shows its picture on the left and its name, a three-line overview and runtime · date beside it, without buttons); a person as a grid of the films and shows they are in (`pdWorks`, from `getItems` with `PersonIds`; Emby's own person page is hidden). Both show their name in the header (`html.mui-route-named`, `--mui-title`; Emby keeps a logo title transparent until its image loads, so it is forced opaque).
- **Menus** are Emby's bottom sheets (solid, no blur). The drawer is solid.
- Album Tint's phone player layout (`.albumtint-phone-*`, `html.mui-phonelayout.albumtint-osd`) is unchanged.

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
