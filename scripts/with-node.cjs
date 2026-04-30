#!/usr/bin/env node
/**
 * doc-scorer Node version pinner.
 *
 * 这个项目要求 Node >= 18.17.0（Next.js 14 的硬性要求）。
 * 但本机系统装了多个 Node 版本（nvm-windows / nvm），shell 当前激活的版本可能是旧的。
 * 这个 wrapper 在系统安装的 Node 中找一个 >= 18.17.0 的最高版本，用它来跑后面的命令。
 *
 * 用法（package.json 里）：
 *   "dev":   "node scripts/with-node.cjs node_modules/next/dist/bin/next dev",
 *   "build": "node scripts/with-node.cjs node_modules/next/dist/bin/next build",
 *   "start": "node scripts/with-node.cjs node_modules/next/dist/bin/next start"
 *
 * 本脚本本身用 CommonJS + Node 14 兼容语法，确保在任何系统 Node 上都能启动。
 */

"use strict";

const { spawn } = require("child_process");
const fs = require("fs");
const path = require("path");

const MIN = [18, 17, 0];

function parseVer(s) {
  const m = String(s).match(/^v?(\d+)\.(\d+)\.(\d+)/);
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}

function cmpVer(a, b) {
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] - b[i];
  return 0;
}

function isWin() {
  return process.platform === "win32";
}

function nodeBinIn(dir) {
  const bin = path.join(dir, isWin() ? "node.exe" : "node");
  return fs.existsSync(bin) ? bin : null;
}

function scanNvmDir(dir) {
  const found = [];
  if (!dir || !fs.existsSync(dir)) return found;
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch (_) {
    return found;
  }
  for (const e of entries) {
    if (!e.isDirectory()) continue;
    const ver = parseVer(e.name);
    if (!ver) continue;
    const bin = nodeBinIn(path.join(dir, e.name));
    if (bin) found.push({ bin, ver });
  }
  return found;
}

function findCompatibleNode() {
  const candidates = [];

  // 1. nvm-windows / nvm common install roots
  const nvmRoots = [
    process.env.NVM_HOME,
    process.env.NVM_DIR && path.join(process.env.NVM_DIR, "versions", "node"),
    process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, "nvm"),
    process.env.APPDATA && path.join(process.env.APPDATA, "nvm"),
    "C:\\nvm4w",
    "C:\\nvm",
    process.env.HOME && path.join(process.env.HOME, ".nvm", "versions", "node"),
  ].filter(Boolean);

  for (const root of nvmRoots) {
    candidates.push(...scanNvmDir(root));
  }

  // 2. The currently-running Node, if it qualifies (e.g. user already on a good version)
  const cur = parseVer(process.versions.node);
  if (cur && cmpVer(cur, MIN) >= 0) {
    candidates.push({ bin: process.execPath, ver: cur });
  }

  // 3. Filter to >= MIN, sort descending, take the highest
  const eligible = candidates.filter(c => cmpVer(c.ver, MIN) >= 0);
  if (eligible.length === 0) return null;
  eligible.sort((a, b) => cmpVer(b.ver, a.ver));
  return eligible[0];
}

function main() {
  const args = process.argv.slice(2);
  if (args.length === 0) {
    console.error("[doc-scorer:with-node] 没传命令。");
    console.error("用法: node scripts/with-node.cjs <node-script> [args...]");
    process.exit(2);
  }

  const node = findCompatibleNode();
  if (!node) {
    console.error("\n\x1b[31m[doc-scorer]\x1b[0m 在系统里找不到 Node >= 18.17.0。");
    console.error("Next.js 14 要求 Node >= 18.17.0。请先安装并切换：");
    console.error("  Windows (nvm-windows):  nvm install 24.14.1 && nvm use 24.14.1");
    console.error("  macOS/Linux (nvm):      nvm install 24 && nvm use 24");
    console.error("");
    process.exit(1);
  }

  const curVer = process.versions.node;
  const tgtVer = node.ver.join(".");
  if (curVer !== tgtVer) {
    console.error(
      `\x1b[2m[doc-scorer:with-node] 系统当前 Node ${curVer}，但项目要求 >= ${MIN.join(".")}。已切换到 ${tgtVer} (${node.bin})\x1b[0m`
    );
  }

  const child = spawn(node.bin, args, { stdio: "inherit", windowsHide: false });
  child.on("error", (err) => {
    console.error(`[doc-scorer:with-node] 启动失败: ${err.message}`);
    process.exit(1);
  });
  child.on("exit", (code, signal) => {
    if (signal) process.kill(process.pid, signal);
    else process.exit(code == null ? 1 : code);
  });
}

main();
