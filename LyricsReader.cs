using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text;
using System.Text.RegularExpressions;

namespace BetterTheEmby
{
    public class PluginLyricsLine
    {
        /// <summary>Where the line starts, in ticks; empty for lyrics without timings.</summary>
        public long? StartPositionTicks { get; set; }
        public string Text { get; set; }
    }

    /// <summary>
    /// Reads lyrics from a song's own files and parses LRC: an .lrc (or .txt) file, or the lyrics tag in the song —
    /// FLAC and Ogg/Opus (Vorbis comment LYRICS or UNSYNCEDLYRICS), MP3 (ID3v2.3/2.4 USLT), M4A/MP4 (the ©lyr atom).
    /// Nothing here needs Emby, so it is tested on its own.
    /// </summary>
    public static class LyricsReader
    {
        private const int MaxFileBytes = 1 << 20;   // an .lrc file
        private const int MaxTagBytes = 8 << 20;    // a tag block that may hold the lyrics
        private const int MaxMoovBytes = 32 << 20;  // an MP4 'moov' box, which also holds the sample tables
        private const int MaxLines = 3000;

        // GB18030 for older Chinese .lrc files: .NET has it, but only once the code-page provider is registered (by name,
        // since the plugin builds against .NET Standard)
        static LyricsReader()
        {
            try
            {
                var provider = Type.GetType("System.Text.CodePagesEncodingProvider, System.Text.Encoding.CodePages")?.GetProperty("Instance")?.GetValue(null) as EncodingProvider;
                if (provider != null) Encoding.RegisterProvider(provider);
            }
            catch { }
        }

        public static string ReadTextFile(string path)
        {
            var info = new FileInfo(path);
            if (!info.Exists || info.Length == 0 || info.Length > MaxFileBytes) return null;
            var b = File.ReadAllBytes(path);
            return Decode(b, 0, b.Length);
        }

        /// <summary>UTF-8 (with or without a BOM), UTF-16 with a BOM, else GB18030 (older Chinese .lrc files).</summary>
        public static string Decode(byte[] b, int offset, int count)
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

        public static string ReadLyricsTag(string path)
        {
            using (var fs = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite))
                return ReadLyricsTag(fs, Path.GetExtension(path));
        }

        public static string ReadLyricsTag(Stream s, string extension)
        {
            switch ((extension ?? string.Empty).ToLowerInvariant())
            {
                case ".flac": return FlacLyrics(s);
                case ".mp3": return Id3Lyrics(s);
                case ".m4a": case ".m4b": case ".mp4": case ".alac": case ".aac": return Mp4Lyrics(s);
                case ".ogg": case ".oga": case ".opus": return OggLyrics(s);
                default: return null;
            }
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
        private static long BigEndian(byte[] b, int i, int n) { long v = 0; for (int k = 0; k < n; k++) v = v << 8 | b[i + k]; return v; }

        // FLAC: the Vorbis comment block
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
                    return ReadFull(fs, block, len) ? VorbisLyrics(block, 0) : null;
                }
                if (last) break;
                fs.Seek(len, SeekOrigin.Current);
            }
            return null;
        }

        // a Vorbis comment list from p: vendor, count, then KEY=value fields (little-endian lengths)
        private static string VorbisLyrics(byte[] b, int p)
        {
            int U32()
            {
                if (p + 4 > b.Length) throw new EndOfStreamException();
                int v = b[p] | b[p + 1] << 8 | b[p + 2] << 16 | b[p + 3] << 24;
                p += 4;
                return v;
            }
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

        // Ogg (Vorbis, Opus): the second packet of the stream is the comment header
        private static string OggLyrics(Stream fs)
        {
            var packets = new List<byte[]>();
            var current = new MemoryStream();
            var header = new byte[27];
            long total = 0;
            while (packets.Count < 2 && ReadFull(fs, header, 27))
            {
                if (header[0] != 'O' || header[1] != 'g' || header[2] != 'g' || header[3] != 'S') return null;
                int segments = header[26];
                var lacing = new byte[segments];
                if (!ReadFull(fs, lacing, segments)) return null;
                foreach (var len in lacing)
                {
                    var data = new byte[len];
                    if (!ReadFull(fs, data, len)) return null;
                    current.Write(data, 0, len);
                    total += len;
                    if (total > MaxTagBytes) return null;
                    if (len < 255)
                    {
                        packets.Add(current.ToArray());
                        current = new MemoryStream();
                        if (packets.Count == 2) break;
                    }
                }
            }
            if (packets.Count < 2) return null;
            var c = packets[1];
            if (c.Length > 7 && c[0] == 3 && Encoding.ASCII.GetString(c, 1, 6) == "vorbis") return VorbisLyrics(c, 7);
            if (c.Length > 8 && Encoding.ASCII.GetString(c, 0, 8) == "OpusTags") return VorbisLyrics(c, 8);
            return null;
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
                p = version == 4 ? SyncSafe(tag, 0) : 4 + (int)BigEndian(tag, 0, 4);
            while (p + 10 <= tag.Length)
            {
                if (tag[p] == 0) break;
                var frameId = Encoding.ASCII.GetString(tag, p, 4);
                int len = version == 4 ? SyncSafe(tag, p + 4) : (int)BigEndian(tag, p + 4, 4);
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

        // MP4/M4A: moov > udta > meta > ilst > ©lyr > data
        private static string Mp4Lyrics(Stream fs)
        {
            var h = new byte[16];
            while (ReadFull(fs, h, 8))
            {
                long size = BigEndian(h, 0, 4), head = 8;
                var type = Encoding.ASCII.GetString(h, 4, 4);
                if (size == 1) { if (!ReadFull(fs, h, 8)) return null; size = BigEndian(h, 0, 8); head = 16; }
                if (size == 0) size = fs.Length - fs.Position + head;
                if (size < head) return null;
                if (type == "moov")
                {
                    if (size - head > MaxMoovBytes) return null;
                    var moov = new byte[size - head];
                    return ReadFull(fs, moov, moov.Length) ? Mp4Find(moov, 0, moov.Length, new[] { "udta", "meta", "ilst", "©lyr", "data" }, 0) : null;
                }
                fs.Seek(size - head, SeekOrigin.Current);
            }
            return null;
        }

        private static string Mp4Find(byte[] b, int from, int to, string[] path, int depth)
        {
            int p = from;
            while (p + 8 <= to)
            {
                long size = BigEndian(b, p, 4);
                int head = 8;
                if (size == 1 && p + 16 <= to) { size = BigEndian(b, p + 8, 8); head = 16; }
                if (size == 0) size = to - p;
                if (size < head || p + size > to) return null;
                var type = Encoding.GetEncoding(28591).GetString(b, p + 4, 4);
                if (type == path[depth])
                {
                    int start = p + head, end = (int)(p + size);
                    if (type == "meta") start += 4; // version and flags
                    if (depth == path.Length - 1)
                        return end - start > 8 ? Encoding.UTF8.GetString(b, start + 8, end - start - 8) : null; // data: type and locale first
                    var found = Mp4Find(b, start, end, path, depth + 1);
                    if (found != null) return found;
                }
                p += (int)size;
            }
            return null;
        }

        // ----- LRC -----

        private static readonly Regex TimeTag = new Regex(@"\G\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]", RegexOptions.Compiled);
        private static readonly Regex OffsetTag = new Regex(@"^\[offset:\s*([+-]?\d+)\s*\]$", RegexOptions.Compiled | RegexOptions.IgnoreCase);
        private static readonly Regex MetaTag = new Regex(@"^\[[A-Za-z#]+:[^\]]*\]$", RegexOptions.Compiled);
        private static readonly Regex WordTime = new Regex(@"<\d{1,3}:\d{1,2}(?:[.:]\d{1,3})?>", RegexOptions.Compiled);

        /// <summary>
        /// Timed lines in time order (lines sharing a time keep the text's order: a translation after its line); text
        /// without timings line by line. Metadata tags, word timings and empty lines are left out; [offset:] applies.
        /// </summary>
        public static List<PluginLyricsLine> Parse(string text)
        {
            var timed = new List<(long ms, int order, string text)>();
            var plain = new List<string>();
            long offset = 0;
            int order = 0;
            foreach (var raw in (text ?? string.Empty).Replace("\r\n", "\n").Replace('\r', '\n').Split('\n'))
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
