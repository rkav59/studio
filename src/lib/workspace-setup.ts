export const WORKSPACE_ENTRY_PATH = "/workspace";

export function needsWorkspaceSetup(
  preferencesExist: boolean,
  setupCompleted: boolean,
): boolean {
  return !preferencesExist || !setupCompleted;
}
