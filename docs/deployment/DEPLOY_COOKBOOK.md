# doc-scorer 部署 Cookbook(给运维)

> 版本: 2026-05-11 · 阶段 1 D 路径(IP + 8443 + 自签证书)
> 配套清单文档: [`PRODUCTION_CHECKLIST.md`](./PRODUCTION_CHECKLIST.md)(checklist 形式)
> 本文档为"逐 block 复制粘贴可跑"的 cookbook 形式。
>
> **预计耗时**: 全程 2-4 小时(含 ECS 购买和测试)

---

## 前置:你需要先准备的 7 件事

| # | 项 | 备注 |
|---|---|---|
| 1 | 一台阿里云/腾讯云 **ECS** | 4 核 8G / Ubuntu 22.04 / 40G+ 硬盘 |
| 2 | 公网 **IP** | ECS 购买后自动分配 |
| 3 | **LLM API Key** | Kimi(Moonshot) 或 小米 MiMo 二选一 |
| 4 | **代码仓库** SSH/HTTPS URL | 云效 / Gitee / GitHub |
| 5 | 管理员邮箱 + 强密码 | 首次登录用,登录后立即改 |
| 6 | (可选)备份 OSS | 阿里云 OSS / 腾讯云 COS |
| 7 | (可选)告警 webhook | 飞书 / 钉钉 / 企业微信 |

---

## ★ 全文占位符(运维 Ctrl+H 全局替换)

把下面 8 个 `<REPLACE_*>` 全部替换为真实值,然后逐 block 复制粘贴:

| 占位符 | 含义 | 示例 |
|---|---|---|
| `<REPLACE_PUBLIC_IP>` | ECS 公网 IP | `47.96.123.45` |
| `<REPLACE_REPO_URL>` | 代码仓库 URL | `git@codeup.aliyun.com:xxx/doc-scorer.git` |
| `<REPLACE_DB_PASSWORD>` | Postgres 密码(16 位+ 强密码) | 由 `openssl rand -base64 16` 生成 |
| `<REPLACE_ADMIN_EMAIL>` | 管理员邮箱 | `admin@yourcompany.com` |
| `<REPLACE_ADMIN_PASSWORD>` | 管理员密码(16 位+) | 由 `openssl rand -base64 16` 生成 |
| `<REPLACE_LLM_PROVIDER>` | LLM 厂商 | `moonshot`(Kimi) 或 `xiaomi`(MiMo) |
| `<REPLACE_LLM_API_KEY>` | LLM API Key | 厂商控制台拿 |
| `<REPLACE_LLM_MODEL>` | LLM 模型名 | `kimi-k2.6` / `moonshot-v1-128k` / `mimo-v2.5-pro` |

---

## Step 1:ECS 初始化(5 分钟)

```bash
# 以下命令在 ECS 内 SSH 后执行 (root 或 sudoer)

# 1.1 更新系统 + 装基础工具
sudo apt update && sudo apt upgrade -y
sudo apt install -y curl git nginx vim jq python3 ufw

# 1.2 防火墙: 只开 SSH + 8443
sudo ufw allow 22/tcp
sudo ufw allow 8443/tcp
sudo ufw --force enable
sudo ufw status

# 1.3 装 Docker + Docker Compose v2
curl -fsSL https://get.docker.com | sh
sudo usermod -aG docker $USER
# ↓ 重新 SSH 登录,让 docker 组生效
exit
```

**重新 SSH 后**:

```bash
# 验证 docker 装好
docker version && docker compose version

# 应看到 docker 24+ 和 compose 2.x+
```

---

## Step 2:克隆代码 + 准备目录(2 分钟)

```bash
# 2.1 克隆代码
sudo git clone <REPLACE_REPO_URL> /opt/doc-scorer
cd /opt/doc-scorer
sudo chown -R $USER:$USER /opt/doc-scorer

# 2.2 准备 uploads 持久化目录
mkdir -p /opt/doc-scorer/data/uploads
chmod 755 /opt/doc-scorer/data/uploads

# 2.3 准备 secrets 目录
sudo mkdir -p /etc/doc-scorer
sudo chmod 700 /etc/doc-scorer
```

---

## Step 3:生成 secrets + 写配置(3 分钟)

```bash
# 3.1 生成 3 个独立 secret(全部记下来,prod.env 要填)
echo "NEXTAUTH_SECRET=$(openssl rand -base64 32)"
echo "LLM_KEY_ENCRYPTION_KEY=$(openssl rand -base64 32)"
echo "POSTGRES_PASSWORD=$(openssl rand -base64 16)"
```

**把上面 3 行输出记下来**(或者直接重定向到 prod.env 也行)。

```bash
# 3.2 创建 prod.env (路径: /etc/doc-scorer/prod.env)
sudo tee /etc/doc-scorer/prod.env > /dev/null <<'EOF'
# ── Postgres ──
POSTGRES_USER=docscorer
POSTGRES_PASSWORD=<REPLACE_DB_PASSWORD>
POSTGRES_DB=docscorer

# ── App ──
NODE_ENV=production
DATABASE_URL=postgresql://docscorer:<REPLACE_DB_PASSWORD>@postgres:5432/docscorer?schema=public&connection_limit=20&pool_timeout=10
UPLOAD_DIR=/app/uploads

# ── NextAuth ──
NEXTAUTH_SECRET=<把上面 echo 出来的 NEXTAUTH_SECRET 整段贴这里>
NEXTAUTH_URL=https://<REPLACE_PUBLIC_IP>:8443

# ── LLM (Kimi/MiMo 二选一)──
LLM_PROVIDER=<REPLACE_LLM_PROVIDER>
# 如果用 Kimi (Moonshot):
MOONSHOT_API_KEY=<REPLACE_LLM_API_KEY>
MOONSHOT_BASE_URL=https://api.moonshot.cn/v1
MOONSHOT_DEFAULT_MODEL=<REPLACE_LLM_MODEL>
# 如果用 MiMo (注释掉上面 3 行,取消注释下面):
# XIAOMI_API_KEY=<REPLACE_LLM_API_KEY>
# XIAOMI_BASE_URL=https://token-plan-cn.xiaomimimo.com/v1
# XIAOMI_DEFAULT_MODEL=<REPLACE_LLM_MODEL>

# ── 加密 ──
LLM_KEY_ENCRYPTION_KEY=<把上面 echo 出来的 LLM_KEY_ENCRYPTION_KEY 整段贴这里>

# ── 首次 seed 的管理员账号(登录后立即改密)──
SEED_ADMIN_EMAIL=<REPLACE_ADMIN_EMAIL>
SEED_ADMIN_PASSWORD=<REPLACE_ADMIN_PASSWORD>
SEED_ADMIN_NAME=系统管理员

# ── 限流 & 配额(默认值通常够用)──
MAX_CONCURRENT_DETECTIONS=10
RATE_LIMIT_LLM_PER_MIN=60
DEFAULT_DAILY_QUOTA=100
MAX_UPLOAD_BYTES=10485760
EOF

# 3.3 锁权限(只能 root 读)
sudo chmod 600 /etc/doc-scorer/prod.env
sudo chown root:root /etc/doc-scorer/prod.env

# 3.4 把 Ctrl+H 没替换到的占位符再过一遍
grep -c "REPLACE_" /etc/doc-scorer/prod.env
# 应该返回 0 — 如果还有 REPLACE_xxx 没替换,用 sudo vim /etc/doc-scorer/prod.env 修
```

---

## Step 4:签自签 SSL 证书(1 分钟)

> 阶段 1 用自签证书 — 浏览器会有"不安全"警告,售前内部使用可接受。
> 阶段 2(备案后)切换到 Let's Encrypt 正式证书,见 [`PRODUCTION_CHECKLIST.md`](./PRODUCTION_CHECKLIST.md) §九。

```bash
sudo mkdir -p /etc/nginx/ssl
sudo openssl req -x509 -nodes -days 365 -newkey rsa:2048 \
  -keyout /etc/nginx/ssl/doc-scorer.key \
  -out /etc/nginx/ssl/doc-scorer.crt \
  -subj "/CN=doc-scorer-internal"
sudo chmod 600 /etc/nginx/ssl/doc-scorer.key
```

---

## Step 5:启动应用容器(5-15 分钟,首次镜像构建较慢)

```bash
cd /opt/doc-scorer

# 5.1 首次部署: RUN_SEED_ON_START=1 让 entrypoint 跑一次 seed 写入 admin 账号
RUN_SEED_ON_START=1 docker compose up -d --build

# 5.2 跟日志确认启动成功
docker compose logs -f app
# 期望看到这几行(按顺序):
#   [entrypoint] running prisma migrate deploy...
#   [entrypoint] running seed...
#   [entrypoint] starting Next.js server...
#   Ready - started server on 0.0.0.0:3000
# 看到 Ready 后按 Ctrl+C 退出日志查看

# 5.3 健康检查
curl -s http://localhost:3000/api/health | python3 -m json.tool
# 期望: {"ok": true, "db": "ok", ...}
```

---

## Step 6:nginx 反代(3 分钟)

```bash
# 6.1 用项目自带的 D 路径 nginx 配置
sudo cp /opt/doc-scorer/nginx/nginx.conf /etc/nginx/sites-available/doc-scorer.conf
sudo ln -sf /etc/nginx/sites-available/doc-scorer.conf /etc/nginx/sites-enabled/doc-scorer.conf
sudo rm -f /etc/nginx/sites-enabled/default

# 6.2 校验语法 + 重启
sudo nginx -t
sudo systemctl restart nginx

# 6.3 外部验证
curl -sk https://localhost:8443/api/health
# 期望: {"ok": true, ...}
```

---

## Step 7:首次登录 + 改密(5 分钟)

```
浏览器打开: https://<REPLACE_PUBLIC_IP>:8443
  ↓
点击"高级 / 继续访问"(自签证书警告,接受即可)
  ↓
登录: <REPLACE_ADMIN_EMAIL> / <REPLACE_ADMIN_PASSWORD>
  ↓
系统强制要求改密 → 设新密码(记下来)
  ↓
访问 /admin/llm → 验证 LLM 配置已加载,点"测试"按钮 → 应返回成功
  ↓
访问 /admin/users → 给售前同事开账号
```

---

## Step 8:配置每日备份(2 分钟,推荐)

```bash
# 8.1 手动跑一次确认脚本能用
/opt/doc-scorer/scripts/backup.sh
ls -la /opt/doc-scorer/backups/
# 应看到一个 .sql.gz 文件

# 8.2 加 cron 每天凌晨 2 点跑
(sudo crontab -l 2>/dev/null; echo "0 2 * * * /opt/doc-scorer/scripts/backup.sh >> /var/log/doc-scorer-backup.log 2>&1") | sudo crontab -

# 8.3 验证 cron 加好了
sudo crontab -l
```

如果要把备份上传到阿里云 OSS,在 `/opt/doc-scorer/scripts/backup.sh` 末尾追加 OSS 命令(`ossutil cp ...`,需要装 [ossutil](https://help.aliyun.com/zh/oss/developer-reference/ossutil-overview))。

---

## Step 9:配置监控(可选,5 分钟)

```bash
# 装 Uptime Kuma(轻量,同机跑)
docker run -d --restart=unless-stopped \
  -p 3001:3001 \
  -v uptime-kuma:/app/data \
  --name uptime-kuma \
  louislam/uptime-kuma:1

# 浏览器开: http://<REPLACE_PUBLIC_IP>:3001
# 首次访问设管理员 → 添加 monitor:
#   - URL: https://localhost:8443/api/health
#   - 间隔: 60 秒
#   - 关键字: "ok":true
#   - 通知: 配置飞书 webhook
```

注意:Uptime Kuma 的 3001 端口你**只用 SSH 隧道访问**,**不要在防火墙开放**(避免暴露监控控制台)。

---

## 常见问题排查

### Q1: `docker compose up` 失败,提示 "permission denied"
- 没装好 docker 组,重新 SSH 让 docker 组生效

### Q2: 容器起来但 `curl /api/health` 报 `database "ok": false`
- 检查 `prod.env` 里 `DATABASE_URL` 是不是 `@postgres:5432`(容器内 hostname 是 `postgres` 不是 `localhost`)
- 跑 `docker compose logs postgres` 看 Postgres 容器日志,可能密码错或还没起来

### Q3: 登录页打不开,浏览器报 SSL 警告
- 自签证书正常会有警告,点"高级 → 继续访问"
- 阶段 2 换 Let's Encrypt 证书就没警告

### Q4: 检测一直 queued,不开始跑
- `docker compose logs app` 看 worker 是否启动
- 一般是 LLM API Key 无效,跑 `/admin/llm` 的"测试"按钮验证

### Q5: 上线后改了 env(比如换 LLM key)怎么生效?
```bash
sudo vim /etc/doc-scorer/prod.env   # 改值
cd /opt/doc-scorer
docker compose up -d app             # 不 rebuild,只重启 app 容器,读新 env
```

### Q6: 想看 app 容器内日志归档?
```bash
docker compose logs --tail 200 -f app    # 实时
docker compose logs --since 1h app       # 过去 1 小时
```

---

## 阶段 2:备案完成后切正式域名(15 分钟,后期)

见 [`PRODUCTION_CHECKLIST.md`](./PRODUCTION_CHECKLIST.md) §九(用 acme.sh 签 Let's Encrypt 证书 + 切换 nginx 配置 + 更新 NEXTAUTH_URL)。

---

## 上线后跑一遍冒烟测试

最少跑通这 3 条流程才算上线成功:

1. **管理员**登录 → 改密 → 进 `/admin/llm` 点测试按钮 ✅
2. **新建一个售前账号** → 用售前账号登录 → 上传一份 docx → 等 60 秒 → 看到检测报告 ✅
3. **/admin/runlogs** 能看到刚才那条 run 的详情 + AI 评审 ✅

3 条都过 = 上线成功,可以推给业务用了。

---

## 安全说明: trustHost 与 admin 权限兜底

以下行为是**有意设计**,不是漏洞;安全扫描或代码审查时请勿当作缺陷反复修复。

### trustHost (NextAuth)

`lib/platform/auth.config.ts` 中 `trustHost: true` 用于非 Vercel 部署(内网 IP + 8443、自签证书、nginx 反代)。NextAuth 会接受请求 Host 头,避免 `UntrustedHost` 导致登录失败。

**边界**: 仅在内网或受控入口后部署;公网暴露时 nginx 应固定 `Host` / 使用正式域名,并配合 HTTPS。

### admin 角色 bypass

`hasPermission` / `requirePermission` 对 `role === "admin"` 直接放行全部权限键。原因: 避免旧 session 权限数组为空、或新增 permission 后未重新登录时管理员被误拦。

**边界**: admin 账号仅给运维/超管;日常 PM/售前用细分角色,不共享 admin 账号。
