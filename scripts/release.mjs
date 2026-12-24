import { createHash } from "node:crypto";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";

const [mode, draft] = process.argv.slice(2);
const historyPath = "src/updates/releases.json";
const hostPath = "public/host/index.jsx";
const manifestPath = "public/CSXS/manifest.xml";
const read = file => readFileSync(file, "utf8");
const json = file => JSON.parse(read(file).replace(/^\uFEFF/, ""));
const releases = json(historyPath);
const current = releases[0];
const languages = ["zh-CN", "zh-TW", "en", "ja", "ko"];
const sections = ["features", "improvements", "fixes"];

function validateNotes(notes, previous) {
  for (const language of languages) {
    const entry = notes[language];
    assert(entry, "缺少更新说明 " + language);
    assert.deepEqual(Object.keys(entry).sort(), [...sections].sort(), language + " 的分类不正确");
    for (const key of sections) {
      const items = entry[key];
      assert(Array.isArray(items) && items.every(item => typeof item === "string" && item.trim()),
        language + " / " + key + " 需要非空文案数组，无此分类时用 []");
      assert.equal(new Set(items).size, items.length, language + " / " + key + " 存在重复文案");
    }
    assert(sections.some(key => entry[key].length), language + " 的更新说明为空");
    if (previous) assert.notDeepEqual(entry, previous[language], language + " 仍在使用上版说明");
  }
}

// Normalize line endings so an unchanged checkout passes on Windows and macOS.
function sourceDigest(overrides = {}) {
  const hash = createHash("sha256");
  function visit(dir) {
    const entries = readdirSync(dir, { withFileTypes: true });
    for (const entry of entries.sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0)) {
      const file = dir + "/" + entry.name;
      if (entry.isDirectory()) visit(file);
      else if (entry.isFile() && file !== historyPath) {
        const bytes = overrides[file] ?? readFileSync(file);
        hash.update(file + "\0").update(/\.(tsx?|jsx?|html|css|xml|json|svg)$/.test(file)
          ? bytes.toString("utf8").replace(/\r\n/g, "\n") : bytes);
      }
    }
  }
  visit("src");
  visit("public");
  return hash.digest("hex");
}

const pkg = json("package.json");
const lock = json("package-lock.json");
const readme = read("README.md");
const host = read(hostPath);
const { version } = current;
// The panel uses a fourth number for test revisions. Keep npm and CEP metadata compatible.
function versions(label) {
  const parts=/^(\d+)\.(\d+)\.(\d+)(?:(?:\.([1-9]\d*))|(-alpha\.\d+))?$/.exec(label);
  assert(parts, "版本格式应为 X.Y.Z 或 X.Y.Z.R");
  const [,major,minor,patch,revision,legacyAlpha]=parts;
  const cep=[major,minor,patch].join(".");
  return {major,minor,patch,revision:Number(revision||0),legacyAlpha,cep,
    npm:revision ? cep+"+rev."+revision : label};
}
const {major,minor,patch,revision,legacyAlpha,cep:cepVersion,npm}=versions(version);
assert.equal(pkg.version, npm);
assert.equal(lock.version, npm);
assert.equal(lock.packages[""].version, npm);
const hostLabel = 'version: "' + version + (legacyAlpha ? '-dev' : '') + '"';
const readmeLabel = "当前版本：\u0060" + version + "\u0060";
assert(host.includes(hostLabel) && readme.includes(readmeLabel), "Host 或 README 版本不一致");
const manifest = read(manifestPath);
const extensionVersions = /(<Extension\s+Id="[^"]+"\s+Version=")([^"]+)"/g;
function checkManifest(xml, expected) {
  assert(xml.includes('ExtensionBundleVersion="' + expected + '"'));
  const extensions = [...xml.matchAll(extensionVersions)];
  assert(extensions.length > 0, "CEP 清单缺少扩展版本");
  for (const [, , value] of extensions) assert.equal(value, expected);
}
checkManifest(manifest, cepVersion);
validateNotes(current.notes, releases[1]?.notes);

if (mode === "next" || mode === "page" || mode === "revision") {
  assert(draft, "用法 npm run release:" + mode + " -- work/notes.json");
  const notes = json(draft);
  validateNotes(notes, current.notes);
  // Retire the legacy alpha suffix once, retaining the original release history.
  const next = mode === "page" ? [major, Number(minor) + 1, 0].join(".")
    : mode === "revision" ? cepVersion+"."+(revision+1)
    : legacyAlpha ? cepVersion : [major, minor, Number(patch) + 1].join(".");
  assert(!releases.some(entry => entry.version === next), "版本号已存在 " + next);
  const now = new Date();
  const releaseDate = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  assert(releaseDate >= current.releaseDate, "本机日期早于上次更新");
  const newHost = host.replace(hostLabel, 'version: "' + next + '"');
  const metadata=versions(next);
  const newManifest = manifest
    .replace('ExtensionBundleVersion="' + cepVersion + '"', 'ExtensionBundleVersion="' + metadata.cep + '"')
    .replace(extensionVersions, (_, prefix) => prefix + metadata.cep + '"');
  checkManifest(newManifest, metadata.cep);
  const sourceHash = sourceDigest({ [hostPath]: newHost, [manifestPath]: newManifest });
  releases.unshift({ version: next, releaseDate, notes, sourceHash });
  pkg.version = lock.version = lock.packages[""].version = metadata.npm;
  writeFileSync("package.json", JSON.stringify(pkg, null, 2) + "\n");
  writeFileSync("package-lock.json", JSON.stringify(lock, null, 2) + "\n");
  writeFileSync("README.md", readme.replace(readmeLabel, readmeLabel.replace(version, next)));
  writeFileSync(hostPath, newHost);
  if (newManifest !== manifest) writeFileSync(manifestPath, newManifest);
  writeFileSync(historyPath, JSON.stringify(releases, null, 2) + "\n");
  console.log("NYAWORKS", next, releaseDate);
} else {
  assert(["check", "build", "refresh"].includes(mode));
  if (mode === "refresh") {
    current.sourceHash = sourceDigest();
    writeFileSync(historyPath, JSON.stringify(releases, null, 2) + "\n");
    console.log("Updated release source hash for", version);
    process.exit(0);
  }
  if (sourceDigest() !== current.sourceHash) {
    const reminder = "源码已变化，请核对五语言更新说明。新侧边栏功能页用 release:page，测试修订用 release:revision，确认通过后下一轮用 release:next。";
    if (mode === "check") throw new Error(reminder);
    console.warn(reminder);
  }
  console.log("NYAWORKS", version, current.releaseDate);
}
