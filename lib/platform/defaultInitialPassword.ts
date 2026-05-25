const DEV_FALLBACK = "Csai@123";

/** 管理员重置密码 / seed 脚本用的初始密码; 生产请设 DEFAULT_INITIAL_PASSWORD */
export function getDefaultInitialPassword(): string {
  const fromEnv = process.env.DEFAULT_INITIAL_PASSWORD?.trim();
  if (fromEnv) return fromEnv;
  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "[config] DEFAULT_INITIAL_PASSWORD must be set in production",
    );
  }
  return DEV_FALLBACK;
}
