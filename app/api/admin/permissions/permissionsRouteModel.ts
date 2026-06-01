export function getRemovedPermissionsStatus() {
  return 410;
}

export function buildRemovedPermissionsBody() {
  return {
    error: "REMOVED",
    message: "权限矩阵 API 已删除，权限现在硬编码在 lib/platform/permissions.ts",
  };
}
