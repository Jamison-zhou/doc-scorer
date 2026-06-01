export function SamplesReadinessNotice() {
  return (
    <div
      className="at-card"
      style={{
        marginBottom: 16,
        padding: "12px 18px",
        borderLeft: "3px solid var(--gold)",
        fontSize: 12.5,
        color: "var(--ink-2)",
        lineHeight: 1.6,
      }}
    >
      <b style={{ color: "var(--terra)", fontFamily: "var(--font-display)", fontSize: 15 }}>功能开发中</b>
      <span style={{ fontFamily: "var(--font-mono)", fontSize: 11.5 }}>
        {" "}
        · 本页当前仅可浏览样本列表,添加样本和跑回归对比计划在 P5 阶段实施 (Task 24-26)。
      </span>
      <br />
      <span style={{ fontFamily: "var(--font-mono)", fontSize: 11, color: "var(--ink-3)" }}>
        改完检测规则 / Prompt / 模型,可以一键跑全样本回归,自动算通过率,看本次改动是否引起检测能力退化。
      </span>
    </div>
  );
}
