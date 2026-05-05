"use client";

/**
 * ProgressView —— /detect/[id] status=queued/running 时的轮询页 (backlog #8 进度透明化)
 *
 * 5 步 stepper:排队 → 抽取需求 → D0 综述 → D1+改写 → 完成
 * 当前 stage 高亮 + 文字描述 + 估算剩余时间(基于历史 P50 = 36s)。
 */

import * as React from "react";
import { useRouter } from "next/navigation";

const POLL_INTERVAL_MS = 2000;

/** P50 各阶段预估耗时(秒),基于历史观测值 */
const STAGE_DURATION_S: Record<string, number> = {
  queued:      2,
  extracting: 10,
  d0_holistic: 20,
  rewriting:   4,
  completed:   0,
  failed:      0,
};

interface StepDef {
  key: string;
  label: string;
  desc: string;
}

const STEPS: StepDef[] = [
  { key: "queued",      label: "排队",     desc: "任务已提交,等待处理…" },
  { key: "extracting",  label: "抽取需求", desc: "正在解析文档并抽取需求条目…" },
  { key: "d0_holistic", label: "全文综述", desc: "正在做全文 D0 综述(较慢,约 20 秒)…" },
  { key: "rewriting",   label: "改写建议", desc: "正在生成数值矛盾的改写建议…" },
  { key: "completed",   label: "完成",     desc: "检测已完成,正在跳转…" },
];

/** 根据 stage 名得到步骤下标(0-based) */
function stageToIndex(stage: string | null | undefined): number {
  if (!stage || stage === "queued") return 0;
  const idx = STEPS.findIndex((s) => s.key === stage);
  return idx === -1 ? 1 : idx; // 未知 stage 默认抽取中
}

/** 根据当前 stage 估算剩余秒数 */
function estimateRemaining(stage: string | null | undefined): number {
  const idx = stageToIndex(stage);
  // 从当前步骤开始累加后续步骤的预估时间(不含已完成的)
  let total = 0;
  for (let i = idx; i < STEPS.length - 1; i++) {
    total += STAGE_DURATION_S[STEPS[i].key] ?? 0;
  }
  return total;
}

interface Props {
  runId: string;
  initialStatus: "queued" | "running";
  initialStage?: string | null;
}

export function ProgressView({ runId, initialStatus, initialStage }: Props) {
  const router = useRouter();
  const [status, setStatus] = React.useState(initialStatus);
  const [stage, setStage] = React.useState<string | null>(initialStage ?? null);
  const [elapsed, setElapsed] = React.useState(0);

  // elapsed 计时器
  React.useEffect(() => {
    const t = setInterval(() => setElapsed((e) => e + 1), 1000);
    return () => clearInterval(t);
  }, []);

  React.useEffect(() => {
    let stopped = false;

    async function tick() {
      try {
        const res = await fetch(`/api/detect/${runId}`, { cache: "no-store" });
        if (stopped || !res.ok) return;
        const json = await res.json();

        // 更新 stage
        if (json.stage && json.stage !== stage) {
          setStage(json.stage);
        }

        if (json.status === "completed" || json.status === "failed") {
          stopped = true;
          router.refresh();
          return;
        }
        if (json.status === "running" && status !== "running") {
          setStatus("running");
        }
      } catch {
        // 网络抖动
      }
    }

    const id = setInterval(tick, POLL_INTERVAL_MS);
    return () => {
      stopped = true;
      clearInterval(id);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runId, router]);

  const activeIdx = stageToIndex(stage);
  const remaining = Math.max(0, estimateRemaining(stage) - elapsed);
  const currentStep = STEPS[activeIdx];

  return (
    <main
      style={{
        maxWidth: 720,
        margin: "0 auto",
        padding: "64px 24px",
      }}
    >
      <div
        className="panel"
        style={{
          padding: "40px 32px",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: 28,
        }}
      >
        {/* Spinner */}
        <div
          style={{
            width: 32,
            height: 32,
            border: "2px solid var(--line)",
            borderTopColor: "var(--ink)",
            borderRadius: "50%",
            animation: "ds-spin 0.8s linear infinite",
            flexShrink: 0,
          }}
          role="progressbar"
          aria-label="处理中"
        />

        {/* 5 步 stepper */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 0,
            width: "100%",
            maxWidth: 520,
          }}
          role="list"
          aria-label="检测进度步骤"
        >
          {STEPS.map((step, idx) => {
            const isDone    = idx < activeIdx;
            const isActive  = idx === activeIdx;
            const isPending = idx > activeIdx;

            return (
              <React.Fragment key={step.key}>
                {/* 步骤节点 */}
                <div
                  role="listitem"
                  aria-current={isActive ? "step" : undefined}
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    gap: 6,
                    flex: "0 0 auto",
                    minWidth: 64,
                  }}
                >
                  {/* 圆点 */}
                  <div
                    style={{
                      width: 28,
                      height: 28,
                      borderRadius: "50%",
                      display: "grid",
                      placeItems: "center",
                      fontSize: 12,
                      fontWeight: 700,
                      background: isDone
                        ? "var(--ink)"
                        : isActive
                          ? "oklch(0.65 0.18 250)"
                          : "var(--surface-2, #f0ece4)",
                      color: isDone || isActive ? "#fff" : "var(--ink-3)",
                      border: isPending ? "1.5px solid var(--line)" : "none",
                      transition: "background 0.3s",
                    }}
                  >
                    {isDone ? "✓" : idx + 1}
                  </div>
                  {/* 步骤标签 */}
                  <span
                    style={{
                      fontSize: 11,
                      fontWeight: isActive ? 600 : 400,
                      color: isPending ? "var(--ink-3)" : "var(--ink)",
                      textAlign: "center",
                      lineHeight: 1.3,
                      whiteSpace: "nowrap",
                    }}
                  >
                    {step.label}
                  </span>
                </div>

                {/* 连接线(最后一步不加) */}
                {idx < STEPS.length - 1 && (
                  <div
                    style={{
                      flex: "1 1 0",
                      height: 2,
                      marginBottom: 22, // 对齐圆点中心
                      background: idx < activeIdx ? "var(--ink)" : "var(--line)",
                      transition: "background 0.3s",
                    }}
                  />
                )}
              </React.Fragment>
            );
          })}
        </div>

        {/* 当前状态文字 */}
        <div style={{ textAlign: "center" }}>
          <p style={{ fontSize: 14, fontWeight: 500, color: "var(--ink)", margin: 0 }}>
            {currentStep?.desc ?? "正在处理…"}
          </p>
          {remaining > 0 && (
            <p style={{ fontSize: 12, color: "var(--ink-3)", marginTop: 4 }}>
              预计还需约 {remaining} 秒
            </p>
          )}
          <p
            className="mono"
            style={{
              fontSize: 11,
              color: "var(--ink-3)",
              marginTop: 6,
              fontVariantNumeric: "tabular-nums",
            }}
          >
            {runId}
          </p>
        </div>
      </div>
    </main>
  );
}
