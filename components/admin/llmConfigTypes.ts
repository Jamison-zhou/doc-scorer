export interface LLMConfigItem {
  id: string;
  name: string;
  provider: string;
  api_protocol: string;
  base_url: string | null;
  model: string;
  temperature: number;
  timeout_ms: number;
  retries: number;
  is_active: boolean;
  supports_vision: boolean;
  api_key_masked: string;
  updated_by: string;
  updated_at: string;
}

export interface LLMConfigViewProps {
  items: LLMConfigItem[];
  configError: string | null;
}

export interface LLMTestResult {
  id: string;
  ok: boolean;
  latency_ms?: number;
  sample?: string;
  error?: string;
}

export interface LLMConfigFlash {
  msg: string;
  kind: "ok" | "err";
}
