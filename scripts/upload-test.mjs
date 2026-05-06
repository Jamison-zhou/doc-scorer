// 一次性测试脚本: 登录 → 上传 docx → 轮询完成 → 打印 score_breakdown
// 用法: node scripts/upload-test.mjs <docx-path>

import fs from "node:fs";
import path from "node:path";

const BASE = process.env.BASE ?? "http://localhost:3000";
const ADMIN_EMAIL = "admin@example.com";
const ADMIN_PASSWORD = "Zjh19971228";
const DOCX_PATH = process.argv[2] ?? "samples/presales-flawed/government-CLIENT_E-2025-11.docx";

let cookieJar = "";

function rememberCookies(res) {
  const setCookies = res.headers.getSetCookie?.() ?? [];
  for (const sc of setCookies) {
    const kv = sc.split(";")[0];
    cookieJar = cookieJar
      ? cookieJar.split("; ").filter((c) => c.split("=")[0] !== kv.split("=")[0]).concat(kv).join("; ")
      : kv;
  }
}

async function get(url) {
  const res = await fetch(BASE + url, { headers: { cookie: cookieJar } });
  rememberCookies(res);
  return res;
}

async function post(url, body, headers = {}) {
  const res = await fetch(BASE + url, {
    method: "POST",
    headers: { cookie: cookieJar, ...headers },
    body,
    redirect: "manual",
  });
  rememberCookies(res);
  return res;
}

async function login() {
  console.log(`[login] fetching csrf token...`);
  const csrfRes = await get("/api/auth/csrf");
  const { csrfToken } = await csrfRes.json();
  console.log(`[login] csrf=${csrfToken.slice(0, 16)}...`);

  const form = new URLSearchParams();
  form.set("csrfToken", csrfToken);
  form.set("account", ADMIN_EMAIL);
  form.set("password", ADMIN_PASSWORD);
  form.set("callbackUrl", "/");

  const loginRes = await post("/api/auth/callback/credentials", form, {
    "content-type": "application/x-www-form-urlencoded",
  });
  console.log(`[login] status=${loginRes.status}, cookies=${cookieJar.split("; ").map(c => c.split("=")[0]).join(", ")}`);

  // verify session
  const sessRes = await get("/api/auth/session");
  const sess = await sessRes.json();
  console.log(`[login] session.user=${JSON.stringify(sess?.user ?? null)}`);
  if (!sess?.user) throw new Error("Login failed");
}

async function upload(filepath) {
  const buf = fs.readFileSync(filepath);
  const filename = path.basename(filepath);
  console.log(`[upload] ${filename} (${buf.length} bytes)`);

  const fd = new FormData();
  fd.append(
    "file",
    new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" }),
    filename,
  );

  const res = await post("/api/detect", fd);
  const json = await res.json();
  console.log(`[upload] status=${res.status}`, JSON.stringify(json));
  if (!res.ok) throw new Error(`Upload failed: ${JSON.stringify(json)}`);
  return json.runId;
}

async function poll(runId, maxSec = 120) {
  console.log(`[poll] runId=${runId}, max ${maxSec}s`);
  const startMs = Date.now();
  while (Date.now() - startMs < maxSec * 1000) {
    const r = await get(`/api/detect/${runId}`);
    const j = await r.json();
    const elapsed = ((Date.now() - startMs) / 1000).toFixed(1);
    console.log(`  [t+${elapsed}s] status=${j.status}`);
    if (j.status === "completed") return j;
    if (j.status === "failed") throw new Error(`Detection failed: ${j.error_message ?? "unknown"}`);
    await new Promise((r) => setTimeout(r, 3000));
  }
  throw new Error(`Timeout after ${maxSec}s`);
}

async function main() {
  console.log(`=== upload-test.mjs ===`);
  console.log(`BASE=${BASE}, file=${DOCX_PATH}\n`);

  await login();
  const runId = await upload(DOCX_PATH);
  const result = await poll(runId);

  console.log(`\n=== RESULT ===`);
  console.log(`runId: ${runId}`);
  console.log(`status: ${result.status}`);
  console.log(`severity: ${JSON.stringify(result.severity)}`);
  console.log(`total_issues: ${result.total_issues}`);
  console.log(`llm_calls: ${result.llm_calls}`);
  console.log(`tokens: in=${result.total_tokens_input} / out=${result.total_tokens_output}`);
  console.log(`\n--- 评分相关 (DB 直查) ---`);
  console.log(`查 DB: SELECT score, grade, score_breakdown FROM "DetectionRun" WHERE id='${runId}';`);
  console.log(`或访问: ${BASE}/detect/${runId}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
