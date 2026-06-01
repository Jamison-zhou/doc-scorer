"use client";

import * as React from "react";
import useSWR from "swr";
import { swrFetcher } from "@/lib/platform/swrFetcher";
import { SnapshotCreateModal } from "./SnapshotCreateModal";
import { SnapshotsEmptyState } from "./SnapshotsEmptyState";
import { SnapshotsTimeline } from "./SnapshotsTimeline";
import { buildSnapshotDeleteMessage } from "./snapshotsPanelModel";
import type { Snapshot, SnapshotsResponse } from "./snapshotsPanelTypes";

export type { Snapshot };

export function SnapshotsPanel({ initial }: { initial: Snapshot[] }) {
  const { data, mutate } = useSWR<SnapshotsResponse>("/api/admin/snapshots", swrFetcher, {
    fallbackData: { items: initial },
    revalidateOnFocus: false,
  });
  const items = data?.items ?? initial;
  const [createOpen, setCreateOpen] = React.useState(false);

  async function deleteSnapshot(snapshot: Snapshot) {
    if (!window.confirm(buildSnapshotDeleteMessage(snapshot))) return;
    await fetch(`/api/admin/snapshots/${snapshot.id}`, { method: "DELETE" });
    void mutate();
  }

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <div className="at-eyebrow" style={{ marginBottom: 6 }}>
            <span className="at-eyebrow-rule" />
            <span>STUDIO · 配置快照</span>
          </div>
          <h1 className="page-title at-h2" style={{ fontFamily: "var(--font-display)", marginTop: 4 }}>
            配置快照
          </h1>
          <p
            className="page-sub"
            style={{ color: "var(--ink-3)", fontFamily: "var(--font-mono)", fontSize: 11.5 }}
          >
            冻结当前生效的 AI 配置 + 各检测项版本号,共 <b style={{ color: "var(--terra)" }}>{items.length}</b> 条
          </p>
        </div>
        <button type="button" className="at-btn btn primary" onClick={() => setCreateOpen(true)}>
          + 新建快照
        </button>
      </div>

      {items.length === 0 ? (
        <SnapshotsEmptyState />
      ) : (
        <SnapshotsTimeline items={items} onDelete={(snapshot) => void deleteSnapshot(snapshot)} />
      )}

      {createOpen && (
        <SnapshotCreateModal
          onClose={() => setCreateOpen(false)}
          onSaved={() => {
            setCreateOpen(false);
            void mutate();
          }}
        />
      )}
    </div>
  );
}
