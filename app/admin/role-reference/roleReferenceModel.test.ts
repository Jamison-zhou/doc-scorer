import { describe, expect, it } from "vitest";
import {
  ROLE_REFERENCE_ACTIVE_ROLES,
  buildRoleReferencePermissionSets,
  getRoleReferencePermissionLabel,
  getRoleReferenceRoleLabel,
  getRoleReferenceShortKey,
  hasRoleReferencePermission,
} from "./roleReferenceModel";

describe("roleReferenceModel", () => {
  it("keeps the active role order and display labels stable", () => {
    expect(ROLE_REFERENCE_ACTIVE_ROLES).toEqual(["admin", "director", "pm", "presales"]);
    expect(getRoleReferenceRoleLabel("admin")).toBe("管理员");
    expect(getRoleReferenceRoleLabel("director")).toBe("总监");
    expect(getRoleReferenceRoleLabel("pm")).toBe("PM");
    expect(getRoleReferenceRoleLabel("presales")).toBe("售前");
  });

  it("maps permission labels and falls back to the permission key", () => {
    expect(getRoleReferencePermissionLabel("module:overview")).toBe("业务总览");
    expect(getRoleReferencePermissionLabel("module:conversions")).toBe("需求转换");
    expect(getRoleReferencePermissionLabel("action:maintenance_purge")).toBe("数据清理(不可逆)");
    expect(getRoleReferencePermissionLabel("module:missing")).toBe("module:missing");
  });

  it("formats the short permission key shown under each label", () => {
    expect(getRoleReferenceShortKey("module:overview")).toBe("overview");
    expect(getRoleReferenceShortKey("action:user_create")).toBe("user_create");
    expect(getRoleReferenceShortKey("custom:thing")).toBe("custom:thing");
  });

  it("builds role permission sets for fast lookup", () => {
    const sets = buildRoleReferencePermissionSets({
      admin: ["module:overview"],
      director: ["module:cases"],
      pm: ["action:case_export"],
      presales: [],
    });
    expect(sets.director.has("module:cases")).toBe(true);
    expect(sets.pm.has("action:case_export")).toBe(true);
    expect(sets.presales.has("module:overview")).toBe(false);
  });

  it("treats admin as having every permission and checks other roles through sets", () => {
    const sets = buildRoleReferencePermissionSets({
      admin: [],
      director: ["module:overview"],
      pm: [],
      presales: [],
    });
    expect(hasRoleReferencePermission("admin", "action:anything", sets)).toBe(true);
    expect(hasRoleReferencePermission("director", "module:overview", sets)).toBe(true);
    expect(hasRoleReferencePermission("director", "module:users", sets)).toBe(false);
  });
});
