# BetterTheEmby

[中文](README.md) · **English**

A server plugin that gives the Emby 4.9 web client a modern look and the things it is missing: Apple-TV-style home and detail pages, Apple-Music-style album colours and lyrics with a flowing player background, fades and smart transitions between songs, smooth motion, simpler library tabs, title and pinyin search, and artist and album facts from NetEase Cloud Music and Apple Music.

![The home page: a banner with the title logo, its blurred art behind the page, and the libraries](docs/images/home.jpg)

<p align="center">
  <img src="docs/images/movie.jpg" width="49%" alt="A film's detail page with its backdrop, logo and version, audio and subtitle pickers">
  <img src="docs/images/album.jpg" width="49%" alt="An album page in the colours of its cover">
</p>

Everything lives in one plugin, `BetterTheEmby.dll`. On start it adds its styles and scripts to Emby's own web client, so nothing in Emby's installation is edited by hand and no separate front end is deployed. Every part can be turned off in the plugin's settings page.

> Requires **Emby Server 4.9.5.0**. The plugin follows that version's web client; pin your image to `emby/embyserver:4.9.5.0`.

## Status in 1.0.4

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

<p align="center"><img src="docs/images/motion.gif" width="100%" alt="Opening a film from the home page: the detail page rises in over the blurred art"></p>

- **Home and libraries**: a full-width banner with the title logo, rating, overview and Play / Details / Favorite. The page behind it is the banner's picture, blurred, so the banner fades into its own art. The banner and background caches are scoped to the Emby server and account. With a mouse, the art follows the card you rest on.
- **Detail pages**: a full-width backdrop with parallax, the title logo in place of the title, the poster and lines of text coming in one after another. A show, its seasons and episodes share one backdrop that stays put between them.
- **Cards**: lift and lean toward the pointer with a soft glare; a click flies the poster to the detail page and back.
- **Chrome**: frosted-glass header and menus, a pill that slides to the active tab, one highlight that slides through the drawer.
- **Library tabs**: content slides in from the selected tab's side, including first visits to Series and soundtrack categories. Switching again cancels the preceding motion.
- **Video player**: softer gradients, a bolder seek bar, glass buttons; Skip Intro slides in.
- "Reduce motion" in the system turns all motion off.

<p align="center">
  <img src="docs/images/home-rows.jpg" width="49%" alt="Further down the home page: the latest albums and anime">
  <img src="docs/images/series.jpg" width="49%" alt="A show's detail page">
</p>
<p align="center"><sub>Further down the home page, a row per library · a show's details, with its logo for a title</sub></p>
<p align="center">
  <img src="docs/images/movie-more.jpg" width="49%" alt="Further down a film: cast and similar titles">
  <img src="docs/images/season.jpg" width="49%" alt="A season's episodes">
</p>
<p align="center"><sub>Further down the details: cast and similar titles · a season's episodes</sub></p>
<p align="center"><img src="docs/images/movie-picker.jpg" width="80%" alt="The audio picker"></p>
<p align="center"><sub>The audio, subtitle and version pickers, with the artwork's corners and a dot on the chosen entry</sub></p>

### Music (Album Tint)

<p align="center">
  <img src="docs/images/player.jpg" width="49%" alt="The full-screen player with Apple-Music-style lyrics">
  <img src="docs/images/player-flow.gif" width="49%" alt="The player's background flowing in the cover's colours">
</p>
<p align="center"><sub>The player with its lyrics, and its background flowing in the cover's colours (the GIF runs at twice the speed).</sub></p>
<p align="center">
  <img src="docs/images/player-queue.jpg" width="49%" alt="The player's queue">
  <img src="docs/images/nowplaying-bar.jpg" width="49%" alt="The docked frosted player bar under an album page">
</p>
<p align="center"><sub>The queue · the docked frosted player bar on the desktop (its progress in the album's colour)</sub></p>
<p align="center"><img src="docs/images/cover-change.gif" width="80%" alt="Next by hand: the songs cross and the new cover's colours spread from the cover"></p>
<p align="center"><sub>Next by hand: the songs cross, and the new cover's colours spread from the cover over the screen.</sub></p>

- The album page, the full-screen player and the now-playing bar take the album cover's colours.
- **Flowing background**: on the full-screen player five colours from the cover drift slowly into each other, like light under water under a light film grain whose strength is a setting; when the song changes, the new cover's colours spread from the cover over the screen (WebGL, drawn only while the player shows; still with "Reduce motion").
- **Fades and smart transitions** (desktop browsers): a song fades in when started by hand or resumed and out when paused, stopped or changed, and a seek dips for a moment. Songs that follow each other don't stop in between: a second player goes on with the end of the old song while Emby loads the next. Changing songs by hand crosses too (at most 2 seconds). *Auto* joins the next track of the same album seamlessly (timed by how long Emby takes to start a song, measured on every change), crosses into other songs (6 seconds by default) and hands an end that fades out or falls silent over early; *Crossfade*, *Gapless* and *Off* can be picked on the settings page.
- Phones and desktops use the same cover sample; album gradients keep inherited artist artwork out.
- Apple-Music-style covers and lyrics: the current line glows, the others blur with distance, the list glides; bilingual LRC lines are kept together. Point at a line to see its time and click to jump there.
- Desktop lyrics and queue panels continue from their current position when switched mid-animation. Opening or closing one glides the cover, timeline and buttons to their new place with it.
- The desktop now-playing bar is a docked frosted-glass player (track, transport with a slim progress bar between elapsed time and duration in the album's colour, shuffle, repeat, volume and queue).
- The cover flies between the now-playing bar or album page and the player.

### Libraries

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

- **Series** (in development in 1.0.4): built from Emby collections. Put the shows and films of one franchise into a collection and they appear in release order, with cover, years, genres and overview. The cover transitions into collection details and back like a normal card.
- **Artists** (in development in 1.0.4): one row per artist: photo, name, album count and genres, biography, and albums.
- **Artist pages** (in development in 1.0.4): photo, a blurred tint and an *About* card with the full biography. An artist without a biography is looked up when an administrator opens the page.
- **Folder tabs**: for a music library organised in folders (soundtracks by game version, by region…). Each tab shows one folder's albums in folder order (numbers by value, Chinese by pinyin), as wide tiles with their first tracks. An optional title prefix is also omitted in that library's home album rows. See [the format](docs/TECHNICAL.md#folder-tabs).
- **A–Z index**: the letter bar beside a library grid shows pinyin initials A–Z instead of Chinese characters, and every letter is there (Emby lists at most 27 characters).
- **Short version names**: a detail page's *Version* picker shows what comes after the first " - " of each name, so `天气之子 - 4K BluRay-Remux … - Xcat` reads `4K BluRay-Remux … - Xcat`: the title in front is already the page's heading.
- Video detail selectors and their desktop menus share the artwork's rounded corners. The selected entry keeps a light-grey background and a dot; its highlight fills the menu without inset strips.

### Search

<p align="center">
  <img src="docs/images/search-suggest.jpg" width="49%" alt="Suggestions under the drawer's search box for yuanshen">
  <img src="docs/images/search.jpg" width="49%" alt="The search page: the Genshin albums">
</p>
<p align="center"><sub>Pinyin: <code>yuanshen</code> in the drawer brings suggestions · Enter opens the search page with the Genshin albums</sub></p>

- Lists **Shows, Movies, Albums and Album artists**. Albums match their title or album artist; **Episodes / Songs appear only when their own name matches**. Searching a show's name no longer lists all of its episodes.
- **Pinyin**: full pinyin or initials (`gdyg` and `guduyaogun` both find 孤独摇滚), with n and l treated alike.
- Fast: titles and album artists are cached per library and matched in the browser; a later search costs at most two server requests.
- The drawer's search box suggests the same results and opens the search page on Enter.

### Phones

> **In development in 1.0.4, and off by default.** Phones keep Emby's own pages, with the external player, Open in and pinyin search still working. **Phone layout** on the settings page turns on the layout below, which is usable but unfinished.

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
  <img src="docs/images/settings.png" width="49%" alt="The settings page: Look and Music">
  <img src="docs/images/settings-more.png" width="49%" alt="The settings page: Libraries, Playback, Search and NetEase">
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

Requires the .NET SDK (6.0 or later).

```bash
# copy MediaBrowser.Common.dll, MediaBrowser.Controller.dll and MediaBrowser.Model.dll
# from your Emby server (the container's /system folder) into ./ref/
dotnet build -c Release
# -> bin/Release/netstandard2.0/BetterTheEmby.dll
```

The Emby assemblies in `ref/` belong to Emby; they are only for compiling and are not part of this repository.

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
web/modernui.js        Modern UI: banners, art, motion, library tabs, search, A–Z index, phone layout
web/modernui.css       Modern UI styles
web/albumtint.js       album colours, covers, lyrics, player transitions, flowing background, music fades
web/serviceworker.js   web client cache
web/pinyin.js          pinyin of CJK characters (loaded when needed)
web/config.html|.js    the settings page
docs/TECHNICAL.md      how it all works
docs/images/           the screenshots in this file
```

## Known limitations

- The phone layout, the music library's artist pages and the Series tab are still in development (see [Status](#status-in-104)); the rest of the desktop layout is finished.
- Music fades and transitions are for desktop browsers: Safari on iOS and Android's browsers may stop Web Audio in the background. Transcoded and HLS streams get fades but no transitions.
- In Safari on the iPhone a back swipe leaves the page frozen for a few seconds; Emby's web client does it without the plugin too.
- Made for the web client of Emby 4.9.5.0; other versions may rename the classes it relies on.
- Works in Emby's bundled web client (browsers, and apps that open the server's web page), not in Emby's native apps.
- The blurred lyrics, page art and the flowing background use the GPU; very old graphics may stutter.
- Some details use current CSS (`@starting-style`, `:has()`); older browsers show them without motion.
- NetEase's and Apple's web endpoints are not official APIs and may change.

## License

[MIT](LICENSE). Not affiliated with Emby, NetEase Cloud Music or Apple. The screenshots show the author's own library; the films, shows and albums in them belong to their owners.
