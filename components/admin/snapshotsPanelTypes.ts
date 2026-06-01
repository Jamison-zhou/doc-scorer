export interface Snapshot {
  id: string;
  name: string;
  note: string | null;
  is_auto: boolean;
  created_by: string;
  created_at: string;
  detector_versions: Record<string, string>;
}

export interface SnapshotsResponse {
  items: Snapshot[];
}

export interface SnapshotCreatePayload {
  name: string;
  note?: string;
}

export interface SnapshotKindInput {
  is_auto: boolean;
}
