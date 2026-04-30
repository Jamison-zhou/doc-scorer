import type { ProposalReview } from "./types";

const KEY_PREFIX = "doc-scorer:reviews:";

export function reviewsKey(runId: string): string {
  return `${KEY_PREFIX}${runId}`;
}

/**
 * sessionStorage 写入 + 竞态保护：
 * - debounce 300ms 避免高频写盘
 * - 写入前校验 currentRunId 仍是预期值——防"上传新文档清除旧 reviews"时
 *   在飞的 debounce timer 把旧值写到新 runId 的 key 上
 */
export function makeReviewsWriter(getRunId: () => string | null) {
  let timer: ReturnType<typeof setTimeout> | null = null;

  return {
    save(runId: string, reviews: Map<number, ProposalReview>) {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        if (getRunId() !== runId) {
          console.warn(`[sessionStore] runId 已变（${runId} → ${getRunId()}），跳过写入`);
          return;
        }
        try {
          const arr = Array.from(reviews.entries());
          sessionStorage.setItem(reviewsKey(runId), JSON.stringify(arr));
        } catch (e) {
          console.warn("[sessionStore] 写入失败：", e);
        }
      }, 300);
    },

    cancel() {
      if (timer) clearTimeout(timer);
      timer = null;
    },

    clear(runId: string) {
      this.cancel();
      try {
        sessionStorage.removeItem(reviewsKey(runId));
      } catch (e) {
        console.warn("[sessionStore] 清除失败：", e);
      }
    },

    load(runId: string): Map<number, ProposalReview> | null {
      try {
        const raw = sessionStorage.getItem(reviewsKey(runId));
        if (!raw) return null;
        const arr = JSON.parse(raw) as [number, ProposalReview][];
        return new Map(arr);
      } catch {
        return null;
      }
    },
  };
}
