/**
 * SWR 通用 fetcher (P4 Task 2)
 * ===============================
 *
 * 行为
 * ----
 * - 401 → 触发 window.location 跳 /login (含 callbackUrl)
 * - 403 → throw 让 SWR onError 拿到,业务侧决定显示
 * - 4xx/5xx → throw FetchError,带 status + body 的 message
 * - 200/201/204 → 解析 JSON (204 返 null)
 *
 * 用法
 * ----
 *   import useSWR from "swr";
 *   import { swrFetcher } from "@/lib/platform/swrFetcher";
 *   const { data, error, mutate } = useSWR("/api/admin/users", swrFetcher);
 */

export class FetchError extends Error {
  status: number;
  body: unknown;
  constructor(status: number, message: string, body: unknown) {
    super(message);
    this.status = status;
    this.body = body;
  }
}

export async function swrFetcher<T = unknown>(url: string): Promise<T> {
  const res = await fetch(url, {
    credentials: "include",
    headers: { Accept: "application/json" },
  });

  if (res.status === 401) {
    if (typeof window !== "undefined") {
      const cb = encodeURIComponent(window.location.pathname + window.location.search);
      window.location.href = `/login?callbackUrl=${cb}`;
    }
    throw new FetchError(401, "未登录", null);
  }

  if (res.status === 204) return null as T;

  let body: unknown = null;
  try {
    body = await res.json();
  } catch {
    /* 非 JSON 响应:body 留 null */
  }

  if (!res.ok) {
    const msg =
      (body && typeof body === "object" && "message" in body && typeof body.message === "string"
        ? body.message
        : null) ?? `HTTP ${res.status}`;
    throw new FetchError(res.status, msg, body);
  }
  return body as T;
}
