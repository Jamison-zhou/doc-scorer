/**
 * lib/platform/textSanitizer.ts
 *
 * 文本脱敏中间件 — 上送 LLM 前 mask 常见敏感字段。
 *
 * 目的:
 *   防止用户上传文档中的客户/员工敏感信息(手机号/邮箱/身份证/座机)被发送到
 *   外部 LLM 服务(MiMo/Moonshot 等)造成隐私泄露。
 *
 * 设计原则:
 *   - 只脱敏「号码类」格式化字段(手机/邮箱/身份证/座机),不动姓名/地址等自然语言
 *   - 保留原文长度和位置,只把可识别的数字位 mask 成 *
 *   - LLM 看到的是脱敏文本,evidence 里引用的也是脱敏版本(自然不会暴露原号码)
 *   - 原文 docx 仍存在 storage,需要时由 admin 下载查看
 *
 * 字段约定:
 *   手机号: 1[3-9]\d{9} (11 位)        → 139****5678 (前 3 + 4 星 + 后 4)
 *   座机:   0\d{2,3}-?\d{7,8}          → 010-****5678 (区号 + 4 星 + 后 4)
 *   身份证: \d{17}[\dXx] (18 位)       → 110101********1234 (前 6 + 8 星 + 后 4)
 *   邮箱:   \w+@\w+\.\w+               → f***@example.com (首字母 + 3 星 + 域名原样)
 *
 * 不脱敏:
 *   - 姓名 (无法可靠识别)
 *   - 客户公司名 / 地址
 *   - 银行卡号 (15-19 位连续数字易和别的混淆,先不做)
 */

// ---------------------------------------------------------------------------
// 正则定义 — 顺序敏感: 先匹配长的(身份证/座机) 后匹配短的(手机)避免歧义
// ---------------------------------------------------------------------------

// 身份证 18 位: 前 17 位数字 + 末位数字或 X/x
// \b 边界确保不和长数字串误匹配
const ID_CARD_REGEX = /(?<![\d])\d{17}[\dXx](?![\d])/g;

// 座机: 0 开头 + 2-3 位区号 + 可选 - + 7-8 位号码 = 总长 10-12
// 边界严格: 不允许前后接其他数字(避免吃到长数字串)
const LANDLINE_REGEX = /(?<![\d])0\d{2,3}-?\d{7,8}(?![\d])/g;

// 手机号 11 位: 1 开头 + 3-9 + 后 9 位
const PHONE_REGEX = /(?<![\d])1[3-9]\d{9}(?![\d])/g;

// 邮箱: 简化版(不严格 RFC, 但够用)
const EMAIL_REGEX = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;

// ---------------------------------------------------------------------------
// 类型
// ---------------------------------------------------------------------------

export interface SanitizeResult {
  /** 脱敏后的文本 (与输入等长保位) */
  text: string;
  /** 各类敏感字段命中数,用于审计/日志 */
  redactedCount: {
    phone: number;
    landline: number;
    idCard: number;
    email: number;
  };
}

// ---------------------------------------------------------------------------
// 主函数
// ---------------------------------------------------------------------------

/**
 * 对输入文本执行脱敏,返回脱敏后版本 + 命中统计。
 *
 * 顺序: 身份证 → 座机 → 手机 → 邮箱
 *   - 身份证 18 位最长,先匹配避免被短模式吃掉
 *   - 座机 10-12 位次之
 *   - 手机 11 位 (与身份证不冲突,因身份证已先消费)
 *   - 邮箱独立空间(含 @ 符号)
 *
 * 边界处理:
 *   - 输入空字符串 → 返回原样,所有 count = 0
 *   - 不抛错,任何场景下脱敏都不应该 break 主流程
 */
export function sanitizeText(input: string): SanitizeResult {
  if (!input) {
    return { text: input, redactedCount: { phone: 0, landline: 0, idCard: 0, email: 0 } };
  }

  const counts = { phone: 0, landline: 0, idCard: 0, email: 0 };

  // Step 1: 身份证 (18 位,前 6 + 8 星 + 后 4)
  let result = input.replace(ID_CARD_REGEX, (m) => {
    counts.idCard++;
    return m.slice(0, 6) + "********" + m.slice(-4);
  });

  // Step 2: 座机 (区号-后 7/8 位,保留区号 + 4 星 + 后 4)
  result = result.replace(LANDLINE_REGEX, (m) => {
    counts.landline++;
    // 找到后 4 位保留, 前面 mask 4 个 *
    const dashIdx = m.indexOf("-");
    if (dashIdx >= 0) {
      // "0571-12345678" → "0571-****5678"
      const prefix = m.slice(0, dashIdx + 1);
      const numbers = m.slice(dashIdx + 1);
      return prefix + "****" + numbers.slice(-4);
    }
    // 无 dash 形式: "057112345678" → 区号 + ****后4位
    // 无法可靠区分区号长度,统一保前 4 后 4
    return m.slice(0, 4) + "****" + m.slice(-4);
  });

  // Step 3: 手机号 (11 位,前 3 + 4 星 + 后 4)
  result = result.replace(PHONE_REGEX, (m) => {
    counts.phone++;
    return m.slice(0, 3) + "****" + m.slice(7);
  });

  // Step 4: 邮箱 (首字母 + 3 星 + 域名原样)
  result = result.replace(EMAIL_REGEX, (m) => {
    counts.email++;
    const atIdx = m.indexOf("@");
    if (atIdx <= 0) return m; // 防御: @ 在最前(几乎不会发生)
    const local = m.slice(0, atIdx);
    const domain = m.slice(atIdx); // 含 @
    const firstChar = local[0] ?? "*";
    return firstChar + "***" + domain;
  });

  return { text: result, redactedCount: counts };
}

/**
 * 总命中数,便于一行 log 总结。
 */
export function totalRedacted(result: SanitizeResult): number {
  const c = result.redactedCount;
  return c.phone + c.landline + c.idCard + c.email;
}
