export type Memory = {
  id: string;
  scope: "personal" | "workspace";
  kind: "preference" | "correction" | "convention";
  status: "pending" | "approved";
  title: string;
  body: string;
  enabled: boolean;
  owner_id: string | null;
  updated_at: string;
};

export const feedbackOutcomes = ["accepted", "edited", "rejected"] as const;
export const feedbackReasons = ["accuracy", "missing_context", "format", "actionability", "other"] as const;
export const feedbackLabels = {
  accepted: "Accepted",
  edited: "Edited",
  rejected: "Rejected",
  accuracy: "Accuracy",
  missing_context: "Missing context",
  format: "Format",
  actionability: "Actionability",
  other: "Other",
};

export type FeedbackTarget = { chatId: string; messageId: string } | { draftId: string };
export type FeedbackSummary = {
  suggestion_type: string;
  outcome: (typeof feedbackOutcomes)[number];
  reason: (typeof feedbackReasons)[number] | null;
  total: number;
};
