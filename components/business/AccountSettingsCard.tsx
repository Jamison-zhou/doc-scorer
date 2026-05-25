"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Avatar } from "@/components/admin/Avatar";
import { ChangePasswordForm } from "@/app/me/ChangePasswordForm";

const ROLE_LABEL: Record<string, string> = {
  presales: "售前",
  pm: "PM",
  director: "总监",
  admin: "管理员",
  product: "PM",
  product_new: "PM",
  region_pm: "PM",
  standards_pm: "PM",
};

interface AccountUser {
  name: string;
  role: string;
  avatar_url: string | null;
}

export function AccountSettingsCard({ user }: { user: AccountUser }) {
  const router = useRouter();
  const inputRef = React.useRef<HTMLInputElement | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [err, setErr] = React.useState<string | null>(null);
  const [optimisticUrl, setOptimisticUrl] = React.useState<string | null>(null);
  const currentUrl = optimisticUrl ?? user.avatar_url;

  function pickFile() {
    if (busy) return;
    setErr(null);
    inputRef.current?.click();
  }

  async function onFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    if (file.size > 2 * 1024 * 1024) {
      setErr(`图片太大: 当前 ${(file.size / 1024 / 1024).toFixed(2)} MB, 上限 2 MB`);
      return;
    }
    if (!/^image\/(jpeg|png|webp)$/i.test(file.type)) {
      setErr(`只支持 jpg / png / webp (当前: ${file.type || "未知"})`);
      return;
    }

    setBusy(true);
    setErr(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/me/avatar", { method: "POST", body: fd });
      const j = (await res.json()) as { ok?: boolean; avatar_url?: string; error?: string; message?: string };
      if (!res.ok || !j.ok || !j.avatar_url) {
        throw new Error(j.message ?? j.error ?? `HTTP ${res.status}`);
      }
      setOptimisticUrl(j.avatar_url);
      router.refresh();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "上传失败");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="at-card">
      <div className="at-card-eyebrow" style={{ marginBottom: 16 }}>
        ACCOUNT · 账号
      </div>

      <div className="me-identity">
        <div className={`me-avatar-ring${busy ? " is-busy" : ""}`}>
          <Avatar name={user.name} size={72} avatarUrl={currentUrl} />
        </div>

        <div className="me-identity-body">
          <h2 className="me-identity-name">
            {user.name}
            <span className={`role-pill ${user.role}`}>
              <span className="d" />
              {ROLE_LABEL[user.role] ?? user.role}
            </span>
          </h2>
          <button
            type="button"
            onClick={pickFile}
            disabled={busy}
            className="at-btn me-btn-press"
            style={{ padding: "7px 15px", fontSize: 12.5 }}
          >
            {busy ? "上传中…" : "更换头像"}
          </button>
          <div className="me-hint">jpg / png / webp, 最大 2 MB</div>
        </div>
      </div>

      {err && (
        <div className="me-alert" role="alert">
          <span style={{ flex: 1 }}>{err}</span>
          <button type="button" onClick={() => setErr(null)} className="me-alert-dismiss" aria-label="关闭">
            关闭
          </button>
        </div>
      )}

      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={onFileChange}
        style={{ display: "none" }}
      />

      <hr className="me-divider" />

      <p className="me-section-label">密码</p>
      <ChangePasswordForm embedded />
    </div>
  );
}
