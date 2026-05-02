# 产品演进路线

## v1（本次重构，详见 [detector-redesign spec](./superpowers/specs/2026-05-01-detector-redesign-design.md)）

- 业务端：50 人公司内部使用，邮箱密码登录，缺陷检测器
- 管理端：M0-M8 九大模块（用户、日志、字典、LLM、样本、健康度、快照、用量、维护）
- 部署：Docker + Nginx + PostgreSQL，自托管

## v2（计划）

- **产品端 `/pm`**：在线审查 issue，对接云效 MCP 直接写入项目需求
- 保留路径：`app/pm/*`, `app/api/pm/*`
- 保留目录：`lib/platform/integrations/`（云效 MCP 客户端）、`lib/domain/publishing/`（issue → 工作项映射）
- 保留类型扩展点：`Issue.status`, `DetectionReport.publishing_status`

## v3（远期，可能性）

- 多组织（true multi-tenant，引入 `org_id`）
- SSO（钉钉/企微）
- 移动端 App
- 开放 API
