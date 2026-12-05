# BetterTheEmby

[中文](README.md) · **English**

A server plugin that gives the Emby 4.9 web client a modern look and the things it is missing: Apple-TV-style home and detail pages, Apple-Music-style album colours and lyrics with a flowing player background, fades and smart transitions between songs, smooth motion, simpler library tabs, title and pinyin search, and artist and album facts from NetEase Cloud Music and Apple Music.

<p align="center"><img src="docs/images/anim-home.avif" width="100%" alt="The home page: the banner goes on to the next slide and the page art follows; scrolling down, the cards under the pointer lift, lean and catch the light"></p>
<p align="center"><sub>The home page: the art behind the page follows the banner to its next slide; further down, the cards under the pointer lift, lean and catch the light (the animations on this page are recordings of the real thing)</sub></p>

<p align="center">
  <img src="docs/images/movie.jpg" width="49%" alt="A film's detail page with its backdrop, logo and version, audio and subtitle pickers">
  <img src="docs/images/player.jpg" width="49%" alt="The full-screen player with Apple-Music-style lyrics">
</p>
<p align="center"><sub>A film's details · the music player and its lyrics</sub></p>

Everything lives in one plugin, `BetterTheEmby.dll`. On start it adds its styles and scripts to Emby's own web client, so nothing in Emby's installation is edited by hand and no separate front end is deployed. Every part can be turned off in the plugin's settings page.

> For **Emby Server 4.9.5.0 and 4.10.2.0** (the 4.11.0.21 beta was tried and works too). The plugin follows the web client's structure, so pin your image to a version it was tried on; on another one it still runs, with a warning in the log and on its settings page.

## Status in 1.0.4.2

| Part | Status |
|---|---|
| Desktop: home, details, libraries, search, video player | Finished |
| Music: album colours, lyrics, the player's flowing background, fades and transitions | Finished |
| Metadata from NetEase Cloud Music and Apple Music | Finished |
| **Phone layout** | In development, off by default: phones keep Emby's own pages |
| **Music library: artist pages** (the Artists tab and an artist's page) | In development |
| **The Series tab** | In development |

## Features

### Look and motion (Modern UI)

<p align="center"><img src="docs/images/anim-movie.avif" width="100%" alt="Opening The Wandering Earth from the home page: the poster flies over and the details rise in over the blurred art; scrolling down, the backdrop fades with parallax"></p>
<p align="center"><sub>Opening a film from the home page: the card leans toward the pointer, the poster flies over to the details, whose rows rise in one after another; scrolling down, the backdrop fades with parallax</sub></p>

- **Home and libraries**: a full-width banner with the title logo, rating, overview and Play / Details / Favorite. The page behind it is the banner's picture, blurred, so the banner fades into its own art. The banner and background caches are scoped to the Emby server and account. With a mouse, the art follows the card you rest on.
- **Detail pages**: a full-width backdrop with parallax, the title logo in place of the title, the poster and lines of text coming in one after another. A show, its seasons and episodes share one backdrop that stays put between them.
- **Cards**: lift and lean toward the pointer with a soft glare; a click flies the poster to the detail page and back.
- **Chrome**: frosted-glass header and menus, a pill that slides to the active tab, one highlight that slides through the drawer.
- **Library tabs**: content slides in from the selected tab's side, including first visits to Series and soundtrack categories. Switching again cancels the preceding motion.
- **Video player**: softer gradients, a bolder seek bar, glass buttons; Skip Intro slides in.
- "Reduce motion" in the system turns all motion off.

<p align="center">
  <img src="docs/images/home.jpg" width="49%" alt="The home page: a banner with the title logo and its blurred art behind the page">
  <img src="docs/images/home-rows.jpg" width="49%" alt="Further down the home page: continue watching, the latest albums and anime">
</p>
<p align="center"><sub>The home banner, its art blurred behind the page · further down, a row per library</sub></p>
<p align="center">
  <img src="docs/images/movie.jpg" width="49%" alt="A film's detail page with its backdrop, logo and version, audio and subtitle pickers">
  <img src="docs/images/movie-more.jpg" width="49%" alt="Further down a film: cast and similar titles">
</p>
<p align="center"><sub>A film's details, with its logo for a title · further down, cast and similar titles</sub></p>
<p align="center">
  <img src="docs/images/series.jpg" width="49%" alt="A show's detail page">
  <img src="docs/images/season.jpg" width="49%" alt="A season's episodes">
</p>
<p align="center"><sub>A show's details · a season's episodes; show, season and episode share one backdrop</sub></p>

### Music (Album Tint)

<p align="center"><img src="docs/images/anim-player.avif" width="100%" alt="Chen Li's 易燃易爆炸 in the full-screen player, its background flowing in the cover's colours; next by hand to 小半, the songs cross and the new cover's colours spread from the cover"></p>
<p align="center"><sub>Chen Li's 易燃易爆炸 (from 十年自选): the background flows slowly in the cover's colours and the current lyric glows (the first 8 seconds at 1.6 times the speed); next by hand to 小半 (from 小梦大半), the songs cross and the new cover's colours spread from the cover over the screen</sub></p>
<p align="center">
  <img src="docs/images/player.jpg" width="49%" alt="The full-screen player with Apple-Music-style lyrics">
  <img src="docs/images/player-queue.jpg" width="49%" alt="The player's queue">
</p>
<p align="center"><sub>The player with its lyrics · the queue</sub></p>
<p align="center">
  <img src="docs/images/nowplaying-bar.jpg" width="49%" alt="The album 十年自选 and the docked frosted player bar">
  <img src="docs/images/album-2.jpg" width="49%" alt="The album 小梦大半 in the colours of its cover">
</p>
<p align="center"><sub>An album page in the colours of its cover, the docked frosted player bar below · another album, other colours</sub></p>

- The album page, the full-screen player and the now-playing bar take the album cover's colours.
- **Flowing background**: on the full-screen player five colours from the cover drift slowly into each other, like light under water under a light film grain whose strength is a setting; when the song changes, the new cover's colours spread from the cover over the screen (WebGL, drawn only while the player shows; still with "Reduce motion").
- **Fades and smart transitions** (desktop browsers): a song fades in when started by hand or resumed and out when paused, stopped or changed, and a seek dips for a moment. Songs that follow each other don't stop in between: a second player goes on with the end of the old song while Emby loads the next. Changing songs by hand crosses too (at most 2 seconds). *Auto* joins the next track of the same album seamlessly (timed by how long Emby takes to start a song, measured on every change), crosses into other songs (6 seconds by default) and hands an end that fades out or falls silent over early; *Crossfade*, *Gapless* and *Off* can be picked on the settings page.
- Phones and desktops use the same cover sample; album gradients keep inherited artist artwork out.
- Apple-Music-style covers and lyrics: the current line glows, the others blur with distance, the list glides; bilingual LRC lines are kept together. Point at a line to see its time and click to jump there. Emby's own lyrics need Emby Premiere; without it, the plugin reads the `.lrc` file beside the song or the lyrics tag in the song (FLAC, MP3, M4A, Ogg), or with none of those can download them from NetEase Cloud Music (the title and artists are sent there), and shows them the same way. When Emby has lyrics, Emby's are used. It can be turned off in the settings.
- Desktop lyrics and queue panels continue from their current position when switched mid-animation. Opening or closing one glides the cover, timeline and buttons to their new place with it.
- The desktop now-playing bar is a docked frosted-glass player (track, transport with a slim progress bar between elapsed time and duration in the album's colour, shuffle, repeat, volume and queue).
- The cover flies between the now-playing bar or album page and the player.

### Libraries

<p align="center"><img src="docs/images/anim-library.avif" width="100%" alt="A film library: the cards lean toward the pointer; on Suggestions the tab highlight slides over and the content slides in; then back to Movies"></p>
<p align="center"><sub>A film library: the cards lean toward the pointer; changing tabs, the highlight slides over and the content slides in from that side</sub></p>
<p align="center">
  <img src="docs/images/library.jpg" width="49%" alt="A film library with its tabs and the pinyin A–Z index">
  <img src="docs/images/library-tv.jpg" width="49%" alt="An anime library">
</p>
<p align="center"><sub>A film library (the pinyin A–Z index on the right) · an anime library</sub></p>
<p align="center">
  <img src="docs/images/library-music.jpg" width="49%" alt="A music library's albums">
  <img src="docs/images/folder-tabs.jpg" width="49%" alt="Folder tabs: a soundtrack library by region and version">
</p>
<p align="center"><sub>A music library · folder tabs: Genshin soundtracks by region, version and character</sub></p>

| Library | Tabs |
|---|---|
| Movies / TV | Shows or films · Suggestions · Favorites · **Series** (in development) |
| Music | Albums · **Artists** (in development) |
| Music libraries you list in *Folder tabs* | one tab per folder, plus an optional "all" tab |

- **Series** (in development): built from Emby collections. Put the shows and films of one franchise into a collection and they appear in release order, with cover, years, genres and overview. The cover transitions into collection details and back like a normal card.
- **Artists** (in development): one row per artist: photo, name, album count and genres, biography, and albums.
- **Artist pages** (in development): photo, a blurred tint and an *About* card with the full biography. An artist without a biography is looked up when an administrator opens the page.
- **Folder tabs**: for a music library organised in folders (soundtracks by game version, by region…). Each tab shows one folder's albums in folder order (numbers by value, Chinese by pinyin), as wide tiles with their first tracks. An optional title prefix is also omitted in that library's home album rows. See [the format](docs/TECHNICAL.md#folder-tabs).
- **A–Z index**: the letter bar beside a library grid shows pinyin initials A–Z instead of Chinese characters, and every letter is there (Emby lists at most 27 characters).
- **Short version names**: a detail page's *Version* picker shows what comes after the first " - " of each name, so `天气之子 - 4K BluRay-Remux … - Xcat` reads `4K BluRay-Remux … - Xcat`: the title in front is already the page's heading.
- Video detail selectors and their desktop menus share the artwork's rounded corners. The selected entry keeps a light-grey background and a dot; its highlight fills the menu without inset strips.

### Search

<p align="center"><img src="docs/images/anim-search.avif" width="100%" alt="chenli in the drawer search box: Chen Li and her albums come up; Enter opens the search page"></p>
<p align="center">
  <img src="docs/images/search-suggest.jpg" width="49%" alt="Suggestions under the drawer search box for chenli">
  <img src="docs/images/search.jpg" width="49%" alt="The search page: Chen Li's albums and her as album artist">
</p>
<p align="center"><sub>Pinyin: <code>chenli</code> in the drawer brings up Chen Li and her albums · Enter opens the search page</sub></p>

- Lists **Shows, Movies, Albums and Album artists**. Albums match their title or album artist; **Episodes / Songs appear only when their own name matches**. Searching a show's name no longer lists all of its episodes.
- **Pinyin**: full pinyin or initials (`gdyg` and `guduyaogun` both find 孤独摇滚), with n and l treated alike.
- Fast: titles and album artists are cached per library and matched in the browser; a later search costs at most two server requests.
- The drawer's search box suggests the same results and opens the search page on Enter.

### Phones

> **In development and off by default.** Phones keep Emby's own pages, with the external player, Open in and pinyin search still working. **Phone layout** on the settings page turns on the layout below, which is usable but unfinished.

- After Emby's iOS app: pages that run on under Safari's status bar and toolbar, a fixed header with search on the right that gets a band once the page scrolls (no tab bar), compact rows with a blue 更多, and details drawn as a layer at the top of the page: artwork behind the header fading into a page tinted from it, the centred logo, facts, a blue 继续 16:04 / 播放 pill and small round buttons.
- On a show, the episode row picks what Play plays: the selected episode's name, date and outline follow, and the pill switches between 继续 and 播放.
- Round buttons on details for played, favourite, Open in, version, audio track and subtitles (the choice goes to Play), and a version panel listing each version's size, bit rate, resolution and codec; ⋯ in the header opens Emby's menu. Further down come the stills, and once Play scrolls away a small Play stays in the header. A library keeps its views, sort and filter in a ⋯ menu; a season opens as a plain episode list, a person as a grid of their films and shows.
- A details page slides in from the right over the page it was opened from; going back returns to where you were. Pages appear once, in their final shape, with no blurred layers or effects tied to scrolling.
- On the music player the big cover morphs into the small one beside the title and back; the now-playing bar is a floating mini player; smaller lyrics and translations fit whole phrases.

These work on phones with or without the phone layout:

- **External player on Android** (off by default): videos open in REX Player, mpv or another player installed on the phone, in the version you picked and from where Emby would have started, while the web client keeps its look. Add the web client to the home screen in Chrome to use it like an app.
- **Open in** (off by default): a detail page button that opens the video in PotPlayer, IINA, Infuse, VLC, mpv, MX Player, nPlayer or another player on this device, with the picked version and subtitles. The player list comes from [embyLaunchPotplayer](https://github.com/bpking1/embyExternalUrl) (MIT).
- **Real full screen on iPhone**: in Safari, Share → *Add to Home Screen*. Opened from the Home Screen, Emby runs without Safari's bars and the page reaches under the status bar.

### Metadata: NetEase Cloud Music and Apple Music

Two metadata providers for music libraries:

- **NetEase Music**: artist biographies and photos; album descriptions, release dates, labels and covers. Strict matching (exact name or a NetEase alias); a refresh only fills empty fields.
- **Apple Music** (public iTunes Search API): album release dates, genres, labels and 1200 px covers for what NetEase doesn't have. Traditional/simplified variants of a title match, together with the artist and year.

NetEase limits how often it answers. The plugin paces its lookups (1.5 s apart by default) and pauses after a refusal; the rest is filled on later refreshes. See [NetEase](docs/TECHNICAL.md#netease-cloud-music-metadata-neteasecs) for the optional signed-in session and the opt-in address rotation.

### Faster loading

Emby's web client re-checks about 110 files on every visit. The plugin turns Emby's empty `serviceworker.js` into a cache: a repeat visit makes 7–9 requests, and on mobile-data latency the page shows in about 0.4 s instead of 1.8 s. HTTPS only.

## Next to stock Emby

The same server, film and song: on the left the web app that comes with Emby 4.9.5, on the right with BetterTheEmby.

<p align="center"><img src="docs/images/compare-home.jpg" width="100%" alt="The home page: stock Emby on the left, BetterTheEmby on the right"></p>
<p align="center"><img src="docs/images/compare-movie.jpg" width="100%" alt="A film's details: stock Emby on the left, BetterTheEmby on the right"></p>
<p align="center"><img src="docs/images/compare-player.jpg" width="100%" alt="The music player: stock Emby on the left, BetterTheEmby on the right"></p>

## Install

1. Download `BetterTheEmby.dll` from the [latest release](https://github.com/Plantforlife/BetterTheEmby/releases/latest) (or build it, below).
2. Copy it into Emby's plugin folder: `<emby-config>/plugins/`.
3. Restart Emby, then reload the browser (Ctrl+F5).

Upgrading from *Album Tint & Modern UI* (`AlbumTint.dll`)? See [Upgrading](docs/TECHNICAL.md#upgrading-from-albumtint).

### Turn on the metadata providers

1. **Dashboard → Libraries**, edit your music library. Under *Music Artists* and *Music Albums*, tick **NetEase Music** in the metadata and image downloaders and move it to the top; under *Music Albums*, also tick **Apple Music** and put it second.
2. On the library, choose **Refresh metadata → Search for missing metadata**, with *Replace existing images* unticked, so only empty fields are filled.
3. If an artist was matched wrongly, use **Identify** on it and pick the right NetEase candidate.

## Settings

**Dashboard → Advanced → BetterTheEmby** (or Plugins → BetterTheEmby → Settings): one card per part, with a jump bar at the top. Changes apply after the web client reloads.

<p align="center">
  <img src="docs/images/settings.jpg" width="49%" alt="The settings page: Look and Music">
  <img src="docs/images/settings-more.jpg" width="49%" alt="The settings page: Libraries, Playback, Search and NetEase">
</p>
<p align="center"><sub>The settings page: a card per part</sub></p>

| Group | Settings |
|---|---|
| Look | Modern UI · Phone layout (off by default) · Web client cache |
| Music | Album colours and lyrics · Film grain on the background (20) · Music fades and smart transitions · Transition between songs (Auto, Crossfade, Gapless, Off) · Crossfade length (6 s) |
| Libraries | Simpler tabs · Series tab · Artists tab · Folder tabs (JSON) · Short version names |
| Playback | External player on Android (off by default) · Package of the external player · Open in button (off by default) |
| Search | Title search · Pinyin search · Pinyin A–Z index |
| NetEase | Pause between lookups · Rotate client address (off by default) · Cookie (optional) |

All settings and their defaults: [docs/TECHNICAL.md](docs/TECHNICAL.md#settings).

## Build

Requires the .NET SDK (10.0; the plugin itself is netstandard2.0), and optionally Node.js to minify the web files.

```bash
# copy MediaBrowser.Common.dll, MediaBrowser.Controller.dll and MediaBrowser.Model.dll
# from your Emby server (the container's /system folder) into ./ref/
npm ci                      # optional: with esbuild the build minifies the web files; without it they go in as they are
dotnet build -c Release     # a working build: the fourth version number is 1000 + the commit count
dotnet build -c Release -p:BteRelease=true   # a release: the version written in the csproj
dotnet test tests/BetterTheEmby.Tests        # unit tests
# -> bin/Release/netstandard2.0/BetterTheEmby.dll
```

- The Emby assemblies in `ref/` belong to Emby; they are only for compiling and are not part of this repository.
- `web/src/modernui/` holds Modern UI's script and styles split by feature; the build joins them in file-name order into `modernui.js` and `modernui.css` (they are pieces of one script and don't run on their own).
- GitHub Actions builds and tests every push; a tag such as `v1.2.3` builds the release and opens a draft GitHub release with the DLL.
- Smoke test: `EMBY_URL=… EMBY_USER_ID=… EMBY_TOKEN=… npm run smoke` opens the server in the local Edge (or `BROWSER_CHANNEL=chrome`) and checks the plugin's scripts, the pages, its endpoints and how busy an idle home page is.

## Turn off and uninstall

- **For everyone**: turn parts off in the settings page.
- **In one browser only**: in the DevTools console, `ModernUI.disable()` / `ModernUI.enable()` and `AlbumTint.disable()` / `AlbumTint.enable()`.
- **Uninstall**: Dashboard → Plugins → BetterTheEmby → Uninstall. The injected lines and files are removed at once and the browser cache is cleared; reload the page. Removing the DLL by hand: see [docs/TECHNICAL.md](docs/TECHNICAL.md#turn-off--uninstall).

## Project layout

```
BetterTheEmby.csproj   plugin project (netstandard2.0)
Plugin.cs              entry point and settings
WebInjector.cs         adds the web files on start and on saving settings, removes them on uninstall
NetEase.cs             NetEase Cloud Music metadata and image provider
AppleMusic.cs          Apple Music album provider (iTunes Search API)
Lyrics.cs              the plugin's own lyrics (.lrc, lyrics tags, NetEase)
LyricsReader.cs        reads .lrc files and FLAC/MP3/M4A/Ogg lyrics tags, parses LRC
SettingsService.cs     settings given only after signing in (folder tabs)
web/src/modernui/      Modern UI: banners, art, motion, library tabs, search, A–Z index, phone layout (script and styles, joined by the build)
web/albumtint.js       album colours, covers, lyrics, player transitions, flowing background, music fades
web/serviceworker.js   web client cache
web/pinyin.js          pinyin of CJK characters (loaded when needed)
web/config.html|.js    the settings page
docs/TECHNICAL.md      how it all works
docs/images/           the screenshots in this file
tests/                 unit tests (xunit)
tools/smoke.mjs        smoke test
.github/workflows/     build, tests and draft releases
```

## Known limitations

- The phone layout, the music library's artist pages and the Series tab are still in development (see [Status](#status-in-1042)); the rest of the desktop layout is finished.
- Music fades and transitions are for desktop browsers: Safari on iOS and Android's browsers may stop Web Audio in the background. Transcoded and HLS streams get fades but no transitions.
- In Safari on the iPhone a back swipe leaves the page frozen for a few seconds; Emby's web client does it without the plugin too.
- Tried on the web client of Emby 4.9.5.0 and 4.10.2.0 (and the 4.11 beta); other versions may rename the classes it relies on.
- Works in Emby's bundled web client (browsers, and apps that open the server's web page), not in Emby's native apps.
- The blurred lyrics, page art and the flowing background use the GPU; very old graphics may stutter.
- Some details use current CSS (`@starting-style`, `:has()`); older browsers show them without motion.
- NetEase's and Apple's web endpoints are not official APIs and may change.

## License

[MIT](LICENSE). Not affiliated with Emby, NetEase Cloud Music or Apple. The screenshots show the author's own library; the films, shows and albums in them belong to their owners.
