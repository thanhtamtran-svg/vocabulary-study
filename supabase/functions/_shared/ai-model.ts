// One place for the AI model the functions call.
// 2026-12-30: "claude-sonnet-4-5" stopped being served (the API answered 404
// not_found_error), which showed as "Could not load explanation" in the app.
export const AI_MODEL = "claude-sonnet-5-6";

// This model always thinks before it answers, and that thinking is counted
// inside max_tokens. Low effort keeps it short; the extra room keeps the
// visible answer from being cut off.
export const AI_EFFORT = { effort: "low" };
export const THINK_ROOM = 3000;

// The reply can start with a (hidden) thinking block, so take the first
// block that is actual text instead of assuming it is content[0].
// deno-lint-ignore no-explicit-any
export function firstText(data: any): string {
  const blocks = Array.isArray(data?.content) ? data.content : [];
  for (const b of blocks) {
    if (b && b.type === "text" && typeof b.text === "string" && b.text) return b.text;
  }
  return "";
}
