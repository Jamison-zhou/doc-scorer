"use client";

/**
 * OnboardingCompleteButton —— 新人导览完成按钮 (Client Component)
 *
 * POST /api/admin/onboarding/complete → 更新 User.onboarded_at
 * 完成后刷新页面显示完成时间
 */

import React from "react";
import { useRouter } from "next/navigation";

interface Props {
  isCompleted: boolean;
}

export function OnboardingCompleteButton({ isCompleted }: Props) {
  const router = useRouter();
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  if (isCompleted) {
    return (
      <div
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: 6,
          padding: "8px 16px",
          background: "var(--ok)",
          color: "#fff",
          borderRadius: 6,
          fontSize: 13,
          fontWeight: 600,
          cursor: "default",
        }}
      >
        ✓ 已完成
      </div>
    );
  }

  async function handleComplete() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/onboarding/complete", {
        method: "POST",
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error((j as { error?: string }).error ?? `HTTP ${res.status}`);
      }
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "操作失败");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div style={{ textAlign: "right" }}>
      <button
        onClick={handleComplete}
        disabled={loading}
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: 6,
          padding: "8px 16px",
          background: loading ? "var(--ink-3)" : "var(--accent)",
          color: "#fff",
          borderRadius: 6,
          fontSize: 13,
          fontWeight: 600,
          border: "none",
          cursor: loading ? "not-allowed" : "pointer",
        }}
      >
        {loading ? "保存中…" : "标记为完成"}
      </button>
      {error && (
        <div style={{ fontSize: 11, color: "var(--high)", marginTop: 6 }}>{error}</div>
      )}
    </div>
  );
}
