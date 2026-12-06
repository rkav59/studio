import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { JSDOM } from "jsdom";
import { computeAccessibleName } from "dom-accessibility-api";
import ts from "typescript";
import SearchRounded from "@mui/icons-material/SearchRounded";
import { InputAdornment, TextField } from "@mui/material";
import { Input } from "../src/components/ui/input";
import { Command, CommandInput } from "../src/components/ui/command";

// Render the actual JSX controls extracted from each page without requiring
// authenticated providers or business records. Keep the UI component prop path intact.
function elements(path: string, tag: string) {
  const source = ts.createSourceFile(path, readFileSync(path, "utf8"), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const found: ts.JsxSelfClosingElement[] = [];
  function visit(node: ts.Node) {
    if (ts.isJsxSelfClosingElement(node) && node.tagName.getText(source) === tag) found.push(node);
    ts.forEachChild(node, visit);
  }
  visit(source);
  return found;
}
function attribute(node: ts.JsxSelfClosingElement, name: string) {
  return node.attributes.properties.find(p => ts.isJsxAttribute(p) && p.name.getText() === name) as ts.JsxAttribute | undefined;
}
function literal(node: ts.JsxSelfClosingElement, name: string) {
  const init = attribute(node, name)?.initializer;
  return init && ts.isStringLiteral(init) ? init.text : undefined;
}
function evaluate(jsx: string, scope: Record<string, unknown>) {
  const code = ts.transpileModule(jsx, { compilerOptions: { target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.React, module: ts.ModuleKind.CommonJS } }).outputText;
  return new Function(...Object.keys(scope), `return ${code}`)(...Object.values(scope));
}
function checkName(element: React.ReactElement, expected: string, value: string, role?: string, placeholder?: string) {
  const dom = new JSDOM(renderToStaticMarkup(element));
  const input = dom.window.document.querySelector("input")!;
  assert.ok(input, "renders a native input");
  assert.equal(computeAccessibleName(input), expected);
  assert.equal(input.value, value);
  if (placeholder !== undefined) assert.equal(input.getAttribute("placeholder"), placeholder);
  if (role) assert.equal(input.getAttribute("role"), role);
  dom.window.close();
}
const cases: Record<string, string[]> = {
  "src/components/contractor-safety/safety-registers.tsx": ["Search contractors", "Search job cards", "Search permits to work"],
  "src/app/(app)/health-monitoring/page.tsx": ["Search similar exposure groups", "Search industrial hygiene samples", "Search medical test records", "Search wellness programs"],
  "src/app/(app)/ppe-management/page.tsx": ["Search PPE inventory", "Search PPE issuance records", "Search PPE inspections", "Search PPE job roles"],
  "src/app/(app)/risk-management/page.tsx": ["Search hazards", "Search risk assessments"],
  "src/app/(app)/she-meetings/page.tsx": ["Search SHE meetings"],
  "src/app/(app)/sheq-audit/page.tsx": ["Search completed audits", "Search archived audits"],
  "src/app/(app)/training-competence/page.tsx": ["Search training job roles", "Search training courses", "Search training records"],
  "src/app/(app)/user-management/page.tsx": ["Search users by name or email"],
  "src/components/sheq-audit/audit-scheduler.tsx": ["Search planned audits"],
};
for (const [path, names] of Object.entries(cases)) {
  test(`search names persist when empty and populated: ${path}`, () => {
    const inputs = elements(path, "Input").filter(n => literal(n, "type") === "search" || attribute(n, "value")?.getText().includes("searchTerm"));
    assert.equal(inputs.length, names.length);
    inputs.forEach((input, index) => {
      assert.equal(literal(input, "aria-label"), names[index]);
      if (names[index] === "Search training courses") {
        assert.equal(literal(input, "placeholder"), "Search courses by name or category", "Course Catalog includes the requested search hint.");
      } else {
        assert.equal(literal(input, "placeholder"), names[index], "Each search includes its descriptive hint.");
      }
      const attrs = input.attributes.properties.filter(p => !ts.isJsxAttribute(p) || !["value", "onChange"].includes(p.name.getText()));
      const jsx = `<Input ${attrs.map(p => p.getText()).join(" ")} value={value} onChange={() => {}} />`;
      for (const value of ["", "inspection"]) checkName(evaluate(jsx, { React, Input, value }), names[index], value, undefined, literal(input, "placeholder"));
    });
  });
}
test("desktop and mobile page searches preserve MUI input props and accessible names", () => {
  const inputs = elements("src/components/layout/global-search.tsx", "TextField");
  assert.equal(inputs.length, 1);
  const shared = readFileSync("src/components/layout/global-search.tsx", "utf8");
  assert.match(shared, /\{field\(\)\}/);
  assert.match(shared, /\{field\(mobileOpen\)\}/);
  for (const input of inputs) {
    for (const value of ["", "risk"]) {
      const params = { id: "page-search", inputProps: { value, role: "combobox", "aria-expanded": false, "aria-controls": "workspace-list" } };
      const element = evaluate(input.getText(), { React, TextField, InputAdornment, SearchRounded, params, autoFocus: false });
      checkName(element, "Search pages, functions and records", value, "combobox");
      const dom = new JSDOM(renderToStaticMarkup(element));
      assert.equal(dom.window.document.querySelector("input")?.getAttribute("aria-controls"), "workspace-list");
      dom.window.close();
    }
  }
});
test("country search hints preserve their accessible name when empty and populated", () => {
  // cmdk uses aria-labelledby; keep its generated hidden label named too.
  assert.match(readFileSync("src/components/ui/combobox.tsx", "utf8"), /<Command label=\{searchLabel\}>/);
  for (const path of ["src/app/(auth)/sign-up/page.tsx", "src/components/user-profile/profile-update-form.tsx"]) {
    const country = elements(path, "Combobox")[0];
    assert.equal(literal(country, "searchLabel"), "Search countries");
    assert.equal(literal(country, "searchPlaceholder"), "Search countries by name");
    const search = elements("src/components/ui/combobox.tsx", "CommandInput")[0];
    for (const value of ["", "Zimbabwe"]) {
      const element = evaluate(search.getText(), { React, CommandInput, searchLabel: literal(country, "searchLabel"), searchPlaceholder: literal(country, "searchPlaceholder") });
      checkName(React.createElement(Command, { label: literal(country, "searchLabel") }, React.cloneElement(element, { value })), "Search countries", value, "combobox", "Search countries by name");
    }
  }
});

