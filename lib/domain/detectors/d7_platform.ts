// lib/domain/detectors/d7_platform.ts
import type { Issue, Platform, Requirement } from "../types";
import type { D7PlatformDict } from "./types";

/**
 * D7 端一致性检测器。
 * spec §3.7：description/name/reason 命中端关键词，但 platforms[] 不含期望端 → 报。
 * 严重度：中。
 */
export function detectD7Platform(req: Requirement, dict: D7PlatformDict): Issue[] {
  const text = `${req.name}\n${req.description}\n${req.reason}`;
  const have = new Set<Platform>(req.platforms);
  const expected = new Set<Platform>();
  const evidenceByPlatform = new Map<Platform, string>();

  // 长 keyword 优先(避免"管理后台"被"后台"先消耗导致语义判断错位)
  const sorted = [...dict.keyword_to_platform].sort(
    (a, b) => b.keyword.length - a.keyword.length
  );

  for (const { keyword, expected_platform } of sorted) {
    const idx = text.indexOf(keyword);
    if (idx >= 0) {
      expected.add(expected_platform);
      if (!evidenceByPlatform.has(expected_platform)) {
        const start = Math.max(0, idx - 8);
        const end = Math.min(text.length, idx + keyword.length + 8);
        evidenceByPlatform.set(
          expected_platform,
          (start > 0 ? "..." : "") + text.slice(start, end) + (end < text.length ? "..." : "")
        );
      }
    }
  }

  const issues: Issue[] = [];
  Array.from(expected).forEach((p) => {
    if (!have.has(p)) {
      issues.push({
        id: `D7_platform_consistency_${req.seq}_${p}`,
        detector: "D7_platform_consistency",
        severity: "mid",
        scope: "single",
        affected_seqs: [req.seq],
        evidence: evidenceByPlatform.get(p) ?? "",
        message: `描述里提到「${platformLabel(p)}」相关功能,但需求顶部「涉及哪些端」一栏没勾选`,
      });
    }
  });
  return issues;
}

/** Platform → 售前能看懂的中文标签 */
function platformLabel(p: Platform): string {
  switch (p) {
    case "web": return "网页端";
    case "mobile": return "移动端 (App / 小程序 / H5)";
    case "admin-app": return "管理端 App";
    case "device": return "硬件设备";
    case "web-ordering": return "网页点餐";
    default: return p;
  }
}
