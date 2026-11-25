import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

const tealAccent = /\bteal(?:-\d+)?\b|#(?:0D9488|14B8A6|22B8A8|0F766E|2DD4BF|5EEAD4|99F6E4|CCFBF1|F0FDFA|115E59|134E4A|008080|20B2AA|009688|E0F2F1|E6FFFB)\b/i;
function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const path = join(dir, entry.name);
    return entry.isDirectory() ? files(path) : /\.(?:tsx?|css)$/.test(path) ? [path] : [];
  });
}
test("app sources contain no teal accent tokens", () => {
  const matches = files("src").filter(path => tealAccent.test(readFileSync(path, "utf8")));
  assert.deepEqual(matches, [], "Replace teal interface accents with the shared blue palette.");
});
