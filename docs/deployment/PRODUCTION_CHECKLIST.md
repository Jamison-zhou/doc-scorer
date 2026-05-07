# 生产上线前检查清单（阶段 1 D 路径）

> 版本：2026-05-07
> 对应审查报告：`.review-log/20260507_audit_deployment_readiness.md`
> 适用场景：单机阿里云/腾讯云 ECS 4核8G + Ubuntu 22.04 + docker-compose

---

## 一、准备阶段（上线前 1 天）

### 1.1 服务器初始化

- [ ] ECS 购买并配置安全组，仅开放以下入站端口：
  - `22` (SSH，限公司 IP 段或跳板机 IP)
  - `8443` (D 路径 HTTPS，对外开放)
  - `80` (可选，Let's Encrypt HTTP-01 验证用，验证完可关)
- [ ] SSH key 登录，禁用密码登录
- [ ] 安装 Docker + docker-compose v2：
  ```bash
  curl -fsSL https://get.docker.com | sh
  sudo usermod -aG docker $USER
  # 重新登录后验证
  docker version && docker compose version
  ```
- [ ] 安装 nginx、curl、git：
  ```bash
  sudo apt update && sudo apt install -y nginx curl git
  ```

### 1.2 SSL 证书（Let's Encrypt DNS-01，无需开放 80 端口）

- [ ] 安装 acme.sh：
  ```bash
  curl https://get.acme.sh | sh
  ```
- [ ] 配置云厂商 DNS API 密钥（阿里云示例）：
  ```bash
  export Ali_Key="<阿里云 AccessKey>"
  export Ali_Secret="<阿里云 AccessSecret>"
  ```
- [ ] 签发证书（IP 直连用自签 or wildcard，域名购买后再签）：
  ```bash
  # IP 直连阶段：生成自签证书（浏览器会有警告，但售前内部使用可接受）
  sudo mkdir -p /etc/nginx/ssl
  sudo openssl req -x509 -nodes -days 365 -newkey rsa:2048 \
    -keyout /etc/nginx/ssl/doc-scorer.key \
    -out /etc/nginx/ssl/doc-scorer.crt \
    -subj "/CN=doc-scorer-internal"
  ```
- [ ] 证书文件路径：`/etc/nginx/ssl/doc-scorer.crt` + `doc-scorer.key`

---

## 二、环境变量配置（关键，安全敏感）

- [ ] 创建配置目录并设权限：
  ```bash
  sudo mkdir -p /etc/doc-scorer
  sudo touch /etc/doc-scorer/prod.env
  sudo chmod 600 /etc/doc-scorer/prod.env
  sudo chown root:root /etc/doc-scorer/prod.env
  ```

- [ ] 填入 `/etc/doc-scorer/prod.env`（参考 `.env.local.example`）：

  **必须重新生成的 Secrets（不要复用 .env.local 里的值）：**
  ```bash
  # NEXTAUTH_SECRET
  openssl rand -base64 32
  # LLM_KEY_ENCRYPTION_KEY
  openssl rand -base64 32
  ```

  ```env
  # ── Postgres ──
  POSTGRES_USER=docscorer
  POSTGRES_PASSWORD=<强密码，16位以上，含大小写+数字+符号>
  POSTGRES_DB=docscorer

  # ── App ──
  NODE_ENV=production
  DATABASE_URL=postgresql://docscorer:<POSTGRES_PASSWORD>@postgres:5432/docscorer?schema=public&connection_limit=20&pool_timeout=10
  UPLOAD_DIR=/app/uploads

  # ── NextAuth ──
  NEXTAUTH_SECRET=<openssl rand -base64 32 生成的新值>
  NEXTAUTH_URL=https://<公网IP>:8443          # D路径格式（阶段2切域名时改）

  # ── LLM ──
  LLM_PROVIDER=xiaomi                          # 或 moonshot
  XIAOMI_API_KEY=<正式 API Key>
  XIAOMI_BASE_URL=https://token-plan-cn.xiaomimimo.com/v1
  XIAOMI_DEFAULT_MODEL=mimo-v2.5-pro

  # ── 加密密钥 ──
  LLM_KEY_ENCRYPTION_KEY=<openssl rand -base64 32 生成的新值>

  # ── Seed 管理员（首次部署必须改）──
  SEED_ADMIN_EMAIL=admin@example.com
  SEED_ADMIN_PASSWORD=<强密码，16位以上>
  SEED_ADMIN_NAME=系统管理员

  # ── 限流 & 并发 ──
  MAX_CONCURRENT_DETECTIONS=10               # 看 LLM 限流再调
  RATE_LIMIT_LLM_PER_MIN=60
  DEFAULT_DAILY_QUOTA=100
  MAX_UPLOAD_BYTES=52428800                  # 50 MB（与 nginx 保持一致）
  ```

- [ ] 验证文件权限：`ls -la /etc/doc-scorer/prod.env` 应显示 `-rw-------`

---

## 三、代码部署

- [ ] 克隆仓库到服务器：
  ```bash
  git clone <repo-url> /opt/doc-scorer
  cd /opt/doc-scorer
  git checkout master
  ```

- [ ] 创建上传目录（宿主机挂载点）：
  ```bash
  mkdir -p /opt/doc-scorer/data/uploads
  chmod 755 /opt/doc-scorer/data/uploads
  ```

---

## 四、Docker 构建 & 启动

- [ ] 首次部署（含 seed 创建 admin 账号）：
  ```bash
  cd /opt/doc-scorer
  RUN_SEED_ON_START=1 docker compose up -d --build
  ```

- [ ] 查看启动日志，确认无报错：
  ```bash
  docker compose logs -f app
  # 期望看到：[entrypoint] running prisma migrate deploy...
  # 期望看到：[entrypoint] running seed...
  # 期望看到：[entrypoint] starting Next.js server...
  # 期望看到：Ready - started server on ...
  ```

- [ ] 验证健康检查：
  ```bash
  curl -s http://localhost:3000/api/health | python3 -m json.tool
  # 期望：{"ok": true, "db": "ok", ...}
  ```

---

## 五、nginx 配置

- [ ] 拷贝 D 路径配置：
  ```bash
  sudo cp /opt/doc-scorer/nginx/nginx.conf /etc/nginx/sites-available/doc-scorer.conf
  sudo ln -s /etc/nginx/sites-available/doc-scorer.conf /etc/nginx/sites-enabled/
  sudo rm -f /etc/nginx/sites-enabled/default
  ```

- [ ] 验证配置语法：`sudo nginx -t`

- [ ] 重启 nginx：`sudo nginx -s reload`

- [ ] 从外部访问验证：
  ```bash
  curl -sk https://<公网IP>:8443/api/health
  # 期望：{"ok": true, ...}
  ```

---

## 六、首次登录 & 安全设置

- [ ] 浏览器访问 `https://<公网IP>:8443`（自签证书需手动接受警告）
- [ ] 用 seed 的 admin 账号登录：`admin@example.com` / `SEED_ADMIN_PASSWORD`
- [ ] **立即修改管理员密码**（系统会强制提示，依赖 password_must_change 机制）
- [ ] 进入 `/admin/llm` 验证 LLM 配置已正确加载
- [ ] 进入 `/admin/users` 创建售前同事账号

---

## 七、备份配置

- [ ] 设置每日自动备份 cron：
  ```bash
  sudo crontab -e
  # 加入以下行：
  0 2 * * * /opt/doc-scorer/scripts/backup.sh >> /var/log/doc-scorer-backup.log 2>&1
  ```
- [ ] 手动跑一次备份验证正常：`/opt/doc-scorer/scripts/backup.sh`
- [ ] 确认备份文件生成：`ls -la /opt/doc-scorer/backups/`
- [ ] （推荐）配置备份上传 OSS：见 `scripts/backup.sh` 内注释

---

## 八、监控

- [ ] 安装 Uptime Kuma（同机，简单内部监控）：
  ```bash
  docker run -d --restart=unless-stopped \
    -p 3001:3001 \
    -v uptime-kuma:/app/data \
    --name uptime-kuma \
    louislam/uptime-kuma:1
  ```
- [ ] 配置监控项：`https://<公网IP>:8443/api/health`
- [ ] 配置告警通知（飞书/钉钉 webhook）

---

## 九、阶段 2 切换（备案完成后）

当 ICP 备案下来后，执行以下步骤（约 15 分钟）：

- [ ] 签发正式域名 SSL 证书（Let's Encrypt DNS-01 + 域名）
- [ ] 修改 `/etc/nginx/sites-available/doc-scorer.conf` → 使用 `nginx/nginx.production.conf`：
  - 替换 `YOUR_DOMAIN_HERE` 为真实域名
  - 替换证书路径
- [ ] 更新 `/etc/doc-scorer/prod.env`：
  ```env
  NEXTAUTH_URL=https://docscorer.example.cn
  ```
- [ ] 重启 app 容器：`docker compose up -d app`（不 rebuild，只读新 env）
- [ ] reload nginx：`sudo nginx -s reload`
- [ ] 验证域名访问正常
- [ ] 旧 IP+8443 入口保留 7 天后，安全组关闭 8443 入站

---

## 十、待决策项（上线前需你确认）

以下内容需要你提供具体值后才能完成：

| # | 项目 | 说明 | 状态 |
|---|------|------|------|
| 1 | 公网 IP | ECS 购买后获得 | 待定 |
| 2 | 域名 | 备案域名（如 docscorer.example.cn） | 待定 |
| 3 | OSS bucket 名 | 备份脚本 `scripts/backup.sh` 里需要填 | 待定 |
| 4 | OSS AccessKey | 备份上传 OSS 用 | 待定 |
| 5 | XIAOMI_API_KEY 正式 key | 确认是 Token Plan 还是按量计费 key | 待确认 |
| 6 | SEED_ADMIN_EMAIL | 管理员邮箱（可保持 admin@example.com 再改） | 待确认 |
| 7 | Let's Encrypt DNS API | 阿里云/腾讯云 DNS API 密钥（证书签发用） | 待定 |
