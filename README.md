# BetterTheEmby

**中文** · [English](README.en.md)

一个 Emby 服务器插件，让 Emby 4.9 自带的网页端换上现代化的外观，并补上它缺少的功能：
- Apple TV 式的首页和详情页
- Apple Music 式的专辑配色和歌词，播放器背景随封面颜色流动
- 歌曲淡入淡出与智能过渡
- 流畅的动画
- 精简的媒体库标签
- 按标题和拼音搜索
- 从网易云音乐和 Apple Music 补全艺人与专辑资料

<p align="center"><img src="docs/images/anim-home.avif" width="100%" alt="首页动图：点箭头换到下一张横幅，页面背景跟着换；往下滚动，指针经过的卡片抬起、倾斜、带高光"></p>
<p align="center"><sub>首页：横幅换到下一张时页面背景跟着换；往下滚动，指针经过的卡片抬起、倾斜、带高光（本页的动图都是真实操作的录屏）</sub></p>

<p align="center">
  <img src="docs/images/movie.jpg" width="49%" alt="电影详情页：背景大图、Logo，以及版本、音频、字幕选择">
  <img src="docs/images/player.jpg" width="49%" alt="全屏播放器和 Apple Music 式歌词">
</p>
<p align="center"><sub>电影详情页 · 音乐播放器和歌词</sub></p>

全部功能都在一个插件 `BetterTheEmby.dll` 里。插件在服务器启动时把样式和脚本注入 Emby 自带的网页端，不需要手动改 Emby 的安装文件，也不需要另外部署前端。每一项功能都可以在插件设置页里关掉。

> 适用于 **Emby Server 4.9.5.0 和 4.10.2.0**（4.11.0.21 测试版也试过可用）。插件依赖网页端的结构，建议把镜像固定在测过的版本；在其他版本上插件照常运行，但会在日志和设置页里提示未经测试。

## 1.0.4.2 的完成情况

| 部分 | 状态 |
|---|---|
| 电脑端：首页、详情页、媒体库、搜索、视频播放器 | 已完成 |
| 音乐：专辑配色、歌词、播放器流动背景、淡入淡出与过渡 | 已完成 |
| 网易云音乐、Apple Music 元数据 | 已完成 |
| **手机布局** | 开发中，默认关闭：手机显示 Emby 原版页面 |
| **音乐库的艺人页**（「艺人」标签和艺人详情页） | 开发中 |
| **「系列」标签** | 开发中 |

## 功能

### 外观与动画（Modern UI）

<p align="center"><img src="docs/images/anim-movie.avif" width="100%" alt="从首页点开《流浪地球》：海报飞到详情页，详情在模糊背景上浮现；往下滚动时背景大图视差淡出"></p>
<p align="center"><sub>从首页点开一部电影：卡片随指针倾斜，点下后海报飞到详情页，各行文字依次浮现；往下滚动时背景大图视差淡出</sub></p>

- **首页和媒体库**：
  - 顶部是全宽横幅，显示标题 Logo、评分、简介，以及播放、详情、收藏按钮。
  - 页面背景是横幅当前那张图的模糊版，横幅底部无缝融进去。
  - 轮播和背景按 Emby 服务器和账号缓存，切换账号后重新加载。
  - 鼠标停在卡片上时，背景换成那部作品。
- **详情页**：
  - 全宽背景大图带视差，标题换成 Logo，海报和各行文字依次浮现。
  - 剧集、季、单集共用一张背景图，切换时背景不动。
- **卡片**：悬停时抬起，并朝指针倾斜、带高光；点击后海报飞到详情页，返回时再飞回来。
- **界面外壳**：毛玻璃顶栏和菜单，标签栏用滑动的选中块，侧边栏只有一块会滑动的高光。
- **顶部分类**：内容按所选标签的左右方向滑入，系列和原声子分类首次进入时也有过渡；快速切换会取消前一次动画。
- **视频播放器**：更柔和的渐变、加粗的进度条、毛玻璃按钮；跳过片头按钮从下方滑入。
- 系统开启「减少动态效果」时，所有动画都会关闭。

<p align="center">
  <img src="docs/images/home.jpg" width="49%" alt="首页：带标题 Logo 的横幅，页面背景是横幅图的模糊版">
  <img src="docs/images/home-rows.jpg" width="49%" alt="首页往下的分区：继续观看、最新专辑、最新动画">
</p>
<p align="center"><sub>首页横幅，页面背景是横幅图的模糊版 · 往下是各个媒体库的分区</sub></p>
<p align="center">
  <img src="docs/images/movie.jpg" width="49%" alt="电影详情页：背景大图、Logo，以及版本、音频、字幕选择">
  <img src="docs/images/movie-more.jpg" width="49%" alt="电影详情往下：演职人员和其他类似">
</p>
<p align="center"><sub>电影详情页，标题换成 Logo · 往下是演职人员和相似作品</sub></p>
<p align="center">
  <img src="docs/images/series.jpg" width="49%" alt="剧集详情页">
  <img src="docs/images/season.jpg" width="49%" alt="整季的单集列表">
</p>
<p align="center"><sub>剧集详情页 · 一季的单集列表，剧集、季、单集共用一张背景图</sub></p>

### 音乐（Album Tint）

<p align="center"><img src="docs/images/anim-player.avif" width="100%" alt="陈粒《易燃易爆炸》的全屏播放器，背景取封面颜色流动；手动切到《小半》时两首歌交叉过渡，新封面的颜色从封面处铺开"></p>
<p align="center"><sub>陈粒《易燃易爆炸》（专辑《十年自选》）：背景取封面的颜色缓缓流动，歌词当前行发光（前 8 秒为 1.6 倍速）；手动切到《小半》（《小梦大半》）时两首歌交叉过渡，新封面的颜色从封面处向整个屏幕铺开</sub></p>
<p align="center">
  <img src="docs/images/player.jpg" width="49%" alt="全屏播放器和 Apple Music 式歌词">
  <img src="docs/images/player-queue.jpg" width="49%" alt="播放器的播放队列">
</p>
<p align="center"><sub>全屏播放器和歌词 · 播放队列</sub></p>
<p align="center">
  <img src="docs/images/nowplaying-bar.jpg" width="49%" alt="《十年自选》专辑页和底部停靠的毛玻璃播放条">
  <img src="docs/images/album-2.jpg" width="49%" alt="《小梦大半》专辑页随封面取色">
</p>
<p align="center"><sub>专辑页随封面取色，底部是停靠的毛玻璃播放条 · 换一张专辑就换一套颜色</sub></p>

- 专辑页、全屏播放器和底部播放条随专辑封面取色。
- **流动背景**：全屏播放器里，从封面取出的五种颜色像水下的光一样慢慢流动、交融，上面叠一层很轻的胶片颗粒（强度可在设置里调）；换歌时新封面的颜色从封面处向整个屏幕铺开（WebGL，只在播放器显示时绘制；开启「减少动态效果」时为静止画面）。
- **淡入淡出与智能过渡**（电脑浏览器）：
  - 手动开始和继续时淡入，暂停、停止和手动换歌时淡出，拖动进度时短暂压低音量。
  - 自动换歌时不再停顿：上一首的结尾由第二个播放器接着放，同时 Emby 加载下一首。
  - 手动切歌（下一首、上一首、点队列或列表里的歌）同样交叉过渡，最长 2 秒。
  - 「自动」模式：同一张专辑的下一首无缝衔接（按每次实测的 Emby 加载时间提前交接），其他歌曲交叉过渡（默认 6 秒），片尾渐弱或静音时提前接上下一首；也可以在设置页选「交叉过渡」「无缝」或「关闭」。
- 手机与电脑使用同一张封面样本取色，专辑渐变背景不再混入继承的艺人图。
- Apple Music 式的封面和歌词：
  - 当前行发光，其余行按距离模糊，滚动平滑。
  - 双语 LRC 歌词按组显示。
  - 鼠标指到某一行会显示它的时间，点击即跳转。
  - Emby 自己的歌词需要 Emby Premiere。没有 Premiere 时，插件自己读取歌曲旁边的 `.lrc` 文件或歌曲里的歌词标签（FLAC、MP3、M4A、OGG）来显示，都没有时可以从网易云音乐下载（会把歌名和歌手发给网易云），样式、滚动和点击跳转都一样；Emby 有歌词时仍用 Emby 的。可在设置里关掉。
- 在播放条或专辑页和播放器之间切换时，封面会飞过去。
- 开关歌词或播放队列时，电脑端封面、进度条和按钮随面板一起滑到新位置。
- 电脑端底部播放条是一块圆角毛玻璃：左边曲目，中间播放控制和带前后时间的细进度条（颜色取自专辑封面），右边随机、循环、音量和队列。

### 媒体库

<p align="center"><img src="docs/images/anim-library.avif" width="100%" alt="电影库：卡片随指针倾斜；点「推荐」，标签栏的选中块滑过去，内容滑入；再点回「影片」"></p>
<p align="center"><sub>电影库：卡片随指针倾斜；切换标签时选中块滑过去，内容按方向滑入</sub></p>
<p align="center">
  <img src="docs/images/library.jpg" width="49%" alt="电影库：顶部标签和右侧拼音字母索引">
  <img src="docs/images/library-tv.jpg" width="49%" alt="动画库">
</p>
<p align="center"><sub>电影库（右侧是拼音字母索引） · 动画库</sub></p>
<p align="center">
  <img src="docs/images/library-music.jpg" width="49%" alt="音乐库的专辑">
  <img src="docs/images/folder-tabs.jpg" width="49%" alt="按文件夹分类：原神原声按地区、版本分标签">
</p>
<p align="center"><sub>音乐库 · 按文件夹分类：原神原声按地区、版本、角色分成标签</sub></p>

| 媒体库 | 标签 |
|---|---|
| 电影 / 剧集 | 影片或节目 · 推荐 · 收藏 · **系列**（开发中） |
| 音乐 | 专辑 · **艺人**（开发中） |
| 在「按文件夹分类」里配置的音乐库 | 每个文件夹一个标签，可选一个「全部」 |

- **系列**（开发中）：数据来自 Emby 的合集。把同一系列的剧集和剧场版放进一个合集，它们就按上映顺序出现在这里，附带封面、年份、类型和简介。点击系列封面或标题进入详情、返回列表时，封面沿用普通卡片的转场。
- **艺人**（开发中）：每位艺人占一行：照片、名字、专辑数、风格、简介和专辑。
- **艺人页**（开发中）：
  - 显示照片、模糊色调背景，以及一块完整简介「关于」。
  - 还没有简介的艺人，管理员打开页面时会自动去查一次。
- **按文件夹分类**：
  - 适合按文件夹整理的音乐库，比如按版本、按地区分的游戏原声。
  - 每个标签显示一个文件夹里的专辑，按文件夹名排序（数字按大小，中文按拼音），用宽卡片展示，带前几首歌。
  - 配置的标题前缀也会在首页对应音乐库的专辑卡片中省略。
  - 配置格式见[技术文档](docs/TECHNICAL.md#folder-tabs)和下面的示例。
- **字母索引**：媒体库右侧的索引栏显示拼音首字母 A–Z，而不是汉字，而且每个字母都在（Emby 原本最多只列 27 个字）。
- **简化版本名称**：详情页的「版本」下拉框只显示第一个「 - 」之后的内容，例如 `天气之子 - 4K BluRay-Remux … - Xcat` 显示为 `4K BluRay-Remux … - Xcat`（前面的片名页面标题里已经有了）。
- 视频详情的下拉框及电脑端选项菜单与封面使用相同圆角；选中项保持浅灰底和圆点，高亮铺满菜单，不留边缘空隙。

### 搜索

<p align="center"><img src="docs/images/anim-search.avif" width="100%" alt="侧栏搜索框输入 chenli，联想出陈粒和她的专辑；回车打开搜索页"></p>
<p align="center">
  <img src="docs/images/search-suggest.jpg" width="49%" alt="侧栏搜索框输入 chenli 时的联想">
  <img src="docs/images/search.jpg" width="49%" alt="回车后的搜索页：陈粒的专辑和专辑艺人">
</p>
<p align="center"><sub>拼音搜索：侧栏输入 <code>chenli</code> 就联想出陈粒和她的专辑 · 回车打开搜索页</sub></p>

- 列出**节目、电影、专辑和专辑艺人**；专辑按标题或专辑艺人匹配，**单集和单曲只有自己的名字匹配时才出现**。搜剧名不会再把整部剧的每一集都列出来。
- **拼音**：支持全拼和首字母，`gdyg`、`guduyaogun` 都能搜到「孤独摇滚」，n 和 l 不分。
- **速度快**：标题和专辑艺人按媒体库缓存，在浏览器里匹配；缓存后一次搜索最多只发两个请求到服务器。
- 侧边栏搜索框的联想用同一套结果，按回车打开搜索页。

### 手机

> **开发中，默认关闭。** 手机显示 Emby 原版页面，外部播放器、其他播放器按钮和拼音搜索照常可用。在设置页打开「手机布局」后才是下面的样子，可以用，但还没做完。

- 仿 Emby iOS App：页面一直延伸到 Safari 的状态栏和工具栏后面；顶栏固定，页面滚动后才出现底色，右上角是搜索，底部没有导航栏；分区更紧凑，右侧是蓝色「更多」；详情页由插件画在页面顶部：剧照铺到顶栏后面并渐隐进按剧照取色的底色，徽标居中，下面是信息、蓝色「继续 16:04 / 播放」胶囊和一排小圆钮。
- 剧集页的选集横排决定播放哪一集：选中后集名、日期、白框一起更新，按钮在「继续」和「播放」之间切换。
- 详情页圆钮：已播放、收藏、其他播放器、版本、音轨、字幕（选择会带到播放），版本面板列出每个版本的大小、码率、分辨率和编码；右上 ⋯ 是 Emby 的条目菜单。往下有剧照栏，播放按钮滑出屏幕后会缩到顶栏里。媒体库的各个标签、排序和筛选收在右上 ⋯ 里；整季页是一列单集，演员页是作品网格。
- 详情页从右侧推入，旧页面留在下面；返回时回到原来的滚动位置。页面一次画好，不会先闪一下再变样；没有模糊层，也没有跟着滚动的特效。
- 音乐播放器里大封面会缩成标题旁的小封面（关闭时再放大回去）；底部是悬浮的迷你播放器；歌词和翻译字号更小，给完整句子留出空间。

下面这些不管开不开手机布局，手机上都能用：

- **安卓外部播放器**（默认关闭）：视频用手机上的 REX Player、mpv 等播放器打开，播放所选的版本，从 Emby 本来开始的位置播起，网页端的外观不变。在 Chrome 里「添加到主屏幕」后就能像 App 一样使用。
- **「其他播放器」按钮**（默认关闭）：详情页多一个按钮，用这台设备上的 PotPlayer、IINA、Infuse、VLC、mpv、MX Player、nPlayer 等打开视频，带上所选的版本和字幕。播放器列表来自 [embyLaunchPotplayer](https://github.com/bpking1/embyExternalUrl)（MIT）。
- **iPhone 真正全屏**：在 Safari 里点「分享 → 添加到主屏幕」。从主屏幕打开时，Emby 不带 Safari 的地址栏和工具栏，页面一直延伸到状态栏下面。

### 元数据：网易云音乐与 Apple Music

为音乐库提供两个元数据提供者：

- **NetEase Music**：
  - 补全艺人的简介和照片，以及专辑的简介、发行日期、厂牌和封面。
  - 匹配很严格：只认完全一致的名字或网易云记录的别名。
  - 刷新时只补空着的字段。
- **Apple Music**（iTunes 公开搜索接口）：
  - 补网易云没有的专辑发行日期、类型、厂牌和 1200px 封面。
  - 允许繁简异体字匹配，但同时要求艺人一致、年份相近。

网易云会限制查询频率。插件默认每 1.5 秒查一次，被拒后暂停一段时间，剩下的等下次刷新再补。可选的登录 Cookie 和默认关闭的「轮换来源地址」见[技术文档](docs/TECHNICAL.md#netease-cloud-music-metadata-neteasecs)。

### 加载更快

Emby 网页端每次打开都要重新确认约 110 个文件。插件把 Emby 自带的空 `serviceworker.js` 换成一个缓存：
- 重复访问时，请求数降到 7–9 个。
- 在手机网络的延迟下，页面出现时间从约 1.8 秒降到约 0.4 秒。

这项只在 HTTPS 下生效。

## 和 Emby 原版对比

同一台服务器、同一部片、同一首歌：左边是 Emby 4.9.5 自带的网页端，右边装了 BetterTheEmby。

<p align="center"><img src="docs/images/compare-home.jpg" width="100%" alt="首页对比：左边 Emby 原版，右边 BetterTheEmby"></p>
<p align="center"><img src="docs/images/compare-movie.jpg" width="100%" alt="电影详情页对比：左边 Emby 原版，右边 BetterTheEmby"></p>
<p align="center"><img src="docs/images/compare-player.jpg" width="100%" alt="音乐播放器对比：左边 Emby 原版，右边 BetterTheEmby"></p>

## 安装

1. 从 [最新 Release](https://github.com/Plantforlife/BetterTheEmby/releases/latest) 下载 `BetterTheEmby.dll`，或者按下文自己编译。
2. 放进 Emby 的插件目录 `<emby-config>/plugins/`。
3. 重启 Emby，浏览器按 Ctrl+F5 刷新。

从旧版 *Album Tint & Modern UI*（`AlbumTint.dll`）升级，见[升级说明](docs/TECHNICAL.md#upgrading-from-albumtint)。

### 启用元数据提供者

1. 打开 **控制台 → 媒体库**，编辑音乐库：
   - 在「音乐艺术家」和「音乐专辑」的元数据下载器、图片下载器里勾选 **NetEase Music**，并拖到第一位。
   - 在「音乐专辑」里再勾选 **Apple Music**，放第二位。
2. 在媒体库上选择 **刷新元数据 → 搜索缺少的元数据**，保持「替换现有图片」不勾选，这样只补缺的。
3. 某位艺人匹配错了，就在该条目上用 **识别**，从 NetEase Music 的候选里选对的那个。

## 设置

**控制台 → 高级 → BetterTheEmby**（或 插件 → BetterTheEmby → 设置）。设置按部分分成卡片，顶部可以快速跳转；保存后网页端刷新一次即生效。

<p align="center">
  <img src="docs/images/settings.jpg" width="49%" alt="设置页：外观和音乐">
  <img src="docs/images/settings-more.jpg" width="49%" alt="设置页：媒体库、播放、搜索和网易云">
</p>
<p align="center"><sub>设置页：每个部分一张卡片</sub></p>

| 分组 | 设置项 |
|---|---|
| 外观 | 现代外观 · 手机布局（默认关闭） · 网页缓存 |
| 音乐 | 专辑配色与歌词 · 背景胶片颗粒（20） · 音乐淡入淡出与智能过渡 · 歌曲间过渡（自动、交叉过渡、无缝、关闭） · 交叉过渡时长（6 秒） |
| 媒体库 | 精简标签 · 「系列」标签 · 「艺人」标签 · 按文件夹分类（JSON） · 简化版本名称 |
| 播放 | 安卓上用外部播放器（默认关闭） · 外部播放器的包名 · 「其他播放器」按钮（默认关闭） |
| 搜索 | 按标题搜索 · 拼音搜索 · 拼音字母索引 |
| 网易云 | 查询间隔 · 轮换来源地址（默认关闭）· Cookie（可选） |

全部设置项和默认值见[技术文档](docs/TECHNICAL.md#settings)。

### 按文件夹分类的示例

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
      { "folder": "角色OST", "tab": "闪耀的群星" },
      { "folder": "主题OST", "tab": "珍珠之歌" },
      { "folder": "EP", "tab": "EP" }
    ]
  }
]
```

各字段的含义：
- `library`：媒体库名，也可以写成 `/正则/`。
- `shelves`：库根目录下的文件夹，以及显示它的标签名。
- `allTab`：可选，额外加一个「全部」标签。
- `hide`：可选，名字匹配这个正则的专辑不显示。
- `stripPrefix`：可选，所有专辑标题共有的前缀，在文件夹标签和首页对应音乐库的专辑卡片中省略，不改动专辑元数据。

## 编译

需要 .NET SDK（10.0；插件本身是 netstandard2.0），以及可选的 Node.js（用来精简网页文件）。

```bash
# 从 Emby 服务器（容器里的 /system 目录）复制
# MediaBrowser.Common.dll、MediaBrowser.Controller.dll、MediaBrowser.Model.dll 到 ./ref/
npm ci                      # 可选：装上 esbuild 后，编译时自动精简网页文件；不装就原样打包
dotnet build -c Release     # 开发版：版本号第四位是 1000 + 提交数
dotnet build -c Release -p:BteRelease=true   # 正式版：版本号就是 csproj 里写的
dotnet test tests/BetterTheEmby.Tests        # 单元测试
# 输出：bin/Release/netstandard2.0/BetterTheEmby.dll
```

- `ref/` 里的 Emby 程序集属于 Emby，只用于编译，不包含在本仓库中。
- `web/src/modernui/` 里是现代外观的脚本和样式，按功能拆成多个文件，编译时按文件名顺序拼成 `modernui.js` 和 `modernui.css`（这些文件是同一个脚本的片段，不能单独运行）。
- GitHub Actions 会在每次推送时编译并跑测试；推送 `v1.2.3` 这样的标签时，按正式版编译，并建一个附带 DLL 的草稿 Release。
- 冒烟测试：`EMBY_URL=… EMBY_USER_ID=… EMBY_TOKEN=… npm run smoke`，用本机的 Edge（或 `BROWSER_CHANNEL=chrome`）打开服务器，检查插件脚本、各页面、插件接口和首页静止时的占用。

## 关闭与卸载

- **对所有人关闭**：在设置页里关掉对应功能。
- **只在某个浏览器里关闭**：在开发者工具控制台运行 `ModernUI.disable()` / `ModernUI.enable()`、`AlbumTint.disable()` / `AlbumTint.enable()`。
- **卸载**：控制台 → 插件 → BetterTheEmby → 卸载。注入的内容立即移除，浏览器缓存也会清掉，刷新页面即可。手动删除 DLL 的做法见[技术文档](docs/TECHNICAL.md#turn-off--uninstall)。

## 目录结构

```
BetterTheEmby.csproj   插件工程（netstandard2.0）
Plugin.cs              插件入口和设置项
WebInjector.cs         启动和保存设置时注入网页资源，卸载时撤销
NetEase.cs             网易云音乐元数据 / 图片提供者
AppleMusic.cs          Apple Music 专辑提供者（iTunes 搜索接口）
Lyrics.cs              插件自带歌词的接口（.lrc、歌词标签、网易云）
LyricsReader.cs        读取 .lrc 和 FLAC/MP3/M4A/OGG 歌词标签、解析 LRC
SettingsService.cs     登录后才给的设置（按文件夹分类）
web/src/modernui/      现代外观：横幅、背景、动画、媒体库标签、搜索、字母索引、手机布局（脚本和样式，编译时拼接）
web/albumtint.js       专辑配色、封面、歌词、播放器转场、流动背景、音乐淡入淡出
web/serviceworker.js   网页端缓存
web/pinyin.js          汉字拼音表（按需加载）
web/config.html|.js    设置页
docs/TECHNICAL.md      实现细节（英文）
docs/images/           本文的截图
tests/                 单元测试（xunit）
tools/smoke.mjs        冒烟测试
.github/workflows/     自动编译、测试和草稿 Release
```

## 已知限制

- 手机布局、音乐库的艺人页和「系列」标签还在开发中（见[完成情况](#1042-的完成情况)），电脑端其余部分已经完成。
- 音乐淡入淡出与过渡只在电脑浏览器里生效：iOS 的 Safari 和安卓浏览器在后台可能停掉 Web Audio。转码和 HLS 的音频只有淡入淡出，没有歌曲间过渡。
- iPhone 的 Safari 里侧滑返回后页面会卡住几秒；不装插件的 Emby 网页端也一样。
- 只在 Emby 4.9.5.0 和 4.10.2.0 的网页端上测过（4.11 测试版也试过），其他版本的类名可能有变化。
- 只作用于 Emby 自带的网页端（浏览器，以及直接打开服务器网页的客户端），不影响 Emby 官方的原生 App。
- 歌词模糊、页面模糊背景和播放器流动背景会用到 GPU，很老的显卡上可能掉帧。
- 部分细节依赖较新的 CSS（`@starting-style`、`:has()`），旧浏览器上只是没有动画。
- 网易云和 Apple 的网页接口不是官方 API，以后可能会变。

## 许可

[MIT](LICENSE)。本项目与 Emby、网易云音乐、Apple 均无关联。截图来自作者自己的媒体库，其中的影视和专辑归各自的版权方所有。
