#!/usr/bin/env node
// `npx terminal-buddy-widget` (or `tb widget`): start the Electron widget and return the terminal.
const { spawn } = require("node:child_process");
const path = require("node:path");
const electron = require("electron"); // path to the Electron binary
const child = spawn(electron, [path.join(__dirname, "..")], { detached: true, stdio: "ignore", windowsHide: false });
child.unref();
