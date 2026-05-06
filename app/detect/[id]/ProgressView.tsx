"use client";

/**
 * ProgressView —— /detect/[id] status=queued/running 轮询页 · Atelier Wave 2B
 *
 * 5 步 stepper:排队 → 抽取需求 → D0 综述 → D1+改写 → 完成
 * Atelier 风格:at-card 玻璃卡 + terra accent + Fraunces 数字
 */

import * as React from "react";
import { useRouter } from "next/navigation";
import { Sprig } from "@/components/ui/Sprig";

const POLL_INTERVAL_MS = 2000;

const STAGE_DURATION_S: Record<string, number> = {
  queued:          2,
  extracting:     10,
  d0_holistic:    20,
  d0_verification: 10,
  rewriting:       4,
  completed:       0,
  failed:          0,
};

interface StepDef {
  key: string;
  label: string;
  desc: string;
}

const STEPS: StepDef[] = [
  { key: "queued",          label: "排队",     desc: "任务已提交,等待处理…" },
  { key: "extracting",      label: "抽取需求", desc: "正在解析文档并抽取需求条目…" },
  { key: "d0_holistic",     label: "全文综述", desc: "正在做全文 D0 综述(较慢,约 20 秒)…" },
  { key: "d0_verification", label: "修订验证", desc: "正在核对上版问题是否已修复(较快,约 10 秒)…" },
  { key: "rewriting",       label: "改写建议", desc: "正在生成数值矛盾的改写建议…" },
  { key: "completed",       label: "完成",     desc: "检测已完成,正在跳转…" },
];

function stageToIndex(stage: string | null | undefined): number {
  if (!stage || stage === "queued") return 0;
  const idx = STEPS.findIndex((s) => s.key === stage);
  return idx === -1 ? 1 : idx;
}

function estimateRemaining(stage: string | null | undefined): number {
  const idx = stageToIndex(stage);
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

        if (json.stage && json.stage !== stage) {
          setStage(json.stage);
        }
        if (json.status === "completed" || json.status === "failed") {
          stopped = true;
          router.push(`/detect/${runId}`);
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
    <main>
      <div style={{ maxWidth: 720, margin: "0 auto", padding: "64px 24px" }}>
      <div className="at-card" style={{
        padding: "48px 40px",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: 32,
      }}>
        {/* Sprig ornament */}
        <Sprig size={32} />

        {/* Eyebrow */}
        <div className="at-eyebrow">
          <span className="at-eyebrow-rule" />
          <span>PROCESSING · 检测中</span>
        </div>

        {/* Spinner */}
        <div
          style={{
            width: 36,
            height: 36,
            border: "2.5px solid var(--line)",
            borderTopColor: "var(--terra)",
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
                  {/* circle */}
                  <div
                    style={{
                      width: 30,
                      height: 30,
                      borderRadius: "50%",
                      display: "grid",
                      placeItems: "center",
                      fontSize: 13,
                      fontWeight: 600,
                      background: isDone
                        ? "var(--ink)"
                        : isActive
                          ? "var(--terra)"
                          : "var(--paper-2)",
                      color: isDone || isActive ? "oklch(1 0 0)" : "var(--ink-3)",
                      border: isPending ? "1.5px solid var(--line)" : "none",
                      transition: "background 0.3s",
                      fontFamily: isDone ? "var(--font-display)" : "var(--font-mono)",
                    }}
                  >
                    {isDone ? "✓" : idx + 1}
                  </div>
                  <span
                    style={{
                      fontSize: 11,
                      fontWeight: isActive ? 600 : 400,
                      color: isPending ? "var(--ink-3)" : isActive ? "var(--terra)" : "var(--ink)",
                      textAlign: "center",
                      lineHeight: 1.3,
                      whiteSpace: "nowrap",
                    }}
                  >
                    {step.label}
                  </span>
                </div>
                {idx < STEPS.length - 1 && (
                  <div
                    style={{
                      flex: "1 1 0",
                      height: 2,
                      marginBottom: 22,
                      background: idx < activeIdx ? "var(--terra)" : "var(--line)",
                      transition: "background 0.3s",
                    }}
                  />
                )}
              </React.Fragment>
            );
          })}
        </div>

        {/* 状态文字 */}
        <div style={{ textAlign: "center" }}>
          <p style={{
            fontFamily: "var(--font-display)", fontStyle: "italic",
            fontSize: 20, color: "var(--ink)", margin: 0,
          }}>
            {currentStep?.desc ?? "正在处理…"}
          </p>
          {remaining > 0 && (
            <p className="mono" style={{ fontSize: 12.5, color: "var(--ink-3)", marginTop: 6 }}>
              预计还需约 {remaining} 秒
            </p>
          )}
          <p
            className="mono"
            style={{ fontSize: 11, color: "var(--ink-3)", marginTop: 8, fontVariantNumeric: "tabular-nums" }}
          >
            {runId}
          </p>
        </div>
      </div>
      </div>
    </main>
  );
}
