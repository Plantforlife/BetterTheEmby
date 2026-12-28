using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Security.Cryptography;
using System.Text;
using MediaBrowser.Model.Logging;

namespace BetterTheEmby
{
    public class CachedLyrics
    {
        /// <summary>The NetEase song they came from.</summary>
        public long SongId { get; set; }
        public string Text { get; set; }
    }

    /// <summary>
    /// The lyrics downloaded for one song, in Emby's cache folder: &lt;item&gt;-&lt;what it was looked up by&gt;.lrc, whose first
    /// line names the NetEase song; .none when there are none (looked up again after a week); .not with the NetEase songs
    /// whose lyrics were turned down. The second part of the name is a hash of the title, the artists and the length: once
    /// those are corrected the song is looked up again, and an item id Emby gives to another song never shows the lyrics
    /// of the last one. Reading and writing never fail: without the folder every song is looked up each time.
    /// </summary>
    public class LyricsCache
    {
        private const string Header = "netease:";
        private static readonly TimeSpan MissKeptFor = TimeSpan.FromDays(7);

        private readonly string _dir;
        private readonly string _item;
        private readonly string _name;
        private readonly ILogger _logger;

        public LyricsCache(string dir, long itemId, string title, string[] artists, long lengthMs, ILogger logger)
        {
            _dir = dir;
            _item = itemId.ToString(CultureInfo.InvariantCulture);
            _logger = logger;
            using (var sha = SHA1.Create())
            {
                var key = string.Join("\n", new[] { title ?? string.Empty, (lengthMs / 1000).ToString(CultureInfo.InvariantCulture) }.Concat(artists ?? new string[0]));
                _name = _item + "-" + string.Concat(sha.ComputeHash(Encoding.UTF8.GetBytes(key)).Take(4).Select(b => b.ToString("x2")));
            }
        }

        private string FileOf(string ext) => Path.Combine(_dir, _name + ext);

        /// <summary>True when the song has been looked up: its lyrics, or null when NetEase has none.</summary>
        public bool Read(out CachedLyrics lyrics)
        {
            lyrics = null;
            try
            {
                if (File.Exists(FileOf(".lrc")))
                {
                    var text = File.ReadAllText(FileOf(".lrc"));
                    var end = text.IndexOf('\n');
                    if (end > Header.Length && text.StartsWith(Header, StringComparison.Ordinal) &&
                        long.TryParse(text.Substring(Header.Length, end - Header.Length), NumberStyles.None, CultureInfo.InvariantCulture, out var id))
                    {
                        lyrics = new CachedLyrics { SongId = id, Text = text.Substring(end + 1) };
                        return true;
                    }
                }
                return File.Exists(FileOf(".none")) && DateTime.UtcNow - File.GetLastWriteTimeUtc(FileOf(".none")) < MissKeptFor;
            }
            catch (Exception e) { Failed(e); return false; }
        }

        /// <summary>Keeps the lyrics, or with null that there are none, and drops what was kept for the item under other names.</summary>
        public void Write(CachedLyrics lyrics)
        {
            try
            {
                Directory.CreateDirectory(_dir);
                foreach (var old in Directory.GetFiles(_dir, _item + "-*").Concat(Directory.GetFiles(_dir, _item + ".*")))
                    if (!Path.GetFileName(old).StartsWith(_name + ".", StringComparison.Ordinal)) File.Delete(old);
                if (lyrics == null) { File.WriteAllText(FileOf(".none"), string.Empty); return; }
                File.WriteAllText(FileOf(".lrc"), Header + lyrics.SongId.ToString(CultureInfo.InvariantCulture) + "\n" + lyrics.Text);
                File.Delete(FileOf(".none"));
            }
            catch (Exception e) { Failed(e); }
        }

        /// <summary>The NetEase songs whose lyrics were turned down for this song.</summary>
        public HashSet<long> TurnedDown()
        {
            var ids = new HashSet<long>();
            try
            {
                if (File.Exists(FileOf(".not")))
                    foreach (var line in File.ReadAllLines(FileOf(".not")))
                        if (long.TryParse(line, NumberStyles.None, CultureInfo.InvariantCulture, out var id)) ids.Add(id);
            }
            catch (Exception e) { Failed(e); }
            return ids;
        }

        public void TurnDown(IEnumerable<long> ids)
        {
            try
            {
                Directory.CreateDirectory(_dir);
                File.WriteAllLines(FileOf(".not"), ids.Select(i => i.ToString(CultureInfo.InvariantCulture)));
            }
            catch (Exception e) { Failed(e); }
        }

        private void Failed(Exception e) => _logger?.Debug("BetterTheEmby: the lyrics cache in {0}: {1}", _dir, e.Message);
    }
}
