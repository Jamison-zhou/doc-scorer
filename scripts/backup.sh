#!/bin/sh
# ============================================================
# scripts/backup.sh — 每日数据库 + 上传文件备份
# ============================================================
# 职责：
#   1. pg_dump（容器内 postgres）→ gzip → 本地 backups/ 目录
#   2. 保留最近 14 天备份，自动清理过期文件
#   3. （可选）上传备份到阿里云 OSS / 腾讯云 COS
#   4. （可选）备份 uploads/ 目录（用户上传的 docx 文件）
#
# 使用：
#   手动测试：/opt/doc-scorer/scripts/backup.sh
#   设置 cron（推荐每日凌晨 2 点）：
#     sudo crontab -e
#     0 2 * * * /opt/doc-scorer/scripts/backup.sh >> /var/log/doc-scorer-backup.log 2>&1
#
# 环境变量（可 export 或在 /etc/doc-scorer/prod.env 里配置）：
#   BACKUP_DIR       备份输出目录，默认 /opt/doc-scorer/backups
#   POSTGRES_USER    Postgres 用户名，默认 docscorer
#   POSTGRES_DB      数据库名，默认 docscorer
#   KEEP_DAYS        保留天数，默认 14
#   OSS_ENABLED      是否上传 OSS，默认 0（1 启用）
#   OSS_BUCKET       阿里云 OSS bucket 名，如 my-docscorer-backup
#   OSS_PATH         OSS 内路径前缀，默认 doc-scorer/backups
#   UPLOADS_DIR      用户上传目录，默认 /opt/doc-scorer/data/uploads
#   UPLOADS_BACKUP   是否备份 uploads，默认 0（1 启用）
#
# 审查报告: .review-log/20260507_audit_deployment_readiness.md 🟢 #23
# ============================================================

set -e

# ── 配置项（带默认值）─────────────────────────────────────────
BACKUP_DIR="${BACKUP_DIR:-/opt/doc-scorer/backups}"
POSTGRES_USER="${POSTGRES_USER:-docscorer}"
POSTGRES_DB="${POSTGRES_DB:-docscorer}"
KEEP_DAYS="${KEEP_DAYS:-14}"
TIMESTAMP=$(date +%Y%m%d_%H%M%S)

OSS_ENABLED="${OSS_ENABLED:-0}"
OSS_BUCKET="${OSS_BUCKET:-}"        # TODO: 填入实际 OSS bucket 名
OSS_PATH="${OSS_PATH:-doc-scorer/backups}"

UPLOADS_DIR="${UPLOADS_DIR:-/opt/doc-scorer/data/uploads}"
UPLOADS_BACKUP="${UPLOADS_BACKUP:-0}"

# ── 创建备份目录 ──────────────────────────────────────────────
mkdir -p "${BACKUP_DIR}"

echo "[backup] ===== $(date '+%Y-%m-%d %H:%M:%S') 开始备份 ====="

# ── 1. 数据库备份 ─────────────────────────────────────────────
DB_BACKUP_FILE="${BACKUP_DIR}/db_${TIMESTAMP}.sql.gz"
echo "[backup] 正在备份数据库 → ${DB_BACKUP_FILE}"

# 通过 docker exec 连入 postgres 容器执行 pg_dump
# 容器名与 docker-compose.yml 的 container_name 一致
if docker exec doc-scorer-postgres pg_dump \
    -U "${POSTGRES_USER}" \
    -d "${POSTGRES_DB}" \
    --no-password \
    --format=plain \
    --encoding=UTF-8 2>/dev/null | gzip > "${DB_BACKUP_FILE}"; then
    echo "[backup] 数据库备份完成: ${DB_BACKUP_FILE} ($(du -sh "${DB_BACKUP_FILE}" | cut -f1))"
else
    echo "[backup] ❌ 数据库备份失败！" >&2
    # 清理可能的不完整文件
    rm -f "${DB_BACKUP_FILE}"
    exit 1
fi

# ── 2. 上传文件备份（可选）───────────────────────────────────
if [ "${UPLOADS_BACKUP}" = "1" ] && [ -d "${UPLOADS_DIR}" ]; then
    UPLOADS_BACKUP_FILE="${BACKUP_DIR}/uploads_${TIMESTAMP}.tar.gz"
    echo "[backup] 正在备份 uploads → ${UPLOADS_BACKUP_FILE}"
    tar -czf "${UPLOADS_BACKUP_FILE}" -C "$(dirname "${UPLOADS_DIR}")" \
        "$(basename "${UPLOADS_DIR}")" 2>/dev/null && \
        echo "[backup] uploads 备份完成: ${UPLOADS_BACKUP_FILE} ($(du -sh "${UPLOADS_BACKUP_FILE}" | cut -f1))" || \
        echo "[backup] ⚠️  uploads 备份失败，继续" >&2
fi

# ── 3. 清理过期备份（本地保留 KEEP_DAYS 天）────────────────────
echo "[backup] 清理 ${KEEP_DAYS} 天前的备份..."
find "${BACKUP_DIR}" -name "db_*.sql.gz"       -mtime "+${KEEP_DAYS}" -delete
find "${BACKUP_DIR}" -name "uploads_*.tar.gz"  -mtime "+${KEEP_DAYS}" -delete
echo "[backup] 当前备份数量: $(find "${BACKUP_DIR}" -name "*.gz" | wc -l)"

# ── 4. 上传到 OSS（可选，需安装 ossutil）────────────────────────
if [ "${OSS_ENABLED}" = "1" ]; then
    if ! command -v ossutil > /dev/null 2>&1; then
        echo "[backup] ⚠️  OSS_ENABLED=1 但未找到 ossutil，跳过 OSS 上传" >&2
        echo "[backup]   安装方式：curl -o /usr/local/bin/ossutil https://gosspublic.alicdn.com/ossutil/1.7.18/ossutil64 && chmod +x /usr/local/bin/ossutil"
    elif [ -z "${OSS_BUCKET}" ]; then
        echo "[backup] ⚠️  OSS_ENABLED=1 但 OSS_BUCKET 未设置，跳过 OSS 上传" >&2
    else
        echo "[backup] 上传到 OSS: oss://${OSS_BUCKET}/${OSS_PATH}/"
        ossutil cp "${DB_BACKUP_FILE}" \
            "oss://${OSS_BUCKET}/${OSS_PATH}/$(basename "${DB_BACKUP_FILE}")" \
            --config-file /etc/ossutil/config 2>/dev/null && \
            echo "[backup] OSS 上传成功" || \
            echo "[backup] ⚠️  OSS 上传失败，本地备份仍然有效" >&2

        # OSS 上保留 30 天（通过 OSS 生命周期规则配置，脚本不做清理）
    fi
fi

echo "[backup] ===== 备份完成 ====="
