using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text;
using System.Text.RegularExpressions;
using MediaBrowser.Controller.Api;
using MediaBrowser.Controller.Entities.Audio;
using MediaBrowser.Controller.Library;
using MediaBrowser.Controller.Net;
using MediaBrowser.Model.Entities;
using MediaBrowser.Model.Services;

namespace BetterTheEmby
{
    // The plugin's own lyrics for the music player, for when Emby shows none there (its lyrics need Emby Premiere).
    // They are read here from the song's own files: an .lrc file beside it, or else the lyrics tag in the song (FLAC,
    // MP3). Emby's licensing is not touched. Only for a song the signed-in user can see.
    [Route("/BetterTheEmby/Lyrics/{Id}", "GET", Summary = "A song's lyrics from its .lrc file or its lyrics tag")]
    [Authenticated]
    public class GetPluginLyrics : IReturn<PluginLyrics>
    {
        public string Id { get; set; }
    }

    public class PluginLyricsLine
    {
        /// <summary>Where the line starts, in ticks; empty for lyrics without timings.</summary>
        public long? StartPositionTicks { get; set; }
        public string Text { get; set; }
    }

    public class PluginLyrics
    {
        /// <summary>"file", "tag", or empty when the song has no lyrics (or the setting is off).</summary>
        public string Source { get; set; } = string.Empty;
        public List<PluginLyricsLine> Lines { get; set; } = new List<PluginLyricsLine>();
    }

    public class LyricsService : BaseApiService
    {
        private const int MaxFileBytes = 1 << 20;      // an .lrc file
        private const int MaxTagBytes = 8 << 20;       // a tag block that may hold the lyrics
        private const int MaxLines = 3000;

        private readonly ILibraryManager _library;
        private readonly IMediaSourceManager _mediaSources;
        private readonly IAuthorizationContext _authorization;

        public LyricsService(ILibraryManager library, IMediaSourceManager mediaSources, IAuthorizationContext authorization)
        {
            _library = library;
            _mediaSources = mediaSources;
            _authorization = authorization;
        }

        public object Get(GetPluginLyrics request)
        {
            var result = new PluginLyrics();
            var config = Plugin.Instance?.Configuration;
            if (config != null && (!config.EnablePluginLyrics || !config.EnableAlbumTint)) return result;
            if (request == null || !long.TryParse(request.Id, out var id)) return result;

            var user = _authorization.GetAuthorizationInfo(Request)?.User;
            var song = _library.GetItemById(id) as Audio;
            if (user == null || song == null || string.IsNullOrEmpty(song.Path) || !song.IsVisibleStandalone(user)) return result;

            try
            {
                string text = null;
                foreach (var path in LyricsFiles(song))
                {
                    text = ReadTextFile(path);
                    if (!string.IsNullOrWhiteSpace(text)) { result.Source = "file"; break; }
                }
                if (string.IsNullOrWhiteSpace(text))
                {
                    text = ReadLyricsTag(song.Path);
                    if (!string.IsNullOrWhiteSpace(text)) result.Source = "tag";
                }
                if (!string.IsNullOrWhiteSpace(text)) result.Lines = Parse(text);
                if (result.Lines.Count == 0) result.Source = string.Empty;
            }
            catch (Exception e)
            {
                Logger?.Debug("BetterTheEmby: no lyrics read for {0}: {1}", id, e.Message);
                result = new PluginLyrics();
            }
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

        private static string ReadTextFile(string path)
        {
            var info = new FileInfo(path);
            if (!info.Exists || info.Length == 0 || info.Length > MaxFileBytes) return null;
            return Decode(File.ReadAllBytes(path), 0, (int)info.Length);
        }

        // UTF-8 (with or without a BOM), UTF-16 with a BOM, else GB18030 (older Chinese .lrc files)
        private static string Decode(byte[] b, int offset, int count)
        {
            if (count >= 3 && b[offset] == 0xEF && b[offset + 1] == 0xBB && b[offset + 2] == 0xBF) return Encoding.UTF8.GetString(b, offset + 3, count - 3);
            if (count >= 2 && b[offset] == 0xFF && b[offset + 1] == 0xFE) return Encoding.Unicode.GetString(b, offset + 2, count - 2);
            if (count >= 2 && b[offset] == 0xFE && b[offset + 1] == 0xFF) return Encoding.BigEndianUnicode.GetString(b, offset + 2, count - 2);
            try { return new UTF8Encoding(false, true).GetString(b, offset, count); }
            catch (DecoderFallbackException) { }
            try { return Encoding.GetEncoding(54936).GetString(b, offset, count); }
            catch { return Encoding.UTF8.GetString(b, offset, count); }
        }

        // ----- lyrics tags -----

        private static string ReadLyricsTag(string path)
        {
            var ext = Path.GetExtension(path);
            using (var fs = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite))
            {
                if (string.Equals(ext, ".flac", StringComparison.OrdinalIgnoreCase)) return FlacLyrics(fs);
                if (string.Equals(ext, ".mp3", StringComparison.OrdinalIgnoreCase)) return Id3Lyrics(fs);
            }
            return null;
        }

        private static bool ReadFull(Stream s, byte[] b, int count)
        {
            int got = 0;
            while (got < count)
            {
                int n = s.Read(b, got, count - got);
                if (n <= 0) return false;
                got += n;
            }
            return true;
        }

        private static int SyncSafe(byte[] b, int i) => (b[i] & 0x7F) << 21 | (b[i + 1] & 0x7F) << 14 | (b[i + 2] & 0x7F) << 7 | (b[i + 3] & 0x7F);

        // FLAC: the LYRICS (or UNSYNCEDLYRICS) field of the Vorbis comment block
        private static string FlacLyrics(Stream fs)
        {
            var head = new byte[10];
            if (!ReadFull(fs, head, 4)) return null;
            if (head[0] == 'I' && head[1] == 'D' && head[2] == '3')
            {
                // an ID3 tag some taggers put before the FLAC stream
                if (!ReadFull(fs, head, 6)) return null;
                fs.Seek(10 + SyncSafe(head, 2), SeekOrigin.Begin);
                if (!ReadFull(fs, head, 4)) return null;
            }
            if (head[0] != 'f' || head[1] != 'L' || head[2] != 'a' || head[3] != 'C') return null;
            var bh = new byte[4];
            for (int blocks = 0; blocks < 64 && ReadFull(fs, bh, 4); blocks++)
            {
                bool last = (bh[0] & 0x80) != 0;
                int type = bh[0] & 0x7F, len = bh[1] << 16 | bh[2] << 8 | bh[3];
                if (type == 4)
                {
                    if (len > MaxTagBytes) return null;
                    var block = new byte[len];
                    return ReadFull(fs, block, len) ? VorbisLyrics(block) : null;
                }
                if (last) break;
                fs.Seek(len, SeekOrigin.Current);
            }
            return null;
        }

        private static string VorbisLyrics(byte[] b)
        {
            int p = 0;
            int U32() { if (p + 4 > b.Length) throw new EndOfStreamException(); int v = BitConverter.ToInt32(b, p); p += 4; return v; }
            int vendor = U32();
            if (vendor < 0 || p + vendor > b.Length) return null;
            p += vendor;
            int count = U32();
            string unsynced = null;
            for (int i = 0; i < count && p < b.Length; i++)
            {
                int len = U32();
                if (len < 0 || p + len > b.Length) break;
                var field = Encoding.UTF8.GetString(b, p, len);
                p += len;
                int eq = field.IndexOf('=');
                if (eq <= 0) continue;
                var key = field.Substring(0, eq);
                if (key.Equals("LYRICS", StringComparison.OrdinalIgnoreCase)) return field.Substring(eq + 1);
                if (key.Equals("UNSYNCEDLYRICS", StringComparison.OrdinalIgnoreCase)) unsynced = field.Substring(eq + 1);
            }
            return unsynced;
        }

        // MP3: the USLT frame of an ID3v2.3 or v2.4 tag
        private static string Id3Lyrics(Stream fs)
        {
            var h = new byte[10];
            if (!ReadFull(fs, h, 10) || h[0] != 'I' || h[1] != 'D' || h[2] != '3') return null;
            int version = h[3], size = SyncSafe(h, 6);
            if ((version != 3 && version != 4) || size <= 0 || size > MaxTagBytes) return null;
            var tag = new byte[size];
            if (!ReadFull(fs, tag, size)) return null;
            if ((h[5] & 0x80) != 0 && version == 3) tag = Unsynchronise(tag);
            int p = 0;
            if ((h[5] & 0x40) != 0 && tag.Length >= 4)
                p = version == 4 ? SyncSafe(tag, 0) : 4 + (tag[0] << 24 | tag[1] << 16 | tag[2] << 8 | tag[3]);
            while (p + 10 <= tag.Length)
            {
                if (tag[p] == 0) break;
                var frameId = Encoding.ASCII.GetString(tag, p, 4);
                int len = version == 4 ? SyncSafe(tag, p + 4) : tag[p + 4] << 24 | tag[p + 5] << 16 | tag[p + 6] << 8 | tag[p + 7];
                p += 10;
                if (len <= 0 || p + len > tag.Length) break;
                if (frameId == "USLT") return UsltText(tag, p, len);
                p += len;
            }
            return null;
        }

        private static byte[] Unsynchronise(byte[] b)
        {
            var o = new List<byte>(b.Length);
            for (int i = 0; i < b.Length; i++)
            {
                o.Add(b[i]);
                if (b[i] == 0xFF && i + 1 < b.Length && b[i + 1] == 0) i++;
            }
            return o.ToArray();
        }

        // encoding byte, language (3), a description ended by a terminator, then the text
        private static string UsltText(byte[] b, int p, int len)
        {
            int end = p + len, enc = b[p];
            int i = p + 4;
            bool wide = enc == 1 || enc == 2;
            if (wide) { while (i + 1 < end && !(b[i] == 0 && b[i + 1] == 0)) i += 2; i += 2; }
            else { while (i < end && b[i] != 0) i++; i++; }
            if (i >= end) return null;
            int n = end - i;
            switch (enc)
            {
                case 0: return Encoding.GetEncoding(28591).GetString(b, i, n).TrimEnd('\0');
                case 1: return Decode(b, i, n).TrimEnd('\0');
                case 2: return Encoding.BigEndianUnicode.GetString(b, i, n).TrimEnd('\0');
                default: return Encoding.UTF8.GetString(b, i, n).TrimEnd('\0');
            }
        }

        // ----- LRC -----

        private static readonly Regex TimeTag = new Regex(@"\G\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]", RegexOptions.Compiled);
        private static readonly Regex OffsetTag = new Regex(@"^\[offset:\s*([+-]?\d+)\s*\]$", RegexOptions.Compiled | RegexOptions.IgnoreCase);
        private static readonly Regex MetaTag = new Regex(@"^\[[A-Za-z#]+:[^\]]*\]$", RegexOptions.Compiled);
        private static readonly Regex WordTime = new Regex(@"<\d{1,3}:\d{1,2}(?:[.:]\d{1,3})?>", RegexOptions.Compiled);

        // Timed lines in time order (lines sharing a time keep the file's order: a translation after its line); text
        // without timings line by line. Metadata tags, word timings and empty lines are left out; [offset:] applies.
        public static List<PluginLyricsLine> Parse(string text)
        {
            var timed = new List<(long ms, int order, string text)>();
            var plain = new List<string>();
            long offset = 0;
            int order = 0;
            foreach (var raw in text.Replace("\r\n", "\n").Replace('\r', '\n').Split('\n'))
            {
                var line = raw.Trim();
                if (line.Length == 0) continue;
                var off = OffsetTag.Match(line);
                if (off.Success) { long.TryParse(off.Groups[1].Value, out offset); continue; }
                var times = new List<long>();
                int pos = 0;
                for (var m = TimeTag.Match(line, 0); m.Success; m = TimeTag.Match(line, pos))
                {
                    long ms = long.Parse(m.Groups[1].Value) * 60000 + long.Parse(m.Groups[2].Value) * 1000;
                    var frac = m.Groups[3].Value;
                    if (frac.Length == 1) ms += long.Parse(frac) * 100;
                    else if (frac.Length == 2) ms += long.Parse(frac) * 10;
                    else if (frac.Length == 3) ms += long.Parse(frac);
                    times.Add(ms);
                    pos = m.Index + m.Length;
                }
                if (times.Count > 0)
                {
                    var rest = WordTime.Replace(line.Substring(pos), string.Empty).Trim();
                    if (rest.Length == 0) continue;
                    foreach (var t in times) timed.Add((t, order++, rest));
                }
                else if (!MetaTag.IsMatch(line))
                {
                    plain.Add(WordTime.Replace(line, string.Empty).Trim());
                }
            }
            if (timed.Count > 0)
            {
                return timed.OrderBy(l => l.ms).ThenBy(l => l.order).Take(MaxLines)
                    .Select(l => new PluginLyricsLine { StartPositionTicks = Math.Max(0, l.ms - offset) * 10000, Text = l.text }).ToList();
            }
            return plain.Where(l => l.Length > 0).Take(MaxLines).Select(l => new PluginLyricsLine { Text = l }).ToList();
        }
    }
}
