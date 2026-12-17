// Electron wrapper (Linux / Windows / macOS). Run: npm install && npm start
const { app, BrowserWindow, ipcMain, shell, dialog } = require('electron');
const { spawn, execFile } = require('child_process');
const path = require('path');
const fs = require('fs');

/* Every project is a folder: <Documents>/Riff Lab/<name>/{project.riff-lab.json, media/...} */
const PROJECT_FILE = 'project.riff-lab.json';
const root = () => path.join(app.getPath('documents'), 'Riff Lab');

function createWindow() {
  const win = new BrowserWindow({
    width: 1400, height: 900, backgroundColor: '#12141a', autoHideMenuBar: true,
    icon: path.join(__dirname, 'build', 'icon.png'),
    webPreferences: { contextIsolation: true, preload: path.join(__dirname, 'preload.js') },
  });
  // links (About, manual) open in the system browser or mail app, never inside the app window
  const external = (url) => /^(https?|mailto):/i.test(url);
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (external(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => {
    if (url.startsWith('file:')) return;
    e.preventDefault();
    if (external(url)) shell.openExternal(url);
  });
  win.loadFile('index.html');
}

ipcMain.handle('app:info', () => ({ version: app.getVersion(), electron: process.versions.electron, platform: process.platform }));

const within = (base, p) => {
  const rel = path.relative(base, path.resolve(p));
  return !!rel && !rel.startsWith('..') && !path.isAbsolute(rel);
};
const safeName = (n) => String(n || '').replace(/[^\p{L}\p{N}\-_ ().]+/gu, '').replace(/^\.+/, '').trim().slice(0, 80) || 'Untitled';
// a project dir must be a direct child of the Riff Lab folder
const projectDir = (dir) => {
  const d = path.resolve(String(dir));
  if (path.dirname(d) !== root()) throw new Error('Not a project folder');
  return d;
};
function newProjectDir(name) {
  fs.mkdirSync(root(), { recursive: true });
  const base = safeName(name);
  let d = path.join(root(), base), i = 2;
  while (fs.existsSync(d)) d = path.join(root(), `${base} ${i++}`);
  fs.mkdirSync(path.join(d, 'media'), { recursive: true });
  return d;
}
const mediaStats = (d) => {
  let count = 0, bytes = 0;
  try {
    for (const f of fs.readdirSync(path.join(d, 'media'))) { count++; bytes += fs.statSync(path.join(d, 'media', f)).size; }
  } catch (e) { /* no media yet */ }
  return { count, bytes };
};

ipcMain.handle('project:root', () => { fs.mkdirSync(root(), { recursive: true }); return root(); });

ipcMain.handle('project:list', () => {
  let out = [];
  try {
    out = fs.readdirSync(root(), { withFileTypes: true })
      .filter((e) => e.isDirectory() && fs.existsSync(path.join(root(), e.name, PROJECT_FILE)))
      .map((e) => {
        const d = path.join(root(), e.name);
        return { dir: d, name: e.name, modified: fs.statSync(path.join(d, PROJECT_FILE)).mtimeMs, media: mediaStats(d) };
      });
  } catch (e) { /* folder does not exist yet */ }
  return out.sort((a, b) => b.modified - a.modified);
});

// create a new project folder (or a copy of an existing one, media included) and write the project file
ipcMain.handle('project:saveAs', async (event, fromDir, name, text) => {
  const d = newProjectDir(name);
  if (fromDir) {
    const src = path.join(projectDir(fromDir), 'media');
    if (fs.existsSync(src)) await fs.promises.cp(src, path.join(d, 'media'), { recursive: true });
  }
  fs.writeFileSync(path.join(d, PROJECT_FILE), String(text));
  return { dir: d, name: path.basename(d) };
});

ipcMain.handle('project:write', (event, dir, text) => {
  const d = projectDir(dir);
  fs.mkdirSync(path.join(d, 'media'), { recursive: true });
  fs.writeFileSync(path.join(d, PROJECT_FILE), String(text));
  return true;
});
ipcMain.handle('project:read', (event, dir) => fs.readFileSync(path.join(projectDir(dir), PROJECT_FILE), 'utf8'));

// copy a file the user picked into <project>/media and return its project-relative path
ipcMain.handle('project:addMedia', async (event, dir, src) => {
  const media = path.join(projectDir(dir), 'media');
  fs.mkdirSync(media, { recursive: true });
  src = path.resolve(String(src));
  if (within(media, src)) return 'media/' + path.relative(media, src);
  const ext = path.extname(src), base = path.basename(src, ext);
  let dest = path.join(media, base + ext), i = 2;
  while (fs.existsSync(dest)) dest = path.join(media, `${base} (${i++})${ext}`);
  await fs.promises.copyFile(src, dest);
  return 'media/' + path.basename(dest);
});
ipcMain.handle('project:readMedia', (event, dir, rel) => {
  const d = projectDir(dir), full = path.resolve(d, String(rel));
  if (!within(path.join(d, 'media'), full)) throw new Error('Not allowed');
  return fs.promises.readFile(full);
});

// native "open file" for projects saved elsewhere (older versions saved a loose .json)
ipcMain.handle('project:openFile', async (event) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  const r = await dialog.showOpenDialog(win, {
    defaultPath: app.getPath('documents'), properties: ['openFile'],
    filters: [{ name: 'Riff Lab project', extensions: ['json'] }],
  });
  if (r.canceled || !r.filePaths[0]) return null;
  const p = r.filePaths[0];
  const text = fs.readFileSync(p, 'utf8');
  if (path.basename(p) === PROJECT_FILE && path.dirname(path.dirname(p)) === root()) return { text, dir: path.dirname(p) };
  return { text, legacyName: path.basename(p).replace(/(\.riff-lab)?\.json$/i, '') };
});
ipcMain.handle('project:reveal', (event, dir) => shell.openPath(dir ? projectDir(dir) : root()));

/* ---------- downloader: thin wrapper around the yt-dlp command line tool ---------- */
const run = (cmd, args) => new Promise((resolve) => {
  execFile(cmd, args, { timeout: 8000, windowsHide: true }, (err, stdout) => resolve(err ? null : String(stdout).trim().split('\n')[0]));
});

/* The Windows build carries its own yt-dlp.exe and ffmpeg.exe (resources/bin), so nothing has to be installed.
   yt-dlp is copied to the user data folder first, so that it can update itself (sites change often). */
const bundled = process.platform === 'win32' && app.isPackaged;
const binDir = () => path.join(process.resourcesPath, 'bin');
function ytdlpCmd() {
  if (!bundled) return 'yt-dlp';
  const src = path.join(binDir(), 'yt-dlp.exe');
  const dest = path.join(app.getPath('userData'), 'bin', 'yt-dlp.exe');
  try {
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    if (!fs.existsSync(dest) || fs.statSync(src).mtimeMs > fs.statSync(dest).mtimeMs) fs.copyFileSync(src, dest);
  } catch (e) { return src; }
  return dest;
}
const ffmpegCmd = () => (bundled ? path.join(binDir(), 'ffmpeg.exe') : 'ffmpeg');

const INSTALL_HINT = { linux: 'sudo dnf install yt-dlp ffmpeg-free', win32: 'winget install yt-dlp.yt-dlp Gyan.FFmpeg', darwin: 'brew install yt-dlp ffmpeg' };
const installHint = () => INSTALL_HINT[process.platform] || 'install yt-dlp and ffmpeg';

ipcMain.handle('yt:check', async () => ({
  ytdlp: await run(ytdlpCmd(), ['--version']),
  ffmpeg: !!(await run(ffmpegCmd(), ['-version'])),
  hint: installHint(),
  canUpdate: bundled,
}));

ipcMain.handle('yt:update', () => new Promise((resolve) => {
  if (!bundled) return resolve({ error: 'yt-dlp comes from your system here, update it with your package manager (' + installHint() + ').' });
  execFile(ytdlpCmd(), ['-U'], { timeout: 120000, windowsHide: true }, (err, stdout, stderr) => {
    resolve(err ? { error: String(stderr || err.message).trim().split('\n').pop() } : { output: String(stdout).trim() });
  });
}));

ipcMain.handle('yt:download', (event, opts) => new Promise((resolve) => {
  const url = String((opts && opts.url) || '').trim();
  if (!/^https?:\/\/\S+$/i.test(url)) return resolve({ error: 'Enter a link that starts with http:// or https://' });
  let dir;
  try { dir = path.join(projectDir(opts.dir), 'media'); } catch (e) { return resolve({ error: 'No project folder' }); }
  fs.mkdirSync(dir, { recursive: true });
  const height = [360, 480, 720, 1080].includes(+opts.height) ? +opts.height : 720;
  const format = opts.audioOnly
    ? 'ba[ext=m4a]/ba/b'
    : `bv*[height<=${height}][ext=mp4]+ba[ext=m4a]/b[height<=${height}][ext=mp4]/bv*[height<=${height}]+ba/b[height<=${height}]/b`;
  const args = ['--no-playlist', '--restrict-filenames', '--newline', '--progress', '--no-mtime',
    '-f', format, '--merge-output-format', 'mp4', '-P', dir, '-o', '%(title).100B [%(id)s].%(ext)s',
    '--print', 'after_move:filepath', '--', url];
  const send = (line) => { if (!event.sender.isDestroyed()) event.sender.send('yt:progress', line); };
  let err = '', file = null;
  let child;
  if (bundled) args.unshift('--ffmpeg-location', binDir());
  try { child = spawn(ytdlpCmd(), args, { windowsHide: true }); } catch (e) { return resolve({ error: String(e.message) }); }
  const onData = (chunk, isErr) => {
    for (const line of String(chunk).split(/\r?\n/)) {
      if (!line) continue;
      if (!isErr && path.isAbsolute(line) && line.startsWith(dir)) file = line; else send(line);
      if (isErr) err += line + '\n';
    }
  };
  child.stdout.on('data', (c) => onData(c, false));
  child.stderr.on('data', (c) => onData(c, true));
  child.on('error', (e) => resolve({ error: e.code === 'ENOENT' ? `yt-dlp is not installed (${installHint()})` : e.message }));
  child.on('close', (code) => {
    if (code === 0 && file && fs.existsSync(file)) resolve({ path: file, rel: 'media/' + path.basename(file) });
    else resolve({ error: (err.trim().split('\n').pop() || 'Download failed') });
  });
}));

app.whenReady().then(createWindow);
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
