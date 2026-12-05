using System;
using System.Collections.Generic;
using MediaBrowser.Common.Configuration;
using MediaBrowser.Common.Plugins;
using MediaBrowser.Model.Plugins;
using MediaBrowser.Model.Serialization;

namespace BetterTheEmby
{
    public class PluginConfiguration : BasePluginConfiguration
    {
        // ----- look -----

        /// <summary>The modernized web client: banners, art behind pages, motion, glass header and menus.</summary>
        public bool EnableModernUI { get; set; } = true;

        /// <summary>Album colours, covers and lyrics in the music player.</summary>
        public bool EnableAlbumTint { get; set; } = true;

        /// <summary>The player's lyrics from the song's .lrc file or lyrics tag, read by the plugin, when Emby shows none
        /// (its lyrics need Emby Premiere). Emby's own lyrics come first; nothing of Emby's licensing is changed.</summary>
        public bool EnablePluginLyrics { get; set; } = true;

        /// <summary>For a song without lyrics in its files: look them up on NetEase Cloud Music by title, artists and length
        /// (needs <see cref="EnablePluginLyrics"/>); kept in Emby's cache folder.</summary>
        public bool EnableOnlineLyrics { get; set; } = true;

        /// <summary>Film grain over the music player's background, 0 to 100 (0 keeps an invisible layer against colour bands).</summary>
        public int GrainStrength { get; set; } = 20;

        /// <summary>Music in desktop browsers: songs fade in and out (start, pause, stop, seek) and cross into the next.</summary>
        public bool EnableAudioFades { get; set; } = true;

        /// <summary>Seconds over which one song crosses into the next, 0 for none (needs <see cref="EnableAudioFades"/>).</summary>
        public int CrossfadeSeconds { get; set; } = 6;

        /// <summary>How one song goes into the next: auto (a seam within an album, a crossfade otherwise, a quiet end handed over early),
        /// crossfade, gapless or off (needs <see cref="EnableAudioFades"/>).</summary>
        public string TransitionMode { get; set; } = "auto";

        /// <summary>Phones: the plugin's phone layout. Off: a phone keeps Emby's own pages, with only the plugin's functions.</summary>
        public bool EnablePhoneLayout { get; set; } = false;

        /// <summary>Caches the web client's files in the browser (HTTPS only), so pages open faster.</summary>
        public bool EnableWebCache { get; set; } = true;

        // ----- libraries -----

        /// <summary>Video and music libraries show only the tabs in use (and ours) instead of all of Emby's.</summary>
        public bool SimplifyLibraryTabs { get; set; } = true;

        /// <summary>A "Series" tab in video libraries, built from Emby collections.</summary>
        public bool EnableSeriesTab { get; set; } = false;

        /// <summary>An "Artists" tab in music libraries: one row per artist with photo, biography and albums.</summary>
        public bool EnableArtistFeed { get; set; } = false;

        /// <summary>
        /// Music libraries whose tabs come from their folders, as JSON (see the README): which library, its tabs and
        /// the folder each one shows. Empty: none.
        /// </summary>
        public string FolderTabs { get; set; } = string.Empty;

        /// <summary>
        /// A detail page's version picker shows what comes after the first " - " of each version's name (the part
        /// before it is the title, which the page shows already).
        /// </summary>
        public bool EnableShortVersionNames { get; set; } = true;

        // ----- playback -----

        /// <summary>
        /// On Android, videos play in an external player (<see cref="ExternalPlayerPackage"/>) instead of the web
        /// client's own player: the web client hands the file to it with an intent: link.
        /// </summary>
        public bool EnableExternalPlayer { get; set; }

        /// <summary>The Android package of that player (REX Player: xyz.mpv.rex). Empty: REX Player.</summary>
        public string ExternalPlayerPackage { get; set; } = "xyz.mpv.rex";

        /// <summary>
        /// The detail page gets an "Open in" button: a menu of the players this system has links for (PotPlayer, IINA,
        /// Infuse, VLC, mpv, MX Player, nPlayer and others) plus copying the stream URL.
        /// </summary>
        public bool EnableExternalPlayerMenu { get; set; }

        // ----- search -----

        /// <summary>Search titles and album artists; albums also match their album artist, episodes and songs their own name.</summary>
        public bool EnableSmartSearch { get; set; } = true;

        /// <summary>Search by pinyin and pinyin initials, with n and l alike.</summary>
        public bool EnablePinyinSearch { get; set; } = true;

        /// <summary>The A-Z index beside library grids shows pinyin initials instead of characters.</summary>
        public bool EnablePinyinIndex { get; set; } = true;

        // ----- NetEase Cloud Music -----

        /// <summary>
        /// The Cookie header of a signed-in music.163.com session (or just its MUSIC_U value). Optional: used only
        /// when NetEase refuses an anonymous lookup.
        /// </summary>
        public string NetEaseCookie { get; set; }

        /// <summary>Milliseconds between two NetEase lookups.</summary>
        public int NetEaseSpacingMs { get; set; } = 1500;

        /// <summary>
        /// Sends a different mainland client address (X-Real-IP / X-Forwarded-For) with every lookup. NetEase counts
        /// lookups by that address, so this gets past its limit; it is a workaround NetEase does not offer, so it is
        /// off unless turned on.
        /// </summary>
        public bool NetEaseRotateAddress { get; set; }
    }

    public class Plugin : BasePlugin<PluginConfiguration>, IHasWebPages
    {
        public static readonly Guid PluginId = new Guid("6f3c2a8e-4b7d-4e1a-9c55-a1b7d0e2f4c3");

        public static Plugin Instance { get; private set; }

        public Plugin(IApplicationPaths applicationPaths, IXmlSerializer xmlSerializer)
            : base(applicationPaths, xmlSerializer)
        {
            Instance = this;
        }

        public override string Name => "BetterTheEmby";

        public override string Description => "A modernized Emby web client: Apple-TV-style home and detail pages, Apple-Music-style album colours and lyrics, motion, simpler library tabs (series, artists, folder tabs), title and pinyin search, a phone layout, NetEase Cloud Music and Apple Music metadata, and a web client cache.";

        public override Guid Id => PluginId;

        public IEnumerable<PluginPageInfo> GetPages()
        {
            return new[]
            {
                // also in the dashboard's menu, under Advanced
                new PluginPageInfo { Name = "bettertheemby", EmbeddedResourcePath = "BetterTheEmby.config.html", EnableInMainMenu = true, MenuSection = "advanced", DisplayName = "BetterTheEmby", MenuIcon = "palette" },
                new PluginPageInfo { Name = "bettertheembyjs", EmbeddedResourcePath = "BetterTheEmby.config.js" }
            };
        }

        // settings that change the web client take effect at its next reload
        public override void UpdateConfiguration(BasePluginConfiguration configuration)
        {
            base.UpdateConfiguration(configuration);
            WebInjector.Current?.Run();
        }

        public override void OnUninstalling()
        {
            WebInjector.Current?.Remove();
            base.OnUninstalling();
        }
    }
}
