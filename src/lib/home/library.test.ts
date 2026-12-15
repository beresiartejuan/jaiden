import { describe, expect, it } from "vitest";
import {
  addToGroup, baseName, createGroup, deleteGroup, displayDir, filterPaths, groupsOf, MAX_GROUP_FILES, MAX_GROUPS,
  MAX_RECENT, normalizeGroupName, nextColor, parseGroups, pushRecent, relocate, removeFromGroup, removeRecent,
  renameGroup, setGroupColor, timeAgoMs, toggleGroupCollapsed, togglePinned, type Library,
} from "./library";

const empty: Library = { recentFiles: [], pinned: [], groups: [] };

describe("groups", () => {
  it("creates, renames, recolours and deletes without touching files", () => {
    let l = createGroup(empty, "a", "  Álgebra  ", "blue", ["/x", "/x", "/y"]);
    expect(l.groups[0]).toMatchObject({ id: "a", name: "Álgebra", color: "blue", files: ["/x", "/y"] });
    l = renameGroup(l, "a", "Cálculo");
    l = setGroupColor(l, "a", "teal");
    l = toggleGroupCollapsed(l, "a");
    expect(l.groups[0]).toMatchObject({ name: "Cálculo", color: "teal", collapsed: true });
    expect(renameGroup(l, "a", "   ")).toBe(l);
    const after = deleteGroup({ ...l, recentFiles: ["/x"] }, "a");
    expect(after.groups).toEqual([]);
    expect(after.recentFiles).toEqual(["/x"]);
  });
  it("rejects empty names, repeated ids and more than the limit", () => {
    expect(createGroup(empty, "a", " ")).toBe(empty);
    const l = createGroup(empty, "a", "Uno");
    expect(createGroup(l, "a", "Dos")).toBe(l);
    let many = empty;
    for (let i = 0; i < MAX_GROUPS + 5; i++) many = createGroup(many, `g${i}`, `G${i}`);
    expect(many.groups).toHaveLength(MAX_GROUPS);
  });
  it("normalizes names to 60 characters", () => {
    expect(normalizeGroupName("x".repeat(100))).toHaveLength(60);
    expect(normalizeGroupName("  ")).toBeNull();
  });
  it("picks unused colours first", () => {
    const l = createGroup(createGroup(empty, "a", "A"), "b", "B");
    expect(l.groups.map((g) => g.color)).toEqual(["blue", "green"]);
    expect(nextColor(l.groups)).toBe("orange");
  });
  it("adds to several groups once and removes from one", () => {
    let l = createGroup(createGroup(empty, "a", "A"), "b", "B");
    l = addToGroup(addToGroup(addToGroup(l, "a", "/f"), "a", "/f"), "b", "/f");
    expect(l.groups[0].files).toEqual(["/f"]);
    expect(groupsOf(l, "/f").map((g) => g.id)).toEqual(["a", "b"]);
    l = removeFromGroup(l, "a", "/f");
    expect(groupsOf(l, "/f").map((g) => g.id)).toEqual(["b"]);
  });
  it("caps files per group", () => {
    let l = createGroup(empty, "a", "A");
    for (let i = 0; i < MAX_GROUP_FILES + 3; i++) l = addToGroup(l, "a", `/f${i}`);
    expect(l.groups[0].files).toHaveLength(MAX_GROUP_FILES);
  });
});

describe("pinned and recents", () => {
  it("toggles pinned", () => {
    let l = togglePinned(empty, "/a");
    l = togglePinned(l, "/b");
    expect(l.pinned).toEqual(["/b", "/a"]);
    expect(togglePinned(l, "/a").pinned).toEqual(["/b"]);
  });
  it("keeps recents unique and capped", () => {
    let l = empty;
    for (let i = 0; i < 40; i++) l = pushRecent(l, `/f${i}`);
    expect(l.recentFiles).toHaveLength(MAX_RECENT);
    expect(pushRecent(l, "/f20").recentFiles[0]).toBe("/f20");
    expect(removeRecent(l, "/f39").recentFiles).not.toContain("/f39");
  });
});

describe("relocate", () => {
  const lib: Library = {
    recentFiles: ["/a", "/b"],
    pinned: ["/a"],
    groups: [{ id: "g", name: "G", files: ["/b", "/a"] }, { id: "h", name: "H", files: ["/z"] }],
  };
  it("replaces the path everywhere", () => {
    const r = relocate(lib, "/a", "/n");
    expect(r.recentFiles).toEqual(["/n", "/b"]);
    expect(r.pinned).toEqual(["/n"]);
    expect(r.groups[0].files).toEqual(["/b", "/n"]);
    expect(r.groups[1]).toBe(lib.groups[1]);
  });
  it("dedupes when the destination already exists and can skip recents (Guardar como)", () => {
    expect(relocate(lib, "/a", "/b").recentFiles).toEqual(["/b"]);
    expect(relocate(lib, "/a", "/b").groups[0].files).toEqual(["/b"]);
    const r = relocate(lib, "/a", "/n", { recents: false });
    expect(r.recentFiles).toEqual(["/a", "/b"]);
    expect(r.pinned).toEqual(["/n"]);
  });
});

describe("filterPaths", () => {
  const paths = ["/home/ana/Álgebra/matrices.jaiden", "/home/ana/física.jaiden", "/tmp/x.jaiden"];
  it("matches name and folder ignoring case and accents", () => {
    expect(filterPaths(paths, "algebra")).toEqual([paths[0]]);
    expect(filterPaths(paths, "FISICA")).toEqual([paths[1]]);
    expect(filterPaths(paths, "ana jaiden")).toEqual([paths[0], paths[1]]);
    expect(filterPaths(paths, "")).toBe(paths);
    expect(filterPaths(paths, "nada")).toEqual([]);
  });
  it("also searches the sheet title when known", () => {
    expect(filterPaths(paths, "derivadas", { "/tmp/x.jaiden": "Derivadas parciales" })).toEqual(["/tmp/x.jaiden"]);
  });
});

describe("presentation", () => {
  it("baseName drops the extension", () => {
    expect(baseName("/a/b/hoja.jaiden")).toBe("hoja");
    expect(baseName("C:\\x\\notas.v2.md")).toBe("notas.v2");
    expect(baseName("/a/.oculto")).toBe(".oculto");
  });
  it("displayDir shows ~ and elides long folders", () => {
    expect(displayDir("/home/ana/docs/hoja.jaiden", "/home/ana")).toBe("~/docs");
    expect(displayDir("/home/ana/hoja.jaiden", "/home/ana/")).toBe("~");
    expect(displayDir("/home/anabel/x.jaiden", "/home/ana")).toBe("/home/anabel");
    expect(displayDir("/tmp/x.jaiden", null)).toBe("/tmp");
    const long = displayDir("/mnt/datos/universidad/segundo/algebra-lineal/practicas/hoja.jaiden", "/home/ana", 30);
    expect(long.length).toBeLessThan(40);
    expect(long).toContain("…");
    expect(long.endsWith("practicas")).toBe(true);
  });
  it("timeAgoMs in Spanish", () => {
    const now = 1_000_000_000_000;
    const ago = (s: number) => timeAgoMs(now - s * 1000, now);
    expect(ago(5)).toBe("hace un momento");
    expect(ago(300)).toBe("hace 5 min");
    expect(ago(2 * 3600)).toBe("hace 2 h");
    expect(ago(86400)).toBe("hace 1 día");
    expect(ago(3 * 86400)).toBe("hace 3 días");
    expect(ago(14 * 86400)).toBe("hace 2 semanas");
    expect(ago(65 * 86400)).toBe("hace 2 meses");
    expect(ago(400 * 86400)).toBe("hace 1 año");
    expect(timeAgoMs(now + 10_000, now)).toBe("hace un momento");
  });
  it("parseGroups tolerates garbage", () => {
    expect(parseGroups("x")).toEqual([]);
    expect(parseGroups([{ id: "a", name: "A", color: "fucsia", files: ["/x", 3] }, null, { id: 1 }])).toEqual([
      { id: "a", name: "A", color: undefined, files: ["/x"], collapsed: undefined },
    ]);
  });
});
