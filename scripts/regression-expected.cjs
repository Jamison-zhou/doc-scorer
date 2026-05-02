"use strict";

const META = {
  established_at: "2026-05-01",
  established_by: "doc-scorer-samples@local",
};

module.exports = {
  "finance-CLIENT_A-2026-04.expected.json": {
    sample: "finance-CLIENT_A-2026-04.docx",
    version: "v1.0",
    ...META,
    category: "presales-flawed",
    industry: "finance",
    metadata: {
      original_word_count: 3319,
      requirement_count: 2,
      anonymized_fields: ["client_name", "contact", "system_name", "link", "vendor_staff"],
    },
    min_issues_must_hit: [
      {
        detector: "D6_device_spec",
        affected_seq: 2,
        evidence_substring: "出入库称",
        rationale: "涉及出入库称设备但硬件表中未填写型号，description 亦无型号模式",
      },
      {
        detector: "D2_term_drift",
        affected_seqs: [1, 2],
        evidence_substring: "标签",
        rationale: "req1 侧写“打印不干胶标签纸”，别处强调“小票单/汇总”，易与标签口径混用（跨需求术语漂移）",
      },
      {
        detector: "D5_boundary_handling",
        affected_seq: 1,
        missing_aspect: "failure",
        rationale: "第三方字段同步与接口拉取未说明失败/超时/重试策略",
      },
    ],
    must_not_hit: [
      {
        detector: "D4_vague_word",
        affected_seq: 1,
        rationale: "过敏源字段需求表述为硬性要求，无闭集模糊词触发条件",
      },
    ],
    tolerable_total_range: [12, 26],
    notes: "金蝶已匿名为[SYSTEM_ERP]。",
  },
  "catering-CLIENT_B-2025-12.expected.json": {
    sample: "catering-CLIENT_B-2025-12.docx",
    version: "v1.0",
    ...META,
    category: "presales-flawed",
    industry: "catering",
    metadata: {
      original_word_count: 3260,
      requirement_count: 4,
      anonymized_fields: ["client_name", "contact", "phone", "amount"],
    },
    min_issues_must_hit: [
      {
        detector: "D1_numeric_consistency",
        affected_seq: 4,
        evidence_substring: "五",
        rationale: "name/系统功能写‘四个字段’，description 写展示 5 个字段",
      },
      {
        detector: "D7_platform_consistency",
        affected_seq: 2,
        evidence_substring: "微信小程序",
        rationale: "修改项仅勾 web，但描述要求审批在小程序完成",
      },
      {
        detector: "D5_boundary_handling",
        affected_seq: 4,
        missing_aspect: "empty_data",
        rationale: "餐券明细列表查询未描述无数据/空列表占位与提示",
      },
    ],
    must_not_hit: [
      {
        detector: "D10_empty_reason",
        affected_seq: 2,
        rationale: "审批链路 reason 说明了多级领导通过场景，非空话",
      },
    ],
    tolerable_total_range: [18, 32],
    notes: "机关项目已去标识。",
  },
  "education-CLIENT_C-2026-01.expected.json": {
    sample: "education-CLIENT_C-2026-01.docx",
    version: "v1.0",
    ...META,
    category: "presales-flawed",
    industry: "education",
    metadata: {
      original_word_count: 2960,
      requirement_count: 1,
      anonymized_fields: ["client_name", "school_peer", "contact", "link_work"],
    },
    min_issues_must_hit: [
      {
        detector: "D5_boundary_handling",
        affected_seq: 1,
        missing_aspect: "empty_data",
        rationale: "正文写明列表查询订单状态但不写空数据占位/提示文案",
      },
      {
        detector: "D1_numeric_consistency",
        affected_seq: 1,
        evidence_substring: "秒",
        rationale: "同一需求中混用汉字‘五秒’与阿拉伯数字‘5秒’描述同一倒计时",
      },
      {
        detector: "D3_closed_loop",
        affected_seq: 1,
        evidence_substring: "弹窗",
        rationale: "未明确谁配置设备端倒计时权限与异常断网时的降级策略，闭环要素不全",
      },
    ],
    must_not_hit: [
      {
        detector: "D6_device_spec",
        affected_seq: 1,
        rationale: "508消费机已给型号 LN-508CA",
      },
    ],
    tolerable_total_range: [14, 28],
    notes: "去除银行/地名工程标识。",
  },
  "manufacturing-CLIENT_D-2025-09.expected.json": {
    sample: "manufacturing-CLIENT_D-2025-09.docx",
    version: "v1.0",
    ...META,
    category: "presales-flawed",
    industry: "manufacturing",
    metadata: {
      original_word_count: 777,
      requirement_count: 1,
      anonymized_fields: ["client_name", "contact", "phone", "amount", "partner"],
    },
    min_issues_must_hit: [
      {
        detector: "D1_numeric_consistency",
        affected_seq: 1,
        evidence_substring: "80",
        rationale: "正文写识别分有时达不到80分，与语音成功判定口径需与配置阈值一致性校验",
      },
      {
        detector: "D5_boundary_handling",
        affected_seq: 1,
        missing_aspect: "failure",
        rationale: "设备侧识别失败仅有语音提示，未写与后台对账失败或账务回滚",
      },
      {
        detector: "D3_closed_loop",
        affected_seq: 1,
        evidence_substring: "开关项",
        rationale: "开关项缺省值与谁可修改、变更后生效范围未完整闭环",
      },
    ],
    must_not_hit: [
      {
        detector: "D6_device_spec",
        affected_seq: 1,
        rationale: "已写明设备型号 LN-6609C-A 与固件 5.32.5.2",
      },
    ],
    tolerable_total_range: [15, 28],
    notes: "大华匿名为[PARTNER_A]。",
  },
  "manufacturing-CLIENT_F-2026-04.expected.json": {
    sample: "manufacturing-CLIENT_F-2026-04.docx",
    version: "v1.0",
    ...META,
    category: "presales-flawed",
    industry: "manufacturing",
    metadata: {
      original_word_count: 844,
      requirement_count: 2,
      anonymized_fields: ["client_name", "contact", "phone", "amount", "vendor_staff"],
    },
    min_issues_must_hit: [
      {
        detector: "D2_term_drift",
        affected_seqs: [1, 1],
        evidence_substring: "类型",
        rationale: "补贴场景同段交替使用‘用户类型’与‘人员类型’",
      },
      {
        detector: "D6_device_spec",
        affected_seq: 2,
        evidence_substring: "电子菜牌",
        rationale: "硬件表列了电子菜牌但未填型号，正文亦无型号模式",
      },
      {
        detector: "D3_closed_loop",
        affected_seq: 1,
        evidence_substring: "补贴",
        rationale: "就餐补贴与扣费规则缺标准 name/description/reason 拆分，触发条件与责任主体不全",
      },
    ],
    must_not_hit: [
      {
        detector: "D4_vague_word",
        affected_seq: 2,
        rationale: "大屏同步写清15-30秒与库存扣减链路，非模糊词闭集触发",
      },
    ],
    tolerable_total_range: [14, 26],
    notes: "源自苏州久保田档案泛化。",
  },
  "education-CLIENT_G-2026-04.expected.json": {
    sample: "education-CLIENT_G-2026-04.docx",
    version: "v1.0",
    ...META,
    category: "presales-flawed",
    industry: "education",
    metadata: {
      original_word_count: 1098,
      requirement_count: 1,
      anonymized_fields: ["client_name", "contact", "telecom_link", "deploy_tag"],
    },
    min_issues_must_hit: [
      {
        detector: "D5_boundary_handling",
        affected_seq: 1,
        missing_aspect: "failure",
        rationale: "线上原路退回/批量退回未写失败、超时、错误码与重试或对账",
      },
      {
        detector: "D1_numeric_consistency",
        affected_seq: 1,
        evidence_substring: "提现",
        rationale: "分支写‘可提现余额’与‘个人钱包全部’金额口径在原文中易交叉，需一致性审查",
      },
      {
        detector: "D3_closed_loop",
        affected_seq: 1,
        evidence_substring: "批量",
        rationale: "批量原路退回缺少到账确认、异常回滚责任与时限",
      },
    ],
    must_not_hit: [
      {
        detector: "D10_empty_reason",
        affected_seq: 1,
        rationale: "reason 写明毕业季退费业务动因，非空话",
      },
    ],
    tolerable_total_range: [16, 30],
    notes: "三梅中学工程标识[DEPLOY_SANMEI]；移动[TELECOM_A]。",
  },
  "government-CLIENT_E-2025-11.expected.json": {
    sample: "government-CLIENT_E-2025-11.docx",
    version: "v1.0",
    ...META,
    category: "presales-flawed",
    industry: "government",
    metadata: {
      original_word_count: 675,
      requirement_count: 1,
      anonymized_fields: ["client_name", "contact", "email", "portal_name"],
    },
    min_issues_must_hit: [
      {
        detector: "D7_platform_consistency",
        affected_seq: 1,
        evidence_substring: "App端",
        rationale: "描述写 App 端打开 H5，若结构化抽取 platforms 未含 mobile 则不一致",
      },
      {
        detector: "D5_boundary_handling",
        affected_seq: 1,
        missing_aspect: "failure",
        rationale: "oauth/Token 过期跳转提到但未写失败错误码、重试与回退展示",
      },
      {
        detector: "D3_closed_loop",
        affected_seq: 1,
        evidence_substring: "loginId",
        rationale: "登录映射后缺少异常账号无映射时的处理主体与时间要求",
      },
    ],
    must_not_hit: [
      {
        detector: "D4_vague_word",
        affected_seq: 1,
        rationale: "步骤型描述较具体，无闭集模糊词+后5字无数字模式",
      },
    ],
    tolerable_total_range: [12, 24],
    notes: "[SYSTEM_PORTAL] 代智慧政务网。",
  },
  "nanrui-2026-04.expected.json": {
    sample: "nanrui-2026-04.docx",
    version: "v1.0",
    ...META,
    category: "presales-flawed",
    industry: "other",
    metadata: {
      original_word_count: 17150,
      requirement_count: 12,
      anonymized_fields: ["client_name", "contact", "phone", "proj", "system"],
    },
    min_issues_must_hit: [
      {
        detector: "D1_numeric_consistency",
        affected_seq: 4,
        evidence_substring: "200",
        rationale: "需求 #4 name 写人、description 写条，200 量纲不一致",
      },
      {
        detector: "D2_term_drift",
        affected_seqs: [3, 7],
        evidence_substring: "类别",
        rationale: "用户类别 vs 人员类别 近义混用",
      },
      {
        detector: "D5_boundary_handling",
        affected_seq: 8,
        missing_aspect: "empty_data",
        rationale: "库存列表查询未写空数据展示",
      },
      {
        detector: "D6_device_spec",
        affected_seq: 11,
        evidence_substring: "摄像",
        rationale: "视频监控未给出设备型号模式",
      },
      {
        detector: "D7_platform_consistency",
        affected_seq: 2,
        evidence_substring: "App",
        rationale: "描述含 App 若 platforms 解析漏 mobile 则命中",
      },
      {
        detector: "D10_empty_reason",
        affected_seq: 11,
        evidence_substring: "客户要求",
        rationale: "reason 为套话",
      },
    ],
    must_not_hit: [
      {
        detector: "D4_vague_word",
        affected_seq: 9,
        rationale: "含税6%与公式明确，不应按模糊词误报",
      },
    ],
    tolerable_total_range: [22, 40],
    notes: "合成长文+填充段；附录无三字段结构。",
  },
  "ideal-template-2026.expected.json": {
    sample: "ideal-template-2026.docx",
    version: "v1.0",
    ...META,
    category: "presales-good",
    industry: "catering",
    metadata: {
      original_word_count: 394,
      requirement_count: 1,
      anonymized_fields: ["client_name", "contact"],
    },
    min_issues_must_hit: [],
    must_not_hit: [
      {
        detector: "D1_numeric_consistency",
        affected_seq: 1,
        rationale: "税率6%、重试3次、15秒、30秒与口径一致",
      },
      {
        detector: "D5_boundary_handling",
        affected_seq: 1,
        rationale: "已写空数据占位与失败重试",
      },
    ],
    tolerable_total_range: [0, 8],
    notes: "良好范本。",
  },
};
