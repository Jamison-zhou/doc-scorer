"use client";

/**
 * StandardModulesPanel —— /admin/standard-modules 主面板 (Client Component)
 *
 * 2 tabs (query param 切换):
 *   - "已发布标准模块" (modules,默认):列表显示 name / version / description / promoted_at / 是否上架 / [查看 markdown]
 *   - "候选模式" (candidates):按 reuse_count desc 显示 name / N/199 / 行业 / 状态 / [审批] [拒绝]
 *
 * 行点击展开 → 显示 markdown content + 操作按钮(候选 tab)。
 * 模块行 [查看 markdown] 弹同款抽屉。
 *
 * 数据流:
 *   - SSR 给 initial 数据
 *   - 切 tab 不重拉(initial 已有);执行操作 (promote / reject / 上下线) 后调 mutate 重拉对应列表
 */

import * as React from "react";
import { useSearchParams } from "next/navigation";
import useSWR from "swr";
import { swrFetcher } from "@/lib/platform/swrFetcher";
import type {
  CandidateListResp,
  CandidateRow,
  DrawerState,
  ModuleListResp,
  ModuleRow,
  StandardModulesPanelProps,
  TabKey,
} from "./standardModules/standardModulesTypes";
import {
  countActiveModules,
  countPendingCandidates,
} from "./standardModules/standardModulesModel";
import { ModulesTable } from "./standardModules/ModulesTable";
import { CandidatesTable } from "./standardModules/CandidatesTable";
import { DetailDrawer } from "./standardModules/StandardModuleDetailDrawer";

export type { CandidateRow, ModuleRow } from "./standardModules/standardModulesTypes";

export function StandardModulesPanel(props: StandardModulesPanelProps) {
  const searchParams = useSearchParams();
  const tabFromUrl = searchParams.get("tab");
  const [tab, setTab] = React.useState<TabKey>(
    tabFromUrl === "candidates" ? "candidates" : "modules",
  );
  React.useEffect(() => {
    if (tabFromUrl === "candidates") setTab("candidates");
  }, [tabFromUrl]);
  const [drawer, setDrawer] = React.useState<DrawerState | null>(null);

  // SWR 后续重拉 (操作后 mutate 用);initial 阶段不发请求
  const { data: modulesData, mutate: mutateModules } = useSWR<ModuleListResp>(
    "/api/admin/standard-modules",
    swrFetcher,
    { revalidateOnFocus: false, fallbackData: { items: props.initialModules } },
  );
  const { data: candidatesData, mutate: mutateCandidates } = useSWR<CandidateListResp>(
    "/api/admin/pattern-candidates",
    swrFetcher,
    { revalidateOnFocus: false, fallbackData: { items: props.initialCandidates } },
  );

  const modules = modulesData?.items ?? props.initialModules;
  const candidates = candidatesData?.items ?? props.initialCandidates;

  const activeModules = countActiveModules(modules);
  const pendingCandidates = countPendingCandidates(candidates);

  return (
    <div className="page">
      {/* KPI strip */}
      <section style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 14, marginBottom: 22 }}>
        {[
          { k: "在用标准模块", v: String(activeModules), unit: "个", color: "var(--sage)" },
          { k: "总模块", v: String(modules.length), unit: "个", color: "var(--ink)" },
          { k: "待审核候选", v: String(pendingCandidates), unit: "个", color: "var(--terra)" },
          { k: "总候选", v: String(candidates.length), unit: "条", color: "var(--ink)" },
        ].map((kpi) => (
          <div key={kpi.k} className="at-card" style={{ padding: "18px 22px" }}>
            <div className="at-card-eyebrow">{kpi.k}</div>
            <div style={{ fontFamily: "var(--font-display)", fontSize: 48, fontWeight: 400, lineHeight: 1, letterSpacing: "-0.03em", color: kpi.color, marginTop: 6 }}>
              {kpi.v}
            </div>
            <div className="mono" style={{ fontSize: 11.5, color: "var(--ink-3)", marginTop: 4 }}>{kpi.unit}</div>
          </div>
        ))}
      </section>

      <div className="page-head">
        <div>
          <div className="at-eyebrow" style={{ marginBottom: 6 }}>
            <span className="at-eyebrow-rule" />
            <span>STANDARDS · 标准系统</span>
          </div>
          <h1 className="at-h2" style={{ fontSize: 28 }}>
            <em>模式库</em>与候选审核
          </h1>
        </div>
      </div>

      {/* tabs */}
      <div style={{ display: "flex", gap: 10, marginBottom: 16 }}>
        <button
          type="button"
          className={`at-btn ${tab === "modules" ? "at-btn-active" : ""}`}
          onClick={() => setTab("modules")}
          style={{ padding: "8px 18px", fontSize: 13 }}
        >
          已发布标准模块
          <span className="mono" style={{ fontSize: 11, opacity: 0.7, marginLeft: 6 }}>{modules.length}</span>
        </button>
        <button
          type="button"
          className={`at-btn ${tab === "candidates" ? "at-btn-active" : ""}`}
          onClick={() => setTab("candidates")}
          style={{ padding: "8px 18px", fontSize: 13 }}
        >
          待审核候选模式
          {pendingCandidates > 0 && (
            <span style={{ marginLeft: 6, background: "var(--terra)", color: "oklch(1 0 0)", borderRadius: 999, padding: "1px 7px", fontSize: 10.5 }}>{pendingCandidates}</span>
          )}
        </button>
      </div>

      {tab === "modules" ? (
        <ModulesTable
          rows={modules}
          onView={(id) => setDrawer({ kind: "module", id })}
          onToggleActive={async (id, next) => {
            await fetch(`/api/admin/standard-modules/${id}`, {
              method: "PATCH",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ is_active: next }),
            });
            mutateModules();
          }}
        />
      ) : (
        <CandidatesTable
          rows={candidates}
          onView={(id) => setDrawer({ kind: "candidate", id })}
          onPromote={async (id) => {
            const res = await fetch(`/api/admin/pattern-candidates/${id}/promote`, {
              method: "POST",
            });
            const j = await res.json().catch(() => ({}));
            if (!res.ok) {
              alert(`晋升失败: ${j.error ?? res.status} ${j.message ?? ""}`);
              return;
            }
            await Promise.all([mutateCandidates(), mutateModules()]);
            // 切到模块 tab 让用户看到刚生成的标准模块
            setTab("modules");
          }}
          onReject={async (id) => {
            if (!confirm("确定拒绝这个候选模式?(后续可恢复为待审核)")) return;
            const res = await fetch(`/api/admin/pattern-candidates/${id}`, {
              method: "PATCH",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ status: "rejected" }),
            });
            if (!res.ok) {
              alert(`拒绝失败: ${res.status}`);
              return;
            }
            mutateCandidates();
          }}
          onRestore={async (id) => {
            const res = await fetch(`/api/admin/pattern-candidates/${id}`, {
              method: "PATCH",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ status: "pending" }),
            });
            if (!res.ok) {
              alert(`恢复失败: ${res.status}`);
              return;
            }
            mutateCandidates();
          }}
        />
      )}

      {drawer && (
        <DetailDrawer
          drawer={drawer}
          onClose={() => setDrawer(null)}
        />
      )}
    </div>
  );
}
