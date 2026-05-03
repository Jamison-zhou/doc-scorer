"use client";

/**
 * AuthShellContext —— login / register 表单 ↔ 装饰区状态桥(P4 W2 Wave 3)
 * ============================================================================
 *
 * 为何
 * ----
 * Wave 3 把双栏布局抽到 app/(auth)/layout.tsx,装饰区(4 角色 / Mascot)和
 * 表单分别活在 layout 的两个 pane 里,互相不再是父子关系。但表单的输入态
 * (focus / 密码可见 / 错误)需要驱动装饰区的角色表情 — 用 React Context 传。
 *
 * 状态最小集
 * ----------
 *   isTyping       —— 任意 input focus(account / name / department 等)
 *   showPassword   —— 密码可见(login)或任一密码字段可见(register)
 *   passwordLength —— 密码长度(register 用 max(password, confirm))
 *   mode           —— "idle" | "typing" | "submitting" | "success" | "error"
 *                     精雕 mascot 的"提交中"/"成功"/"错误"3 套表情用
 *
 * 使用模式
 * --------
 *   Layout(provider) → 子 layout 渲染 4 角色 / Mascot 时 useAuthShell() 拿状态
 *   LoginForm / RegisterForm → useAuthShell() 拿 setter,在 onFocus / onBlur /
 *   showPassword toggle / submit 流程里推
 *
 * 默认值给 SSR 安全的兜底(false / 0 / "idle"),装饰区 SSR 渲染时不会爆。
 */

import * as React from "react";

export type AuthShellMode = "idle" | "typing" | "submitting" | "success" | "error";

export interface AuthShellState {
  isTyping: boolean;
  showPassword: boolean;
  passwordLength: number;
  mode: AuthShellMode;
}

export interface AuthShellApi extends AuthShellState {
  setIsTyping: (v: boolean) => void;
  setShowPassword: (v: boolean) => void;
  setPasswordLength: (v: number) => void;
  setMode: (v: AuthShellMode) => void;
}

const DEFAULT_STATE: AuthShellState = {
  isTyping: false,
  showPassword: false,
  passwordLength: 0,
  mode: "idle",
};

const AuthShellContext = React.createContext<AuthShellApi>({
  ...DEFAULT_STATE,
  setIsTyping: () => {},
  setShowPassword: () => {},
  setPasswordLength: () => {},
  setMode: () => {},
});

export function AuthShellProvider({ children }: { children: React.ReactNode }) {
  const [isTyping, setIsTyping] = React.useState(false);
  const [showPassword, setShowPassword] = React.useState(false);
  const [passwordLength, setPasswordLength] = React.useState(0);
  const [mode, setMode] = React.useState<AuthShellMode>("idle");

  const value = React.useMemo<AuthShellApi>(
    () => ({
      isTyping,
      showPassword,
      passwordLength,
      mode,
      setIsTyping,
      setShowPassword,
      setPasswordLength,
      setMode,
    }),
    [isTyping, showPassword, passwordLength, mode],
  );

  return <AuthShellContext.Provider value={value}>{children}</AuthShellContext.Provider>;
}

export function useAuthShell(): AuthShellApi {
  return React.useContext(AuthShellContext);
}
