export function SamplesRegressionFootnote() {
  return (
    <div
      style={{
        fontSize: 11.5,
        marginTop: 14,
        lineHeight: 1.7,
        color: "var(--ink-3)",
        fontFamily: "var(--font-mono)",
      }}
    >
      · 样本就是检测项回归测试的标准答案文档 + 期望检出问题的标注。<br />
      · 跑回归 = 用全部样本跑一遍检测流程,对比每条问题是否命中(精确率 / 召回率)。<br />
      · 完整回归测试 + 界面在后续阶段实现。
    </div>
  );
}
