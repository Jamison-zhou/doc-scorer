import Link from "next/link";

export function FailedView({ runId, errorMessage }: { runId: string; errorMessage: string }) {
  return (
    <main>
      <div style={{ maxWidth: 720, margin: "0 auto", padding: "64px 24px" }}>
        <div
          style={{
            background: "oklch(0.97 0.04 30)",
            border: "1px solid oklch(0.85 0.10 30)",
            borderRadius: "var(--r-md)",
            padding: "48px 32px",
            textAlign: "center",
          }}
        >
          <div
            style={{
              width: 44,
              height: 44,
              margin: "0 auto",
              borderRadius: "50%",
              background: "oklch(0.92 0.08 30)",
              display: "grid",
              placeItems: "center",
              color: "var(--danger)",
              fontWeight: 700,
              fontSize: 22,
            }}
            aria-hidden
          >
            !
          </div>
          <h1
            style={{
              marginTop: 14,
              fontSize: 18,
              fontWeight: 600,
              letterSpacing: "-0.01em",
              color: "var(--danger)",
            }}
          >
            检测失败
          </h1>
          <p className="mono" style={{ marginTop: 6, fontSize: 11, color: "var(--ink-3)" }}>
            {runId}
          </p>
          <p style={{ marginTop: 16, fontSize: 13, color: "var(--ink-2)", maxWidth: 480, margin: "16px auto 0" }}>
            {errorMessage}
          </p>
          <div style={{ marginTop: 22, display: "flex", gap: 8, justifyContent: "center" }}>
            <Link href="/" className="btn">
              回首页
            </Link>
          </div>
        </div>
      </div>
    </main>
  );
}
