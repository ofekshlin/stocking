export const HOUSEHOLD_NAME_MAX_LENGTH = 60;

export function validateHouseholdName(name: unknown): { name: string; error?: never } | { name?: never; error: string } {
  if (typeof name !== "string" || !name.trim()) {
    return { error: "יש להזין שם לבית" };
  }
  const trimmed = name.trim();
  if (trimmed.length > HOUSEHOLD_NAME_MAX_LENGTH) {
    return { error: `שם הבית יכול להכיל עד ${HOUSEHOLD_NAME_MAX_LENGTH} תווים` };
  }
  return { name: trimmed };
}
