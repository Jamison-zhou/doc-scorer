// lib/domain/detectors/d6_device.ts
import type { Issue, Requirement } from "../types";
import type { D6DeviceDict } from "./types";

export function detectD6Device(req: Requirement, dict: D6DeviceDict): Issue[] {
  const fullText = `${req.name} ${req.description} ${req.reason}`;

  const platformIncludesDevice = req.platforms.includes("device");
  const matchedKeyword = dict.device_keywords.find((k) => fullText.includes(k));

  const involves = platformIncludesDevice || !!matchedKeyword;
  if (!involves) return [];

  const hasModel = dict.model_patterns.some((p) => {
    try {
      return new RegExp(p).test(fullText);
    } catch {
      return false;
    }
  });
  if (hasModel) return [];

  return [{
    id: `D6_device_spec_${req.seq}_1`,
    detector: "D6_device_spec",
    severity: "mid",
    scope: "single",
    affected_seqs: [req.seq],
    evidence: matchedKeyword
      ? `description: "...${fullText.slice(Math.max(0, fullText.indexOf(matchedKeyword) - 10), fullText.indexOf(matchedKeyword) + matchedKeyword.length + 20)}..."`
      : `platforms 含 device`,
    message: `涉及设备${matchedKeyword ? `（${matchedKeyword}）` : ""}但未标注型号或固件版本`,
  }];
}
