import { describe, it, expect } from "vitest";
import { NonRetryableHTTPError, RETRYABLE_STATUS, humanizeLLMError } from "./httpErrors";

describe("LLM HTTP errors", () => {
  it("identifies retryable HTTP statuses", () => {
    expect(RETRYABLE_STATUS.has(408)).toBe(true);
    expect(RETRYABLE_STATUS.has(429)).toBe(true);
    expect(RETRYABLE_STATUS.has(500)).toBe(true);
    expect(RETRYABLE_STATUS.has(504)).toBe(true);

    expect(RETRYABLE_STATUS.has(400)).toBe(false);
    expect(RETRYABLE_STATUS.has(401)).toBe(false);
    expect(RETRYABLE_STATUS.has(404)).toBe(false);
  });

  it("uses a stable non-retryable error identity", () => {
    const error = new NonRetryableHTTPError("bad request");

    expect(error).toBeInstanceOf(Error);
    expect(error.name).toBe("NonRetryableHTTPError");
    expect(error.message).toBe("bad request");
  });

  it("humanizes authentication failures", () => {
    expect(humanizeLLMError(401, "invalid api key")).toContain("API key 无效或已过期");
    expect(humanizeLLMError(403, "permission denied")).toContain("认证失败");
  });

  it("humanizes model and vision 404 errors", () => {
    expect(humanizeLLMError(404, "image input is not supported")).toContain("当前模型不支持图像输入");
    expect(humanizeLLMError(404, "model not found")).toContain("模型不存在或不可用");
    expect(humanizeLLMError(404, "route missing")).toContain("API 路径或资源不存在");
  });

  it("humanizes rate-limit and quota errors", () => {
    expect(humanizeLLMError(429, "insufficient balance")).toContain("账户额度不足或欠费");
    expect(humanizeLLMError(429, "too many requests")).toContain("调用频率超限");
  });

  it("humanizes request-shape errors", () => {
    expect(humanizeLLMError(400, "token limit exceeded")).toContain("请求超过模型 token 上限");
    expect(humanizeLLMError(400, "invalid json body")).toContain("请求 JSON 格式错误");
    expect(humanizeLLMError(400, "bad request")).toContain("请求参数错误");
  });

  it("humanizes service errors and timeouts", () => {
    expect(humanizeLLMError(503, "overloaded")).toContain("LLM 服务暂时不可用 (HTTP 503)");
    expect(humanizeLLMError(408, "timeout")).toContain("LLM 调用超时");
  });

  it("truncates long upstream error bodies", () => {
    const original = "x".repeat(205);
    const message = humanizeLLMError(400, original);

    expect(message).toContain(`${"x".repeat(200)}...`);
    expect(message).not.toContain("x".repeat(201));
  });
});
