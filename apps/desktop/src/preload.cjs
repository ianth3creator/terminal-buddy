// The only bridge between the widget page and Electron: sessions in; resize and close out.
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("tbWidget", {
  onSessions: (cb) => {
    ipcRenderer.on("sessions", (_event, sessions) => cb(sessions));
    ipcRenderer.send("ready");
  },
  resize: (height) => ipcRenderer.send("resize", Number(height)),
  close: () => ipcRenderer.send("close"),
});
