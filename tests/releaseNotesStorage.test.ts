import { describe, expect, it } from "vitest";
import {
  hasUnreadReleaseNotes,
  readLastSeenVersion,
  writeLastSeenVersion
} from "../src/updates/releaseNotesStorage";

class MemoryStorage {
  private readonly values = new Map<string, string>();
  shouldThrow = false;

  getItem(key: string): string | null {
    if (this.shouldThrow) {
      throw new Error("storage unavailable");
    }

    return this.values.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    if (this.shouldThrow) {
      throw new Error("storage unavailable");
    }

    this.values.set(key, value);
  }
}

describe("release notes storage", () => {
  it("notifies once per upgrade without rolling back the seen version", () => {
    const storage = new MemoryStorage();
    const older = "0.1.0-alpha.9";
    const newer = "0.1.0-alpha.10";
    writeLastSeenVersion(older, storage);
    expect(hasUnreadReleaseNotes(newer, readLastSeenVersion(storage))).toBe(true);
    writeLastSeenVersion(newer, storage);
    expect(hasUnreadReleaseNotes(older, readLastSeenVersion(storage))).toBe(false);
    writeLastSeenVersion(older, storage);
    expect(readLastSeenVersion(storage)).toBe(newer);
    expect(hasUnreadReleaseNotes(newer, readLastSeenVersion(storage))).toBe(false);
  });

  it("reports bundled notes as unread until the current version is seen", () => {
    expect(hasUnreadReleaseNotes("0.1.0-alpha.1", null)).toBe(true);
    expect(
      hasUnreadReleaseNotes("0.1.0-alpha.1", "0.1.0-alpha.1")
    ).toBe(false);
  });

  it("round-trips the last seen release version", () => {
    const storage = new MemoryStorage();

    writeLastSeenVersion("0.1.0-alpha.1", storage);

    expect(readLastSeenVersion(storage)).toBe("0.1.0-alpha.1");
  });

  it("treats malformed and unavailable storage as unseen", () => {
    const storage = new MemoryStorage();
    storage.setItem("nyaworks.updates.lastSeenVersion.v1", "not-a-version");

    expect(readLastSeenVersion(storage)).toBeNull();

    storage.shouldThrow = true;
    expect(readLastSeenVersion(storage)).toBeNull();
    expect(() =>
      writeLastSeenVersion("0.1.0-alpha.1", storage)
    ).not.toThrow();
  });
});

it("acknowledges each test revision separately before the next feature round",()=>{
  const storage=new MemoryStorage();
  for (const version of ["0.1.9","0.1.9.1","0.1.9.2","0.1.10"]) {
    expect(hasUnreadReleaseNotes(version,readLastSeenVersion(storage))).toBe(true);
    writeLastSeenVersion(version,storage);
    expect(readLastSeenVersion(storage)).toBe(version);
    expect(hasUnreadReleaseNotes(version,readLastSeenVersion(storage))).toBe(false);
  }
});
