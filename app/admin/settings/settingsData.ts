import { db } from "@/lib/platform/db";
import { buildSettingsEnv } from "./settingsModel";
import type { SettingsInfo } from "./settingsTypes";

export async function loadSettingsInfo(env: Record<string, string | undefined> = process.env): Promise<SettingsInfo> {
  const [activeLlm, userCount, caseCount, runCount, llmCfgCount] = await Promise.all([
    db.lLMConfig.findFirst({
      where: { is_active: true },
      select: {
        id: true,
        name: true,
        provider: true,
        model: true,
        base_url: true,
        temperature: true,
        timeout_ms: true,
      },
    }),
    db.user.count(),
    db.projectCase.count(),
    db.detectionRun.count(),
    db.lLMConfig.count(),
  ]);

  return {
    activeLlm,
    userCount,
    caseCount,
    runCount,
    llmCfgCount,
    env: buildSettingsEnv(env),
  };
}
