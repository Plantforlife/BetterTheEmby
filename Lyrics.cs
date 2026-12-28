using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using BetterTheEmby.NetEase;
using MediaBrowser.Common.Configuration;
using MediaBrowser.Common.Net;
using MediaBrowser.Controller.Api;
using MediaBrowser.Controller.Entities.Audio;
using MediaBrowser.Controller.Library;
using MediaBrowser.Controller.Net;
using MediaBrowser.Model.Entities;
using MediaBrowser.Model.Logging;
using MediaBrowser.Model.Services;

namespace BetterTheEmby
{
    // The plugin's own lyrics for the music player, for when Emby shows none there (its lyrics need Emby Premiere, and
    // some songs have none Emby can read). From the song's own files first — an .lrc beside it, else the lyrics tag in
    // it (LyricsReader) — and, with none and the setting on, from NetEase Cloud Music (kept in Emby's cache folder).
    // Emby's licensing is not touched. Only for a song the signed-in user can see.
    [Route("/BetterTheEmby/Lyrics/{Id}", "GET", Summary = "A song's lyrics from its .lrc file, its lyrics tag or NetEase")]
    [Authenticated]
    public class GetPluginLyrics : IReturn<PluginLyrics>
    {
        public string Id { get; set; }
    }

    // The lyrics NetEase gave belong to another recording: the next song there that fits as well.
    [Route("/BetterTheEmby/Lyrics/{Id}/Rematch", "POST", Summary = "Other lyrics from NetEase for a song whose lyrics came from there")]
    [Authenticated]
    public class RematchPluginLyrics : IReturn<PluginLyrics>
    {
        public string Id { get; set; }
    }

    public class PluginLyrics
    {
        /// <summary>"file", "tag", "netease", or empty when there are none (or the setting is off).</summary>
        public string Source { get; set; } = string.Empty;
        public List<PluginLyricsLine> Lines { get; set; } = new List<PluginLyricsLine>();
        /// <summary>NetEase did not answer: there may be lyrics, ask again later.</summary>
        public bool Unavailable { get; set; }
        /// <summary>After a rematch: these are other lyrics than before.</summary>
        public bool Changed { get; set; }
    }

    public class LyricsService : BaseApiService
    {
        private readonly ILibraryManager _library;
        private readonly IMediaSourceManager _mediaSources;
        private readonly IAuthorizationContext _authorization;
        private readonly IApplicationPaths _paths;
        private readonly NetEaseClient _netEase;
        private readonly ILogger _logger;

        public LyricsService(ILibraryManager library, IMediaSourceManager mediaSources, IAuthorizationContext authorization,
            IApplicationPaths paths, IHttpClient http, ILogManager logManager)
        {
            _library = library;
            _mediaSources = mediaSources;
            _authorization = authorization;
            _paths = paths;
            _logger = logManager.GetLogger("BetterTheEmby");
            _netEase = new NetEaseClient(http, _logger);
        }

        public async Task<object> Get(GetPluginLyrics request)
        {
            var result = new PluginLyrics();
            var config = Plugin.Instance?.Configuration;
            var song = SongFor(request?.Id);
            if (song == null) return result;

            string text = null;
            try
            {
                foreach (var path in LyricsFiles(song))
                {
                    text = LyricsReader.ReadTextFile(path);
                    if (!string.IsNullOrWhiteSpace(text)) { result.Source = "file"; break; }
                }
                if (string.IsNullOrWhiteSpace(text))
                {
                    text = LyricsReader.ReadLyricsTag(song.Path);
                    if (!string.IsNullOrWhiteSpace(text)) result.Source = "tag";
                }
            }
            catch (Exception e)
            {
                _logger.Debug("BetterTheEmby: no lyrics read from the files of {0}: {1}", song.InternalId, e.Message);
            }
            if (string.IsNullOrWhiteSpace(text) && (config == null || config.EnableOnlineLyrics))
            {
                try
                {
                    text = await OnlineLyrics(song, CancellationToken.None).ConfigureAwait(false);
                    if (!string.IsNullOrWhiteSpace(text)) result.Source = "netease";
                }
                catch (NetEaseUnavailableException) { result.Unavailable = true; }
            }
            if (!string.IsNullOrWhiteSpace(text)) result.Lines = LyricsReader.Parse(text);
            if (result.Lines.Count == 0) result.Source = string.Empty;
            return result;
        }

        public async Task<object> Post(RematchPluginLyrics request)
        {
            var result = new PluginLyrics();
            var config = Plugin.Instance?.Configuration;
            var song = SongFor(request?.Id);
            if (song == null || config?.EnableOnlineLyrics == false) return result;
            var cache = CacheFor(song);
            if (!cache.Read(out var lyrics) || lyrics == null) return result; // only lyrics that came from NetEase
            try
            {
                // those already turned down are left out, until every one has been: then it starts over
                var refused = cache.TurnedDown();
                refused.Add(lyrics.SongId);
                var found = await Fetch(song, refused, true, CancellationToken.None).ConfigureAwait(false);
                if (found == null && refused.Count > 1)
                {
                    refused = new HashSet<long> { lyrics.SongId };
                    found = await Fetch(song, refused, true, CancellationToken.None).ConfigureAwait(false);
                }
                if (found == null) return result;
                cache.TurnDown(refused);
                cache.Write(found);
                _logger.Info("NetEase: other lyrics for \"{0}\", from song {1} instead of {2}", song.Name, found.SongId, lyrics.SongId);
                result.Source = "netease";
                result.Lines = LyricsReader.Parse(found.Text);
                result.Changed = true;
            }
            catch (NetEaseUnavailableException) { result.Unavailable = true; }
            return result;
        }

        // the song with this id, when the lyrics are on and the signed-in user can see it
        private Audio SongFor(string itemId)
        {
            var config = Plugin.Instance?.Configuration;
            if (config != null && (!config.EnablePluginLyrics || !config.EnableAlbumTint)) return null;
            if (!long.TryParse(itemId, out var id)) return null;
            var user = _authorization.GetAuthorizationInfo(Request)?.User;
            var song = _library.GetItemById(id) as Audio;
            return user == null || song == null || string.IsNullOrEmpty(song.Path) || !song.IsVisibleStandalone(user) ? null : song;
        }

        // The song's external lyrics as Emby found them (its default one first), then an .lrc beside it by its name
        private IEnumerable<string> LyricsFiles(Audio song)
        {
            var seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            List<MediaStream> streams;
            try { streams = _mediaSources.GetMediaStreams(song) ?? new List<MediaStream>(); }
            catch { streams = new List<MediaStream>(); }
            foreach (var s in streams.Where(s => s.Type == MediaStreamType.Subtitle && s.IsExternal && !string.IsNullOrEmpty(s.Path))
                                     .OrderByDescending(s => s.IsDefault))
            {
                var ext = Path.GetExtension(s.Path);
                if ((string.Equals(ext, ".lrc", StringComparison.OrdinalIgnoreCase) || string.Equals(ext, ".txt", StringComparison.OrdinalIgnoreCase))
                    && seen.Add(s.Path)) yield return s.Path;
            }
            var beside = Path.ChangeExtension(song.Path, ".lrc");
            if (seen.Add(beside) && File.Exists(beside)) yield return beside;
        }

        // NetEase, by title, artists and length; kept in Emby's cache folder (a song without lyrics there is asked again
        // after a week), so a song is looked up once. Throws when NetEase did not answer: that is not kept, the song is
        // asked again the next time.
        private async Task<string> OnlineLyrics(Audio song, CancellationToken cancellationToken)
        {
            var cache = CacheFor(song);
            if (cache.Read(out var kept)) return kept?.Text;
            var found = await Fetch(song, cache.TurnedDown(), false, cancellationToken).ConfigureAwait(false);
            cache.Write(found);
            if (found != null) _logger.Info("NetEase: lyrics for \"{0}\" from song {1}", song.Name, found.SongId);
            return found?.Text;
        }

        // the lyrics of the first song that fits and has some, of at most three asked
        private async Task<CachedLyrics> Fetch(Audio song, ICollection<long> except, bool thorough, CancellationToken cancellationToken)
        {
            var songs = await _netEase.FindSongs(song.Name, ArtistsOf(song), LengthOf(song), thorough, cancellationToken).ConfigureAwait(false);
            foreach (var candidate in songs.Where(s => !except.Contains(s.id)).Take(3))
            {
                var text = NetEaseClient.MergeLyrics(await _netEase.GetLyric(candidate.id, cancellationToken).ConfigureAwait(false));
                if (!string.IsNullOrWhiteSpace(text)) return new CachedLyrics { SongId = candidate.id, Text = text };
            }
            return null;
        }

        private static string[] ArtistsOf(Audio song) => (song.Artists ?? new string[0]).Concat(song.AlbumArtists ?? new string[0]).Distinct().ToArray();
        private static long LengthOf(Audio song) => (song.RunTimeTicks ?? 0) / 10000;

        private LyricsCache CacheFor(Audio song) => new LyricsCache(Path.Combine(_paths.CachePath, "bettertheemby-lyrics"), song.InternalId, song.Name, ArtistsOf(song), LengthOf(song), _logger);
    }
}
