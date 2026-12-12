import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { build } from "esbuild";

const { chromium } = createRequire(join(process.env.CRANE_BROWSER_DIR ?? process.cwd(), "package.json"))("playwright");
const directory = await mkdtemp(join(tmpdir(), "module-sections-"));
let browser;

try {
  const script = join(directory, "fixture.js");
  const styles = join(directory, "fixture.css");
  await build({
    stdin: {
      resolveDir: process.cwd(),
      loader: "tsx",
      contents: `
        import { createRoot } from "react-dom/client";
        import { ModuleSections } from "./src/components/ui/module-sections";

        createRoot(document.querySelector("main")).render(
          <ModuleSections title="Health Monitoring sections" links={[
            { label: "Similar Exposure Groups and Occupational Hygiene Sampling", href: "/health-monitoring/segs" },
            { label: "Certificate Expiries", href: "#certificate-expiries" },
            { label: "Reminders", href: "#reminders", hidden: true },
          ]} />
        );
      `,
    },
    bundle: true,
    jsx: "automatic",
    define: { "process.env.NODE_ENV": '"production"' },
    outfile: script,
  });
  execFileSync(process.execPath, ["node_modules/tailwindcss/lib/cli.js", "-i", "src/app/globals.css", "-o", styles]);
  browser = await chromium.launch();
  const page = await browser.newPage({ reducedMotion: "reduce" });
  await page.route("http://fixture.test/**", route => route.fulfill({
    contentType: "text/html",
    body: '<!doctype html><html lang="en"><meta name="viewport" content="width=device-width, initial-scale=1"><body class="bg-background p-4 text-foreground"><main></main><section id="certificate-expiries"></section></body></html>',
  }));
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));

  for (const width of [320, 360, 390, 768, 1024, 1440]) {
    for (const dark of [false, true]) {
      await page.setViewportSize({ width, height: width === 320 ? 420 : 800 });
      await page.goto("http://fixture.test/health-monitoring");
      await page.evaluate(enabled => document.documentElement.classList.toggle("dark", enabled), dark);
      await page.addStyleTag({ path: styles });
      await page.addScriptTag({ path: script });

      const nav = page.getByRole("navigation", { name: "Health Monitoring sections" });
      await nav.waitFor();
      const links = nav.getByRole("link");
      assert.equal(await links.count(), 2);
      assert.equal(await links.first().getAttribute("href"), "/health-monitoring/segs");
      for (const link of await links.all()) {
        const box = await link.boundingBox();
        assert.ok(box && box.height >= 44 && box.x >= 0 && box.x + box.width <= width, `Link bounds at ${width}px`);
      }
      await page.keyboard.press("Tab");
      assert.ok(await links.first().evaluate(el => el.matches(":focus-visible") && getComputedStyle(el).outlineStyle !== "none"));
      await page.keyboard.press("Tab");
      await page.keyboard.press("Enter");
      await page.waitForFunction(() => location.hash === "#certificate-expiries");
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    }
  }
  assert.deepEqual(errors, []);
  console.log("Module section links passed at six widths in light and dark mode.");
} finally {
  await browser?.close();
  await rm(directory, { recursive: true, force: true });
}
