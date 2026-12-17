/**
 * KARIM.OS shell, virtual file system and route mapping. `npm test`.
 * Uses a small fixture instead of the real data (which needs the app's
 * module aliases); the generators are the same.
 */
import { test } from "node:test";
import assert from "node:assert/strict";

import { appForPath } from "../src/os/routes.ts";
import { complete, execute, tokenize, type ShellEnv } from "../src/os/shell.ts";
import { HOME, VFS, displayPath, resolvePath, type PortfolioData } from "../src/os/vfs.ts";

const data: PortfolioData = {
  profile: {
    name: "Test Person",
    username: "karim",
    host: "portfolio",
    primaryTitle: "Computer Engineer",
    location: "Ramallah, Palestine",
    email: "test@example.com",
    github: "https://github.com/example",
    linkedin: "https://linkedin.com/in/example",
    status: "Open to opportunities",
    welcomeIntro: "Intro.",
    welcomeDomains: ["Software", "Hardware"],
  },
  languages: [{ language: "English", level: "Fluent" }],
  projects: [
    { slug: "alpha", title: "Alpha", categoryLabel: "AI", description: "A.", technologies: ["TS"] },
    { slug: "beta", title: "Beta", categoryLabel: "HW", description: "B.", technologies: ["SV"], features: ["f1"] },
  ],
  experience: [
    { company: "Acme Co", role: "Engineer", location: "Remote", period: "2025", summary: "S.", highlights: ["h"], technologies: ["x"] },
  ],
  skillGroups: [{ label: "Languages", items: ["TypeScript"] }],
  education: { institution: "Uni", degree: "B.Sc.", year: "2025", location: "Here", coursework: ["c"] },
  certifications: [],
};

const env = (over: Partial<ShellEnv> = {}): ShellEnv => ({ vfs: new VFS(data), cwd: HOME, history: [], ...over });

test("paths resolve like a POSIX shell", () => {
  assert.equal(resolvePath("~", "/tmp"), HOME);
  assert.equal(resolvePath("projects/../about.md", HOME), `${HOME}/about.md`);
  assert.equal(resolvePath("/etc/./motd", HOME), "/etc/motd");
  assert.equal(resolvePath("../../..", HOME), "/");
  assert.equal(displayPath(`${HOME}/projects`), "~/projects");
});

test("the tree is generated from the data", () => {
  const e = env();
  assert.deepEqual(
    e.vfs.list(`${HOME}/projects`).map((n) => n.name),
    ["alpha.md", "beta.md"],
  );
  const beta = e.vfs.get(`${HOME}/projects/beta.md`);
  assert.ok(beta?.kind === "file" && beta.content.includes("# Beta") && beta.content.includes("- f1"));
  assert.deepEqual(beta && beta.kind === "file" ? beta.opens : null, { app: "projects", arg: "beta" });
  assert.ok(e.vfs.get(`${HOME}/experience/01-acme-co.md`));
  assert.equal(e.vfs.list(HOME).some((n) => n.name === ".profile"), false, "hidden files need -a");
});

test("cd, pwd, ls and cat", () => {
  const e = env();
  let r = execute("cd projects", e);
  assert.equal(r.cwd, `${HOME}/projects`);
  r = execute("pwd", { ...e, cwd: r.cwd });
  assert.equal(r.lines[0].text, `${HOME}/projects`);
  r = execute("ls", { ...e, cwd: `${HOME}/projects` });
  assert.match(r.lines.map((l) => l.text).join(" "), /alpha\.md\s+beta\.md/);
  r = execute("cat ../about.md", { ...e, cwd: `${HOME}/projects` });
  assert.equal(r.lines[0].text, "# Test Person");
  assert.equal(execute("cd nowhere", e).lines[0].tone, "error");
  assert.equal(execute("cd about.md", e).lines[0].text, "cd: about.md: Not a directory");
});

test("echo redirects write to the session overlay; portfolio files are protected", () => {
  const e = env();
  execute('echo "hello world" > /tmp/note.txt', e);
  execute("echo again >> /tmp/note.txt", e);
  const n = e.vfs.get("/tmp/note.txt");
  assert.ok(n?.kind === "file");
  assert.equal(n.content, "hello world\nagain\n");
  assert.equal(execute("rm about.md", e).lines[0].tone, "error");
  assert.deepEqual(execute("rm /tmp/note.txt", e).lines, []);
  assert.equal(e.vfs.get("/tmp/note.txt"), null);
  // A fresh file system is untouched by another session's writes.
  assert.equal(new VFS(data).get("/tmp/note.txt"), null);
});

test("open and edit return effects instead of doing UI work", () => {
  const e = env();
  assert.deepEqual(execute("open Resume.pdf", e).open, { app: "resume" });
  assert.deepEqual(execute("open projects/alpha.md", e).open, { app: "projects", arg: "alpha" });
  assert.deepEqual(execute("open projects", e).open, { app: "home", arg: `${HOME}/projects` });
  assert.equal(execute("open README.md", e).edit, `${HOME}/README.md`);
  assert.equal(execute("edit /tmp/new.txt", e).edit, "/tmp/new.txt");
  assert.ok(e.vfs.get("/tmp/new.txt"), "edit creates the file");
  assert.equal(execute("exit", e).close, true);
});

test("unknown commands go to the legacy registry; its navigation becomes an app", () => {
  const calls: string[] = [];
  const e = env({
    fallback: (input) => {
      calls.push(input);
      return input === "projects" ? { lines: [{ text: "listing" }], navigateTo: "/projects" } : { lines: [{ text: "bash: nope: command not found", tone: "error" }] };
    },
  });
  const r = execute("projects", e);
  assert.deepEqual(r.open, { app: "projects" });
  assert.equal(execute("nope", e).lines[0].text, "ksh: nope: command not found");
  assert.deepEqual(calls, ["projects", "nope"]);
  // A remote session owns every input, built-ins included.
  execute("ls", { ...e, session: "neurograsp" });
  assert.equal(calls.at(-1), "ls");
});

test("tokenizer and completion", () => {
  assert.deepEqual(tokenize(`echo "a b" 'c d' e\\ f`), ["echo", "a b", "c d", "e f"]);
  const e = env();
  assert.equal(complete("ne", e).input, "neofetch ");
  assert.equal(complete("cat proj", e).input, "cat projects/");
  const r = complete("cat projects/", e);
  assert.deepEqual(r.options, ["projects/alpha.md", "projects/beta.md"]);
});

test("neofetch prints the logo and real counts", () => {
  const lines = execute("neofetch", env({ columns: 120 })).lines.map((l) => l.text);
  assert.ok(lines.some((l) => l.includes("OS: KARIM.OS")));
  assert.ok(lines.some((l) => l.includes("Projects: 2")));
  assert.ok(lines[0].includes("██"));
});

test("routes map to apps", () => {
  assert.deepEqual(appForPath("/projects/eeg-prosthetic-hand?x=1"), { app: "projects", arg: "eeg-prosthetic-hand" });
  assert.deepEqual(appForPath("/about/"), { app: "about" });
  assert.deepEqual(appForPath("/resume.pdf"), { app: "resume" });
  assert.equal(appForPath("/classic"), null);
  assert.equal(appForPath("/projects/a/b"), null);
});
