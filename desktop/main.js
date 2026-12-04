// Application de bureau BANI+ : lance l'API Express en arrière-plan puis ouvre l'interface dans une fenêtre.
const { app, BrowserWindow, dialog, shell, Menu } = require('electron');
const { fork } = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');

const PORT = 4010;
let server = null;
let win = null;

const resources = app.isPackaged ? process.resourcesPath : path.join(__dirname, '..');
const serverEntry = path.join(resources, 'server', 'src', 'index.js');

/** Crée le fichier de configuration à la première ouverture (dans le profil de l'utilisateur). */
function ensureEnv() {
  const dir = app.getPath('userData');
  const file = path.join(dir, '.env');
  if (!fs.existsSync(file)) {
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(file, [
      `PORT=${PORT}`, 'NODE_ENV=production', `CLIENT_ORIGIN=http://localhost:${PORT}`,
      'DB_HOST=127.0.0.1', 'DB_PORT=3306', 'DB_USER=root', 'DB_PASSWORD=', 'DB_NAME=bani_plus',
      `JWT_SECRET=${crypto.randomBytes(48).toString('hex')}`, 'TOKEN_TTL_HOURS=8', 'MAX_FAILED_LOGINS=5', 'LOCK_MINUTES=15', '',
    ].join('\n'));
  }
  return { dir, file };
}

function waitForApi(retries = 40) {
  return new Promise((resolve, reject) => {
    const tick = (n) => {
      http.get({ host: '127.0.0.1', port: PORT, path: '/api/health', timeout: 1500 }, (res) => {
        res.resume();
        // 200 = tout va bien ; 503 = API démarrée mais base injoignable (on ouvre quand même pour afficher l'erreur claire)
        res.statusCode === 200 || res.statusCode === 503 ? resolve(res.statusCode) : retry(n);
      }).on('error', () => retry(n));
    };
    const retry = (n) => (n <= 0 ? reject(new Error('Le serveur ne répond pas')) : setTimeout(() => tick(n - 1), 500));
    tick(retries);
  });
}

async function start() {
  const { dir, file } = ensureEnv();
  server = fork(serverEntry, [], {
    cwd: dir, // dotenv lit le .env du profil utilisateur
    env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
    stdio: 'ignore',
  });
  server.on('exit', (code) => { if (code && win) dialog.showErrorBox('BANI+', `Le serveur s'est arrêté (code ${code}). Vérifiez ${file}.`); });

  let status;
  try { status = await waitForApi(); } catch (e) {
    dialog.showErrorBox('BANI+', `Impossible de démarrer le serveur.\n\nConfiguration : ${file}`);
    return app.quit();
  }
  if (status === 503) {
    dialog.showMessageBox({ type: 'warning', title: 'BANI+', message: 'Base de données injoignable',
      detail: `Vérifiez que MariaDB / MySQL est démarré, puis les paramètres dans :\n${file}\n\nRedémarrez ensuite BANI+.` });
  }

  Menu.setApplicationMenu(null);
  win = new BrowserWindow({
    width: 1360, height: 860, minWidth: 380, minHeight: 600, title: 'BANI+', backgroundColor: '#0f172a',
    icon: path.join(__dirname, 'build', 'icon.ico'), autoHideMenuBar: true,
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  win.loadURL(`http://localhost:${PORT}`);
  // Liens externes dans le navigateur ; impression gérée par le navigateur intégré
  win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });
  win.on('closed', () => { win = null; });
}

// Une seule instance à la fois
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.whenReady().then(start);
}
app.on('window-all-closed', () => app.quit());
app.on('before-quit', () => { if (server) server.kill(); });
