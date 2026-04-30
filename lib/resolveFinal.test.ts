import { describe, it, expect } from "vitest";
import { resolveFinal } from "./resolveFinal";

// 内联 type stub（Task 2 完成后改为从 ./types import）
// TODO Task 2: 删除这些 stub，import 真类型
type Requirement = { seq: number; name: string; platforms: string[]; description: string; reason?: string };
type RequirementProposal = { seq: number; proposed: { name: string; description: string; reason: string }; related_issue_ids: number[]; notes: string };
type ProposalReview = { seq: number; status: "pending" | "accepted" | "edited" | "rejected"; finalContent?: { name: string; description: string; reason: string } };

const makeReq = (seq: number, suffix = ""): Requirement => ({
  seq,
  name: `R${seq}${suffix}`,
  platforms: ["web"],
  description: `desc${seq}${suffix}`,
  reason: `reason${seq}${suffix}`,
});

const makeProposal = (seq: number): RequirementProposal => ({
  seq,
  proposed: { name: `R${seq}-改`, description: `desc${seq}-改`, reason: `reason${seq}-改` },
  related_issue_ids: [0],
  notes: "",
});

describe("resolveFinal", () => {
  it("Case A: reviews 空 Map → 全返原文", () => {
    const reqs = [makeReq(1), makeReq(2)];
    const proposals = [makeProposal(1)];
    const reviews = new Map<number, ProposalReview>();

    const { requirements, warnings } = resolveFinal(reqs, proposals, reviews);

    expect(requirements).toEqual(reqs);
    expect(warnings).toEqual([]);
  });

  it("Case B: status=accepted 但 proposal 缺失 → 记 warning + 回退原文", () => {
    const reqs = [makeReq(1)];
    const proposals: RequirementProposal[] = [];
    const reviews = new Map<number, ProposalReview>([[1, { seq: 1, status: "accepted" }]]);

    const { requirements, warnings } = resolveFinal(reqs, proposals, reviews);

    expect(requirements[0]).toEqual(reqs[0]);
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toMatch(/req#1.*accepted.*proposal/i);
  });

  it("Case C: status=edited 但 finalContent 缺失 → 记 warning + 回退原文", () => {
    const reqs = [makeReq(1)];
    const proposals = [makeProposal(1)];
    const reviews = new Map<number, ProposalReview>([[1, { seq: 1, status: "edited" }]]);

    const { requirements, warnings } = resolveFinal(reqs, proposals, reviews);

    expect(requirements[0]).toEqual(reqs[0]);
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toMatch(/req#1.*edited.*finalContent/i);
  });

  it("Case D: 混合状态正确解析", () => {
    const reqs = [makeReq(1), makeReq(2), makeReq(3), makeReq(4)];
    const proposals = [makeProposal(1), makeProposal(2), makeProposal(3), makeProposal(4)];
    const reviews = new Map<number, ProposalReview>([
      [1, { seq: 1, status: "accepted" }],
      [2, { seq: 2, status: "edited", finalContent: { name: "R2-我改", description: "desc2-我改", reason: "reason2-我改" } }],
      [3, { seq: 3, status: "rejected" }],
      [4, { seq: 4, status: "pending" }],
    ]);

    const { requirements, warnings } = resolveFinal(reqs, proposals, reviews);

    expect(warnings).toEqual([]);
    expect(requirements[0].name).toBe("R1-改");
    expect(requirements[1].name).toBe("R2-我改");
    expect(requirements[2].name).toBe("R3");
    expect(requirements[3].name).toBe("R4");
  });

  it("Case E: status=rejected 但残留 finalContent → 应取原文（防御性）", () => {
    const reqs = [makeReq(1)];
    const proposals = [makeProposal(1)];
    const reviews = new Map<number, ProposalReview>([
      [1, {
        seq: 1,
        status: "rejected",
        finalContent: { name: "脏数据", description: "脏", reason: "脏" },
      }],
    ]);
    const { requirements } = resolveFinal(reqs, proposals, reviews);
    expect(requirements[0].name).toBe("R1");
  });
});
