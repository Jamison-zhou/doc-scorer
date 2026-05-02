// lib/domain/detectors/defaults.ts
//
// 代码侧默认字典（与 prisma/seed.ts 同源；Docker 装好后 seed 会写入 DB,
// 然后由 configStore 动态加载。当前 Docker 未装时,scripts/regression 直接用这些常量）。
//
// 内容必须与 P1 Plan Task 16 的 seedDictionaries() 严格一致 — 单源真实数据。
// 如修改本文件,必须同步修改 prisma/seed.ts(尚未实现,Task 16 deferred for Docker)。
import type {
  D2TermDriftDict,
  D4VagueWordDict,
  D5BoundaryDict,
  D6DeviceDict,
  D7PlatformDict,
  D10EmptyReasonDict,
} from "./types";
import type { CodeDetectorDicts } from "./index";

export const DEFAULT_D2_DICT: D2TermDriftDict = {
  synonym_pairs: [
    // 真同义词（应触发漂移告警）
    { a: "用户", b: "人员", mode: "equivalent" },
    { a: "用户", b: "员工", mode: "equivalent" },
    { a: "用户", b: "客户", mode: "equivalent" },
    { a: "原料", b: "物料", mode: "equivalent" },        // 制造业/餐饮业常见，2 字 lev=1 被新算法过滤需字典兜底
    { a: "订单", b: "工单", mode: "equivalent" },
    { a: "订单", b: "单据", mode: "equivalent" },
    { a: "管理", b: "维护", mode: "equivalent" },
    { a: "状态", b: "状况", mode: "equivalent" },
    { a: "管理员", b: "管理者", mode: "ignore_drift" },

    // ignore_drift 兜底：lev=1 在中文 2 字词上的高频误报对
    // 算法侧已对 2 字 lev=1 不触发，这里的兜底应对 4 字共前缀场景
    { a: "输入", b: "导入", mode: "ignore_drift" },        // 用户键入 vs 数据 import
    { a: "输入", b: "输出", mode: "ignore_drift" },        // 反义
    { a: "输入", b: "收入", mode: "ignore_drift" },        // 完全不同概念
    { a: "导入", b: "导出", mode: "ignore_drift" },        // 反义
    { a: "导入", b: "收入", mode: "ignore_drift" },        // 不同概念
    { a: "上传", b: "下载", mode: "ignore_drift" },        // 反义
    { a: "增加", b: "减少", mode: "ignore_drift" },        // 反义
    { a: "添加", b: "删除", mode: "ignore_drift" },        // 反义
    { a: "新增", b: "删除", mode: "ignore_drift" },        // 反义
    { a: "价格", b: "表格", mode: "ignore_drift" },        // 不同概念
    { a: "设置", b: "配置", mode: "ignore_drift" },        // 中文常合理同义复用
    { a: "早餐", b: "午餐", mode: "ignore_drift" },        // 餐次平行
    { a: "早餐", b: "晚餐", mode: "ignore_drift" },
    { a: "午餐", b: "晚餐", mode: "ignore_drift" },
    { a: "记忆", b: "维护", mode: "ignore_drift" },        // 完全不同
  ],
  noise_blacklist: [
    "使用", "进行", "需要", "可以", "包括", "或者", "以及", "通过",
    "应该", "必须", "不能", "已经", "支持", "提供", "实现", "完成",
    "处理", "操作", "系统", "功能", "模块", "页面", "数据", "信息",
    "内容", "结果", "状态", "时间", "用户", "管理", "如果", "那么",
    "当前", "其他", "这个", "那个", "这些", "那些", "全部", "部分",
  ],
};

export const DEFAULT_D4_DICT: D4VagueWordDict = {
  words: [
    "一些", "适当", "尽快", "相关", "若干", "合理", "一定数量",
    "根据情况", "不同情况", "视情况", "等等", "及其他", "优化",
    "完善", "加强", "改善", "适度", "灵活", "必要时", "大致",
    "部分", "通常", "一般", "默认情况下",
  ],
};

export const DEFAULT_D5_DICT: D5BoundaryDict = {
  empty_data_keywords: ["为空", "空值", "无数据", "未填", "缺失", "默认值", "占位", "提示文案"],
  failure_keywords: ["失败", "异常", "超时", "错误码", "重试", "回滚", "降级"],
  concurrency_keywords: ["并发", "重复提交", "重复操作", "幂等", "锁", "排队"],
  read_verbs: ["查询", "显示", "导出", "列表", "统计", "查看", "搜索", "筛选"],
  write_verbs: ["保存", "提交", "删除", "调用", "上传", "新增", "修改", "更新", "发送"],
  multiuser_indicators: ["多用户", "并发", "审批流", "协同"],
};

export const DEFAULT_D6_DICT: D6DeviceDict = {
  device_keywords: [
    "摄像头", "网络摄像机", "摄像机",
    "打印机", "秤", "电子秤", "读卡器", "PDA", "扫码枪",
    "扫描仪", "感应器", "传感器", "门禁", "闸机", "终端机", "POS",
    "显示屏", "广告机", "对讲机", "巡检仪", "标签机",
  ],
  model_patterns: ["[A-Z]{2,}\\-?\\d{3,}", "v?\\d+\\.\\d+(\\.\\d+)?"],
};

export const DEFAULT_D7_DICT: D7PlatformDict = {
  keyword_to_platform: [
    { keyword: "后台", expected_platform: "web" },
    { keyword: "管理后台", expected_platform: "web" },
    { keyword: "PC 端", expected_platform: "web" },
    { keyword: "网页", expected_platform: "web" },
    { keyword: "App", expected_platform: "mobile" },
    { keyword: "手机", expected_platform: "mobile" },
    { keyword: "移动端", expected_platform: "mobile" },
    { keyword: "小程序", expected_platform: "mobile" },
    { keyword: "H5", expected_platform: "mobile" },
    { keyword: "管理端 App", expected_platform: "admin-app" },
    { keyword: "店长端", expected_platform: "admin-app" },
    { keyword: "网页点餐", expected_platform: "web-ordering" },
    { keyword: "设备", expected_platform: "device" },
    { keyword: "硬件", expected_platform: "device" },
  ],
};

export const DEFAULT_D10_DICT: D10EmptyReasonDict = {
  blacklist_phrases: [
    "客户要求", "客户需求", "业主需求", "领导要求", "老板要求",
    "提升体验", "提升效率", "优化体验", "改善体验",
    "方便用户", "方便管理", "完善功能", "加强管理",
    "行业惯例", "通用做法", "业内标准",
  ],
  thresholds: { min_reason_length: 8, min_residual_length: 5 },
};

/**
 * 全部 6 类代码侧 detector 字典(D2/D4/D5/D6/D7/D10)的默认值.
 * 注意 D1 不在此列(算法内在结构,代码常量在 d1_numericConsistency.ts);
 * 注意 D3 不在此列(LLM detector,prompt 在 d3_closedLoop.ts).
 */
export const DEFAULT_DICTS: CodeDetectorDicts = {
  d2: DEFAULT_D2_DICT,
  d4: DEFAULT_D4_DICT,
  d5: DEFAULT_D5_DICT,
  d6: DEFAULT_D6_DICT,
  d7: DEFAULT_D7_DICT,
  d10: DEFAULT_D10_DICT,
};
