// RehabRoom for Windows. A thin shell around the same web app (../web): it serves the bundled files on a private
// local address (so the app runs in a secure context and works offline), allows the camera and microphone for
// itself only, and keeps the window where you left it.
'use strict';
const { app, BrowserWindow, Menu, shell, session, dialog } = require('electron');
const http = require('http');
const fs = require('fs');
const path = require('path');

const WEB = app.isPackaged ? path.join(process.resourcesPath, 'web') : path.join(__dirname, '..', 'web');
const TYPES = {
    '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json',
    '.png': 'image/png', '.ico': 'image/x-icon', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8'
};

let server = null;
let origin = '';
let win = null;

function handler(req, res) {
    try {
        let rel = decodeURIComponent((req.url || '/').split('?')[0].split('#')[0]);
        if (rel.endsWith('/')) rel += 'index.html';
        const file = path.normalize(path.join(WEB, rel));
        if (file !== WEB && !file.startsWith(WEB + path.sep)) { res.writeHead(403); return res.end(); }
        fs.readFile(file, (err, data) => {
            if (err) { res.writeHead(404, { 'Content-Type': 'text/plain' }); return res.end('Not found'); }
            res.writeHead(200, { 'Content-Type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
            res.end(data);
        });
    } catch (e) { res.writeHead(400); res.end(); }
}

function listen(port) {
    return new Promise((resolve, reject) => {
        const s = http.createServer(handler);
        s.once('error', reject);
        s.listen(port, '127.0.0.1', () => { s.removeListener('error', reject); resolve(s); });
    });
}

// A fixed port keeps the app's saved settings (they belong to the address) the same between launches;
// if something else is using it, fall back to any free port.
async function startServer() {
    try { server = await listen(47831); } catch (e) { if (e.code !== 'EADDRINUSE') throw e; server = await listen(0); }
    origin = `http://127.0.0.1:${server.address().port}`;
}

/* window position and size */
const stateFile = () => path.join(app.getPath('userData'), 'window.json');
function loadState() { try { return JSON.parse(fs.readFileSync(stateFile(), 'utf8')); } catch (e) { return {}; } }
function saveState() {
    if (!win || win.isDestroyed()) return;
    try { fs.writeFileSync(stateFile(), JSON.stringify({ ...win.getNormalBounds(), max: win.isMaximized() })); } catch (e) { /* ignore */ }
}

// Quick exit (Esc twice) moves this window to a neutral page. It is the only place the window itself may go.
const isExitPage = url => { try { return new URL(url).hostname.endsWith('wikipedia.org'); } catch (e) { return false; } };
const isOurs = url => { try { return new URL(url).origin === origin; } catch (e) { return false; } };

function createWindow() {
    const st = loadState();
    win = new BrowserWindow({
        width: st.width || 1180, height: st.height || 780, x: st.x, y: st.y,
        minWidth: 360, minHeight: 560,
        backgroundColor: '#e4e9f1',
        title: 'RehabRoom',
        icon: path.join(__dirname, 'build', 'icon.ico'),
        autoHideMenuBar: true,
        show: false,
        webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false, backgroundThrottling: false }
    });
    if (st.max) win.maximize();
    win.once('ready-to-show', () => win.show());
    win.on('close', saveState);
    win.loadURL(`${origin}/index.html`);

    // Links that leave the app (the RehabVerve site, WhatsApp, phone numbers) open in the normal browser.
    win.webContents.setWindowOpenHandler(({ url }) => {
        if (/^(https?:|tel:|mailto:)/.test(url) && !isOurs(url)) shell.openExternal(url);
        return { action: 'deny' };
    });
    win.webContents.on('will-navigate', (e, url) => {
        if (isOurs(url) || isExitPage(url)) return;
        e.preventDefault();
        if (/^(https?:|tel:|mailto:)/.test(url)) shell.openExternal(url);
    });
}

function setupPermissions() {
    const allowed = new Set(['media', 'audioCapture', 'videoCapture', 'fullscreen', 'notifications', 'speaker-selection', 'clipboard-sanitized-write']);
    const ses = session.defaultSession;
    ses.setPermissionRequestHandler((wc, permission, cb, details) => cb(allowed.has(permission) && isOurs((details && details.requestingUrl) || wc.getURL())));
    ses.setPermissionCheckHandler((wc, permission, requestingOrigin) => allowed.has(permission) && (!requestingOrigin || isOurs(requestingOrigin)));
}

if (!app.requestSingleInstanceLock()) {
    app.quit();
} else {
    app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
    app.setAppUserModelId('ng.com.rehabverve.rehabroom');
    app.whenReady().then(async () => {
        Menu.setApplicationMenu(null);
        try { await startServer(); } catch (e) { dialog.showErrorBox('RehabRoom', `RehabRoom could not start.\n\n${e && e.message ? e.message : e}`); return app.quit(); }
        setupPermissions();
        createWindow();
        app.on('activate', () => { if (!BrowserWindow.getAllWindows().length) createWindow(); });
    });
    app.on('window-all-closed', () => { if (server) server.close(); app.quit(); });
}
