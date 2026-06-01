export const RETRYABLE_STATUS: ReadonlySet<number> = new Set([408, 429, 500, 502, 503, 504]);

export class NonRetryableHTTPError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "NonRetryableHTTPError";
  }
}

export function humanizeLLMError(status: number, body: string): string {
  const lower = body.toLowerCase();
  const tail = body.length > 200 ? body.slice(0, 200) + "..." : body;

  if (status === 401 || status === 403) {
    if (lower.includes("invalid") && lower.includes("key")) {
      return `API key 无效或已过期 (原文: ${tail})`;
    }
    return `认证失败, 请检查 API key 是否正确 (原文: ${tail})`;
  }

  if (status === 404) {
    if (lower.includes("image input") || lower.includes("vision") || lower.includes("multimodal")) {
      return `当前模型不支持图像输入。请在 /admin/llm 取消勾选"支持图像输入", 或切换到支持多模态的模型 (原文: ${tail})`;
    }
    if (lower.includes("model") && lower.includes("not")) {
      return `模型不存在或不可用, 请检查模型名称 (原文: ${tail})`;
    }
    return `API 路径或资源不存在, 请检查 base_url 配置 (原文: ${tail})`;
  }

  if (status === 429) {
    if (lower.includes("quota") || lower.includes("balance") || lower.includes("insufficient")) {
      return `账户额度不足或欠费, 请充值或联系运维 (原文: ${tail})`;
    }
    return `调用频率超限, 请稍后重试 (原文: ${tail})`;
  }

  if (status === 400) {
    if (lower.includes("token") && (lower.includes("max") || lower.includes("exceed") || lower.includes("limit"))) {
      return `请求超过模型 token 上限, 文档可能过长 (原文: ${tail})`;
    }
    if (lower.includes("invalid") && lower.includes("json")) {
      return `请求 JSON 格式错误 (原文: ${tail})`;
    }
    return `请求参数错误 (原文: ${tail})`;
  }

  if (status >= 500 && status < 600) {
    return `LLM 服务暂时不可用 (HTTP ${status}), 请稍后重试 (原文: ${tail})`;
  }

  if (status === 408) {
    return `LLM 调用超时, 请稍后重试 (原文: ${tail})`;
  }

  return tail;
}
