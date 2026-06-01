import type { LLMCallOptions, LLMCallResult, LLMClient } from "../llm";

export class VisionGatingClient implements LLMClient {
  readonly supportsVision: boolean;

  constructor(
    private inner: LLMClient,
    supportsVision: boolean,
  ) {
    this.supportsVision = supportsVision;
  }

  call<T = unknown>(opts: LLMCallOptions): Promise<LLMCallResult<T>> {
    return this.inner.call<T>({ ...opts, supportsVision: this.supportsVision });
  }
}
