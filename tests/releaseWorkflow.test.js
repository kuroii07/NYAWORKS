import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { expect, it } from "vitest";

function notes(message) {
  return Object.fromEntries(["zh-CN", "zh-TW", "en", "ja", "ko"].map(id =>
    [id, { features: [], improvements: [message], fixes: [] }]));
}

it("moves off alpha once and syncs each page and tool release across CEP and the panel", () => {
  const cwd = mkdtempSync(join(tmpdir(), "nyaworks-release-"));
  const write = (path, data) => writeFileSync(join(cwd, path),
    typeof data === "string" ? data : JSON.stringify(data));
  const read = path => readFileSync(join(cwd, path), "utf8");
  const run = (...args) => execFileSync(process.execPath,
    [resolve("scripts/release.mjs"), ...args], { cwd });
  try {
    for (const dir of ["src/updates", "public/host", "public/CSXS"]) {
      mkdirSync(join(cwd, dir), { recursive: true });
    }
    const version = "0.1.0-alpha.15";
    const legacy = { version, releaseDate: "2026-01-01", notes: notes("legacy") };
    write("src/updates/releases.json", [legacy]);
    write("package.json", { version });
    write("package-lock.json", { version, packages: { "": { version } } });
    write("README.md", "当前版本：`" + version + "`");
    write("public/host/index.jsx", 'version: "' + version + '-dev"');
    write("public/CSXS/manifest.xml", `<ExtensionManifest Version="7.0" ExtensionBundleVersion="0.1.0">
      <Extension Id="a" Version="0.1.0" /><Extension Id="b" Version="0.1.0" />
      <Host Name="AEFT" Version="[18.0,99.9]" /></ExtensionManifest>`);

    const history = [version];
    for (const [mode, next] of [
      ["next", "0.1.0"], ["next", "0.1.1"], ["page", "0.2.0"],
      ["next", "0.2.1"], ["next", "0.2.2"], ["page", "0.3.0"]
    ]) {
      write("notes.json", notes(next));
      run(mode, "notes.json");
      run("check");
      history.unshift(next);
      const releases = JSON.parse(read("src/updates/releases.json"));
      expect(releases.map(item => item.version)).toEqual(history);
      expect(releases.at(-1)).toEqual(legacy);
      expect(JSON.parse(read("package.json")).version).toBe(next);
      expect(read("public/host/index.jsx")).toBe('version: "' + next + '"');
      const manifest = read("public/CSXS/manifest.xml");
      expect(manifest.split('Version="' + next + '"')).toHaveLength(4);
      expect(manifest).toContain('Version="7.0"');
      expect(manifest).toContain('Version="[18.0,99.9]"');
    }
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
}, 30000);
