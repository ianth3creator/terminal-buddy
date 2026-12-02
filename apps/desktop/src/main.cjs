// Terminal Buddy desktop widget: a small always-on-top glass window showing the current tb run.
const { app, BrowserWindow, ipcMain, net, protocol, screen } = require("electron");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

const HOME = process.env.TB_HOME || path.join(os.homedir(), ".terminal-buddy");
const SESSION_FILE = path.join(HOME, "session.json");
const PLACE_FILE = path.join(HOME, "widget.json");
const SIZE = { width: 380, height: 150 };

// The widget page: bundled next to this app, or the web build in the repo.
const WEB = [path.join(__dirname, "../web"), path.join(__dirname, "../../web/dist")].find((d) =>
  fs.existsSync(path.join(d, "widget.html")),
);

protocol.registerSchemesAsPrivileged([{ scheme: "tb", privileges: { standard: true, secure: true, supportFetchAPI: true } }]);

if (!app.requestSingleInstanceLock()) app.quit();

/** The running tb session, if its process is still alive. */
function readSession() {
  try {
    const s = JSON.parse(fs.readFileSync(SESSION_FILE, "utf8"));
    process.kill(s.pid, 0); // throws if that tb is gone (e.g. its window was closed hard)
    return { port: s.port, token: s.token };
  } catch {
    return null;
  }
}

function savedPlace() {
  try {
    const p = JSON.parse(fs.readFileSync(PLACE_FILE, "utf8"));
    // Only reuse it if it's still on a connected screen.
    const onScreen = screen.getAllDisplays().some((d) => {
      const a = d.workArea;
      return p.x >= a.x && p.y >= a.y && p.x + 40 <= a.x + a.width && p.y + 40 <= a.y + a.height;
    });
    return onScreen ? p : null;
  } catch {
    return null;
  }
}

/** Windows 11 22H2+ can draw real acrylic glass behind a window. */
function supportsAcrylic() {
  if (process.platform !== "win32") return false;
  const build = Number(os.release().split(".")[2] || 0);
  return build >= 22621;
}

let win = null;

function createWindow() {
  const acrylic = supportsAcrylic();
  const area = screen.getPrimaryDisplay().workArea;
  const place = savedPlace() ?? { x: area.x + area.width - SIZE.width - 24, y: area.y + area.height - SIZE.height - 24 };

  win = new BrowserWindow({
    ...SIZE,
    ...place,
    frame: false,
    resizable: false,
    maximizable: false,
    fullscreenable: false,
    alwaysOnTop: true,
    title: "Terminal Buddy",
    show: false,
    ...(acrylic ? { backgroundMaterial: "acrylic", backgroundColor: "#00000000" } : { transparent: true, backgroundColor: "#00000000" }),
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
    },
  });
  win.setAlwaysOnTop(true, "floating");

  // Locked down: no navigation away, no new windows.
  win.webContents.on("will-navigate", (e) => e.preventDefault());
  win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));

  const url = process.env.TB_WIDGET_URL || "tb://app/widget.html";
  win.loadURL(`${url}?mode=${acrylic ? "acrylic" : "css"}`);
  win.once("ready-to-show", () => win.showInactive());

  let saveTimer = null;
  win.on("moved", () => {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      try {
        fs.mkdirSync(HOME, { recursive: true });
        const [x, y] = win.getPosition();
        fs.writeFileSync(PLACE_FILE, JSON.stringify({ x, y }));
      } catch {
        /* not important */
      }
    }, 400);
  });
  win.on("closed", () => (win = null));
}

app.whenReady().then(() => {
  protocol.handle("tb", (req) => {
    if (!WEB) return new Response("Widget files are missing.", { status: 500 });
    const { pathname } = new URL(req.url);
    const file = path.normalize(path.join(WEB, decodeURIComponent(pathname)));
    if (!file.startsWith(path.normalize(WEB + path.sep))) return new Response("Forbidden", { status: 403 });
    return net.fetch(pathToFileURL(file).toString());
  });

  createWindow();

  // Tell the page whenever the tb session appears, changes or ends.
  let last = "unset";
  const push = () => {
    const s = readSession();
    const key = JSON.stringify(s);
    if (key !== last && win) {
      last = key;
      win.webContents.send("session", s);
    }
  };
  ipcMain.on("ready", () => {
    last = "unset";
    push();
  });
  setInterval(push, 1500);
  ipcMain.on("close", () => app.quit());
});

app.on("second-instance", () => {
  if (win) win.showInactive();
});
app.on("window-all-closed", () => app.quit());
