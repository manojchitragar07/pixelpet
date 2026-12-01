#!/usr/bin/env node
/**
 * Launches Electron with ELECTRON_RUN_AS_NODE stripped so `npm start` works
 * reliably even when invoked from an Electron-based IDE terminal.
 */
const { spawn } = require("node:child_process");
const path = require("node:path");
const electronBinary = require("electron");

const projectRoot = path.resolve(__dirname, "..");
const cleanEnv = { ...process.env };
delete cleanEnv.ELECTRON_RUN_AS_NODE;

const child = spawn(electronBinary, [projectRoot, ...process.argv.slice(2)], {
  stdio: "inherit",
  env: cleanEnv,
});

child.on("exit", (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal);
  } else {
    process.exit(code ?? 0);
  }
});
