type EvidenceGuidance = {
  requiredObjectiveEvidence?: string;
  evidenceGatheringPrompt?: string;
};

const defaultEvidenceRequirement =
  "A dated record, measurement, or direct observation that verifies the requirement. Record the source, date, and relevant reference.";

export function requiredEvidenceFor(item: EvidenceGuidance): string {
  const explicitEvidence = typeof item.requiredObjectiveEvidence === "string" ? item.requiredObjectiveEvidence.trim() : "";
  const legacyPrompt = typeof item.evidenceGatheringPrompt === "string" ? item.evidenceGatheringPrompt.trim() : "";
  return explicitEvidence || legacyPrompt || defaultEvidenceRequirement;
}
