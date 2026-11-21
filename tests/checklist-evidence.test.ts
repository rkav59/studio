import { test } from "node:test";
import assert from "node:assert/strict";
import { defaultChecklistTemplates } from "../src/lib/checklist-templates";
import { requiredEvidenceFor } from "../src/lib/checklist-evidence";

test("every system checklist question defines its objective evidence", () => {
  for (const template of defaultChecklistTemplates) {
    for (const question of template.items) {
      assert.ok(question.requiredObjectiveEvidence?.trim(), `Missing evidence for ${template.id}/${question.id}`);
    }
  }
});

test("legacy templates retain their existing evidence guidance", () => {
  assert.equal(requiredEvidenceFor({
    requiredObjectiveEvidence: "  Signed inspection log  ",
    evidenceGatheringPrompt: "Review the equipment condition",
  }), "Signed inspection log");
  assert.equal(requiredEvidenceFor({
    requiredObjectiveEvidence: " ",
    evidenceGatheringPrompt: " Review the equipment condition ",
  }), "Review the equipment condition");
  assert.match(requiredEvidenceFor({}), /Record the source, date, and relevant reference/);
});
