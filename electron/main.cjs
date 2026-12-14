const { app, BrowserWindow, ipcMain, screen, session } = require('electron');
const path = require('path');
const http = require('http');
const fs = require('fs');

let mainWin = null;
let floatingWin = null;
let staticServer = null;
let alwaysOnTopState = true;
let isCompactState = true;
let topmostReassertTimer = null;

const MIME_MAP = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.wasm': 'application/wasm',
  '.task': 'application/octet-stream',
  '.tflite': 'application/octet-stream',
};

function startLocalDistServer() {
  return new Promise((resolve) => {
    const distDir = path.join(__dirname, '..', 'dist');
    const server = http.createServer((req, res) => {
      const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
      let filePath = path.join(distDir, urlPath === '/' ? 'index.html' : urlPath);
      if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        filePath = path.join(distDir, 'index.html');
      }
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME_MAP[ext] || 'application/octet-stream' });
      fs.createReadStream(filePath).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      staticServer = server;
      resolve(`http://127.0.0.1:${addr.port}`);
    });
  });
}

async function createMainWindow() {
  session.defaultSession.setPermissionRequestHandler((_wc, permission, callback) => {
    if (permission === 'media' || permission === 'mediaKeySystem') {
      callback(true);
      return;
    }
    callback(true);
  });

  const targetUrl = process.env.FACEFX_URL || (await startLocalDistServer());

  mainWin = new BrowserWindow({
    width: 1360,
    height: 860,
    title: 'FaceFX Studio Desktop',
    backgroundColor: '#09090f',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false,
    },
  });

  await mainWin.loadURL(targetUrl);

  mainWin.on('closed', () => {
    mainWin = null;
    if (floatingWin && !floatingWin.isDestroyed()) {
      floatingWin.close();
    }
  });
}

function createFloatingWindow() {
  if (floatingWin && !floatingWin.isDestroyed()) {
    floatingWin.show();
    floatingWin.setAlwaysOnTop(alwaysOnTopState, 'screen-saver');
    return true;
  }

  const display = screen.getPrimaryDisplay().workArea;
  const w = isCompactState ? 360 : 540;
  const h = isCompactState ? 275 : 395;
  const x = Math.max(display.x + 16, display.x + display.width - w - 24);
  const y = Math.max(display.y + 16, display.y + display.height - h - 24);

  floatingWin = new BrowserWindow({
    width: w,
    height: h,
    minWidth: 260,
    minHeight: 195,
    x,
    y,
    frame: false,
    alwaysOnTop: alwaysOnTopState,
    resizable: true,
    movable: true,
    skipTaskbar: false,
    backgroundColor: '#09090f',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false,
    },
  });

  floatingWin.setAlwaysOnTop(alwaysOnTopState, 'screen-saver');
  floatingWin.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  void floatingWin.loadFile(path.join(__dirname, 'floating.html'));

  // On Windows, full-screen Chrome/ChatGPT/YouTube promotes its own HWND_TOPMOST window.
  // Periodically re-assert screen-saver topmost + moveTop() without stealing keyboard focus.
  if (topmostReassertTimer) clearInterval(topmostReassertTimer);
  topmostReassertTimer = setInterval(() => {
    if (
      alwaysOnTopState &&
      floatingWin &&
      !floatingWin.isDestroyed() &&
      floatingWin.isVisible() &&
      !floatingWin.isMinimized()
    ) {
      floatingWin.setAlwaysOnTop(true, 'screen-saver');
      floatingWin.moveTop();
    }
  }, 750);

  floatingWin.on('closed', () => {
    if (topmostReassertTimer) {
      clearInterval(topmostReassertTimer);
      topmostReassertTimer = null;
    }
    floatingWin = null;
    if (mainWin && !mainWin.isDestroyed()) {
      mainWin.webContents.send('facefx:floating-closed');
    }
  });
  return true;
}

ipcMain.handle('facefx:open-floating', () => createFloatingWindow());

ipcMain.handle('facefx:close-floating', () => {
  if (floatingWin && !floatingWin.isDestroyed()) {
    floatingWin.close();
  }
});

ipcMain.handle('facefx:minimize-floating', () => {
  if (floatingWin && !floatingWin.isDestroyed()) {
    floatingWin.minimize();
  }
});

ipcMain.handle('facefx:set-always-on-top', (_ev, enabled) => {
  alwaysOnTopState = Boolean(enabled);
  if (floatingWin && !floatingWin.isDestroyed()) {
    floatingWin.setAlwaysOnTop(alwaysOnTopState, 'screen-saver');
    if (alwaysOnTopState) floatingWin.moveTop();
  }
  return alwaysOnTopState;
});

ipcMain.handle('facefx:set-compact', (_ev, compact) => {
  isCompactState = Boolean(compact);
  if (floatingWin && !floatingWin.isDestroyed()) {
    const w = isCompactState ? 360 : 540;
    const h = isCompactState ? 275 : 395;
    floatingWin.setSize(w, h, true);
  }
});

ipcMain.handle('facefx:snap-corner', (_ev, corner) => {
  if (!floatingWin || floatingWin.isDestroyed()) return;
  const display = screen.getPrimaryDisplay().workArea;
  const [w, h] = floatingWin.getSize();
  const pad = 20;
  const x = corner.endsWith('right') ? display.x + display.width - w - pad : display.x + pad;
  const y = corner.startsWith('bottom') ? display.y + display.height - h - pad : display.y + pad;
  floatingWin.setPosition(x, y, true);
});

ipcMain.on('facefx:push-frame', (_ev, dataUrl) => {
  if (floatingWin && !floatingWin.isDestroyed()) {
    floatingWin.webContents.send('facefx:frame', dataUrl);
  }
});

ipcMain.on('facefx:push-state', (_ev, state) => {
  if (floatingWin && !floatingWin.isDestroyed()) {
    floatingWin.webContents.send('facefx:state', state);
  }
});

ipcMain.on('facefx:control', (_ev, action) => {
  if (mainWin && !mainWin.isDestroyed()) {
    mainWin.webContents.send('facefx:control', action);
  }
});

app.whenReady().then(async () => {
  await createMainWindow();

  if (process.argv.includes('--verify-topmost')) {
    try {
      const opened = createFloatingWindow();
      const fullWin = new BrowserWindow({
        width: 1280,
        height: 800,
        fullscreen: true,
        title: 'Simulated Full-Screen Chrome (ChatGPT)',
      });
      await fullWin.loadURL('data:text/html,<body style="background:#111;color:#fff;font-family:sans-serif;padding:40px"><h1>Simulated Full-Screen Chrome / ChatGPT</h1></body>');
      fullWin.focus();
      mainWin.minimize();

      await new Promise((r) => setTimeout(r, 1200));

      const hasDesktopBridge = await mainWin.webContents.executeJavaScript(
        'Boolean(window.facefxDesktop && window.facefxDesktop.isDesktop)'
      );
      const report = {
        floatingOpened: Boolean(opened),
        floatingVisible: Boolean(floatingWin && floatingWin.isVisible()),
        floatingAlwaysOnTop: Boolean(floatingWin && floatingWin.isAlwaysOnTop()),
        floatingMinimized: Boolean(floatingWin && floatingWin.isMinimized()),
        mainMinimized: Boolean(mainWin && mainWin.isMinimized()),
        fullScreenAppActive: Boolean(fullWin.isFullScreen()),
        desktopBridgeReady: Boolean(hasDesktopBridge),
      };
      console.log('FACEFX_ELECTRON_TOPMOST_VERIFY:', JSON.stringify(report));
      if (!report.floatingOpened || !report.floatingVisible || !report.floatingAlwaysOnTop || !report.fullScreenAppActive || !report.desktopBridgeReady) {
        process.exitCode = 1;
      }
      fullWin.close();
      app.quit();
    } catch (err) {
      console.error('FACEFX_ELECTRON_TOPMOST_VERIFY_ERROR:', err);
      process.exit(1);
    }
  }
});

app.on('window-all-closed', () => {
  if (staticServer) {
    try {
      staticServer.close();
    } catch {
      // ignore
    }
  }
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
