const REASONING_MODEL_REGEX = /^kimi-k2/i;
export const REASONING_DISABLED_THINKING_TEMP = 0.6;

export function forceTemperatureForModel(
  model: string,
  requested: number,
  provider: string,
  stage: string | undefined,
): number {
  if (REASONING_MODEL_REGEX.test(model) && requested !== REASONING_DISABLED_THINKING_TEMP) {
    console.warn(
      `[llm] ${provider} model "${model}" (thinking disabled) 要求 temperature=${REASONING_DISABLED_THINKING_TEMP}, 强制覆盖 ${requested} → ${REASONING_DISABLED_THINKING_TEMP} (stage=${stage ?? "?"})`,
    );
    return REASONING_DISABLED_THINKING_TEMP;
  }
  return requested;
}

export function forceTimeoutForModel(
  _model: string,
  requested: number,
  _provider: string,
  _stage: string | undefined,
): number {
  return requested;
}

export function shouldDisableThinking(model: string): boolean {
  return REASONING_MODEL_REGEX.test(model);
}
