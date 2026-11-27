export const WORKSPACE_ENTRY_PATH = "/workspace";

export function needsWorkspaceSetup(
  preferencesExist: boolean,
  setupCompleted: boolean,
): boolean {
  return !preferencesExist || !setupCompleted;
}

export function workspaceHomeDestination(input: {
  isLoading: boolean;
  hasError: boolean;
  needsSetup: boolean;
  landingPage: string;
}): string | null {
  if (input.isLoading) return null;
  if (input.hasError || input.needsSetup) return "/settings#workspace";
  return input.landingPage;
}
