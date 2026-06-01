export const USER_IMPORT_CSV_TEMPLATE = `email,name,role,daily_quota
zhangsan@example.com,张三,presales,20
lisi@example.com,李四,product,30
`;

export const CSV_TEMPLATE_BOM = "\uFEFF";

export function buildImportCsvTemplateBody() {
  return `${CSV_TEMPLATE_BOM}${USER_IMPORT_CSV_TEMPLATE}`;
}

export function buildImportCsvTemplateHeaders() {
  return {
    "Content-Type": "text/csv; charset=utf-8",
    "Content-Disposition": 'attachment; filename="users-template.csv"',
    "Cache-Control": "no-store",
  };
}
