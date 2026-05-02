// lib/domain/detectors/types.ts
import type { Platform } from "../types";

// D2 术语漂移
export interface D2TermDriftDict {
  synonym_pairs: Array<{ a: string; b: string; mode: "equivalent" | "ignore_drift" }>;
  noise_blacklist: string[];
}

// D4 模糊词
export interface D4VagueWordDict {
  words: string[];
}

// D5 边界处理
export interface D5BoundaryDict {
  empty_data_keywords: string[];
  failure_keywords: string[];
  concurrency_keywords: string[];
  read_verbs: string[];
  write_verbs: string[];
  multiuser_indicators: string[];
}

// D6 设备型号
export interface D6DeviceDict {
  device_keywords: string[];
  model_patterns: string[]; // 正则字符串数组
}

// D7 端一致性
export interface D7PlatformDict {
  keyword_to_platform: Array<{ keyword: string; expected_platform: Platform }>;
}

// D10 业务背景空话
export interface D10EmptyReasonDict {
  blacklist_phrases: string[];
  thresholds: { min_reason_length: number; min_residual_length: number };
}

// D1 不在此列：其字典是算法内在结构（单位别名、量纲分组），代码常量单源真实数据
// D3 不在此列：LLM detector，prompt 是代码常量
