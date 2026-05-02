# 样本集说明

## 来源

原始售前文档来自公司过去 2 年项目档案（见下表「溯源」列），已按规则匿名化；`nanrui-2026-04.docx` 为在档案风格上**合成**的长文（含刻意缺陷与附录填充段）。`ideal-template-2026.docx` 为手法规范的**良好范本**。上海东湖机械厂原件为 Word 内嵌截图、无 `w:t` 可抽取文本，**未纳入**本集。

## 样本清单

| 文件 | 行业 | 字数 | 需求数 | 类别 | 说明 |
|---|---|---:|---:|---|---|
| finance-CLIENT_A-2026-04.docx | finance | 3.3K | 2 | flawed | 源自浙江新维士生物科技，供应链/标签/过敏源 |
| catering-CLIENT_B-2025-12.docx | catering | 3.3K | 4 | flawed | 源自省级机关餐饮数字化档案（原始项目名已去标识） |
| education-CLIENT_C-2026-01.docx | education | 3.0K | 1 | flawed | 源自新河中学，去除银行/地名等标识 |
| manufacturing-CLIENT_D-2025-09.docx | manufacturing | 0.8K | 1 | flawed | 源自徐工消防，金额与联系方式已占位 |
| manufacturing-CLIENT_F-2026-04.docx | manufacturing | 0.8K | 2 | flawed | 源自苏州久保田，电子菜牌无型号等锚点 |
| government-CLIENT_E-2025-11.docx | government | 0.7K | 1 | flawed | 源自江苏省政府 SSO 对接表 |
| education-CLIENT_G-2026-04.docx | education | 1.1K | 1 | flawed | 源自三梅中学，工程标识与运营商已占位 |
| nanrui-2026-04.docx | other | 17.2K | 12 | flawed | 电力能源风格合成样，含 D1/D2/D5/D6/D7/D10 锚点 |
| ideal-template-2026.docx | catering | 0.4K | 1 | good | 闭环与边界表述完整，作防误报参照 |

（字数列为 mammoth 抽取后的无空白字符长度，四舍五入到 0.1K。）

## 匿名化字段对照表（仅 admin 可见，不入版本库）

见 `samples/.anonymization-map.md`（已 `.gitignore`）。

## 期望规则

- `min_issues_must_hit`：对应 detector **必须**命中，否则视为漏报。
- `must_not_hit`：对应 detector **不应**命中，否则视为误报。
- `tolerable_total_range`：总 issues 数的允许区间。

Detector ID 固定为：`D1_numeric_consistency`、`D2_term_drift`、`D3_closed_loop`、`D4_vague_word`、`D5_boundary_handling`、`D6_device_spec`、`D7_platform_consistency`、`D10_empty_reason`。

## 维护

新样本由 admin 在管理端 M4 上传，或人工放入 `presales-flawed` / `presales-good` 并补全 `expected/` 下同主文件名 `*.expected.json`。

## 交付检查清单

- [x] 文件为可解析的 `.docx`（mammoth 可读出非空正文）
- [x] 客户名/金额/地名/联系人/电话/邮箱等已按 map 匿名化；保留检测器需要的数值、单位、型号、端勾选与 name/description/reason 结构（见各 `expected.json` 的 `notes`）
- [x] 每份 flawed 样本配套 `*.expected.json`，detector ID 拼写与规范一致
- [x] flawed 样本 `min_issues_must_hit` ≥ 3 条；`must_not_hit` ≥ 1 条
- [x] good 范本 `min_issues_must_hit` 为空，`must_not_hit` 含防误报锚点
- [x] 本 README 清单与 `expected` 一致

本地再生成方式：在项目根目录执行 `node scripts/build-regression-samples.cjs`。
