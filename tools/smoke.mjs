// Smoke test of an Emby server with BetterTheEmby installed, in a real browser (Edge or Chrome, headless).
//
//   EMBY_URL=http://192.168.1.2:8096 EMBY_USER_ID=… EMBY_TOKEN=… npm run smoke
//
// EMBY_TOKEN is an access token of that user (or an API key from the dashboard); nothing is written anywhere.
// BROWSER_CHANNEL picks the browser (msedge by default, or chrome). It checks that the plugin's scripts load, the
// home page, a film, an album and the settings page open without page errors, the plugin's endpoints answer, and
// how busy an idle home page keeps the browser. Exits with 1 when something fails.
import { chromium } from 'playwright-core';

const url = (process.env.EMBY_URL || '').replace(/\/+$/, '');
const userId = process.env.EMBY_USER_ID, token = process.env.EMBY_TOKEN;
if (!url || !userId || !token) { console.error('EMBY_URL, EMBY_USER_ID and EMBY_TOKEN are needed'); process.exit(2); }

const info = await (await fetch(url + '/emby/System/Info/Public')).json();
const results = [];
const check = (name, ok, detail) => { results.push({ name, ok, detail }); console.log((ok ? 'ok  ' : 'FAIL') + '  ' + name + (detail ? '  ' + detail : '')); };

const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'msedge' });
try {
    const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
    // signed in the way the web client keeps it
    await ctx.addInitScript(([server]) => {
        if (localStorage.getItem('servercredentials3')) return;
        localStorage.setItem('servercredentials3', JSON.stringify({ Servers: [server] }));
    }, [{ Id: info.Id, Name: info.ServerName, Type: 'Server', ManualAddress: url, ManualAddressOnly: true, LocalAddress: url, IsLocalServer: true,
        UserId: userId, Users: [{ UserId: userId, AccessToken: token }], DateLastAccessed: Date.now(), LastConnectionMode: 2 }]);
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push((page.url().split('#')[1] || '') + ': ' + String(e && e.message).split('\n')[0]));
    const show = item => page.evaluate(item => new Promise(res => window.require(['appRouter'], r => { (r.default || r).showItem(item); res(); })), item);
    const settle = ms => page.waitForTimeout(ms);

    await page.goto(url + '/web/index.html#!/home');
    const signedIn = await page.waitForFunction(() => window.ApiClient && ApiClient.getCurrentUserId && ApiClient.getCurrentUserId(), null, { timeout: 30000 }).then(() => true, () => false);
    check('signed in', signedIn);
    if (!signedIn) throw new Error('not signed in');
    await settle(4000);
    const loaded = await page.evaluate(() => ({ settings: !!window.BetterTheEmbySettings, modernUI: !!window.ModernUI, albumTint: !!window.AlbumTint, version: ApiClient.serverVersion && ApiClient.serverVersion() }));
    check('plugin scripts', loaded.settings && loaded.modernUI && loaded.albumTint, 'Emby ' + loaded.version);
    check('home banner', await page.evaluate(() => !!document.querySelector('.view:not(.hide) .mui-spotlight')), 'shown when the libraries have films or shows with art');

    // how busy an idle home page keeps the browser's main thread
    const cdp = await ctx.newCDPSession(page);
    await cdp.send('Performance.enable');
    const task = async () => (await cdp.send('Performance.getMetrics')).metrics.find(m => m.name === 'TaskDuration').value;
    const t0 = await task(); await settle(8000); const busy = (await task() - t0) / 8 * 100;
    check('idle home page', busy < 8, busy.toFixed(1) + '% of a core');

    const pick = await page.evaluate(async () => {
        const u = ApiClient.getCurrentUserId(), q = o => ApiClient.getItems(u, Object.assign({ Recursive: true, Limit: 1, SortBy: 'Random' }, o)).then(r => r.Items[0]);
        return { movie: await q({ IncludeItemTypes: 'Movie', ImageTypes: 'Backdrop' }), album: await q({ IncludeItemTypes: 'MusicAlbum' }), song: await q({ IncludeItemTypes: 'Audio' }) };
    });
    if (pick.movie) { await show(pick.movie); await settle(4000); check('film page', await page.evaluate(() => !!document.querySelector('.view:not(.hide) .mui-hero, .view:not(.hide) .detailPagePrimaryContainer')), pick.movie.Name); }
    if (pick.album) { await show(pick.album); await settle(4000); check('album page', true, pick.album.Name); }

    const endpoint = path => page.evaluate(p => ApiClient.getJSON(ApiClient.getUrl(p)).then(r => ({ ok: true, r }), e => ({ ok: false, r: String(e && e.status || e) })), path);
    const tabs = await endpoint('BetterTheEmby/FolderTabs');
    check('folder tabs endpoint', tabs.ok, tabs.ok ? (tabs.r.FolderTabs ? 'configured' : 'none configured') : tabs.r);
    if (pick.song) {
        const lyrics = await endpoint('BetterTheEmby/Lyrics/' + pick.song.Id);
        check('lyrics endpoint', lyrics.ok, lyrics.ok ? pick.song.Name + ': ' + (lyrics.r.Lines.length ? lyrics.r.Lines.length + ' lines from ' + lyrics.r.Source : 'none') : lyrics.r);
    }
    const admin = await page.evaluate(async () => (await ApiClient.getCurrentUser()).Policy.IsAdministrator);
    if (admin) {
        await page.evaluate(() => { location.hash = '#!/configurationpage?name=bettertheemby'; });
        check('settings page', await page.waitForSelector('#betterTheEmbyConfigPage .bte-card', { timeout: 15000 }).then(() => true, () => false));
    }
    check('no page errors', errors.length === 0, errors.slice(0, 5).join(' | '));
} catch (e) {
    check('run', false, e.message.split('\n')[0]);
} finally {
    await browser.close();
}
const failed = results.filter(r => !r.ok).length;
console.log(failed ? failed + ' failed' : 'all passed');
process.exit(failed ? 1 : 0);
