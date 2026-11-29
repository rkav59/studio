import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import ts from "typescript";

function files(path: string): string[] {
  return readdirSync(path, { withFileTypes: true }).flatMap(entry => entry.isDirectory() ? files(`${path}/${entry.name}`) : [`${path}/${entry.name}`]);
}

test("Back navigation cannot regress to links, icon-only controls or local button variants", () => {
  const failures: string[] = [];
  for (const path of files("src").filter(path => path.endsWith(".tsx") && !path.endsWith("/back-button.tsx"))) {
    const source = readFileSync(path, "utf8");
    const sf = ts.createSourceFile(path, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    function visit(node: ts.Node) {
      if (ts.isJsxElement(node) && ["Button", "Link", "a", "IconButton"].includes(node.openingElement.tagName.getText(sf))) {
        const attrs = node.openingElement.attributes.properties;
        const aria = attrs.find(a => ts.isJsxAttribute(a) && a.name.getText(sf) === "aria-label") as ts.JsxAttribute | undefined;
        const label = aria?.initializer && ts.isStringLiteral(aria.initializer) ? aria.initializer.text : "";
        const text = node.children.map(child => child.getText(sf)).join(" ").replace(/<[^>]*>/g, " ").trim();
        if (/^(Back\b|Go back\b|Return to\b)/i.test(label || text) || node.getText(sf).includes("<ArrowLeft ")) failures.push(`${path}:${sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1}`);
      }
      ts.forEachChild(node, visit);
    }
    visit(sf);
  }
  assert.deepEqual(failures, [], "Use the shared BackButton and preserve the existing cancellation handler.");
});
