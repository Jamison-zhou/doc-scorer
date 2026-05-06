/**
 * lib/platform/__tests__/textSanitizer.test.ts
 *
 * textSanitizer 单元测试。
 * 覆盖: 手机号 / 身份证 / 座机 / 邮箱 脱敏, 计数正确性, 互不干扰, 真实场景。
 */

import { describe, it, expect } from "vitest";
import { sanitizeText, totalRedacted } from "../textSanitizer";

// ---------------------------------------------------------------------------
// 手机号脱敏
// ---------------------------------------------------------------------------

describe("sanitizeText — 手机号", () => {
  it("单个手机号 → 前 3 + 4 星 + 后 4", () => {
    const { text, redactedCount } = sanitizeText("联系人 13912345678 请回电");
    expect(text).toBe("联系人 139****5678 请回电");
    expect(redactedCount.phone).toBe(1);
  });

  it("多个手机号 → 全部 mask", () => {
    const { text, redactedCount } = sanitizeText("A: 13912345678 B: 15088889999");
    expect(text).toBe("A: 139****5678 B: 150****9999");
    expect(redactedCount.phone).toBe(2);
  });

  it("边界: 11 位但不是 1 开头 (如 23912345678) → 不动", () => {
    const { text, redactedCount } = sanitizeText("号码 23912345678 结束");
    expect(text).toBe("号码 23912345678 结束");
    expect(redactedCount.phone).toBe(0);
  });

  it("边界: 12 位数字串 → 不匹配 (后边界 (?![\\d]) 保护)", () => {
    // 12 位连续数字, 手机正则后边界需无数字
    const { text, redactedCount } = sanitizeText("流水号 139123456780 结束");
    expect(text).toBe("流水号 139123456780 结束");
    expect(redactedCount.phone).toBe(0);
  });

  it("边界: 11 位 prefix 是文本 (如 'ID:13912345678') → 应该脱敏", () => {
    const { text, redactedCount } = sanitizeText("ID:13912345678 已注册");
    // 前边界 (?<![\d]) 只要求前面不是数字, ':' 满足条件 → 应脱敏
    expect(text).toBe("ID:139****5678 已注册");
    expect(redactedCount.phone).toBe(1);
  });

  it("边界: 11 位夹在长数字串里 (如 '1391234567890') → 不应该匹配", () => {
    const { text, redactedCount } = sanitizeText("1391234567890");
    // 后边界保护: 紧跟数字 → 不匹配
    expect(text).toBe("1391234567890");
    expect(redactedCount.phone).toBe(0);
  });

  it("手机号格式: 1[3-9] 前缀 — 12 开头不匹配", () => {
    const { text, redactedCount } = sanitizeText("12912345678");
    expect(text).toBe("12912345678");
    expect(redactedCount.phone).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// 身份证脱敏
// ---------------------------------------------------------------------------

describe("sanitizeText — 身份证", () => {
  it("单个身份证 → 前 6 + 8 星 + 后 4", () => {
    const { text, redactedCount } = sanitizeText("身份证: 110101199002281234 完毕");
    expect(text).toBe("身份证: 110101********1234 完毕");
    expect(redactedCount.idCard).toBe(1);
  });

  it("末位是 X → 也匹配", () => {
    const { text, redactedCount } = sanitizeText("证件号 11010119900228123X 已验证");
    expect(text).toBe("证件号 110101********123X 已验证");
    expect(redactedCount.idCard).toBe(1);
  });

  it("末位是小写 x → 也匹配", () => {
    const { text, redactedCount } = sanitizeText("证件号 11010119900228123x 已验证");
    expect(text).toBe("证件号 110101********123x 已验证");
    expect(redactedCount.idCard).toBe(1);
  });

  it("边界: 17 位 → 不匹配", () => {
    const { text, redactedCount } = sanitizeText("号码 11010119900228 结束");
    // 17 位数字后没有 [\dXx] 跟着 → 不匹配身份证正则
    expect(redactedCount.idCard).toBe(0);
    expect(text).toBe("号码 11010119900228 结束");
  });

  it("边界: 19 位 → 不匹配 (后边界保护)", () => {
    const { text, redactedCount } = sanitizeText("号码 1101011990022812345 结束");
    // 18 位 + 1 额外数字在后 → 后边界 (?![\d]) 阻止匹配
    expect(redactedCount.idCard).toBe(0);
    expect(text).toBe("号码 1101011990022812345 结束");
  });
});

// ---------------------------------------------------------------------------
// 座机脱敏
// ---------------------------------------------------------------------------

describe("sanitizeText — 座机", () => {
  it("'010-12345678' (3 位区号 + dash + 8 位) → '010-****5678'", () => {
    const { text, redactedCount } = sanitizeText("座机: 010-12345678 转分机");
    expect(text).toBe("座机: 010-****5678 转分机");
    expect(redactedCount.landline).toBe(1);
  });

  it("'0571-1234567' (4 位区号 + dash + 7 位) → 保前 4 后 4", () => {
    const { text, redactedCount } = sanitizeText("杭州座机: 0571-1234567");
    // prefix="0571-", numbers="1234567", result="0571-****4567"
    expect(text).toBe("杭州座机: 0571-****4567");
    expect(redactedCount.landline).toBe(1);
  });

  it("无 dash 形式 '057112345678' (12 位) → 保前 4 后 4", () => {
    const { text, redactedCount } = sanitizeText("电话 057112345678 联系");
    // 无 dash: m.slice(0,4)="0571", m.slice(-4)="5678"
    expect(text).toBe("电话 0571****5678 联系");
    expect(redactedCount.landline).toBe(1);
  });

  it("边界: 10 位 '0212345678' → 应能匹配", () => {
    const { text, redactedCount } = sanitizeText("上海: 0212345678");
    // 0+2位区号+7位 = 10位, 落在 LANDLINE_REGEX 范围内
    expect(redactedCount.landline).toBe(1);
    // 无 dash: slice(0,4)="0212", slice(-4)="5678" → "0212****5678"? 但原串才10位
    // 实际: m="0212345678", m.slice(0,4)="0212", m.slice(-4)="5678"
    expect(text).toBe("上海: 0212****5678");
  });
});

// ---------------------------------------------------------------------------
// 邮箱脱敏
// ---------------------------------------------------------------------------

describe("sanitizeText — 邮箱", () => {
  it("'foo@bar.com' → 'f***@bar.com'", () => {
    const { text, redactedCount } = sanitizeText("邮箱 foo@bar.com 已注册");
    expect(text).toBe("邮箱 f***@bar.com 已注册");
    expect(redactedCount.email).toBe(1);
  });

  it("多个邮箱 → 全部 mask", () => {
    const { text, redactedCount } = sanitizeText(
      "A: alice@example.com 和 B: bob@company.org 联系"
    );
    expect(text).toBe("A: a***@example.com 和 B: b***@company.org 联系");
    expect(redactedCount.email).toBe(2);
  });

  it("边界: 单字符 local part 'a@b.com' → 'a***@b.com'", () => {
    const { text, redactedCount } = sanitizeText("联系 a@b.com 即可");
    expect(text).toBe("联系 a***@b.com 即可");
    expect(redactedCount.email).toBe(1);
  });

  it("边界: local part 含 . → 仍能匹配", () => {
    const { text, redactedCount } = sanitizeText("邮件 first.last@domain.com 发送");
    expect(redactedCount.email).toBe(1);
    // 首字符 'f' + '***' + '@domain.com'
    expect(text).toBe("邮件 f***@domain.com 发送");
  });

  it("边界: local part 含 + → 仍能匹配", () => {
    const { text, redactedCount } = sanitizeText("邮件 user+tag@domain.com 测试");
    expect(redactedCount.email).toBe(1);
    expect(text).toBe("邮件 u***@domain.com 测试");
  });

  it("边界: local part 含 - → 仍能匹配", () => {
    const { text, redactedCount } = sanitizeText("邮件 user-name@sub.domain.org 测试");
    expect(redactedCount.email).toBe(1);
    expect(text).toBe("邮件 u***@sub.domain.org 测试");
  });
});

// ---------------------------------------------------------------------------
// 计数正确性
// ---------------------------------------------------------------------------

describe("sanitizeText — 计数正确性", () => {
  it("文本含 2 手机 + 1 邮箱 + 1 身份证 → 各项计数准确, landline=0", () => {
    const input = [
      "手机1: 13912345678",
      "手机2: 15088889999",
      "邮箱: test@example.com",
      "身份证: 110101199002281234",
    ].join(" / ");
    const { redactedCount } = sanitizeText(input);
    expect(redactedCount.phone).toBe(2);
    expect(redactedCount.email).toBe(1);
    expect(redactedCount.idCard).toBe(1);
    expect(redactedCount.landline).toBe(0);
  });

  it("totalRedacted 返回所有计数之和", () => {
    const result = sanitizeText("手机 13912345678 邮箱 foo@bar.com");
    expect(totalRedacted(result)).toBe(2); // phone=1, email=1
  });

  it("空字符串 → 全 0, text 不变", () => {
    const { text, redactedCount } = sanitizeText("");
    expect(text).toBe("");
    expect(redactedCount.phone).toBe(0);
    expect(redactedCount.landline).toBe(0);
    expect(redactedCount.idCard).toBe(0);
    expect(redactedCount.email).toBe(0);
  });

  it("没有任何敏感字段的普通文本 → 全 0, text 不变", () => {
    const input = "这是一份普通文档，没有任何敏感信息，请放心传阅。";
    const { text, redactedCount } = sanitizeText(input);
    expect(text).toBe(input);
    expect(redactedCount.phone).toBe(0);
    expect(redactedCount.landline).toBe(0);
    expect(redactedCount.idCard).toBe(0);
    expect(redactedCount.email).toBe(0);
  });

  it("totalRedacted 空文本返回 0", () => {
    const result = sanitizeText("");
    expect(totalRedacted(result)).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// 互不干扰
// ---------------------------------------------------------------------------

describe("sanitizeText — 互不干扰", () => {
  it("同时含手机+身份证+邮箱+座机各一个 → 全部正确脱敏, 各计数=1", () => {
    const input =
      "手机 13912345678 身份证 110101199002281234 邮箱 foo@bar.com 座机 010-12345678";
    const { text, redactedCount } = sanitizeText(input);

    expect(redactedCount.phone).toBe(1);
    expect(redactedCount.idCard).toBe(1);
    expect(redactedCount.email).toBe(1);
    expect(redactedCount.landline).toBe(1);

    expect(text).toContain("139****5678");
    expect(text).toContain("110101********1234");
    expect(text).toContain("f***@bar.com");
    expect(text).toContain("010-****5678");
  });

  it("身份证 18 位不被手机正则 11 位错误消费 (先跑身份证, 再跑手机)", () => {
    // 身份证应整体被身份证正则消费; 若顺序错误, 手机正则可能吃前11位
    const input = "证件 110101199002281234";
    const { text, redactedCount } = sanitizeText(input);
    expect(redactedCount.idCard).toBe(1);
    expect(redactedCount.phone).toBe(0); // 手机不应多消费一次
    expect(text).toBe("证件 110101********1234");
  });

  it("手机号不被座机正则吃 (座机要求 0 开头)", () => {
    const input = "手机 13800138000";
    const { text, redactedCount } = sanitizeText(input);
    expect(redactedCount.phone).toBe(1);
    expect(redactedCount.landline).toBe(0);
    expect(text).toBe("手机 138****8000");
  });
});

// ---------------------------------------------------------------------------
// 真实场景
// ---------------------------------------------------------------------------

describe("sanitizeText — 真实场景", () => {
  it("模拟合肥长鑫文档片段: 2 手机 + 1 身份证 全部脱敏", () => {
    const input =
      "甲方联系方式: 17655215684 / 用户手机号 13525507111 / 身份证号 311081199002285111";
    const { text, redactedCount } = sanitizeText(input);

    expect(redactedCount.phone).toBe(2);
    expect(redactedCount.idCard).toBe(1);
    expect(redactedCount.landline).toBe(0);
    expect(redactedCount.email).toBe(0);

    expect(text).toContain("176****5684");
    expect(text).toContain("135****7111");
    expect(text).toContain("311081********5111");
    // 确保原号码不再出现
    expect(text).not.toContain("17655215684");
    expect(text).not.toContain("13525507111");
    expect(text).not.toContain("311081199002285111");
  });

  it("包含多类敏感信息的完整段落: 全部脱敏且文本结构保留", () => {
    const input =
      "项目经理: 张三, 手机 13912345678, 邮箱 zhangsan@company.com, " +
      "座机 010-87654321, 身份证 110101199001011234";
    const { text, redactedCount } = sanitizeText(input);

    expect(redactedCount.phone).toBe(1);
    expect(redactedCount.email).toBe(1);
    expect(redactedCount.landline).toBe(1);
    expect(redactedCount.idCard).toBe(1);

    // 文本结构字符(逗号、空格、姓名)保留
    expect(text).toContain("项目经理: 张三");
    expect(text).toContain(",");
  });

  it("不含敏感字段的需求文档片段 → 原样返回", () => {
    const input =
      "1. 食堂/档口在 H5 显示的顺序无法排列。" +
      "2. 用户资料新增页面三方 ID 不可编辑。" +
      "3. 主体成本设置无删除按钮。";
    const { text, redactedCount } = sanitizeText(input);
    expect(text).toBe(input);
    expect(totalRedacted({ text, redactedCount })).toBe(0);
  });
});
