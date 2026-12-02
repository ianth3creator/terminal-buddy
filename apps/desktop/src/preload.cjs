// The only bridge between the widget page and Electron: session updates in, "close" out.
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("tbWidget", {
  onSession: (cb) => {
    ipcRenderer.on("session", (_event, session) => cb(session));
    ipcRenderer.send("ready");
  },
  close: () => ipcRenderer.send("close"),
});
