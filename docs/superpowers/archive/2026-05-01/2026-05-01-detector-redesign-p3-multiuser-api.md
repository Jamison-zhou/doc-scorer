# P3: 多用户支撑 + 业务端 API — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在 P1（平台层基建 + 4 个简单 detector）+ P2（剩余 detector + extractor + aggregator + rewriter + 完整流水线）之上，建成 **公司内 50 人并发使用** 所需的全套多用户支撑（认证/存储/队列/限流/通知）与业务端 API（上传 / 状态轮询 / 报告下载 / 反馈），并把旧的本地单机产物（`lib/runLog.ts`、`app/api/score|rescore|runlogs/*`）整体清空，让一名用户从浏览器能跑通"登录 → 上传 docx → 轮询直到 completed → 拿到 DetectionReport JSON"完整闭环。

**Architecture:** 严格三层（app / lib/domain / lib/platform），P3 仅扩展 **平台层** 的横切设施与 **应用层** 的 HTTP 路由，**完全不动业务层**（P1+P2 已稳定）。NextAuth.js v5（Auth.js）Credentials Provider + Prisma adapter 接管 session；上传文件经 `Storage` 抽象写入本地磁盘 `uploads/{userId}/{fileId}.docx`；检测请求通过内存队列 + Worker pool（max 10 并发）异步消费；middleware 拦未登录与非 admin 流量；rate limiter 双层（全局 LLM token bucket + 用户日配额）。前端**轮询** `/api/detect/[id]` 拿状态，v1 不引入 SSE（spec §5.2）。

**Tech Stack:** Next.js 14.2 / NextAuth v5（Auth.js）/ Prisma 5+ / bcryptjs 2.4 / Node.js Worker pool（自实现，不引入 BullMQ）/ Vitest 4.1 / supertest 7+（API 集成测试）

**Spec:** `docs/superpowers/specs/2026-05-01-detector-redesign-design.md`（§1.1–§1.5 用户与容量、§2.4 模块清单、§4.2 Prisma schema、§4.4 队列接口、§5.5 登录页）
**Predecessors:** P1（基础设施 + 4 个简单 detector）、P2（剩余 detector + 完整流水线）
**Successors:** P4（业务端 UI + 管理端 M0–M8）、P5（部署 / Docker / Nginx / 验收）

---

## File Structure

### 新建（按层组织）

```
lib/
  platform/
    auth.ts                                     # NextAuth v5 配置：Credentials Provider + Prisma adapter
    auth.test.ts
    auth-lockout.ts                             # 失败锁定（5 次 / 15 分钟）独立模块
    auth-lockout.test.ts
    storage.ts                                  # Storage 接口 + LocalDiskStorage 实现
    storage.test.ts
    queue.ts                                    # DetectionQueue：内存队列 + Worker pool
    queue.test.ts
    rateLimit.ts                                # 全局 LLM token bucket + 用户日配额
    rateLimit.test.ts
    notifier.ts                                 # 管理员通知 stub（v1 stderr）
    notifier.test.ts

app/
  api/
    auth/
      [...nextauth]/
        route.ts                                # NextAuth v5 handler（GET + POST）
    detect/
      route.ts                                  # POST：上传 docx → 入队，返回 runId（重写 P2 skeleton）
      [id]/
        route.ts                                # GET：状态 + 报告
        download/
          route.ts                              # GET：下载 DetectionReport JSON
        feedback/
          route.ts                              # POST：标记 issue 误报
    admin/
      runlogs/
        route.ts                                # 列表（admin only）
        [id]/
          route.ts                              # 详情（admin only）
  login/
    page.tsx                                    # 登录页（spec §5.5）
    LoginForm.tsx                               # client component
middleware.ts                                   # 全局：未登录跳 /login + admin 路由 403

scripts/
  runP3StressTest.ts                            # 50 用户 × 10 in-flight 并发压测
  createTestUser.ts                             # 开发期手工创建用户（调用 platform/auth helpers）

tests/
  integration/
    p3_api.test.ts                              # 上传 → 轮询 → completed → 下载完整闭环
    p3_auth.test.ts                             # 登录失败锁定 / 角色访问控制
    p3_quota.test.ts                            # 日配额耗尽 → 429
```

### 修改

```
prisma/schema.prisma                            # 在 P1 schema 上加 NextAuth Account/Session/VerificationToken（如未加），加 LoginAttempt
prisma/migrations/{ts}_p3_auth_session/migration.sql
package.json                                    # +next-auth@beta @auth/prisma-adapter bcryptjs @types/bcryptjs supertest @types/supertest
.env.local.example                              # +NEXTAUTH_SECRET +NEXTAUTH_URL +UPLOAD_DIR +RATE_LIMIT_LLM_PER_MIN +DEFAULT_DAILY_QUOTA
.eslintrc.cjs                                   # 业务层禁用 next-auth/next/server（在 P1 已加 fs/path/openai 之外补充）
README.md                                       # 增 "登录 / 创建用户 / 上传" 一节
next.config.js                                  # serverActions { bodySizeLimit: '10mb' }（spec §1.3 单文件 ≤ 10MB）
tsconfig.json                                   # 确认 paths 别名（@/lib/platform 等）
```

### 删除（P1/P2 遗留 + 旧本地单机产物）

```
lib/runLog.ts                                   # 文件型日志，由 DB DetectionRun 替代
app/api/score/route.ts                          # 旧评分入口（P2 已部分重写但保留旧名），改名 /api/detect
app/api/rescore/route.ts                        # 整体砍掉（spec §0：复评流程整体砍）
app/api/runlogs/route.ts                        # 移到 /api/admin/runlogs 且适配 DetectionRun
app/api/runlogs/[id]/route.ts                   # 同上
lib/auditTable.ts                               # P1 标 @deprecated；P3 删除
lib/validateIssue.ts                            # 同上
components/ReviewWorkbench.tsx                  # 旧评分 UI（P4 重做，P3 暂时不参与编译，删除以避免 import）
```

### 不动（P4-P5 处理）

```
app/page.tsx                                    # 业务端主页 UI 留给 P4
app/runs/[id]/page.tsx                          # 同上（P4 新建）
app/admin/**                                    # 管理端 UI 留给 P4-P5
docker-compose.dev.yml / Dockerfile             # P5
.skills/presales-full-review/SKILL.md           # 已在 P2 处理
```

---

## Phase A: NextAuth + middleware 骨架（Task 1-7）

### Task 1: 安装依赖 + 环境变量

**Files:**
- Modify: `package.json`、`.env.local.example`

- [ ] **Step 1: 检查仓库状态**

```bash
cd D:/project/doc-scorer
git status --short
git log --oneline -5
```
Expected: 工作区干净（P2 已合并），HEAD 是 P2 最末 commit。

- [ ] **Step 2: 安装运行时依赖**

```bash
npm install next-auth@beta @auth/prisma-adapter bcryptjs zod
npm install -D @types/bcryptjs supertest @types/supertest tough-cookie @types/tough-cookie
```
Expected: `package.json` 出现：
- `next-auth: ^5.0.0-beta.x`
- `@auth/prisma-adapter: ^2.x`
- `bcryptjs: ^2.4.3`
- `zod: ^3.22.x`（Task 17 feedback API 用，提前装好避免 Task 17 时被 tsc 编译错误打断）
- devDeps: `@types/bcryptjs`、`supertest`、`@types/supertest`、`tough-cookie`、`@types/tough-cookie`（Task 23 e2e cookie jar 用）

- [ ] **Step 3: 写 ESLint 业务层禁用**

打开 `.eslintrc.cjs`，在 `lib/domain/**` overrides 的 `no-restricted-imports` 已禁列表里追加 `next-auth`、`next/server`、`bcryptjs`：

```js
overrides: [
  {
    files: ['lib/domain/**/*.ts'],
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [
          { group: ['openai', 'fs', 'path', 'next/server', 'next-auth', 'bcryptjs', '@auth/*'],
            message: '业务层不允许直接 import 平台/框架依赖；通过 lib/platform 抽象注入' },
        ],
      }],
    },
  },
],
```

- [ ] **Step 4: 更新 .env.local.example**

追加（保留 P1/P2 已有项）：

```dotenv
# P3 NextAuth
NEXTAUTH_SECRET="change-me-to-32-bytes-base64"
NEXTAUTH_URL="http://localhost:3000"

# P3 文件存储
UPLOAD_DIR="./uploads"
MAX_UPLOAD_BYTES="10485760"  # 10 MB

# P3 限流
RATE_LIMIT_LLM_PER_MIN="60"   # 全局 LLM 调用 token bucket
DEFAULT_DAILY_QUOTA="100"     # 用户日检测配额（与 User.daily_quota 一致）
```

- [ ] **Step 5: 提交**

```bash
git add package.json package-lock.json .env.local.example .eslintrc.cjs
git commit -m "chore(p3-task1): add next-auth + bcrypt deps and env scaffolding"
```

---

### Task 2: Prisma schema 增量 + migration

**Files:**
- Modify: `prisma/schema.prisma`
- Create: `prisma/migrations/{ts}_p3_auth_session/migration.sql`

- [ ] **Step 1: 写测试（先失败）**

新建 `tests/integration/p3_schema.test.ts`：

```ts
import { describe, it, expect } from 'vitest';
import { prisma } from '@/lib/platform/db';

describe('P3 schema additions', () => {
  it('LoginAttempt model exists', async () => {
    const m = (prisma as any).loginAttempt;
    expect(m).toBeDefined();
  });
  it('Account model (NextAuth) exists', async () => {
    const m = (prisma as any).account;
    expect(m).toBeDefined();
  });
});
```

```bash
npx vitest run tests/integration/p3_schema.test.ts
```
Expected: 失败（loginAttempt undefined）。

- [ ] **Step 2: 改 schema.prisma**

在 P1 已有 schema 末尾追加 NextAuth 必需的 `Account`、`VerificationToken` 模型（`Session` 已在 P1 加；`User` 已加）+ `LoginAttempt`：

```prisma
model Account {
  id                String   @id @default(cuid())
  userId            String
  type              String
  provider          String
  providerAccountId String
  refresh_token     String?  @db.Text
  access_token      String?  @db.Text
  expires_at        Int?
  token_type        String?
  scope             String?
  id_token          String?  @db.Text
  session_state     String?

  user User @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@unique([provider, providerAccountId])
}

model VerificationToken {
  identifier String
  token      String   @unique
  expires    DateTime

  @@unique([identifier, token])
}

model LoginAttempt {
  id          String   @id @default(cuid())
  email       String
  ip          String?
  succeeded   Boolean
  attempted_at DateTime @default(now())

  @@index([email, attempted_at])
}
```

P1 的 `Session` 模型字段需扩为 NextAuth 完整签名（如 P1 没扩则现在扩）：

```prisma
model Session {
  id           String   @id @default(cuid())
  sessionToken String   @unique
  userId       String
  expires      DateTime

  user User @relation(fields: [userId], references: [id], onDelete: Cascade)
}
```

P1 的 `User` 加 NextAuth 反向关系（如未加）：

```prisma
model User {
  // ... P1 已有字段（id/email/name/role/password_hash/is_active/daily_quota/created_at/last_login_at/org_id）
  accounts Account[]
  sessions Session[]
  // ...P1 已有的 uploaded_files / detection_runs / feedbacks
}
```

- [ ] **Step 3: 生成 migration**

```bash
npx prisma migrate dev --name p3_auth_session
npx prisma generate
```
Expected: 新建 `prisma/migrations/<ts>_p3_auth_session/migration.sql`，prisma client 类型重新生成。

- [ ] **Step 4: 跑测试（绿）**

```bash
npx vitest run tests/integration/p3_schema.test.ts
```
Expected: PASS。

- [ ] **Step 5: 提交**

```bash
git add prisma/schema.prisma "prisma/migrations/*_p3_auth_session/" tests/integration/p3_schema.test.ts
git commit -m "feat(p3-task2): add NextAuth Account/VerificationToken + LoginAttempt models"
```

---

### Task 3: lib/platform/auth-lockout.ts（失败锁定独立模块）

**Files:**
- Create: `lib/platform/auth-lockout.ts`、`lib/platform/auth-lockout.test.ts`

- [ ] **Step 1: 写测试**

`lib/platform/auth-lockout.test.ts`：

```ts
import { describe, it, expect, beforeEach } from 'vitest';
import { isLocked, recordFailure, recordSuccess, _resetLockoutForTest } from './auth-lockout';
import { prisma } from './db';

describe('auth-lockout', () => {
  beforeEach(async () => {
    await prisma.loginAttempt.deleteMany();
    _resetLockoutForTest();
  });

  it('first 4 failures do not lock', async () => {
    for (let i = 0; i < 4; i++) await recordFailure('a@b.com', '127.0.0.1');
    expect(await isLocked('a@b.com')).toBe(false);
  });

  it('5th failure locks for 15 min', async () => {
    for (let i = 0; i < 5; i++) await recordFailure('a@b.com', '127.0.0.1');
    expect(await isLocked('a@b.com')).toBe(true);
  });

  it('successful login clears lock counter', async () => {
    for (let i = 0; i < 4; i++) await recordFailure('a@b.com', '127.0.0.1');
    await recordSuccess('a@b.com', '127.0.0.1');
    await recordFailure('a@b.com', '127.0.0.1');
    expect(await isLocked('a@b.com')).toBe(false);
  });

  it('lock auto-expires after 15 min', async () => {
    const now = Date.now();
    for (let i = 0; i < 5; i++) await recordFailure('a@b.com', '127.0.0.1');
    expect(await isLocked('a@b.com', now + 15 * 60 * 1000 + 1)).toBe(false);
  });
});
```

```bash
npx vitest run lib/platform/auth-lockout.test.ts
```
Expected: 失败（模块不存在）。

- [ ] **Step 2: 实现 auth-lockout.ts**

```ts
import { prisma } from './db';

const LOCK_AFTER_FAILURES = 5;
const LOCK_WINDOW_MS = 15 * 60 * 1000;

export async function recordFailure(email: string, ip: string | null): Promise<void> {
  await prisma.loginAttempt.create({
    data: { email, ip: ip ?? undefined, succeeded: false },
  });
}

export async function recordSuccess(email: string, ip: string | null): Promise<void> {
  await prisma.loginAttempt.create({
    data: { email, ip: ip ?? undefined, succeeded: true },
  });
}

export async function isLocked(email: string, nowMs: number = Date.now()): Promise<boolean> {
  const since = new Date(nowMs - LOCK_WINDOW_MS);
  const lastSuccess = await prisma.loginAttempt.findFirst({
    where: { email, succeeded: true, attempted_at: { gte: since } },
    orderBy: { attempted_at: 'desc' },
  });
  const failuresSince = lastSuccess?.attempted_at ?? since;
  const failedCount = await prisma.loginAttempt.count({
    where: { email, succeeded: false, attempted_at: { gt: failuresSince } },
  });
  return failedCount >= LOCK_AFTER_FAILURES;
}

export function _resetLockoutForTest(): void {
  // 当前实现是 DB-only 无内存状态，保留 hook 以备后续加内存缓存
}
```

- [ ] **Step 3: 跑测试（绿）**

```bash
npx vitest run lib/platform/auth-lockout.test.ts
```
Expected: 4 用例 PASS。

- [ ] **Step 4: ESLint 检查**

```bash
npx eslint lib/platform/auth-lockout.ts
```
Expected: 无 error。

- [ ] **Step 5: 提交**

```bash
git add lib/platform/auth-lockout.ts lib/platform/auth-lockout.test.ts
git commit -m "feat(p3-task3): implement login failure lockout (5 fails / 15min, DB-backed)"
```

---

### Task 4: lib/platform/auth.ts（NextAuth v5 配置）

**Files:**
- Create: `lib/platform/auth.ts`、`lib/platform/auth.test.ts`

- [ ] **Step 1: 写测试**

`lib/platform/auth.test.ts`：

```ts
import { describe, it, expect, beforeEach } from 'vitest';
import bcrypt from 'bcryptjs';
import { prisma } from './db';
import { authorizeUser, hashPassword } from './auth';

describe('auth.authorizeUser', () => {
  beforeEach(async () => {
    await prisma.loginAttempt.deleteMany();
    await prisma.user.deleteMany({ where: { email: { contains: 'auth-test' } } });
    const hash = await hashPassword('secret-pw');
    await prisma.user.create({
      data: { email: 'auth-test@x.com', name: 'T', role: 'presales', password_hash: hash, is_active: true },
    });
  });

  it('returns user on correct password', async () => {
    const u = await authorizeUser('auth-test@x.com', 'secret-pw', '127.0.0.1');
    expect(u?.email).toBe('auth-test@x.com');
  });

  it('returns null on wrong password and records failure', async () => {
    const u = await authorizeUser('auth-test@x.com', 'wrong', '127.0.0.1');
    expect(u).toBeNull();
    const c = await prisma.loginAttempt.count({ where: { email: 'auth-test@x.com', succeeded: false } });
    expect(c).toBe(1);
  });

  it('throws on locked account', async () => {
    for (let i = 0; i < 5; i++) await authorizeUser('auth-test@x.com', 'wrong', '127.0.0.1');
    await expect(authorizeUser('auth-test@x.com', 'secret-pw', '127.0.0.1'))
      .rejects.toThrow(/locked/i);
  });

  it('returns null for inactive user', async () => {
    await prisma.user.update({ where: { email: 'auth-test@x.com' }, data: { is_active: false } });
    const u = await authorizeUser('auth-test@x.com', 'secret-pw', '127.0.0.1');
    expect(u).toBeNull();
  });
});

describe('hashPassword', () => {
  it('produces bcrypt hash that verifies', async () => {
    const h = await hashPassword('abc');
    expect(await bcrypt.compare('abc', h)).toBe(true);
  });
});
```

```bash
npx vitest run lib/platform/auth.test.ts
```
Expected: 失败（模块不存在）。

- [ ] **Step 2: 实现 auth.ts**

```ts
import NextAuth from 'next-auth';
import Credentials from 'next-auth/providers/credentials';
import { PrismaAdapter } from '@auth/prisma-adapter';
import bcrypt from 'bcryptjs';
import { prisma } from './db';
import { isLocked, recordFailure, recordSuccess } from './auth-lockout';
import type { Role } from '@prisma/client';

export interface AuthorizedUser {
  id: string;
  email: string;
  name: string;
  role: Role;
}

export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, 10);
}

export async function authorizeUser(
  email: string,
  password: string,
  ip: string | null,
): Promise<AuthorizedUser | null> {
  if (await isLocked(email)) {
    throw new Error('Account locked: too many failed attempts. Try again in 15 minutes.');
  }
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || !user.is_active) {
    await recordFailure(email, ip);
    return null;
  }
  const ok = await bcrypt.compare(password, user.password_hash);
  if (!ok) {
    await recordFailure(email, ip);
    return null;
  }
  await recordSuccess(email, ip);
  await prisma.user.update({
    where: { id: user.id },
    data: { last_login_at: new Date() },
  });
  return { id: user.id, email: user.email, name: user.name, role: user.role };
}

export const { auth, handlers, signIn, signOut } = NextAuth({
  adapter: PrismaAdapter(prisma),
  session: { strategy: 'jwt' },
  pages: { signIn: '/login' },
  providers: [
    Credentials({
      credentials: {
        email: { label: 'Email', type: 'email' },
        password: { label: 'Password', type: 'password' },
      },
      async authorize(credentials, req) {
        const email = String(credentials?.email ?? '').trim().toLowerCase();
        const password = String(credentials?.password ?? '');
        if (!email || !password) return null;
        const ip = (req?.headers?.get?.('x-forwarded-for') ?? null) as string | null;
        try {
          const u = await authorizeUser(email, password, ip);
          return u ? { id: u.id, email: u.email, name: u.name, role: u.role } : null;
        } catch (err) {
          throw err; // NextAuth 会以 CredentialsSignin error 转为前端可读错误
        }
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.role = (user as any).role;
        token.uid = user.id;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        (session.user as any).id = token.uid;
        (session.user as any).role = token.role;
      }
      return session;
    },
  },
});
```

- [ ] **Step 3: 加类型声明**

新建 `types/next-auth.d.ts`：

```ts
import type { Role } from '@prisma/client';
import 'next-auth';

declare module 'next-auth' {
  interface User {
    role?: Role;
  }
  interface Session {
    user: {
      id: string;
      email: string;
      name: string;
      role: Role;
    };
  }
}

declare module 'next-auth/jwt' {
  interface JWT {
    uid?: string;
    role?: Role;
  }
}
```

- [ ] **Step 4: 跑测试（绿）**

```bash
npx vitest run lib/platform/auth.test.ts
```
Expected: 5 用例 PASS。

- [ ] **Step 5: 提交**

```bash
git add lib/platform/auth.ts lib/platform/auth.test.ts types/next-auth.d.ts
git commit -m "feat(p3-task4): NextAuth v5 with Credentials provider + Prisma adapter"
```

---

### Task 5: app/api/auth/[...nextauth]/route.ts（NextAuth handler）

**Files:**
- Create: `app/api/auth/[...nextauth]/route.ts`

- [ ] **Step 1: 实现 handler**

```ts
import { handlers } from '@/lib/platform/auth';

export const { GET, POST } = handlers;
```

（NextAuth v5 仅需直出 handlers，无独立测试，由 P3-task6 集成测试覆盖）

- [ ] **Step 2: 启动 dev server smoke 测试**

```bash
npm run dev
curl -s http://localhost:3000/api/auth/providers | head -20
```
Expected: 返回 JSON 含 `credentials` provider；停 dev server。

- [ ] **Step 3: 提交**

```bash
git add app/api/auth/
git commit -m "feat(p3-task5): mount NextAuth handler at /api/auth/[...nextauth]"
```

---

### Task 6: 登录页 /login

**Files:**
- Create: `app/login/page.tsx`、`app/login/LoginForm.tsx`

- [ ] **Step 1: 写 LoginForm.tsx**

```tsx
'use client';
import { useState } from 'react';
import { signIn } from 'next-auth/react';
import { useRouter, useSearchParams } from 'next/navigation';

export default function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const callbackUrl = params.get('callbackUrl') ?? '/';
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setPending(true);
    setError(null);
    const res = await signIn('credentials', {
      email,
      password: pw,
      redirect: false,
      callbackUrl,
    });
    setPending(false);
    if (res?.error) {
      setError(res.error.includes('locked')
        ? '账号已锁定（连续 5 次失败）。15 分钟后再试，或联系管理员。'
        : '邮箱或密码不正确。');
      return;
    }
    router.push(callbackUrl);
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} style={{ maxWidth: 360, margin: '80px auto', display: 'grid', gap: 12 }}>
      <h1 style={{ textAlign: 'center' }}>doc-scorer 登录</h1>
      <label>邮箱<input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>
      <label>密码<input type="password" required value={pw} onChange={(e) => setPw(e.target.value)} /></label>
      <button type="submit" disabled={pending}>{pending ? '登录中…' : '登录'}</button>
      {error && <p style={{ color: 'crimson' }}>{error}</p>}
      <p style={{ textAlign: 'center', fontSize: 12, color: '#666' }}>
        首次登录请联系管理员开通账号
      </p>
    </form>
  );
}
```

- [ ] **Step 2: 写 page.tsx（server component）**

```tsx
import LoginForm from './LoginForm';
import { auth } from '@/lib/platform/auth';
import { redirect } from 'next/navigation';

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ callbackUrl?: string }> }) {
  const session = await auth();
  const params = await searchParams;
  if (session?.user) redirect(params.callbackUrl ?? '/');
  return <LoginForm />;
}
```

- [ ] **Step 3: smoke 测试**

```bash
npm run dev
# 浏览器访问 http://localhost:3000/login —— 看到表单（无 css，纯结构即可）
```

- [ ] **Step 4: 提交**

```bash
git add app/login/
git commit -m "feat(p3-task6): /login page with credentials form (spec §5.5)"
```

---

### Task 7: middleware.ts（全局路由守卫）

**Files:**
- Create: `middleware.ts`
- Create: `tests/integration/p3_middleware.test.ts`

- [ ] **Step 1: 写测试（先失败）**

`tests/integration/p3_middleware.test.ts`：

```ts
import { describe, it, expect } from 'vitest';
import { NextRequest } from 'next/server';
import { middleware } from '@/middleware';

function makeReq(url: string, cookie?: string) {
  const headers = new Headers();
  if (cookie) headers.set('cookie', cookie);
  return new NextRequest(new Request(`http://localhost:3000${url}`, { headers }));
}

describe('middleware', () => {
  it('redirects unauthenticated / to /login', async () => {
    const res = await middleware(makeReq('/'));
    expect(res.status).toBe(307);
    expect(res.headers.get('location')).toContain('/login');
  });

  it('allows public /login without session', async () => {
    const res = await middleware(makeReq('/login'));
    expect(res.status).toBe(200);
  });

  it('allows /api/auth/* without session', async () => {
    const res = await middleware(makeReq('/api/auth/session'));
    expect(res.status).toBe(200);
  });

  // role-gating tests run via integration test in p3_api.test.ts (need real session)
});
```

```bash
npx vitest run tests/integration/p3_middleware.test.ts
```
Expected: 失败（middleware 不存在）。

- [ ] **Step 2: 实现 middleware.ts**

```ts
import { NextResponse, type NextRequest } from 'next/server';
import { auth } from '@/lib/platform/auth';

const PUBLIC_PATHS = ['/login', '/api/auth'];
const ADMIN_PREFIXES = ['/admin', '/api/admin'];

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  if (PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
    return NextResponse.next();
  }

  const session = await auth();
  if (!session?.user) {
    const url = req.nextUrl.clone();
    url.pathname = '/login';
    url.searchParams.set('callbackUrl', pathname);
    return NextResponse.redirect(url);
  }

  if (ADMIN_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
    if (session.user.role !== 'admin') {
      return new NextResponse('Forbidden', { status: 403 });
    }
  }

  return NextResponse.next();
}

export const config = {
  // 匹配所有路由，但跳过 _next/static、_next/image、favicon、public 资源
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\..*).*)'],
};
```

- [ ] **Step 3: 跑测试（绿）**

```bash
npx vitest run tests/integration/p3_middleware.test.ts
```
Expected: 3 用例 PASS。

- [ ] **Step 4: 端到端验证**

```bash
npm run dev
curl -sI http://localhost:3000/  # → 307 -> /login
curl -sI http://localhost:3000/admin  # → 307 -> /login（无 session）
```
Expected: 两次都是 307。

- [ ] **Step 5: 提交**

```bash
git add middleware.ts tests/integration/p3_middleware.test.ts
git commit -m "feat(p3-task7): middleware redirects unauth + 403 for non-admin on /admin/*"
```

---

## Phase B: Storage / Queue / RateLimit / Notifier（Task 8-13）

### Task 8: lib/platform/storage.ts

**Files:**
- Create: `lib/platform/storage.ts`、`lib/platform/storage.test.ts`

- [ ] **Step 1: 写测试**

```ts
import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import { promises as fs } from 'fs';
import path from 'path';
import { LocalDiskStorage } from './storage';

const ROOT = path.join(process.cwd(), '.scratch', 'storage-test');

describe('LocalDiskStorage', () => {
  beforeEach(async () => {
    await fs.rm(ROOT, { recursive: true, force: true });
    await fs.mkdir(ROOT, { recursive: true });
  });
  afterAll(async () => {
    await fs.rm(ROOT, { recursive: true, force: true });
  });

  it('save() writes file at uploads/{userId}/{fileId}.docx', async () => {
    const s = new LocalDiskStorage(ROOT);
    const buf = Buffer.from('hello');
    const rel = await s.save('u1', 'f1', 'a.docx', buf);
    expect(rel).toBe('u1/f1.docx');
    const onDisk = await fs.readFile(path.join(ROOT, rel));
    expect(onDisk.toString()).toBe('hello');
  });

  it('read() returns buffer', async () => {
    const s = new LocalDiskStorage(ROOT);
    await s.save('u1', 'f1', 'a.docx', Buffer.from('hi'));
    const buf = await s.read('u1/f1.docx');
    expect(buf.toString()).toBe('hi');
  });

  it('delete() removes file (idempotent)', async () => {
    const s = new LocalDiskStorage(ROOT);
    await s.save('u1', 'f1', 'a.docx', Buffer.from('x'));
    await s.delete('u1/f1.docx');
    await s.delete('u1/f1.docx'); // 重复不抛
    await expect(s.read('u1/f1.docx')).rejects.toThrow();
  });

  it('rejects path traversal in fileId', async () => {
    const s = new LocalDiskStorage(ROOT);
    await expect(s.save('u1', '../etc/passwd', 'a.docx', Buffer.from('x')))
      .rejects.toThrow(/invalid/i);
  });
});
```

```bash
npx vitest run lib/platform/storage.test.ts
```
Expected: 失败。

- [ ] **Step 2: 实现 storage.ts**

```ts
import { promises as fs } from 'fs';
import path from 'path';

export interface Storage {
  save(userId: string, fileId: string, originalName: string, data: Buffer): Promise<string>;
  read(relPath: string): Promise<Buffer>;
  delete(relPath: string): Promise<void>;
  resolveAbsolute(relPath: string): string;
}

const SAFE_ID = /^[A-Za-z0-9_-]+$/;

export class LocalDiskStorage implements Storage {
  constructor(private readonly root: string) {}

  private extOf(name: string): string {
    const m = /\.(docx|pdf|txt)$/i.exec(name);
    return m ? `.${m[1].toLowerCase()}` : '';
  }

  async save(userId: string, fileId: string, originalName: string, data: Buffer): Promise<string> {
    if (!SAFE_ID.test(userId) || !SAFE_ID.test(fileId)) {
      throw new Error(`invalid id: userId=${userId} fileId=${fileId}`);
    }
    const ext = this.extOf(originalName);
    const rel = `${userId}/${fileId}${ext}`;
    const abs = path.join(this.root, rel);
    await fs.mkdir(path.dirname(abs), { recursive: true });
    await fs.writeFile(abs, data);
    return rel;
  }

  async read(relPath: string): Promise<Buffer> {
    return fs.readFile(this.resolveAbsolute(relPath));
  }

  async delete(relPath: string): Promise<void> {
    try {
      await fs.unlink(this.resolveAbsolute(relPath));
    } catch (e: any) {
      if (e?.code !== 'ENOENT') throw e;
    }
  }

  resolveAbsolute(relPath: string): string {
    const abs = path.resolve(this.root, relPath);
    if (!abs.startsWith(path.resolve(this.root))) {
      throw new Error('path traversal detected');
    }
    return abs;
  }
}

export function getStorage(): Storage {
  return new LocalDiskStorage(process.env.UPLOAD_DIR ?? './uploads');
}
```

- [ ] **Step 3: 跑测试（绿）**

```bash
npx vitest run lib/platform/storage.test.ts
```
Expected: 4 用例 PASS。

- [ ] **Step 4: 检查 .gitignore 已含 uploads/**

```bash
grep -n "^uploads" .gitignore
```
Expected: P1 已加；如未加则补上。

- [ ] **Step 5: 提交**

```bash
git add lib/platform/storage.ts lib/platform/storage.test.ts
git commit -m "feat(p3-task8): LocalDiskStorage at uploads/{userId}/{fileId}.{ext}"
```

---

### Task 9: lib/platform/rateLimit.ts

**Files:**
- Create: `lib/platform/rateLimit.ts`、`lib/platform/rateLimit.test.ts`

- [ ] **Step 1: 写测试**

```ts
import { describe, it, expect, beforeEach } from 'vitest';
import { prisma } from './db';
import { acquireLLMSlot, _resetTokenBucketForTest, checkAndIncrementUserQuota } from './rateLimit';

describe('LLM token bucket', () => {
  beforeEach(() => _resetTokenBucketForTest(2, 60_000)); // 2 tokens/min

  it('first 2 acquires succeed', async () => {
    expect(await acquireLLMSlot()).toBe(true);
    expect(await acquireLLMSlot()).toBe(true);
  });

  it('3rd acquire fails when bucket empty', async () => {
    await acquireLLMSlot();
    await acquireLLMSlot();
    expect(await acquireLLMSlot()).toBe(false);
  });

  it('refills over time', async () => {
    _resetTokenBucketForTest(1, 100);
    expect(await acquireLLMSlot()).toBe(true);
    expect(await acquireLLMSlot()).toBe(false);
    await new Promise((r) => setTimeout(r, 110));
    expect(await acquireLLMSlot()).toBe(true);
  });
});

describe('user daily quota', () => {
  beforeEach(async () => {
    await prisma.detectionRun.deleteMany();
    await prisma.uploadedFile.deleteMany();
    await prisma.user.deleteMany({ where: { email: { contains: 'quota' } } });
    await prisma.user.create({
      data: {
        id: 'quota-u', email: 'quota@x.com', name: 'q',
        role: 'presales', password_hash: 'x', daily_quota: 3,
      },
    });
    // 提前建好一条 UploadedFile 作为后续 detectionRun.file_id FK 目标，
    // 否则下方 create 会因外键违反失败。
    await prisma.uploadedFile.create({
      data: {
        id: 'quota-file', user_id: 'quota-u', filename: 'x.docx',
        size: 1, mime_type: 'application/octet-stream',
        storage_path: 'quota-u/quota-file.docx',
      },
    });
  });

  it('allows up to quota', async () => {
    for (let i = 0; i < 3; i++) {
      const ok = await checkAndIncrementUserQuota('quota-u');
      expect(ok).toBe(true);
      await prisma.detectionRun.create({
        data: { user_id: 'quota-u', file_id: 'quota-file', status: 'queued' as any },
      });
    }
  });

  it('rejects when quota exceeded', async () => {
    for (let i = 0; i < 3; i++) {
      await checkAndIncrementUserQuota('quota-u');
      await prisma.detectionRun.create({
        data: { user_id: 'quota-u', file_id: 'quota-file', status: 'queued' as any },
      });
    }
    expect(await checkAndIncrementUserQuota('quota-u')).toBe(false);
  });
});
```

```bash
npx vitest run lib/platform/rateLimit.test.ts
```
Expected: 失败。

- [ ] **Step 2: 实现 rateLimit.ts**

```ts
import { prisma } from './db';

let bucketCapacity = Number(process.env.RATE_LIMIT_LLM_PER_MIN ?? 60);
let bucketWindowMs = 60_000;
let tokens = bucketCapacity;
let lastRefill = Date.now();

function refill(now: number): void {
  const elapsed = now - lastRefill;
  const add = (elapsed / bucketWindowMs) * bucketCapacity;
  tokens = Math.min(bucketCapacity, tokens + add);
  lastRefill = now;
}

export async function acquireLLMSlot(): Promise<boolean> {
  const now = Date.now();
  refill(now);
  if (tokens >= 1) {
    tokens -= 1;
    return true;
  }
  return false;
}

export function _resetTokenBucketForTest(capacity: number, windowMs: number): void {
  bucketCapacity = capacity;
  bucketWindowMs = windowMs;
  tokens = capacity;
  lastRefill = Date.now();
}

export async function checkAndIncrementUserQuota(userId: string): Promise<boolean> {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) return false;
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);
  // 今日已用量 = 今日上传过文件且产生 detectionRun 的次数
  // （依赖 file.uploaded_at；DetectionRun 没有自己的 created_at 字段）
  const usedToday = await prisma.detectionRun.count({
    where: {
      user_id: userId,
      file: { uploaded_at: { gte: startOfDay } },
    },
  });
  return usedToday < user.daily_quota;
}
```

注：`checkAndIncrementUserQuota` 实际不"自增"——计数源是 DetectionRun 行数。函数名保留语义（保证 < quota 才允许）。

- [ ] **Step 3: 跑测试（绿）**

```bash
npx vitest run lib/platform/rateLimit.test.ts
```
Expected: PASS。`beforeEach` 已经预建好 `UploadedFile(id="quota-file")` 作为 FK 目标，避免外键违反。

- [ ] **Step 4: 提交**

```bash
git add lib/platform/rateLimit.ts lib/platform/rateLimit.test.ts
git commit -m "feat(p3-task9): rate limiter (LLM token bucket + per-user daily quota)"
```

---

### Task 10: lib/platform/notifier.ts

**Files:**
- Create: `lib/platform/notifier.ts`、`lib/platform/notifier.test.ts`

- [ ] **Step 1: 写测试**

```ts
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { notifyAdmin, _setNotifierSinkForTest } from './notifier';

describe('notifier', () => {
  let captured: Array<{ level: string; message: string; ctx?: unknown }> = [];
  beforeEach(() => {
    captured = [];
    _setNotifierSinkForTest((level, msg, ctx) => captured.push({ level, message: msg, ctx }));
  });

  it('logs warn-level cost spike', async () => {
    await notifyAdmin('warn', 'daily token over threshold', { tokens: 2000000 });
    expect(captured).toHaveLength(1);
    expect(captured[0].level).toBe('warn');
  });

  it('logs error-level pile-up', async () => {
    await notifyAdmin('error', 'failed jobs piling up', { count: 5 });
    expect(captured[0].level).toBe('error');
  });
});
```

- [ ] **Step 2: 实现 notifier.ts**

```ts
type Level = 'info' | 'warn' | 'error';
type Sink = (level: Level, message: string, ctx?: unknown) => void;

let sink: Sink = (level, message, ctx) => {
  // v1: 写 stderr；v2 wires to email/钉钉
  const line = JSON.stringify({ level, message, ctx, ts: new Date().toISOString() });
  process.stderr.write(`[admin-notify] ${line}\n`);
};

export async function notifyAdmin(level: Level, message: string, ctx?: unknown): Promise<void> {
  sink(level, message, ctx);
}

export function _setNotifierSinkForTest(s: Sink): void {
  sink = s;
}
```

- [ ] **Step 3: 跑测试（绿）**

```bash
npx vitest run lib/platform/notifier.test.ts
```

- [ ] **Step 4: 提交**

```bash
git add lib/platform/notifier.ts lib/platform/notifier.test.ts
git commit -m "feat(p3-task10): admin notifier stub (stderr v1, pluggable sink)"
```

---

### Task 11: lib/platform/queue.ts（核心：内存队列 + Worker pool）

**Files:**
- Create: `lib/platform/queue.ts`、`lib/platform/queue.test.ts`

- [ ] **Step 1: 写测试**

```ts
import { describe, it, expect, beforeEach } from 'vitest';
import { DetectionQueue } from './queue';

describe('DetectionQueue', () => {
  it('runs jobs respecting maxConcurrent', async () => {
    const order: string[] = [];
    let active = 0;
    let peak = 0;
    const q = new DetectionQueue({
      maxConcurrent: 2,
      handler: async (job) => {
        active++;
        peak = Math.max(peak, active);
        order.push(`start:${job.runId}`);
        await new Promise((r) => setTimeout(r, 30));
        order.push(`end:${job.runId}`);
        active--;
      },
    });
    for (let i = 0; i < 5; i++) await q.enqueue({ runId: `r${i}`, userId: 'u', fileId: 'f' });
    await q.drain();
    expect(peak).toBeLessThanOrEqual(2);
    expect(order.filter((x) => x.startsWith('start:'))).toHaveLength(5);
    expect(order.filter((x) => x.startsWith('end:'))).toHaveLength(5);
  });

  it('handler throw → onError + does not stall pool', async () => {
    const errors: string[] = [];
    const q = new DetectionQueue({
      maxConcurrent: 1,
      handler: async (job) => {
        if (job.runId === 'bad') throw new Error('boom');
      },
      onError: (job, err) => errors.push(`${job.runId}:${(err as Error).message}`),
    });
    await q.enqueue({ runId: 'good1', userId: 'u', fileId: 'f' });
    await q.enqueue({ runId: 'bad', userId: 'u', fileId: 'f' });
    await q.enqueue({ runId: 'good2', userId: 'u', fileId: 'f' });
    await q.drain();
    expect(errors).toEqual(['bad:boom']);
  });

  it('size() and activeCount() report correctly', async () => {
    const q = new DetectionQueue({
      maxConcurrent: 1,
      handler: () => new Promise((r) => setTimeout(r, 50)),
    });
    await q.enqueue({ runId: 'a', userId: 'u', fileId: 'f' });
    await q.enqueue({ runId: 'b', userId: 'u', fileId: 'f' });
    await new Promise((r) => setTimeout(r, 10));
    expect(q.activeCount()).toBe(1);
    expect(q.size()).toBeGreaterThanOrEqual(1);
    await q.drain();
    expect(q.size()).toBe(0);
    expect(q.activeCount()).toBe(0);
  });
});
```

- [ ] **Step 2: 实现 queue.ts**

```ts
export interface DetectionJob {
  runId: string;
  userId: string;
  fileId: string;
}

export interface QueueOptions {
  maxConcurrent: number;
  handler: (job: DetectionJob) => Promise<void>;
  onError?: (job: DetectionJob, err: unknown) => void;
}

export class DetectionQueue {
  private pending: DetectionJob[] = [];
  private active = 0;
  private opts: QueueOptions;
  private drainResolvers: Array<() => void> = [];

  constructor(opts: QueueOptions) {
    this.opts = opts;
  }

  async enqueue(job: DetectionJob): Promise<void> {
    this.pending.push(job);
    this.tick();
  }

  size(): number {
    return this.pending.length + this.active;
  }

  activeCount(): number {
    return this.active;
  }

  async drain(): Promise<void> {
    if (this.size() === 0) return;
    return new Promise((r) => this.drainResolvers.push(r));
  }

  private tick(): void {
    while (this.active < this.opts.maxConcurrent && this.pending.length > 0) {
      const job = this.pending.shift()!;
      this.active++;
      this.run(job);
    }
  }

  private async run(job: DetectionJob): Promise<void> {
    try {
      await this.opts.handler(job);
    } catch (err) {
      this.opts.onError?.(job, err);
    } finally {
      this.active--;
      this.tick();
      if (this.size() === 0) {
        const rs = this.drainResolvers.splice(0);
        rs.forEach((r) => r());
      }
    }
  }
}

// 单例（Next.js 跨请求共享需挂全局）
const GLOBAL_KEY = '__doc_scorer_detection_queue__';

export function getDetectionQueue(handler?: (job: DetectionJob) => Promise<void>): DetectionQueue {
  const g = globalThis as any;
  if (!g[GLOBAL_KEY]) {
    if (!handler) throw new Error('Queue not initialized: must pass handler on first call');
    g[GLOBAL_KEY] = new DetectionQueue({
      maxConcurrent: Number(process.env.MAX_CONCURRENT_DETECTIONS ?? 10),
      handler,
      onError: (job, err) => {
        // eslint-disable-next-line no-console
        console.error(`[queue] job ${job.runId} failed:`, err);
      },
    });
  }
  return g[GLOBAL_KEY];
}
```

- [ ] **Step 3: 跑测试（绿）**

```bash
npx vitest run lib/platform/queue.test.ts
```
Expected: 3 用例 PASS。

- [ ] **Step 4: 提交**

```bash
git add lib/platform/queue.ts lib/platform/queue.test.ts
git commit -m "feat(p3-task11): in-memory DetectionQueue + worker pool (max 10 concurrent)"
```

---

### Task 12: Worker handler——detection job 全流程

**Files:**
- Create: `lib/platform/detectionWorker.ts`、`lib/platform/detectionWorker.test.ts`

> 注：worker 处理函数仍属"平台层基础设施"职责（编排 IO + 状态机 + 调用业务层），不污染业务层。

- [ ] **Step 1: 写测试（端到端用 mock LLM）**

```ts
import { describe, it, expect, beforeEach } from 'vitest';
import { promises as fs } from 'fs';
import path from 'path';
import { prisma } from './db';
import { processDetectionJob } from './detectionWorker';
import { MockLLMClient, type LLMClient } from './llm';

const ROOT = path.join(process.cwd(), '.scratch', 'worker-test');

/**
 * 测试用 LLM 工厂：返回 MockLLMClient，覆盖 P2 流水线全部 3 个 stage
 * （extract / d3 / rewrite）。worker 不通过 createLLMFromActiveConfig 创建
 * 真 client，而是接受 llmFactory 参数注入——本测试就靠这个 seam。
 */
function makeTestLLMFactory(): () => Promise<LLMClient> {
  return async () =>
    new MockLLMClient([
      // Stage 1: extract
      {
        match: (o) => o.traceContext?.stage === 'extract',
        respond: () => ({
          text: '{}',
          json: {
            project_name: '测试',
            requirements: [
              {
                seq: 1,
                name: '用户管理',
                platforms: ['web'],
                description: '系统支持登录',
                reason: '权限管控需求',
              },
            ],
          },
        }),
      },
      // Stage 3: d3 (closed-loop check) — accept all as closed
      {
        match: (o) => o.traceContext?.stage === 'd3',
        respond: () => ({
          text: '{}',
          json: { closed_loop: true, missing_aspects: [], evidence: '完整' },
        }),
      },
      // Stage 5: rewrite — empty (no issues to rewrite for closed-loop=true case)
      {
        match: (o) => o.traceContext?.stage === 'rewrite',
        respond: () => ({ text: '{}', json: { suggestions: [] } }),
      },
    ]);
}

describe('processDetectionJob (mock LLM)', () => {
  let userId: string;
  let fileId: string;
  let runId: string;

  beforeEach(async () => {
    await fs.rm(ROOT, { recursive: true, force: true });
    await fs.mkdir(path.join(ROOT, 'u-w'), { recursive: true });
    // 准备一个最小 txt 样本（不调真 LLM，业务层在 P1/P2 测试用 mock）
    const sample = Buffer.from('需求一：用户管理。系统支持登录与注销。\n');
    await fs.writeFile(path.join(ROOT, 'u-w', 'f-w.txt'), sample);

    // 自顶向下清理：先删 traces/feedback/runs（fk → file/user），再 file，再 user
    await prisma.lLMCallTrace.deleteMany({ where: { run: { user: { email: 'worker@x.com' } } } });
    await prisma.issueFeedback.deleteMany({ where: { user: { email: 'worker@x.com' } } });
    await prisma.detectionRun.deleteMany({ where: { user: { email: 'worker@x.com' } } });
    await prisma.uploadedFile.deleteMany({ where: { user: { email: 'worker@x.com' } } });
    await prisma.user.deleteMany({ where: { email: 'worker@x.com' } });

    const u = await prisma.user.create({
      data: { id: 'u-w', email: 'worker@x.com', name: 'w', role: 'presales', password_hash: 'x' },
    });
    userId = u.id;
    const f = await prisma.uploadedFile.create({
      // filename 必须是真实扩展名（P1 parseDocument 按 ext 分派；本任务 worker 用 file.filename）
      data: { id: 'f-w', user_id: u.id, filename: 'sample.txt', size: 30, mime_type: 'text/plain', storage_path: 'u-w/f-w.txt' },
    });
    fileId = f.id;
    const r = await prisma.detectionRun.create({
      data: { user_id: u.id, file_id: f.id, status: 'queued' },
    });
    runId = r.id;
  });

  it('moves run through queued → running → completed and writes report', async () => {
    process.env.UPLOAD_DIR = ROOT;
    // 注入 MockLLMClient，避免打真 Moonshot API
    await processDetectionJob({ runId, userId, fileId }, { llmFactory: makeTestLLMFactory() });
    const run = await prisma.detectionRun.findUnique({ where: { id: runId } });
    expect(run?.status).toBe('completed');
    expect(run?.detection_report).toBeTruthy();
    expect(run?.completed_at).toBeTruthy();
    // 验证 denormalized 字段已写入（防止 field 名映射错把 null 存进去）
    expect(run?.total_issues).not.toBeNull();
    expect(run?.total_issues).toBeGreaterThanOrEqual(0);
    expect(run?.high_count).not.toBeNull();
    expect(run?.mid_count).not.toBeNull();
    expect(run?.low_count).not.toBeNull();
    expect(run?.llm_calls).not.toBeNull();
    // 验证 LLMCallTrace 行已写入并关联 run_id
    const traces = await prisma.lLMCallTrace.findMany({ where: { run_id: runId } });
    expect(traces.length).toBeGreaterThan(0);
  });

  it('on parser error → status=failed with error_message', async () => {
    // 写空文件（P1 parseDocument 对 empty buffer 抛 "Empty buffer"）
    await fs.writeFile(path.join(ROOT, 'u-w', 'f-w.txt'), Buffer.from(''));
    await prisma.detectionRun.update({ where: { id: runId }, data: { status: 'queued' } });
    process.env.UPLOAD_DIR = ROOT;
    await processDetectionJob({ runId, userId, fileId }, { llmFactory: makeTestLLMFactory() });
    const run = await prisma.detectionRun.findUnique({ where: { id: runId } });
    expect(run?.status).toBe('failed');
    expect(run?.error_message).toMatch(/^parse:/); // 阶段标识应为 parse
  });
});
```

- [ ] **Step 2: 实现 detectionWorker.ts**

```ts
import { prisma } from './db';
import { getStorage } from './storage';
import { parseDocument } from './docParser';                        // P1
import { runDetectionPipeline } from '@/lib/domain/pipeline';       // P2 task 15 实际导出名
import {
  createLLMFromActiveConfig,
  type LLMClient,
  type LLMCallOptions,
  type LLMCallResult,
} from './llm';                                                     // P1
import type { DetectionJob } from './queue';
import { notifyAdmin } from './notifier';

export interface ProcessDetectionJobOptions {
  /**
   * 测试期注入：替代生产环境的 createLLMFromActiveConfig。
   * 不传时走默认路径（从 DB active LLMConfig 读 key）。
   * 单测应该总是传入 MockLLMClient 工厂避免打真 Moonshot API。
   */
  llmFactory?: () => Promise<LLMClient>;
}

/**
 * 包装 P1 LLMClient，使其每次 call 的 traceContext.runId 自动绑定本 job，
 * 并把每次调用持久化到 LLMCallTrace 表（run_id 关联本 job）。
 * 这样 spec §4.2 LLMCallTrace 由 P3 worker 负责写入，无需改 P2 pipeline 签名。
 */
function bindLLMToRun(base: LLMClient, runId: string): LLMClient {
  return {
    async call<T = unknown>(opts: LLMCallOptions): Promise<LLMCallResult<T>> {
      const result = await base.call<T>({
        ...opts,
        traceContext: { ...(opts.traceContext ?? { stage: 'unknown' }), runId },
      });
      // 写 LLMCallTrace（spec §4.2）
      try {
        await prisma.lLMCallTrace.create({
          data: {
            run_id: runId,
            stage: opts.traceContext?.stage ?? 'unknown',
            seq: opts.traceContext?.seq ?? null,
            system_prompt: opts.system,
            user_prompt: opts.user,
            response: result.text,
            tokens_input: result.usage.input,
            tokens_output: result.usage.output,
            elapsed_ms: result.elapsed_ms,
          },
        });
      } catch (e) {
        // trace 写入失败不影响主流程，只记 stderr
        console.error(`[detectionWorker] LLMCallTrace write failed for run=${runId}:`, e);
      }
      return result;
    },
  };
}

export async function processDetectionJob(
  job: DetectionJob,
  options: ProcessDetectionJobOptions = {}
): Promise<void> {
  const storage = getStorage();
  await prisma.detectionRun.update({
    where: { id: job.runId },
    data: { status: 'running', started_at: new Date() },
  });

  try {
    const file = await prisma.uploadedFile.findUnique({ where: { id: job.fileId } });
    if (!file) throw new Error(`UploadedFile ${job.fileId} not found`);
    const buf = await storage.read(file.storage_path);
    // P1 parseDocument 接受 filename（按扩展名分派），不是 mime type
    // 返回 ParsedDocument = { text, format }，pipeline 只消费 text 字段
    const parsed = await parseDocument(buf, file.filename);
    // 测试期通过 options.llmFactory 注入 MockLLMClient；生产期默认从 DB active LLMConfig 创建
    const baseLlm = await (options.llmFactory ?? createLLMFromActiveConfig)();
    const llm = bindLLMToRun(baseLlm, job.runId);
    const report = await runDetectionPipeline(parsed.text, llm);

    // 从 LLMCallTrace 聚合 token 用量（spec §4.2 LLMCallTrace 表）
    const tokenAgg = await prisma.lLMCallTrace.aggregate({
      where: { run_id: job.runId },
      _sum: { tokens_input: true, tokens_output: true },
    });

    await prisma.detectionRun.update({
      where: { id: job.runId },
      data: {
        status: 'completed',
        completed_at: new Date(),
        detection_report: report as any,
        // 字段名严格对齐 spec §4.1 DetectionReport.meta 结构（snake_case）
        total_issues: report.meta.total_issues,
        high_count: report.meta.severity_counts.high,
        mid_count: report.meta.severity_counts.mid,
        low_count: report.meta.severity_counts.low,
        llm_calls: report.meta.llm_calls,
        total_tokens_input: tokenAgg._sum.tokens_input ?? 0,
        total_tokens_output: tokenAgg._sum.tokens_output ?? 0,
      },
    });
  } catch (err) {
    const msg = (err as Error)?.message ?? String(err);
    // 区分阶段便于运维排查
    const stage = msg.startsWith('Empty buffer') || msg.startsWith('Unsupported format') ? 'parse' : 'pipeline';
    await prisma.detectionRun.update({
      where: { id: job.runId },
      data: {
        status: 'failed',
        completed_at: new Date(),
        error_message: `${stage}: ${msg}`,
      },
    });
    await notifyAdmin('error', `detection run ${job.runId} failed (${stage})`, { error: msg });
  }
}
```

> **关键字段映射**（spec §4.1 是契约）：
> - `report.meta.total_issues` / `report.meta.severity_counts.{high,mid,low}` / `report.meta.llm_calls` —— 直接来自 DetectionReport.meta
> - `total_tokens_input` / `total_tokens_output` —— spec 没把 token 总量放进 DetectionReport，而是放在 `LLMCallTrace` 表（spec §4.2）；worker 落库前用 `prisma.lLMCallTrace.aggregate({ _sum })` 聚合得到
> - **注意**：worker 必须用 `bindLLMToRun(baseLlm, job.runId)` 包装基础 LLM 客户端，使每次 LLM 调用的 trace 关联到本次 run（写入 LLMCallTrace 表），否则 token 聚合得到 0
> - `runDetectionPipeline` 是 P2 task 15 落地的导出函数，签名为 `(rawText: string, llm: LLMClient) => Promise<DetectionReport>`，本 task 直接复用，不修改 P2 签名

- [ ] **Step 3: 跑测试（绿）**

```bash
npx vitest run lib/platform/detectionWorker.test.ts
```

- [ ] **Step 4: 提交**

```bash
git add lib/platform/detectionWorker.ts lib/platform/detectionWorker.test.ts
git commit -m "feat(p3-task12): detection worker handler — state machine + pipeline + DB persist"
```

---

### Task 13: 队列单例 bootstrap

**Files:**
- Create: `lib/platform/queueBootstrap.ts`

- [ ] **Step 1: 实现 bootstrap**

```ts
import { getDetectionQueue } from './queue';
import { processDetectionJob } from './detectionWorker';

export function ensureQueue() {
  return getDetectionQueue(processDetectionJob);
}
```

- [ ] **Step 2: 提交**

```bash
git add lib/platform/queueBootstrap.ts
git commit -m "feat(p3-task13): queue singleton bootstrap helper"
```

---

## Phase C: 业务端 API（Task 14-19）

### Task 14: app/api/detect/route.ts（POST 上传）

**Files:**
- Create: `app/api/detect/route.ts`

- [ ] **Step 1: 实现 route**

```ts
import { NextResponse, type NextRequest } from 'next/server';
import { auth } from '@/lib/platform/auth';
import { prisma } from '@/lib/platform/db';
import { getStorage } from '@/lib/platform/storage';
import { ensureQueue } from '@/lib/platform/queueBootstrap';
import { checkAndIncrementUserQuota } from '@/lib/platform/rateLimit';
import { randomUUID } from 'crypto';

const MAX_BYTES = Number(process.env.MAX_UPLOAD_BYTES ?? 10 * 1024 * 1024);
const ALLOWED = new Set([
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/pdf',
  'text/plain',
]);

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user) return new NextResponse('Unauthorized', { status: 401 });

  const userId = session.user.id;
  const okQuota = await checkAndIncrementUserQuota(userId);
  if (!okQuota) {
    return NextResponse.json(
      { error: 'daily quota exceeded' },
      { status: 429 },
    );
  }

  const form = await req.formData();
  const file = form.get('file');
  if (!(file instanceof File)) return NextResponse.json({ error: 'file required' }, { status: 400 });
  if (file.size > MAX_BYTES) return NextResponse.json({ error: 'file too large' }, { status: 413 });
  if (!ALLOWED.has(file.type) && !/\.(docx|pdf|txt)$/i.test(file.name)) {
    return NextResponse.json({ error: 'unsupported type' }, { status: 415 });
  }

  const buf = Buffer.from(await file.arrayBuffer());
  const fileId = randomUUID().replace(/-/g, '');
  const storage = getStorage();
  const relPath = await storage.save(userId, fileId, file.name, buf);

  const uploaded = await prisma.uploadedFile.create({
    data: {
      id: fileId,
      user_id: userId,
      filename: file.name,
      size: file.size,
      mime_type: file.type || 'application/octet-stream',
      storage_path: relPath,
    },
  });
  const run = await prisma.detectionRun.create({
    data: { user_id: userId, file_id: uploaded.id, status: 'queued' },
  });

  const queue = ensureQueue();
  await queue.enqueue({ runId: run.id, userId, fileId: uploaded.id });

  return NextResponse.json({ runId: run.id, status: 'queued' }, { status: 202 });
}
```

- [ ] **Step 2: 提交**

```bash
git add app/api/detect/route.ts
git commit -m "feat(p3-task14): POST /api/detect — upload + enqueue + quota check"
```

---

### Task 15: app/api/detect/[id]/route.ts（GET 状态）

**Files:**
- Create: `app/api/detect/[id]/route.ts`

- [ ] **Step 1: 实现**

```ts
import { NextResponse, type NextRequest } from 'next/server';
import { auth } from '@/lib/platform/auth';
import { prisma } from '@/lib/platform/db';

export async function GET(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user) return new NextResponse('Unauthorized', { status: 401 });
  const { id } = await ctx.params;
  const run = await prisma.detectionRun.findUnique({
    where: { id },
    include: { file: true },
  });
  if (!run) return NextResponse.json({ error: 'not found' }, { status: 404 });
  if (run.user_id !== session.user.id && session.user.role !== 'admin') {
    return new NextResponse('Forbidden', { status: 403 });
  }
  return NextResponse.json({
    runId: run.id,
    status: run.status,
    filename: run.file.filename,
    started_at: run.started_at,
    completed_at: run.completed_at,
    total_issues: run.total_issues,
    severity: { high: run.high_count, mid: run.mid_count, low: run.low_count },
    report: run.status === 'completed' ? run.detection_report : null,
    error_message: run.error_message,
  });
}

export async function DELETE(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user) return new NextResponse('Unauthorized', { status: 401 });
  const { id } = await ctx.params;
  const run = await prisma.detectionRun.findUnique({ where: { id } });
  if (!run) return NextResponse.json({ error: 'not found' }, { status: 404 });
  if (run.user_id !== session.user.id && session.user.role !== 'admin') {
    return new NextResponse('Forbidden', { status: 403 });
  }
  await prisma.detectionRun.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
```

- [ ] **Step 2: 提交**

```bash
git add app/api/detect/\[id\]/route.ts
git commit -m "feat(p3-task15): GET /api/detect/[id] — status + report polling"
```

---

### Task 16: app/api/detect/[id]/download/route.ts（JSON 下载）

**Files:**
- Create: `app/api/detect/[id]/download/route.ts`

- [ ] **Step 1: 实现**

```ts
import { NextResponse, type NextRequest } from 'next/server';
import { auth } from '@/lib/platform/auth';
import { prisma } from '@/lib/platform/db';

export async function GET(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user) return new NextResponse('Unauthorized', { status: 401 });
  const { id } = await ctx.params;
  const run = await prisma.detectionRun.findUnique({
    where: { id },
    include: { file: true },
  });
  if (!run) return NextResponse.json({ error: 'not found' }, { status: 404 });
  if (run.user_id !== session.user.id && session.user.role !== 'admin') {
    return new NextResponse('Forbidden', { status: 403 });
  }
  if (run.status !== 'completed') {
    return NextResponse.json({ error: 'run not completed' }, { status: 409 });
  }
  const body = JSON.stringify(run.detection_report, null, 2);
  return new NextResponse(body, {
    status: 200,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'content-disposition': `attachment; filename="${run.file.filename}.detection.json"`,
    },
  });
}
```

- [ ] **Step 2: 提交**

```bash
git add app/api/detect/\[id\]/download/
git commit -m "feat(p3-task16): GET /api/detect/[id]/download — JSON export"
```

---

### Task 17: app/api/detect/[id]/feedback/route.ts（误报反馈）

**Files:**
- Create: `app/api/detect/[id]/feedback/route.ts`

- [ ] **Step 1: 实现**

```ts
import { NextResponse, type NextRequest } from 'next/server';
import { auth } from '@/lib/platform/auth';
import { prisma } from '@/lib/platform/db';
import { z } from 'zod';

const Body = z.object({
  issue_id: z.string().min(1),
  is_false_positive: z.boolean(),
  note: z.string().max(500).optional(),
});

export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user) return new NextResponse('Unauthorized', { status: 401 });
  const { id } = await ctx.params;
  const run = await prisma.detectionRun.findUnique({ where: { id } });
  if (!run) return NextResponse.json({ error: 'not found' }, { status: 404 });
  if (run.user_id !== session.user.id && session.user.role !== 'admin') {
    return new NextResponse('Forbidden', { status: 403 });
  }
  const parsed = Body.safeParse(await req.json());
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  const { issue_id, is_false_positive, note } = parsed.data;

  const fb = await prisma.issueFeedback.upsert({
    where: { run_id_issue_id_user_id: { run_id: id, issue_id, user_id: session.user.id } },
    update: { is_false_positive, note },
    create: { run_id: id, issue_id, user_id: session.user.id, is_false_positive, note },
  });
  return NextResponse.json({ ok: true, id: fb.id });
}
```

注：如项目无 `zod`，Task 1 deps 阶段补 `npm install zod`（轻量，~ 60KB）。

- [ ] **Step 2: 装 zod（如未装）**

```bash
npm install zod
```

- [ ] **Step 3: 提交**

```bash
git add app/api/detect/\[id\]/feedback/ package.json package-lock.json
git commit -m "feat(p3-task17): POST /api/detect/[id]/feedback — IssueFeedback upsert"
```

---

### Task 18: app/api/admin/runlogs/* — 适配新 schema

**Files:**
- Create: `app/api/admin/runlogs/route.ts`、`app/api/admin/runlogs/[id]/route.ts`

- [ ] **Step 1: 列表**

`app/api/admin/runlogs/route.ts`：

```ts
import { NextResponse, type NextRequest } from 'next/server';
import { auth } from '@/lib/platform/auth';
import { prisma } from '@/lib/platform/db';

export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session?.user || session.user.role !== 'admin') {
    return new NextResponse('Forbidden', { status: 403 });
  }
  const sp = req.nextUrl.searchParams;
  const limit = Math.min(Number(sp.get('limit') ?? 50), 200);
  const offset = Number(sp.get('offset') ?? 0);
  const userIdFilter = sp.get('user_id') ?? undefined;
  const filenameLike = sp.get('filename') ?? undefined;

  const where: any = {};
  if (userIdFilter) where.user_id = userIdFilter;
  if (filenameLike) where.file = { filename: { contains: filenameLike, mode: 'insensitive' } };

  const [rows, total] = await Promise.all([
    prisma.detectionRun.findMany({
      where,
      orderBy: { completed_at: 'desc' },
      include: { file: true, user: { select: { email: true, name: true, role: true } } },
      skip: offset,
      take: limit,
    }),
    prisma.detectionRun.count({ where }),
  ]);
  return NextResponse.json({ total, rows });
}
```

- [ ] **Step 2: 详情**

`app/api/admin/runlogs/[id]/route.ts`：

```ts
import { NextResponse, type NextRequest } from 'next/server';
import { auth } from '@/lib/platform/auth';
import { prisma } from '@/lib/platform/db';

export async function GET(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user || session.user.role !== 'admin') {
    return new NextResponse('Forbidden', { status: 403 });
  }
  const { id } = await ctx.params;
  const run = await prisma.detectionRun.findUnique({
    where: { id },
    include: {
      file: true,
      user: { select: { email: true, name: true, role: true } },
      llm_traces: { orderBy: { called_at: 'asc' } },
      feedbacks: true,
    },
  });
  if (!run) return NextResponse.json({ error: 'not found' }, { status: 404 });
  return NextResponse.json(run);
}
```

- [ ] **Step 3: 提交**

```bash
git add app/api/admin/runlogs/
git commit -m "feat(p3-task18): /api/admin/runlogs — list + detail (admin only, DetectionRun-based)"
```

---

### Task 19: 删除旧路由 + 旧 lib/runLog.ts

**Files:**
- Delete: `app/api/score/`、`app/api/rescore/`、`app/api/runlogs/`、`lib/runLog.ts`、`lib/auditTable.ts`、`lib/validateIssue.ts`、`components/ReviewWorkbench.tsx`

- [ ] **Step 1: 确认无 import 引用**

```bash
npx eslint app lib --ext .ts,.tsx
npx tsc --noEmit
```
若 `app/page.tsx` 或其他文件引用了 `ReviewWorkbench` / `auditTable` / `validateIssue` / `runLog`，先用空 placeholder（`export default function Page() { return <div>P4 重做</div>; }`）替换。

- [ ] **Step 2: 物理删除**

```bash
git rm -r app/api/score app/api/rescore app/api/runlogs lib/runLog.ts lib/auditTable.ts lib/validateIssue.ts components/ReviewWorkbench.tsx
```

- [ ] **Step 3: 替换 app/page.tsx 为占位**

```tsx
// app/page.tsx
export default function HomePage() {
  return (
    <main style={{ padding: 40 }}>
      <h1>doc-scorer</h1>
      <p>业务端主页 UI 由 P4 实现。当前可用 API：</p>
      <ul>
        <li><code>POST /api/detect</code></li>
        <li><code>GET /api/detect/[id]</code></li>
        <li><code>GET /api/detect/[id]/download</code></li>
      </ul>
    </main>
  );
}
```

- [ ] **Step 4: 验证编译 + 测试**

```bash
npx tsc --noEmit
npx vitest run
```
Expected: 通过。

- [ ] **Step 5: 提交**

```bash
git add -A
git commit -m "refactor(p3-task19): delete legacy score/rescore/runlogs/runLog/auditTable/validateIssue/ReviewWorkbench"
```

---

## Phase D: 集成测试 + 压测 + 工具脚本（Task 20-26）

### Task 20: scripts/createTestUser.ts（开发期辅助）

**Files:**
- Create: `scripts/createTestUser.ts`

- [ ] **Step 1: 实现**

```ts
// 用法：tsx scripts/createTestUser.ts <email> <name> <role> <password>
import { prisma } from '@/lib/platform/db';
import { hashPassword } from '@/lib/platform/auth';

async function main() {
  const [email, name, roleStr, pw] = process.argv.slice(2);
  if (!email || !name || !roleStr || !pw) {
    console.error('usage: tsx scripts/createTestUser.ts <email> <name> <presales|product|admin> <password>');
    process.exit(2);
  }
  const role = roleStr as 'presales' | 'product' | 'admin';
  const password_hash = await hashPassword(pw);
  const u = await prisma.user.upsert({
    where: { email },
    update: { name, role, password_hash, is_active: true },
    create: { email, name, role, password_hash, is_active: true },
  });
  console.log('user upserted:', u.id, u.email, u.role);
}

main().finally(() => prisma.$disconnect());
```

- [ ] **Step 2: package.json 加 script**

```json
"scripts": {
  ...
  "user:create": "tsx scripts/createTestUser.ts"
}
```

- [ ] **Step 3: 提交**

```bash
git add scripts/createTestUser.ts package.json
git commit -m "chore(p3-task20): script to create/upsert dev test users"
```

---

### Task 21: tests/integration/p3_auth.test.ts

**Files:**
- Create: `tests/integration/p3_auth.test.ts`

- [ ] **Step 1: 写测试**

```ts
import { describe, it, expect, beforeEach } from 'vitest';
import { prisma } from '@/lib/platform/db';
import { authorizeUser, hashPassword } from '@/lib/platform/auth';

describe('auth flow integration', () => {
  beforeEach(async () => {
    await prisma.loginAttempt.deleteMany();
    await prisma.user.deleteMany({ where: { email: 'flow@x.com' } });
    await prisma.user.create({
      data: {
        email: 'flow@x.com', name: 'F', role: 'presales',
        password_hash: await hashPassword('p4ss'), is_active: true,
      },
    });
  });

  it('correct credentials → user object', async () => {
    const u = await authorizeUser('flow@x.com', 'p4ss', null);
    expect(u?.email).toBe('flow@x.com');
  });

  it('5 wrong → locked → block correct attempt', async () => {
    for (let i = 0; i < 5; i++) await authorizeUser('flow@x.com', 'wrong', null);
    await expect(authorizeUser('flow@x.com', 'p4ss', null)).rejects.toThrow(/locked/i);
  });
});
```

- [ ] **Step 2: 跑**

```bash
npx vitest run tests/integration/p3_auth.test.ts
```

- [ ] **Step 3: 提交**

```bash
git add tests/integration/p3_auth.test.ts
git commit -m "test(p3-task21): auth flow integration (success + lockout)"
```

---

### Task 22: tests/integration/p3_quota.test.ts

**Files:**
- Create: `tests/integration/p3_quota.test.ts`

- [ ] **Step 1: 写测试**

```ts
import { describe, it, expect, beforeEach } from 'vitest';
import { prisma } from '@/lib/platform/db';
import { checkAndIncrementUserQuota } from '@/lib/platform/rateLimit';

describe('daily quota enforcement', () => {
  const uid = 'q-int';
  beforeEach(async () => {
    await prisma.detectionRun.deleteMany({ where: { user_id: uid } });
    await prisma.uploadedFile.deleteMany({ where: { user_id: uid } });
    await prisma.user.deleteMany({ where: { id: uid } });
    await prisma.user.create({
      data: { id: uid, email: 'q-int@x.com', name: 'q', role: 'presales',
              password_hash: 'x', daily_quota: 2 },
    });
    for (let i = 0; i < 2; i++) {
      const f = await prisma.uploadedFile.create({
        data: { user_id: uid, filename: 'a.txt', size: 1, mime_type: 'text/plain', storage_path: `${uid}/${i}.txt` },
      });
      await prisma.detectionRun.create({ data: { user_id: uid, file_id: f.id, status: 'completed' } });
    }
  });

  it('at quota → reject', async () => {
    expect(await checkAndIncrementUserQuota(uid)).toBe(false);
  });
});
```

- [ ] **Step 2: 跑 + 提交**

```bash
npx vitest run tests/integration/p3_quota.test.ts
git add tests/integration/p3_quota.test.ts
git commit -m "test(p3-task22): daily quota integration"
```

---

### Task 23: tests/integration/p3_api.test.ts（端到端 HTTP）

**Files:**
- Create: `tests/integration/p3_api.test.ts`、`tests/helpers/devServer.ts`

- [ ] **Step 1: 写 dev server helper**

`tests/helpers/devServer.ts`：

```ts
import { spawn, type ChildProcess } from 'child_process';

export async function startDevServer(port = 3010): Promise<{ url: string; close: () => Promise<void> }> {
  const proc: ChildProcess = spawn('npx', ['next', 'dev', '-p', String(port)], {
    env: { ...process.env, NEXTAUTH_URL: `http://localhost:${port}` },
    stdio: ['ignore', 'pipe', 'pipe'],
    shell: true,
  });
  await new Promise<void>((resolve, reject) => {
    let buf = '';
    const onData = (d: Buffer) => {
      buf += d.toString();
      if (buf.includes('Ready') || buf.includes('Local:')) resolve();
    };
    proc.stdout?.on('data', onData);
    proc.stderr?.on('data', onData);
    setTimeout(() => reject(new Error('dev server timeout')), 60_000);
  });
  return {
    url: `http://localhost:${port}`,
    close: async () => {
      proc.kill();
      await new Promise((r) => proc.on('exit', r));
    },
  };
}
```

- [ ] **Step 2: 写端到端测试**

```ts
import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { promises as fs } from 'fs';
import path from 'path';
import { CookieJar } from 'tough-cookie';
import { startDevServer } from '../helpers/devServer';
import { prisma } from '@/lib/platform/db';
import { hashPassword } from '@/lib/platform/auth';

let url: string;
let close: () => Promise<void>;
let jar: CookieJar;

/**
 * 用 tough-cookie jar 替代手工 set-cookie 字符串拼接。
 * 原因：NextAuth Credentials login 流程在 csrf + callback 两步会下发多个
 * Set-Cookie（next-auth.csrf-token + next-auth.session-token），undici/Node
 * fetch 在不同版本下对 multi-Set-Cookie 处理不一致（`headers.get` 可能只返回首条
 * 或逗号拼接，后者作为 Cookie 头无效），手工捕获非常脆弱。jar 自动解析、
 * 按 domain/path 存储、回放时合成符合规范的 Cookie 头。
 */
async function jarFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const cookieHeader = await jar.getCookieString(input);
  const headers = new Headers(init.headers);
  if (cookieHeader) headers.set('cookie', cookieHeader);
  const res = await fetch(input, { ...init, headers });
  // 把响应里的所有 Set-Cookie 写回 jar（headers.getSetCookie() 是 Node 18+ 标准 API）
  const setCookies = (res.headers as any).getSetCookie?.() ?? [];
  for (const sc of setCookies) {
    await jar.setCookie(sc, input);
  }
  return res;
}

async function login(email: string, password: string): Promise<void> {
  // 1) 拿 csrfToken（同时把 next-auth.csrf-token cookie 存进 jar）
  const csrfRes = await jarFetch(`${url}/api/auth/csrf`);
  const { csrfToken } = await csrfRes.json();
  // 2) 提交凭证（jar 自动带上 csrf cookie，并把 session-token 写回 jar）
  const res = await jarFetch(`${url}/api/auth/callback/credentials`, {
    method: 'POST',
    redirect: 'manual',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ email, password, csrfToken, callbackUrl: '/' }),
  });
  if (res.status >= 400) throw new Error(`login failed: ${res.status}`);
}

describe('P3 API end-to-end', () => {
  beforeAll(async () => {
    ({ url, close } = await startDevServer(3010));
    jar = new CookieJar();
    await prisma.detectionRun.deleteMany();
    await prisma.uploadedFile.deleteMany();
    await prisma.user.deleteMany({ where: { email: 'e2e@x.com' } });
    await prisma.user.create({
      data: { email: 'e2e@x.com', name: 'E', role: 'presales',
              password_hash: await hashPassword('e2e-pw'), is_active: true },
    });
    await login('e2e@x.com', 'e2e-pw');
  }, 90_000);

  afterAll(async () => { await close(); });

  it('unauth GET / redirects to /login', async () => {
    // 用空 jar 模拟未登录
    const emptyJar = new CookieJar();
    const cookieHeader = await emptyJar.getCookieString(`${url}/`);
    const res = await fetch(`${url}/`, { redirect: 'manual', headers: cookieHeader ? { cookie: cookieHeader } : {} });
    expect(res.status).toBe(307);
    expect(res.headers.get('location')).toContain('/login');
  });

  it('upload → poll → completed → download', async () => {
    const sample = Buffer.from('需求一：测试。\n需求二：占位。\n');
    const fd = new FormData();
    fd.set('file', new Blob([sample], { type: 'text/plain' }), 'sample.txt');

    const upload = await jarFetch(`${url}/api/detect`, { method: 'POST', body: fd });
    expect(upload.status).toBe(202);
    const { runId } = await upload.json();
    expect(runId).toBeTruthy();

    // 轮询
    let status = 'queued';
    const t0 = Date.now();
    while (status !== 'completed' && status !== 'failed') {
      if (Date.now() - t0 > 120_000) throw new Error('poll timeout');
      await new Promise((r) => setTimeout(r, 2000));
      const r = await jarFetch(`${url}/api/detect/${runId}`);
      ({ status } = await r.json());
    }
    expect(status).toBe('completed');

    // download
    const dl = await jarFetch(`${url}/api/detect/${runId}/download`);
    expect(dl.status).toBe(200);
    const text = await dl.text();
    expect(() => JSON.parse(text)).not.toThrow();
  }, 180_000);

  it('admin route 403 for presales', async () => {
    const r = await jarFetch(`${url}/api/admin/runlogs`);
    expect(r.status).toBe(403);
  });
});
```

- [ ] **Step 3: 跑**

```bash
npx vitest run tests/integration/p3_api.test.ts --testTimeout=300000
```

- [ ] **Step 4: 提交**

```bash
git add tests/helpers/devServer.ts tests/integration/p3_api.test.ts
git commit -m "test(p3-task23): end-to-end HTTP test (upload → poll → download → 403 admin)"
```

---

### Task 24: scripts/runP3StressTest.ts

**Files:**
- Create: `scripts/runP3StressTest.ts`

- [ ] **Step 1: 实现**

```ts
// 用法：tsx scripts/runP3StressTest.ts
// 目标：50 用户 × 各发 1 次上传 → 期望 10 in-flight，全部 completed，无错误
import { prisma } from '@/lib/platform/db';
import { hashPassword } from '@/lib/platform/auth';
import { startDevServer } from '../tests/helpers/devServer';

const N_USERS = 50;
const PASSWORD = 'stress-pw';

import { CookieJar } from 'tough-cookie';

async function jarFetch(jar: CookieJar, input: string, init: RequestInit = {}): Promise<Response> {
  const cookieHeader = await jar.getCookieString(input);
  const headers = new Headers(init.headers);
  if (cookieHeader) headers.set('cookie', cookieHeader);
  const res = await fetch(input, { ...init, headers });
  const setCookies = (res.headers as any).getSetCookie?.() ?? [];
  for (const sc of setCookies) await jar.setCookie(sc, input);
  return res;
}

async function loginAndUpload(url: string, email: string): Promise<string> {
  const jar = new CookieJar();
  const csrf = await jarFetch(jar, `${url}/api/auth/csrf`).then((r) => r.json());
  await jarFetch(jar, `${url}/api/auth/callback/credentials`, {
    method: 'POST',
    redirect: 'manual',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ email, password: PASSWORD, csrfToken: csrf.csrfToken, callbackUrl: '/' }),
  });

  const fd = new FormData();
  fd.set('file', new Blob([Buffer.from('需求 N：占位。')], { type: 'text/plain' }), 's.txt');
  const res = await jarFetch(jar, `${url}/api/detect`, { method: 'POST', body: fd });
  const { runId } = await res.json();
  return runId;
}

async function main() {
  // CI 友好：无真 LLM key 时直接跳过（不算失败）
  if (!process.env.MOONSHOT_API_KEY) {
    console.log('[stress] MOONSHOT_API_KEY not set, skipping (not a failure)');
    process.exit(0);
  }
  const { url, close } = await startDevServer(3011);
  try {
    // seed users
    for (let i = 0; i < N_USERS; i++) {
      const email = `stress-${i}@x.com`;
      await prisma.user.upsert({
        where: { email },
        update: {},
        create: { email, name: `s${i}`, role: 'presales', password_hash: await hashPassword(PASSWORD) },
      });
    }
    console.log(`[stress] seeded ${N_USERS} users`);

    const t0 = Date.now();
    const runIds = await Promise.all(
      Array.from({ length: N_USERS }, (_, i) => loginAndUpload(url, `stress-${i}@x.com`)),
    );
    console.log(`[stress] all ${N_USERS} uploads enqueued in ${Date.now() - t0}ms`);

    // 等所有 run 完成
    while (true) {
      const counts = await prisma.detectionRun.groupBy({
        by: ['status'],
        where: { id: { in: runIds } },
        _count: true,
      });
      const fmt = counts.map((c) => `${c.status}:${c._count}`).join(' ');
      console.log(`[stress] ${fmt}`);
      const completed = counts.find((c) => c.status === 'completed')?._count ?? 0;
      const failed = counts.find((c) => c.status === 'failed')?._count ?? 0;
      if (completed + failed >= N_USERS) {
        console.log(`[stress] DONE in ${Date.now() - t0}ms — completed=${completed} failed=${failed}`);
        if (failed > 0) process.exit(1);
        break;
      }
      await new Promise((r) => setTimeout(r, 2000));
    }
  } finally {
    await close();
  }
}

main().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
```

- [ ] **Step 2: package.json 加 script**

```json
"scripts": {
  ...
  "stress:p3": "tsx scripts/runP3StressTest.ts"
}
```

- [ ] **Step 3: 跑（如有真 LLM key 才跑；CI 默认跳过）**

```bash
# 需要 .env.local 有真 MOONSHOT_API_KEY 与 NEXTAUTH_SECRET
npm run stress:p3
```
Expected: 输出最后 `DONE` 且 `failed=0`。

- [ ] **Step 4: 提交**

```bash
git add scripts/runP3StressTest.ts package.json
git commit -m "test(p3-task24): 50-user stress harness for queue + concurrency limit"
```

---

### Task 25: README + 启动文档更新

**Files:**
- Modify: `README.md`

- [ ] **Step 1: 在 README 加一节**

```markdown
## P3 多用户使用指南

### 启动

```bash
docker compose -f docker-compose.dev.yml up -d   # 起 Postgres
cp .env.local.example .env.local                  # 填 NEXTAUTH_SECRET、MOONSHOT_API_KEY 等
npx prisma migrate deploy
npx prisma db seed                                # admin@local + 默认字典 + LLMConfig
npm run dev
```

### 创建用户

```bash
npm run user:create -- presales-a@local "售前 A" presales pw-secret
```

### API

| 方法 | 路径 | 说明 |
|---|---|---|
| POST | `/api/detect` | multipart 上传 docx/pdf/txt，返回 `{ runId, status: queued }` |
| GET | `/api/detect/[id]` | 查询 status；completed 时含 report |
| GET | `/api/detect/[id]/download` | JSON 下载（仅 completed） |
| POST | `/api/detect/[id]/feedback` | `{ issue_id, is_false_positive, note? }` |
| GET | `/api/admin/runlogs` | admin only：列表 |
| GET | `/api/admin/runlogs/[id]` | admin only：详情含 LLM trace |

### 测试

```bash
npx vitest run                        # 全套单测 + 集成
npm run stress:p3                     # 并发压测（需真 LLM key）
```
```

- [ ] **Step 2: 提交**

```bash
git add README.md
git commit -m "docs(p3-task25): README — multi-user setup + API table"
```

---

### Task 26: 最终全量回归 + ESLint + tsc

**Files:** 无新建

- [ ] **Step 1: lint**

```bash
npx eslint app lib tests scripts middleware.ts --ext .ts,.tsx
```
Expected: 0 errors。

- [ ] **Step 2: 类型检查**

```bash
npx tsc --noEmit
```
Expected: 0 errors。

- [ ] **Step 3: 全套测试（不含 stress，因需真 key）**

```bash
npx vitest run
```
Expected: 全 PASS。

- [ ] **Step 4: 验证业务层 import 边界**

```bash
npx eslint lib/domain/ --ext .ts
```
Expected: 0 errors（特别是确认 lib/domain 没有引入 next-auth/next/server/bcryptjs/fs/path）。

- [ ] **Step 5: smoke 端到端**

```bash
npm run dev
# 1. 浏览器 http://localhost:3000 → 跳 /login
# 2. 用 user:create 创的账号登录
# 3. 上传 samples/ 下任一 docx
# 4. 等 status=completed
# 5. 下载 JSON 看一眼
```

- [ ] **Step 6: 提交（验收 commit，无文件变化也保留以打 tag）**

```bash
git tag p3-acceptance
git log --oneline | head -30
```

---

## P3 验收清单

| 验收项 | 怎么验 |
|---|---|
| 用户登录 → 上传 → 状态轮询 → 看到 DetectionReport JSON | Task 23 集成测试 + Task 26 手工 smoke |
| 50 用户 + 10 in-flight 无错 | Task 24 stress 通过 |
| 未登录访问 `/`、`/runs/*`、`/history` 全部 302 → `/login` | Task 7 单测 + Task 23 |
| 非 admin 访问 `/admin/*`、`/api/admin/*` 全部 403 | Task 7 单测 + Task 23 |
| 用户日配额 > 100 → 429 | Task 22 集成测试 |
| 失败登录 5 次 → 锁 15 分钟 | Task 3 + Task 21 |
| `lib/runLog.ts`、`app/api/score|rescore|runlogs/*`、`lib/auditTable.ts`、`lib/validateIssue.ts`、`components/ReviewWorkbench.tsx` 全部从仓库消失 | Task 19 + `git ls-files` 验证 |
| 业务层 ESLint 边界（不可 import next-auth / next/server / fs / path / openai / bcryptjs / @auth/*） | Task 26 Step 4 |
| Prisma migration `p3_auth_session` 应用成功 | Task 2 + `npx prisma migrate status` |

---

## 与后续 plan 的接口约定

**P4（UI）依赖本 P3 提供的：**
- `auth()` server-side 拿 session（已就绪）
- `/api/detect/*` 完整 4 个端点（已就绪）
- `/api/admin/runlogs*` 列表 + 详情（已就绪，UI 自行渲染）
- middleware 路由保护（已就绪，P4 新建任何页面自动受保护）

**P5（部署）依赖本 P3 提供的：**
- 单进程 Worker pool 已能在一个 Next.js 节点内跑（无须独立 worker 进程）
- 文件存储是 `UPLOAD_DIR` 环境变量驱动（部署时挂载 volume 即可）
- 队列 max concurrency 由 `MAX_CONCURRENT_DETECTIONS` 环境变量驱动

**v2 切换路径**（不在本 plan 范围，仅 spec 备忘）：
- `Storage` 接口换 S3 实现
- `DetectionQueue` 换 BullMQ + Redis
- `notifyAdmin` sink 换钉钉 webhook
