// lib/domain/detectors/d10_emptyReason.ts
import type { Issue, Requirement } from "../types";
import type { D10EmptyReasonDict } from "./types";

const PUNCT_RE = /[，。！？、；：""''（）【】《》,.\!?:;\s]+/g;

export function detectD10EmptyReason(req: Requirement, dict: D10EmptyReasonDict): Issue[] {
  const reason = req.reason.trim();

  // 规则 1：长度不足
  if (reason.length < dict.thresholds.min_reason_length) {
    return [{
      id: `D10_empty_reason_${req.seq}_1`,
      detector: "D10_empty_reason",
      severity: "low",
      scope: "single",
      affected_seqs: [req.seq],
      evidence: `reason: "${reason}"`,
      message: `业务背景过短（< ${dict.thresholds.min_reason_length} 字），缺少实质说明`,
    }];
  }

  // 规则 2：全文等于黑名单短语
  const reasonNoPunct = reason.replace(PUNCT_RE, "");
  if (dict.blacklist_phrases.includes(reasonNoPunct)) {
    return [{
      id: `D10_empty_reason_${req.seq}_2`,
      detector: "D10_empty_reason",
      severity: "low",
      scope: "single",
      affected_seqs: [req.seq],
      evidence: `reason: "${reason}"`,
      message: `业务背景为空话(${reasonNoPunct})，缺少具体业务诉求`,
    }];
  }

  // 规则 3：含黑名单 + 去掉后剩余 < 阈值
  for (const phrase of dict.blacklist_phrases) {
    if (reasonNoPunct.includes(phrase)) {
      const residual = reasonNoPunct.replace(phrase, "");
      if (residual.length < dict.thresholds.min_residual_length) {
        return [{
          id: `D10_empty_reason_${req.seq}_3`,
          detector: "D10_empty_reason",
          severity: "low",
          scope: "single",
          affected_seqs: [req.seq],
          evidence: `reason: "${reason}"`,
          message: `业务背景含空话「${phrase}」且无其他实质信息`,
        }];
      }
    }
  }

  return [];
}
