// lib/domain/detectors/d2_termDrift.test.ts
import { describe, it, expect } from "vitest";
import { extractCandidateNouns, detectD2TermDrift } from "./d2_termDrift";
import type { Requirement } from "../types";
import type { D2TermDriftDict } from "./types";

const dict: D2TermDriftDict = {
  synonym_pairs: [
    { a: "用户", b: "人员", mode: "equivalent" },
    { a: "订单", b: "工单", mode: "equivalent" },
    { a: "管理员", b: "管理者", mode: "ignore_drift" },
  ],
  noise_blacklist: ["使用", "进行", "需要", "可以", "包括", "或者", "系统", "功能", "管理"],
};

const req = (seq: number, text: string): Requirement => ({
  seq, name: "", platforms: [], description: text, reason: "",
});

describe("D2 候选抽取", () => {
  it("提取 2-4 字中文连续片段,排除数字英文（注意 ≥2 次出现要求）", () => {
    const cands = extractCandidateNouns(
      ["用户登录页面 abc123", "用户登录功能 def456"],
      dict
    );
    expect(cands.has("用户登录")).toBe(true);
    expect(cands.has("abc123")).toBe(false);
    expect(cands.has("登录")).toBe(false);
  });

  it("黑名单词被过滤掉", () => {
    const cands = extractCandidateNouns(["使用系统进行管理", "使用系统进行管理"], dict);
    expect(cands.has("使用")).toBe(false);
    expect(cands.has("系统")).toBe(false);
  });

  it("频次 < 2 的候选被过滤", () => {
    const cands = extractCandidateNouns(["用户类别只出现一次"], dict);
    expect(cands.has("用户类别")).toBe(false);
  });

  it("频次 ≥ 2 的候选保留", () => {
    const cands = extractCandidateNouns(
      ["用户类别管理", "新增用户类别"],
      dict
    );
    expect(cands.has("用户类别")).toBe(true);
  });
});

describe("D2 完整算法", () => {
  it("公共后缀漂移:'用户类别' vs '人员类别' 跨需求 → 报", () => {
    const reqs = [
      req(3, "新增用户类别"),
      req(3, "用户类别管理"),
      req(7, "维护人员类别"),
      req(7, "人员类别配置"),
    ];
    const issues = detectD2TermDrift(reqs, dict);
    expect(issues.length).toBeGreaterThanOrEqual(1);
    const drift = issues.find((i) =>
      i.evidence.includes("用户类别") && i.evidence.includes("人员类别")
    );
    expect(drift).toBeDefined();
    expect(drift!.scope).toBe("cross");
    expect(drift!.detector).toBe("D2_term_drift");
    expect(drift!.severity).toBe("mid");
    expect(new Set(drift!.affected_seqs)).toEqual(new Set([3, 7]));
  });

  it("公共前缀漂移:'订单状态' vs '订单状况' → 报(同义词字典命中)", () => {
    const reqs = [
      req(1, "订单状态查询"),
      req(2, "订单状态显示"),
      req(5, "订单状况报表"),
      req(5, "订单状况筛选"),
    ];
    const issues = detectD2TermDrift(reqs, dict);
    const hit = issues.find(
      (i) => i.evidence.includes("订单状态") && i.evidence.includes("订单状况")
    );
    expect(hit).toBeDefined();
  });

  it("编辑距离 1:'订单' vs '工单' 通过 synonym_pairs 命中", () => {
    const reqs = [
      req(1, "订单管理"),
      req(2, "订单流程"),
      req(3, "工单流程"),
      req(3, "工单分配"),
    ];
    const issues = detectD2TermDrift(reqs, dict);
    expect(issues.some((i) => i.evidence.includes("订单") && i.evidence.includes("工单"))).toBe(true);
  });

  it("过滤误报:两词都在同一条需求 → 不报", () => {
    const reqs = [
      req(1, "用户类别和人员类别都要"),
      req(1, "用户类别和人员类别都要"),
    ];
    const issues = detectD2TermDrift(reqs, dict);
    expect(issues.length).toBe(0);
  });

  it("过滤误报:词分布的需求数 < 2 → 不报", () => {
    const reqs = [
      req(1, "用户类别"),
      req(1, "用户类别"),
    ];
    const issues = detectD2TermDrift(reqs, dict);
    expect(issues.filter((i) => i.evidence.includes("用户类别")).length).toBe(0);
  });

  it("黑名单同义对(管理员/管理者)→ 不报", () => {
    const reqs = [
      req(1, "管理员审批"),
      req(2, "管理员配置"),
      req(3, "管理者审批"),
      req(4, "管理者配置"),
    ];
    const issues = detectD2TermDrift(reqs, dict);
    expect(
      issues.some((i) => i.evidence.includes("管理员") && i.evidence.includes("管理者"))
    ).toBe(false);
  });

  it("affected_seqs 含两词分布的全部需求", () => {
    const reqs = [
      req(2, "用户类别一"),
      req(3, "用户类别二"),
      req(7, "人员类别一"),
      req(8, "人员类别二"),
    ];
    const issues = detectD2TermDrift(reqs, dict);
    const drift = issues.find(
      (i) => i.evidence.includes("用户类别") && i.evidence.includes("人员类别")
    );
    expect(drift).toBeDefined();
    expect(new Set(drift!.affected_seqs).size).toBeGreaterThanOrEqual(2);
  });

  it("国电南瑞已知 case:'用户类别' vs '人员类别' 命中", () => {
    const reqs = [
      req(3, "维护用户类别字典"),
      req(3, "用户类别用于权限分配"),
      req(7, "新增人员类别"),
      req(7, "人员类别影响审批流"),
    ];
    const issues = detectD2TermDrift(reqs, dict);
    expect(issues.length).toBeGreaterThanOrEqual(1);
  });
});

// ============================================================
// 误报治理（v2 改造）单测——三类典型误报场景
// 来源：扬子石化-巴斯夫-2025-12 dogfood (325 D2 issues, ~89% 误报率)
// ============================================================

describe("D2 误报治理:n-gram 长度上限 4 字（去除 5、6 字伪 token）", () => {
  it("6 字 n-gram 不进入候选(实际为 4-字短语 + 上下文字符的错切)", () => {
    // "客餐申请次数" 是从 "...客餐申请次数...客餐申请次数..." 切出
    // 真实业务术语是 "客餐申请" 4 字；"客餐申请次数" 是错切
    const reqs = [
      req(1, "新增客餐申请次数限制"),
      req(1, "客餐申请次数受班值限制"),
      req(4, "客餐申请由审批流处理"),
      req(4, "客餐申请配置规则"),
    ];
    const issues = detectD2TermDrift(reqs, dict);
    // 6 字伪 token "客餐申请次数" 不应出现在任何 evidence
    expect(issues.some((i) => i.evidence.includes("客餐申请次数"))).toBe(false);
  });

  it("5/6 字串错切场景:'使用班值支付' 不参与配对", () => {
    const reqs = [
      req(6, "使用班值支付餐券"),
      req(6, "使用班值支付时校验"),
      req(4, "使用规则定义"),
      req(4, "使用规则维护"),
    ];
    const issues = detectD2TermDrift(reqs, dict);
    expect(issues.some((i) => i.evidence.includes("使用班值支付"))).toBe(false);
  });
});

describe("D2 误报治理:虚词起止过滤", () => {
  it("'的餐' 不应作为候选(首字虚词,从'XX的餐'切出)", () => {
    const reqs = [
      req(4, "查询用户的餐次记录"),
      req(4, "导出用户的餐次明细"),
      req(11, "管理员的餐时配置"),
      req(11, "管理员的餐发放权限"),
    ];
    const issues = detectD2TermDrift(reqs, dict);
    expect(issues.some((i) => i.evidence.includes("「的餐」"))).toBe(false);
  });

  it("'表中' 不应作为候选(末字虚词,从'报表中'切出)", () => {
    const reqs = [
      req(4, "在报表中显示数据"),
      req(4, "在报表中筛选条件"),
      req(10, "导出报表中的明细"),
      req(10, "查询报表中的统计"),
    ];
    const issues = detectD2TermDrift(reqs, dict);
    expect(issues.some((i) => i.evidence.includes("「表中」"))).toBe(false);
  });

  it("'在加班'/'和餐券审批' 等首字虚词组合不进入候选", () => {
    const reqs = [
      req(4, "在加班时申请餐券"),
      req(4, "在加班时段提交申请"),
      req(1, "和餐券审批模块对接"),
      req(3, "和餐券审批流程联动"),
    ];
    const issues = detectD2TermDrift(reqs, dict);
    expect(issues.some((i) => i.evidence.includes("「在加班」"))).toBe(false);
    expect(issues.some((i) => i.evidence.includes("「和餐券审批」"))).toBe(false);
  });
});

describe("D2 误报治理:同概念簇下细分不应配对（shareConceptCluster）", () => {
  it("'餐券审批' / '餐券申请' / '餐券发放' / '餐券明细' 共享「餐券」≥3 候选 → 不算漂移", () => {
    const reqs = [
      req(1, "餐券审批模块设置"),
      req(2, "餐券审批流程优化"),
      req(1, "餐券申请入口"),
      req(2, "餐券申请校验"),
      req(3, "餐券发放规则"),
      req(3, "餐券发放时机"),
      req(4, "餐券明细列表"),
      req(4, "餐券明细导出"),
    ];
    const issues = detectD2TermDrift(reqs, dict);
    const dripPairs = issues.filter((i) =>
      ["餐券审批", "餐券申请", "餐券发放", "餐券明细"].some((a) =>
        ["餐券审批", "餐券申请", "餐券发放", "餐券明细"].some((b) =>
          a !== b && i.evidence.includes(a) && i.evidence.includes(b)
        )
      )
    );
    expect(dripPairs.length).toBe(0);
  });

  it("'记忆功能' / '维护功能' / '复制功能' 共「功能」≥3 → 不算漂移", () => {
    const reqs = [
      req(2, "地址记忆功能"),
      req(2, "记忆功能开关"),
      req(3, "菜谱维护功能"),
      req(11, "维护功能扩展"),
      req(3, "菜谱复制功能"),
      req(3, "复制功能限制"),
    ];
    const issues = detectD2TermDrift(reqs, dict);
    expect(issues.some((i) => i.evidence.includes("记忆功能") && i.evidence.includes("维护功能"))).toBe(false);
  });

  it("'班值支付' / '账户支付' / '餐券支付' / '商超支付' 共「支付」≥3 → 不算漂移（同支付方式细分）", () => {
    const reqs = [
      req(6, "班值支付方式"),
      req(6, "班值支付校验"),
      req(4, "账户支付配置"),
      req(6, "账户支付校验"),
      req(4, "餐券支付配置"),
      req(6, "餐券支付校验"),
      req(6, "商超支付方式"),
      req(8, "商超支付失败处理"),
    ];
    const issues = detectD2TermDrift(reqs, dict);
    const supportPays = ["班值支付", "账户支付", "餐券支付", "商超支付"];
    const drift = issues.filter((i) =>
      supportPays.some((a) => supportPays.some((b) => a !== b && i.evidence.includes(a) && i.evidence.includes(b)))
    );
    expect(drift.length).toBe(0);
  });
});

describe("D2 误报治理:中文 2 字 lev=1 不触发漂移", () => {
  it("'输入' vs '导入' 不算漂移(用户键入 vs 数据 import)", () => {
    const reqs = [
      req(5, "输入价格"),
      req(5, "输入数量"),
      req(7, "导入员工"),
      req(7, "导入Excel"),
    ];
    const issues = detectD2TermDrift(reqs, dict);
    expect(issues.some((i) => i.evidence.includes("输入") && i.evidence.includes("导入"))).toBe(false);
  });

  it("'输入' vs '收入' 不算漂移(完全不同概念)", () => {
    const reqs = [
      req(5, "输入价格"),
      req(5, "输入数量"),
      req(10, "收入汇总"),
      req(10, "收入明细"),
    ];
    const issues = detectD2TermDrift(reqs, dict);
    expect(issues.some((i) => i.evidence.includes("输入") && i.evidence.includes("收入"))).toBe(false);
  });

  it("'导入' vs '导出' 不算漂移(反义)", () => {
    const reqs = [
      req(7, "导入员工"),
      req(7, "导入档案"),
      req(10, "导出报表"),
      req(13, "导出明细"),
    ];
    const issues = detectD2TermDrift(reqs, dict);
    expect(issues.some((i) => i.evidence.includes("导入") && i.evidence.includes("导出"))).toBe(false);
  });

  it("'价格' vs '表格' 不算漂移(完全不同)", () => {
    const reqs = [
      req(5, "价格设置"),
      req(5, "价格调整"),
      req(11, "表格布局"),
      req(13, "表格导出"),
    ];
    const issues = detectD2TermDrift(reqs, dict);
    expect(issues.some((i) => i.evidence.includes("价格") && i.evidence.includes("表格"))).toBe(false);
  });

  it("'设置' vs '配置' 不算漂移(中文常合理同义复用)", () => {
    const reqs = [
      req(4, "设置规则"),
      req(9, "设置参数"),
      req(9, "配置时间"),
      req(11, "配置选项"),
    ];
    const issues = detectD2TermDrift(reqs, dict);
    expect(issues.some((i) => i.evidence.includes("设置") && i.evidence.includes("配置"))).toBe(false);
  });

  it("'早餐' / '午餐' / '晚餐' 不算漂移(餐次平行)", () => {
    const reqs = [
      req(5, "早餐预订"),
      req(11, "早餐发放"),
      req(5, "午餐预订"),
      req(11, "午餐发放"),
    ];
    const issues = detectD2TermDrift(reqs, dict);
    expect(issues.some((i) => i.evidence.includes("早餐") && i.evidence.includes("午餐"))).toBe(false);
  });
});

describe("D2 误报治理:双向子串吞并（长串频次 < 短串/2 → 吞掉）", () => {
  it("'档口选择' 频次=2 vs '档口' 频次>=4 → '档口选择' 被反向吞掉", () => {
    // "档口" 出现在 4 个需求；"档口选择" 仅出现在 2 个需求
    // 但因为 cluster 检查也会跳过，这里主要测吞并
    const reqs = [
      req(2, "档口选择交互"),
      req(3, "档口选择规则"),
      req(2, "档口列表"),
      req(3, "档口配置"),
      req(4, "档口管理"),
      req(5, "档口维护"),
      req(9, "档口排班"),
      req(11, "档口报表"),
    ];
    const cands = extractCandidateNouns(reqs.flatMap((r) => [r.description]), dict);
    // 档口 频次很高、档口选择 频次低 → "档口选择" 应被吞或被 cluster 跳过
    // 不要求 cands 内容，只要求最终 D2 不报这个对
    const issues = detectD2TermDrift(reqs, dict);
    expect(issues.some((i) => i.evidence.includes("档口选择") && i.evidence.includes("档口"))).toBe(false);
  });
});

describe("D2 误报治理:真漂移信号仍能识别", () => {
  it("'用户' vs '人员'(synonym_pairs equivalent)在跨需求时仍报", () => {
    const reqs = [
      req(1, "用户审批"),
      req(2, "用户配置"),
      req(3, "人员审批"),
      req(4, "人员配置"),
    ];
    const issues = detectD2TermDrift(reqs, dict);
    expect(issues.some((i) => i.evidence.includes("用户") && i.evidence.includes("人员"))).toBe(true);
  });

  it("'订单状态' vs '订单状况'(共前缀 + status/状况 同义)仍报", () => {
    const reqs = [
      req(1, "订单状态查询"),
      req(2, "订单状态显示"),
      req(5, "订单状况报表"),
      req(5, "订单状况筛选"),
    ];
    const issues = detectD2TermDrift(reqs, dict);
    expect(
      issues.some((i) => i.evidence.includes("订单状态") && i.evidence.includes("订单状况"))
    ).toBe(true);
  });
});
