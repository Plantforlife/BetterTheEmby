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

    public class PluginLyrics
    {
        /// <summary>"file", "tag", "netease", or empty when there are none (or the setting is off).</summary>
        public string Source { get; set; } = string.Empty;
        public List<PluginLyricsLine> Lines { get; set; } = new List<PluginLyricsLine>();
    }

    public class LyricsService : BaseApiService
    {
        private static readonly TimeSpan MissKeptFor = TimeSpan.FromDays(7);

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
            if (config != null && (!config.EnablePluginLyrics || !config.EnableAlbumTint)) return result;
            if (request == null || !long.TryParse(request.Id, out var id)) return result;

            var user = _authorization.GetAuthorizationInfo(Request)?.User;
            var song = _library.GetItemById(id) as Audio;
            if (user == null || song == null || string.IsNullOrEmpty(song.Path) || !song.IsVisibleStandalone(user)) return result;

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
                _logger.Debug("BetterTheEmby: no lyrics read from the files of {0}: {1}", id, e.Message);
            }
            if (string.IsNullOrWhiteSpace(text) && (config == null || config.EnableOnlineLyrics))
            {
                text = await OnlineLyrics(song, CancellationToken.None).ConfigureAwait(false);
                if (!string.IsNullOrWhiteSpace(text)) result.Source = "netease";
            }
            if (!string.IsNullOrWhiteSpace(text)) result.Lines = LyricsReader.Parse(text);
            if (result.Lines.Count == 0) result.Source = string.Empty;
            return result;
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
        // after a week), so a song is looked up once
        private async Task<string> OnlineLyrics(Audio song, CancellationToken cancellationToken)
        {
            var dir = Path.Combine(_paths.CachePath, "bettertheemby-lyrics");
            var hit = Path.Combine(dir, song.InternalId + ".lrc");
            var miss = Path.Combine(dir, song.InternalId + ".none");
            try
            {
                if (File.Exists(hit)) return File.ReadAllText(hit);
                if (File.Exists(miss) && DateTime.UtcNow - File.GetLastWriteTimeUtc(miss) < MissKeptFor) return null;
                var artists = (song.Artists ?? new string[0]).Concat(song.AlbumArtists ?? new string[0]).Distinct().ToArray();
                var found = await _netEase.FindSong(song.Name, artists, (song.RunTimeTicks ?? 0) / 10000, cancellationToken).ConfigureAwait(false);
                var text = found == null ? null : NetEaseClient.MergeLyrics(await _netEase.GetLyric(found.id, cancellationToken).ConfigureAwait(false));
                Directory.CreateDirectory(dir);
                if (string.IsNullOrWhiteSpace(text)) { File.WriteAllText(miss, found == null ? "no match" : "no lyrics " + found.id); return null; }
                File.WriteAllText(hit, text);
                _logger.Info("NetEase: lyrics for \"{0}\" from song {1}", song.Name, found.id);
                return text;
            }
            catch (OperationCanceledException) { throw; }
            catch (Exception e)
            {
                _logger.Debug("NetEase: no lyrics for {0}: {1}", song.InternalId, e.Message);
                return null;
            }
        }
    }
}
