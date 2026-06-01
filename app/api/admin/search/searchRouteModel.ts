export interface SearchResult {
  type: "user" | "file" | "run" | "case";
  id: string;
  title: string;
  subtitle: string;
  href: string;
}

export interface AdminSearchUser {
  id: string;
  name: string;
  email: string | null;
  role: string;
}

export interface AdminSearchFile {
  id: string;
  filename: string;
  uploaded_at: Date;
  user: { name: string | null } | null;
}

export interface AdminSearchRun {
  id: string;
  status: string;
  completed_at: Date | null;
  started_at: Date | null;
  file: { filename: string | null } | null;
  user: { name: string | null } | null;
}

export interface AdminSearchCase {
  id: string;
  title: string;
  client_name: string | null;
  outcome: string;
  industry_tag: string | null;
}

export const SEARCH_PER_TYPE = 5;

export function getAdminSearchQuery(url: URL): string {
  return (url.searchParams.get("q") ?? "").trim();
}

export function getRoleLabel(role: string): string {
  const map: Record<string, string> = {
    admin: "管理员",
    presales: "售前",
    product: "产品",
  };
  return map[role] ?? role;
}

export function getStatusLabel(status: string): string {
  const map: Record<string, string> = {
    queued: "排队中",
    running: "运行中",
    completed: "已完成",
    failed: "失败",
  };
  return map[status] ?? status;
}

export function getOutcomeLabel(outcome: string): string {
  const map: Record<string, string> = {
    draft: "待复盘",
    standard: "标准方案",
    custom: "定制方案",
    failed: "失败",
  };
  return map[outcome] ?? outcome;
}

export function formatSearchDate(date: Date | null | undefined): string {
  if (!date) return "";
  return date.toLocaleDateString("zh-CN", { month: "short", day: "numeric" });
}

function joinSubtitle(parts: Array<string | null | undefined>): string {
  return parts.filter(Boolean).join(" · ");
}

export function buildAdminSearchResults({
  users,
  files,
  runs,
  cases,
}: {
  users: AdminSearchUser[];
  files: AdminSearchFile[];
  runs: AdminSearchRun[];
  cases: AdminSearchCase[];
}): SearchResult[] {
  return [
    ...users.map(
      (user): SearchResult => ({
        type: "user",
        id: user.id,
        title: user.name,
        subtitle: joinSubtitle([user.email, getRoleLabel(user.role)]),
        href: `/admin/users/${user.id}`,
      }),
    ),

    ...files.map(
      (file): SearchResult => ({
        type: "file",
        id: file.id,
        title: file.filename,
        subtitle: joinSubtitle([file.user?.name, formatSearchDate(file.uploaded_at)]),
        href: `/admin/runlogs?file=${file.id}`,
      }),
    ),

    ...runs.map(
      (run): SearchResult => ({
        type: "run",
        id: run.id,
        title: run.file?.filename ?? run.id,
        subtitle: joinSubtitle([
          run.user?.name,
          getStatusLabel(run.status),
          formatSearchDate(run.completed_at ?? run.started_at),
        ]),
        href: `/admin/runlogs/${run.id}`,
      }),
    ),

    ...cases.map(
      (projectCase): SearchResult => ({
        type: "case",
        id: projectCase.id,
        title: projectCase.title,
        subtitle: joinSubtitle([
          projectCase.client_name,
          projectCase.industry_tag,
          getOutcomeLabel(projectCase.outcome),
        ]),
        href: `/admin/cases/${projectCase.id}`,
      }),
    ),
  ];
}
