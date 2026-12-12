import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import ts from "typescript";

function sourceFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const path = join(directory, entry.name);
    return entry.isDirectory() ? sourceFiles(path) : path.endsWith(".tsx") ? [path] : [];
  });
}

test("module pages and components use the shared form, search and record controls", () => {
  const violations: string[] = [];
  for (const path of sourceFiles("src")) {
    if (path.replaceAll("\\", "/").includes("/components/ui/")) continue;
    const file = ts.createSourceFile(path, readFileSync(path, "utf8"), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    function check(node: ts.Node) {
      if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
        const tag = node.tagName.getText(file);
        const isSearch = tag === "Input" && node.attributes.properties.some(attr => attr.getText(file) === 'type="search"');
        if (tag === "Calendar" || tag === "select" || tag === "AlertDialogContent" || isSearch) violations.push(path + " uses an inline " + tag);
      }
      if (ts.isJsxElement(node) && node.openingElement.tagName.getText(file) === "Button") {
        const icons = node.children.filter(ts.isJsxSelfClosingElement).map(child => child.tagName.getText(file));
        if (icons.some(icon => ["Pencil", "Edit", "Edit2", "Trash", "Trash2"].includes(icon))) {
          violations.push(path + " renders its own edit or delete button");
        }
      }
      if (ts.isJsxElement(node) && node.openingElement.tagName.getText(file) === "div") {
        const buttons = node.children.filter(ts.isJsxElement).filter(child => child.openingElement.tagName.getText(file) === "Button");
        const attrs = buttons.map(button => button.openingElement.attributes.getText(file));
        if (attrs.some(value => value.includes("onClick={onCancel}")) && attrs.some(value => value.includes('type="submit"'))) {
          violations.push(path + " duplicates the save and cancel controls");
        }
      }
      ts.forEachChild(node, check);
    }
    check(file);
  }
  assert.deepEqual(violations, []);
});
