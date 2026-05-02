export type LogLevel = "debug" | "info" | "warn" | "error";

export interface LogContext {
  traceId?: string;
  module?: string;
  [key: string]: unknown;
}

export interface Logger {
  debug(msg: string, fields?: Record<string, unknown>): void;
  info(msg: string, fields?: Record<string, unknown>): void;
  warn(msg: string, fields?: Record<string, unknown>): void;
  error(msg: string, errOrFields?: Error | Record<string, unknown>): void;
  child(extraContext: Record<string, unknown>): Logger;
}

function emit(level: LogLevel, ctx: LogContext, msg: string, extra: Record<string, unknown>): void {
  const entry = {
    ts: new Date().toISOString(),
    level,
    msg,
    ...ctx,
    ...extra,
  };
  const line = JSON.stringify(entry) + "\n";
  if (level === "error" || level === "warn") process.stderr.write(line);
  else process.stdout.write(line);
}

export function createLogger(initialContext: LogContext = {}): Logger {
  const ctx = { ...initialContext };

  const log: Logger = {
    debug(msg, fields = {}) { emit("debug", ctx, msg, fields); },
    info(msg, fields = {})  { emit("info",  ctx, msg, fields); },
    warn(msg, fields = {})  { emit("warn",  ctx, msg, fields); },
    error(msg, errOrFields = {}) {
      if (errOrFields instanceof Error) {
        emit("error", ctx, msg, { errMsg: errOrFields.message, errStack: errOrFields.stack });
      } else {
        emit("error", ctx, msg, errOrFields);
      }
    },
    child(extra) {
      return createLogger({ ...ctx, ...extra });
    },
  };
  return log;
}

/** 进程级默认 logger（用于不带 traceId 的早期初始化日志）。 */
export const rootLogger = createLogger({ module: "root" });
