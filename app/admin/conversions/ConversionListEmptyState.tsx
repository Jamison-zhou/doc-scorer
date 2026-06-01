import Link from "next/link";

export function ConversionListEmptyState() {
  return (
    <div
      style={{
        padding: "48px 24px",
        textAlign: "center",
        color: "var(--ink-3)",
        background: "var(--panel)",
        border: "1px solid var(--line)",
        borderRadius: "var(--r-md)",
      }}
    >
      <p style={{ margin: 0, fontSize: 14 }}>暂无转换记录</p>
      <p style={{ margin: "6px 0 0", fontSize: 12 }}>
        进入{" "}
        <Link href="/admin/runlogs" style={{ color: "var(--terra)" }}>
          运行日志
        </Link>{" "}
        找一份 0 问题的检测记录, 点 [转换为需求清单] 按钮即可生成。
      </p>
    </div>
  );
}
