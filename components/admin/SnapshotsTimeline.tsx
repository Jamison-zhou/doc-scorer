import {
  formatSnapshotCreatedAt,
  getSnapshotDotLabel,
  getSnapshotKindLabel,
  getSnapshotVersionSummary,
} from "./snapshotsPanelModel";
import type { Snapshot } from "./snapshotsPanelTypes";

interface SnapshotsTimelineProps {
  items: Snapshot[];
  onDelete: (snapshot: Snapshot) => void;
}

export function SnapshotsTimeline({ items, onDelete }: SnapshotsTimelineProps) {
  return (
    <div style={{ position: "relative" }}>
      <div
        style={{
          position: "absolute",
          left: 22,
          top: 0,
          bottom: 0,
          width: 1,
          background: "linear-gradient(180deg, var(--terra) 0%, var(--line) 100%)",
        }}
      />
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        {items.map((snapshot, index) => (
          <SnapshotTimelineItem
            key={snapshot.id}
            snapshot={snapshot}
            isLatest={index === 0}
            onDelete={onDelete}
          />
        ))}
      </div>
    </div>
  );
}

function SnapshotTimelineItem({
  snapshot,
  isLatest,
  onDelete,
}: {
  snapshot: Snapshot;
  isLatest: boolean;
  onDelete: (snapshot: Snapshot) => void;
}) {
  return (
    <div style={{ display: "flex", gap: 20, alignItems: "flex-start" }}>
      <div
        style={{
          width: 44,
          height: 44,
          borderRadius: 999,
          flexShrink: 0,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: isLatest ? "var(--terra-soft)" : "oklch(1 0 0 / 0.8)",
          border: `1px solid ${isLatest ? "oklch(0.85 0.08 35)" : "var(--line)"}`,
          zIndex: 1,
          position: "relative",
        }}
      >
        <span
          style={{
            fontFamily: "var(--font-display)",
            fontSize: 16,
            fontStyle: "italic",
            color: isLatest ? "var(--terra)" : "var(--ink-3)",
          }}
        >
          {getSnapshotDotLabel(snapshot)}
        </span>
      </div>
      <div className="at-card" style={{ flex: 1, padding: "14px 18px", display: "flex", alignItems: "flex-start", gap: 16 }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 4 }}>
            <span style={{ fontFamily: "var(--font-display)", fontSize: 17, fontWeight: 400, color: "var(--ink)" }}>
              {snapshot.name}
            </span>
            <span className={`at-tag ${snapshot.is_auto ? "at-tag-q" : "at-tag-ok"}`} style={{ fontSize: 10 }}>
              {getSnapshotKindLabel(snapshot)}
            </span>
          </div>
          {snapshot.note && <div style={{ fontSize: 12.5, color: "var(--ink-2)", marginBottom: 6 }}>{snapshot.note}</div>}
          <div style={{ fontFamily: "var(--font-mono)", fontSize: 10.5, color: "var(--ink-3)", lineHeight: 1.5 }}>
            {getSnapshotVersionSummary(snapshot.detector_versions)}
          </div>
        </div>
        <div style={{ flexShrink: 0, textAlign: "right" }}>
          <div style={{ fontFamily: "var(--font-mono)", fontSize: 11, color: "var(--ink-3)", marginBottom: 10 }}>
            {formatSnapshotCreatedAt(snapshot.created_at)}
          </div>
          <button
            className="at-btn btn"
            style={{ fontSize: 12, padding: "6px 14px", color: "var(--terra)", borderColor: "oklch(0.85 0.08 35)" }}
            onClick={() => onDelete(snapshot)}
          >
            删除
          </button>
        </div>
      </div>
    </div>
  );
}
