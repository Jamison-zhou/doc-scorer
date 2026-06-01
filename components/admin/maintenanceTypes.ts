export type MaintenanceActionKey = "gc_files" | "purge_traces" | "purge_login_attempts" | "gc_orphan_solutions";

export interface MaintenanceCandidates {
  files_older_than_30d: number;
  traces_older_than_30d: number;
  login_attempts_older_than_30d: number;
  orphan_solutions: number;
}

export interface MaintenanceCandidatesResponse {
  candidates: MaintenanceCandidates;
}

export interface MaintenanceAction {
  key: MaintenanceActionKey;
  label: string;
  desc: string;
  needsDays: boolean;
  candidateField: keyof MaintenanceCandidates;
  danger?: boolean;
}

export interface MaintenanceLogEntry {
  t: string;
  msg: string;
  ok: boolean;
}

export interface MaintenanceRequestBody {
  action: MaintenanceActionKey;
  days: number;
  confirm: true;
}
