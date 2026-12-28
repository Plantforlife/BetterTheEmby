using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text;
using BetterTheEmby;
using BetterTheEmby.NetEase;
using Xunit;

namespace BetterTheEmby.Tests
{
    public class LrcParseTests
    {
        [Fact]
        public void TimedLinesComeInTimeOrderWithTranslationsAfterTheirLine()
        {
            var lines = LyricsReader.Parse("[ti:Song]\n[ar:Someone]\n[00:12.30]second\n[00:05.1]first\n[00:12.30]第二行\n[00:20]third");
            Assert.Equal(new[] { "first", "second", "第二行", "third" }, lines.Select(l => l.Text));
            Assert.Equal(new long?[] { 51000000, 123000000, 123000000, 200000000 }, lines.Select(l => l.StartPositionTicks));
        }

        [Fact]
        public void SeveralTimesOnOneLineRepeatIt()
        {
            var lines = LyricsReader.Parse("[00:01.00][00:30.00]chorus\n[00:10.00]verse");
            Assert.Equal(new[] { "chorus", "verse", "chorus" }, lines.Select(l => l.Text));
        }

        [Fact]
        public void OffsetWordTimingsAndEmptyLinesAreHandled()
        {
            var lines = LyricsReader.Parse("[offset:+500]\n[00:02.000]<00:02.000>wo<00:02.500>rd\n[00:03.00]\n");
            Assert.Single(lines);
            Assert.Equal("word", lines[0].Text);
            Assert.Equal(15000000, lines[0].StartPositionTicks);
        }

        [Fact]
        public void TextWithoutTimesStaysLineByLine()
        {
            var lines = LyricsReader.Parse("line one\r\n\r\nline two");
            Assert.Equal(new[] { "line one", "line two" }, lines.Select(l => l.Text));
            Assert.All(lines, l => Assert.Null(l.StartPositionTicks));
        }
    }

    public class DecodeTests
    {
        [Fact]
        public void Utf8WithAndWithoutBom()
        {
            var bytes = Encoding.UTF8.GetBytes("歌词");
            Assert.Equal("歌词", LyricsReader.Decode(bytes, 0, bytes.Length));
            var bom = new byte[] { 0xEF, 0xBB, 0xBF }.Concat(bytes).ToArray();
            Assert.Equal("歌词", LyricsReader.Decode(bom, 0, bom.Length));
        }

        [Fact]
        public void Gb18030WhenNotUtf8()
        {

            var bytes = Encoding.GetEncoding(54936).GetBytes("盼我疯魔");
            Assert.Equal("盼我疯魔", LyricsReader.Decode(bytes, 0, bytes.Length));
        }
    }

    public class TagTests
    {
        const string Lyrics = "[00:01.00]盼我疯魔还盼我孑孓不独活";

        static byte[] Le(int v) => BitConverter.GetBytes(v);
        static byte[] Be(int v) => new[] { (byte)(v >> 24), (byte)(v >> 16), (byte)(v >> 8), (byte)v };
        static byte[] Cat(params byte[][] parts) => parts.SelectMany(p => p).ToArray();
        static byte[] Ascii(string s) => Encoding.ASCII.GetBytes(s);

        static byte[] VorbisComments(params string[] fields)
        {
            var vendor = Ascii("test");
            var list = new List<byte[]> { Le(vendor.Length), vendor, Le(fields.Length) };
            foreach (var f in fields) { var b = Encoding.UTF8.GetBytes(f); list.Add(Le(b.Length)); list.Add(b); }
            return Cat(list.ToArray());
        }

        static string Read(byte[] file, string ext) => LyricsReader.ReadLyricsTag(new MemoryStream(file), ext);

        [Fact]
        public void Flac()
        {
            var streamInfo = new byte[34];
            var comments = VorbisComments("TITLE=x", "LYRICS=" + Lyrics);
            var file = Cat(Ascii("fLaC"), new byte[] { 0x00, 0, 0, 34 }, streamInfo,
                new byte[] { 0x84, (byte)(comments.Length >> 16), (byte)(comments.Length >> 8), (byte)comments.Length }, comments);
            Assert.Equal(Lyrics, Read(file, ".flac"));
        }

        [Fact]
        public void Mp3Id3v23Utf16AndV24Utf8()
        {
            foreach (var v4 in new[] { false, true })
            {
                var text = v4 ? Encoding.UTF8.GetBytes(Lyrics) : Cat(new byte[] { 0xFF, 0xFE }, Encoding.Unicode.GetBytes(Lyrics));
                var desc = v4 ? new byte[] { 0 } : new byte[] { 0xFF, 0xFE, 0, 0 };
                var body = Cat(new[] { (byte)(v4 ? 3 : 1) }, Ascii("chi"), desc, text);
                var size = body.Length;
                var frameSize = v4 ? new[] { (byte)((size >> 21) & 0x7F), (byte)((size >> 14) & 0x7F), (byte)((size >> 7) & 0x7F), (byte)(size & 0x7F) } : Be(size);
                var frame = Cat(Ascii("USLT"), frameSize, new byte[2], body);
                int t = frame.Length;
                var tag = Cat(Ascii("ID3"), new byte[] { (byte)(v4 ? 4 : 3), 0, 0 }, new[] { (byte)((t >> 21) & 0x7F), (byte)((t >> 14) & 0x7F), (byte)((t >> 7) & 0x7F), (byte)(t & 0x7F) }, frame);
                Assert.Equal(Lyrics, Read(tag, ".mp3"));
            }
        }

        static byte[] Box(string type, params byte[][] content)
        {
            var body = Cat(content);
            return Cat(Be(body.Length + 8), Encoding.GetEncoding(28591).GetBytes(type), body);
        }

        [Fact]
        public void M4a()
        {
            var data = Box("data", Be(1), Be(0), Encoding.UTF8.GetBytes(Lyrics));
            var moov = Box("moov", Box("mvhd", new byte[100]), Box("udta", Box("meta", new byte[4], Box("hdlr", new byte[25]), Box("ilst", Box("©nam", Box("data", Be(1), Be(0), Ascii("x"))), Box("©lyr", data)))));
            var file = Cat(Box("ftyp", Ascii("M4A "), Be(0)), Box("free", new byte[16]), moov, Box("mdat", new byte[64]));
            Assert.Equal(Lyrics, Read(file, ".m4a"));
        }

        static byte[] OggPage(byte[] packet)
        {
            var lacing = new List<byte>();
            int left = packet.Length;
            while (left >= 255) { lacing.Add(255); left -= 255; }
            lacing.Add((byte)left);
            return Cat(Ascii("OggS"), new byte[22], new[] { (byte)lacing.Count }, lacing.ToArray(), packet);
        }

        [Fact]
        public void OggVorbisAndOpus()
        {
            var vorbisId = Cat(new byte[] { 1 }, Ascii("vorbis"), new byte[23]);
            var vorbisComments = Cat(new byte[] { 3 }, Ascii("vorbis"), VorbisComments("UNSYNCEDLYRICS=plain", "LYRICS=" + Lyrics), new byte[] { 1 });
            Assert.Equal(Lyrics, Read(Cat(OggPage(vorbisId), OggPage(vorbisComments)), ".ogg"));

            var opusHead = Cat(Ascii("OpusHead"), new byte[11]);
            var opusTags = Cat(Ascii("OpusTags"), VorbisComments(new[] { "ARTIST=y", "LYRICS=" + Lyrics }.Concat(Enumerable.Repeat("PAD=" + new string('x', 300), 3)).ToArray()));
            Assert.Equal(Lyrics, Read(Cat(OggPage(opusHead), OggPage(opusTags)), ".opus"));
        }

        [Fact]
        public void OtherFilesHaveNone()
        {
            Assert.Null(Read(new byte[] { 1, 2, 3 }, ".flac"));
            Assert.Null(Read(Ascii("RIFF0000WAVE"), ".wav"));
        }
    }

    public class NetEaseLyricsTests
    {
        static NeSong Song(long id, string name, string artist, long ms) =>
            new NeSong { id = id, name = name, duration = ms, artists = new[] { new NeArtist { name = artist } } };

        [Fact]
        public void PicksTheSameTitleByTheSameArtistAndAboutAsLong()
        {
            var found = new[] { Song(1, "易燃易爆炸 (Live)", "陈粒", 200000), Song(2, "易燃易爆炸", "别人", 201000), Song(3, "易燃易爆炸", "陈粒", 260000), Song(4, "易燃易爆炸", "陈粒", 201500) };
            Assert.Equal(new long[] { 4 }, NetEaseClient.PickSongs("易燃易爆炸", new[] { "陈粒" }, 202000, found).Select(s => s.id));
            Assert.Empty(NetEaseClient.PickSongs("易燃易爆炸", new[] { "陈粒" }, 120000, found));
        }

        [Fact]
        public void AnEncryptedAnswerIsNoAnswer()
        {
            var encrypted = NetEaseClient.ReadAnswer<NeSongSearch>("{\"result\":\"9f86d081884c7d659a2feaa0c55ad015\",\"code\":200,\"abroad\":true}");
            Assert.Equal(NetEaseClient.EncryptedAnswer, encrypted.code);
            Assert.Null(encrypted.result);
            var plain = NetEaseClient.ReadAnswer<NeSongSearch>("{\"result\":{\"songs\":[{\"id\":7,\"name\":\"a\"}]},\"code\":200}");
            Assert.Equal(200, plain.code);
            Assert.Equal(7, plain.result.songs.Single().id);
        }

        [Fact]
        public void MergesTheTranslationAfterTheOriginal()
        {
            var merged = NetEaseClient.MergeLyrics(new NeLyric { lrc = new NeLyricText { lyric = "[00:01.00]Hello" }, tlyric = new NeLyricText { lyric = "[00:01.00]你好" } });
            Assert.Equal(new[] { "Hello", "你好" }, LyricsReader.Parse(merged).Select(l => l.Text));
            Assert.Null(NetEaseClient.MergeLyrics(new NeLyric { nolyric = true, lrc = new NeLyricText { lyric = "[00:01]x" } }));
        }
    }

    public class LyricsCacheTests : IDisposable
    {
        readonly string _dir = Path.Combine(Path.GetTempPath(), "bte-lyrics-" + Guid.NewGuid().ToString("N"));
        LyricsCache Cache(string title = "歌", long id = 7) => new LyricsCache(_dir, id, title, new[] { "歌手" }, 200000, null);
        public void Dispose() { if (Directory.Exists(_dir)) Directory.Delete(_dir, true); }

        [Fact]
        public void KeepsLyricsWithTheirSongAndThatThereAreNone()
        {
            Assert.False(Cache().Read(out _));
            Cache().Write(null);
            Assert.True(Cache().Read(out var none));
            Assert.Null(none);
            Cache().Write(new CachedLyrics { SongId = 42, Text = "[00:01.00]一\n[00:02.00]二" });
            Assert.True(Cache().Read(out var kept));
            Assert.Equal(42, kept.SongId);
            Assert.Equal(new[] { "一", "二" }, LyricsReader.Parse(kept.Text).Select(l => l.Text));
        }

        [Fact]
        public void ASongUnderAnotherTitleIsLookedUpAgain()
        {
            Cache().Write(new CachedLyrics { SongId = 42, Text = "[00:01.00]一" });
            Cache(id: 71).Write(new CachedLyrics { SongId = 43, Text = "[00:01.00]别的歌" });
            Assert.False(Cache("歌 (Live)").Read(out _));
            Cache("歌 (Live)").Write(null);
            Assert.False(Cache().Read(out _));       // the old name's file is gone
            Assert.True(Cache(id: 71).Read(out _));  // another item's is not
        }

        [Fact]
        public void RemembersWhatWasTurnedDown()
        {
            Assert.Empty(Cache().TurnedDown());
            Cache().TurnDown(new long[] { 42, 43 });
            Cache().Write(new CachedLyrics { SongId = 44, Text = "x" });
            Assert.Equal(new long[] { 42, 43 }, Cache().TurnedDown().OrderBy(i => i));
        }
    }
}
