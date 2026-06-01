"use client";

import * as React from "react";
import Link from "next/link";
import { Avatar } from "../Avatar";
import type { Role, UserRow } from "./userTableTypes";
import { formatRelative, normalizeRoleForSelect } from "./userTableModel";
import { I } from "./UserTableIcons";

/* ============================================================
   Row
   ============================================================ */
interface RowProps {
  user: UserRow;
  isMe: boolean;
  isSelected: boolean;
  onSelect: () => void;
  onPatch: (patch: Partial<UserRow>) => void;
  onResetPassword: () => void;
  onDelete: () => void;
}

export function UserRowView({ user, isMe, isSelected, onSelect, onPatch, onResetPassword, onDelete }: RowProps) {
  // null = 无上限. UI 用 -1 表示 null,方便 number input
  const [quotaLocal, setQuotaLocal] = React.useState<number | null>(user.daily_quota);
  React.useEffect(() => setQuotaLocal(user.daily_quota), [user.daily_quota]);
  const isUnlimited = quotaLocal === null;

  return (
    <tr
      className={`${isSelected ? "selected" : ""} ${isMe ? "self" : ""}`}
      onClick={onSelect}
    >
      <td>
        <div className="cell-name">
          <Avatar name={user.name} avatarUrl={user.avatar_url} />
          <div className="nm">
            <b>
              <Link
                href={`/admin/users/${user.id}`}
                style={{ color: "inherit", textDecoration: "none" }}
                onClick={(e) => e.stopPropagation()}
                title="查看用户详情"
              >
                {user.name}
              </Link>
              {isMe && <span className="self-tag">自己</span>}
            </b>
            <small>
              {user.email ?? user.phone ?? "—"}
              {(user.runs_30d ?? 0) > 0 && (
                <>
                  <span style={{ color: "var(--ink-4)", margin: "0 5px" }}>·</span>
                  <span style={{ color: "var(--ink-3)" }}>
                    近 30 天 <b style={{ color: "var(--ink-2)" }}>{user.runs_30d}</b> 次检测
                  </span>
                  {user.last_run_at && (
                    <>
                      <span style={{ color: "var(--ink-4)", margin: "0 5px" }}>·</span>
                      <span style={{ color: "var(--ink-3)" }}>
                        上次检测 {formatRelative(user.last_run_at)}
                      </span>
                    </>
                  )}
                </>
              )}
            </small>
          </div>
        </div>
      </td>
      <td>
        <select
          className="role-sel"
          // legacy 角色 (product / product_new / region_pm / standards_pm) 已合并到 pm,
          // 显示时映射成 pm 让 select 正确高亮 PM 选项, 不再 fallback 到首项 admin
          value={normalizeRoleForSelect(user.role)}
          disabled={isMe}
          onClick={(e) => e.stopPropagation()}
          onChange={(e) => onPatch({ role: e.target.value as Role })}
        >
          <option value="admin">管理员</option>
          <option value="director">总监</option>
          <option value="pm">PM</option>
          <option value="presales">售前</option>
        </select>
      </td>
      <td onClick={(e) => e.stopPropagation()}>
        {isUnlimited ? (
          <button
            type="button"
            className="muted-2 mono"
            style={{ fontSize: 11, padding: "2px 8px", border: "1px dashed var(--line)", borderRadius: 4, background: "transparent", cursor: "pointer" }}
            title="点击设置上限"
            onClick={() => {
              setQuotaLocal(20);
              onPatch({ daily_quota: 20 });
            }}
          >
            无上限
          </button>
        ) : (
          <>
            <input
              type="number"
              className="qn mono"
              value={quotaLocal ?? 0}
              step={50}
              min={0}
              onChange={(e) => setQuotaLocal(Number(e.target.value))}
              onBlur={() => {
                if (quotaLocal !== user.daily_quota && quotaLocal !== null && Number.isFinite(quotaLocal)) {
                  onPatch({ daily_quota: quotaLocal });
                }
              }}
            />
            <span className="muted-2 mono" style={{ fontSize: 11, marginLeft: 4 }}>/日</span>
            <button
              type="button"
              className="muted-2"
              style={{ fontSize: 10, marginLeft: 6, padding: 0, border: "none", background: "transparent", color: "var(--ink-3)", cursor: "pointer", textDecoration: "underline" }}
              title="设置为无上限"
              onClick={() => {
                setQuotaLocal(null);
                onPatch({ daily_quota: null });
              }}
            >
              设无上限
            </button>
          </>
        )}
      </td>
      <td>
        <div className="status-cell" onClick={(e) => e.stopPropagation()}>
          <button
            className={`toggle ${user.is_active ? "on" : ""} ${isMe ? "disabled" : ""}`}
            disabled={isMe}
            onClick={() => !isMe && onPatch({ is_active: !user.is_active })}
            aria-label={user.is_active ? "已启用" : "已停用"}
            type="button"
          />
          <span className={`lbl ${user.is_active ? "on" : "off"}`}>
            {user.is_active ? "启用" : "停用"}
          </span>
        </div>
      </td>
      <td className="mono-cell">
        {user.last_login_at ? (
          formatRelative(user.last_login_at)
        ) : (
          <span className="muted-2">从未登录</span>
        )}
      </td>
      <td>
        <div className="row-acts" onClick={(e) => e.stopPropagation()}>
          <button
            className="ic"
            type="button"
            title="重置密码"
            onClick={onResetPassword}
            disabled={isMe}
            style={isMe ? { opacity: 0.35, cursor: "not-allowed" } : undefined}
          >
            {I.key}
          </button>
          <button
            className="ic danger"
            type="button"
            title={isMe ? "不能删除自己" : "删除(标记停用,可恢复)"}
            disabled={isMe || !user.is_active}
            onClick={onDelete}
            style={isMe || !user.is_active ? { opacity: 0.35, cursor: "not-allowed" } : undefined}
          >
            {I.trash}
          </button>
        </div>
      </td>
    </tr>
  );
}
