import type { Memory } from "./memory-types";

type MemoryContext = Pick<Memory, "title" | "body" | "scope" | "kind">;
const stopWords = new Set("about also could does from have help into make more need only please some than that them then they this very want what when where which will with would your".split(" "));
function words(text: string) {
  return new Set((text.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? []).filter(word => !stopWords.has(word)));
}

export function selectMemories(memories: MemoryContext[], prompt: string): MemoryContext[] {
  const terms = words(prompt);
  return memories.map(memory => {
    const title = words(memory.title);
    const body = words(memory.body);
    const score = [...terms].reduce((value, term) => value + (title.has(term) ? 3 : body.has(term) ? 1 : 0), 0);
    return { memory, score };
  })
    .filter(({ memory, score }) => score > 0 || memory.kind === "preference")
    .sort((a, b) => b.score - a.score)
    .slice(0, 8)
    .map(({ memory: { title, body, scope, kind } }) => ({ title, body, scope, kind }));
}
