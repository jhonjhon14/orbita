const { app, BrowserWindow, shell } = require('electron');

const APP_URL = 'https://orbita-sb1r.onrender.com/';
const APP_HOST = 'orbita-sb1r.onrender.com';

function createWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 900,
    minHeight: 600,
    title: 'Órbita IA',
    backgroundColor: '#0b1020',
    autoHideMenuBar: true,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true
    }
  });

  win.webContents.setWindowOpenHandler(({ url }) => {
    try {
      const target = new URL(url);
      if (target.protocol === 'https:' && target.hostname !== APP_HOST) {
        shell.openExternal(url);
      }
    } catch (_) {}
    return { action: 'deny' };
  });

  win.webContents.on('will-navigate', (event, url) => {
    try {
      const target = new URL(url);
      if (target.hostname !== APP_HOST || target.protocol !== 'https:') {
        event.preventDefault();
        if (target.protocol === 'https:') shell.openExternal(url);
      }
    } catch (_) {
      event.preventDefault();
    }
  });

  win.loadURL(APP_URL);
}

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
