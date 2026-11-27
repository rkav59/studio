import type { UserRole } from "@/lib/types";

export function isIndividualPlan(plan: string | null | undefined) {
  return plan === "individual_starter" || plan === "individual_professional";
}

export function organisationFeaturesVisible(input: {
  billingEnabled: boolean;
  isPending: boolean;
  isError: boolean;
  plan: string | null | undefined;
}) {
  if (!input.billingEnabled) return true;
  return !input.isPending && !input.isError && !isIndividualPlan(input.plan);
}

export function canAccessUserManagement(
  role: UserRole | null | undefined,
  showOrganisation: boolean,
) {
  return showOrganisation && role === "admin";
}
