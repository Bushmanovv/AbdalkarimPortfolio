/**
 * KARIM.OS shell: parsing, chaining (; && ||), pipes, redirection, exit
 * status and the new built-ins. `npm test`.
 */
import { test } from "node:test";
import assert from "node:assert/strict";

import { ShellSyntaxError, complete, execute, parse, type ShellEnv, type ShellResult } from "../src/os/shell.ts";
import { HOME, VFS, type PortfolioData } from "../src/os/vfs.ts";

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
    welcomeIntro: "Building reliable systems across software and hardware engineering.",
    welcomeDomains: ["Software", "Hardware"],
  },
  languages: [{ language: "English", level: "Fluent" }],
  projects: [
    { slug: "alpha", title: "Alpha", categoryLabel: "AI", description: "A.", technologies: ["TS"] },
    { slug: "beta", title: "Beta", categoryLabel: "HW", description: "B.", technologies: ["SV"] },
  ],
  experience: [],
  skillGroups: [],
  education: { institution: "Uni", degree: "B.Sc.", year: "2025", location: "Here", coursework: [] },
  certifications: [],
};

/** A small terminal session: runs lines in order, carrying cwd and $?. */
function session(over: Partial<ShellEnv> = {}) {
  let env: ShellEnv = { vfs: new VFS(data), cwd: HOME, history: [], ...over };
  return {
    get env() {
      return env;
    },
    run(line: string): ShellResult {
      const r = execute(line, env);
      env = { ...env, cwd: r.cwd, lastStatus: r.status, history: [...env.history, line] };
      return r;
    },
  };
}
const text = (r: ShellResult) => r.lines.map((l) => l.text);

test("the parser splits chains, pipes and redirections; quotes keep operators literal", () => {
  const c = parse(`echo "a; b" | grep a && ls > out.txt || echo 'x && y'; pwd`);
  assert.deepEqual(
    c.map((p) => [p.op, p.pipeline.commands.map((cmd) => cmd.argv)]),
    [
      [null, [["echo", "a; b"], ["grep", "a"]]],
      ["&&", [["ls"]]],
      ["||", [["echo", "x && y"]]],
      [";", [["pwd"]]],
    ],
  );
  assert.deepEqual(c[1].pipeline.commands[0].redirect, { op: ">", target: "out.txt" });
  assert.equal(c[0].pipeline.commands[1].src, "grep a");
  assert.deepEqual(parse("pwd;").length, 1, "a trailing ; is allowed");
});

test("malformed lines are syntax errors (status 2), never partial runs", () => {
  for (const bad of ["&& ls", "ls &&", "ls | | wc", "ls ;; pwd", "echo >", "echo 'open", "sleep 1 &", "ls |"]) {
    assert.throws(() => parse(bad), ShellSyntaxError, bad);
  }
  const s = session();
  const r = s.run("mkdir made && ls |");
  assert.equal(r.status, 2);
  assert.match(r.lines[0].text, /^ksh: syntax error/);
  assert.equal(s.env.vfs.get(`${HOME}/made`), null, "nothing ran");
});

test("the brief's examples", () => {
  const s = session();
  let r = s.run("mkdir sandbox && cd sandbox");
  assert.equal(r.cwd, `${HOME}/sandbox`);
  assert.equal(r.status, 0);

  r = s.run("echo hello; pwd");
  assert.deepEqual(text(r), ["hello", `${HOME}/sandbox`]);

  r = s.run("cat ../about.md | grep engineering");
  assert.deepEqual(text(r), ["Building reliable systems across software and hardware engineering."]);
  assert.equal(r.status, 0);

  r = s.run("ls missing-directory || echo not-found");
  assert.deepEqual(text(r), ["ls: missing-directory: No such file or directory", "not-found"]);
  assert.equal(r.lines[0].tone, "error");
  assert.equal(r.status, 0, "the || branch succeeded");
});

test("&& and || follow exit status; $? reports it", () => {
  const s = session();
  assert.deepEqual(text(s.run("false && echo no")), []);
  assert.equal(s.env.lastStatus, 1);
  assert.deepEqual(text(s.run("echo $?")), ["1"]);
  assert.deepEqual(text(s.run("true && echo yes || echo no")), ["yes"]);
  assert.deepEqual(text(s.run("false || false || echo third")), ["third"]);
  assert.deepEqual(text(s.run("cd nowhere; echo \"status=$?\" 'literal $?'")).slice(1), ["status=1 literal $?"]);
  const nf = s.run("definitely-not-a-command");
  assert.equal(nf.status, 127);
  assert.match(nf.lines[0].text, /command not found/);
  assert.equal(s.run("grep zzz README.md").status, 1, "grep with no match");
  assert.equal(s.run("grep").status, 2);
});

test("pipes pass standard output; errors stay on screen", () => {
  const s = session();
  assert.deepEqual(text(s.run("ls projects | wc -l")), ["2"]);
  assert.deepEqual(text(s.run("ls projects | sort -r | head -n 1")), ["beta.md"]);
  assert.deepEqual(text(s.run("cat README.md | grep -c ls")), ["2"]);
  assert.deepEqual(text(s.run("cat README.md | tail -1")), ['Try:  ls · cd projects · cat about.md · open Resume.pdf · neofetch · help']);
  assert.deepEqual(text(s.run("cat nope.md | wc -l")), ["cat: nope.md: No such file or directory", "0"]);
  assert.deepEqual(text(s.run("echo one | grep -v one")), []);
  assert.deepEqual(text(s.run("echo Hello | grep -i hello")), ["Hello"]);
});

test("redirection works for any command, in chains too", () => {
  const s = session();
  s.run("mkdir -p /tmp/work && cd /tmp/work && ls ~/projects > list.txt && echo done >> list.txt");
  const f = s.env.vfs.get("/tmp/work/list.txt");
  assert.ok(f?.kind === "file");
  assert.equal(f.content, "alpha.md\nbeta.md\ndone\n", "piped/redirected ls is one name per line");
  const r = s.run("echo x > /tmp");
  assert.equal(r.status, 1);
  assert.match(r.lines[0].text, /Is a directory/);
  assert.deepEqual(text(s.run("echo quoted > 'with space.txt' && cat 'with space.txt'")), ["quoted"]);
});

test("mv, cp, mkdir -p and df", () => {
  const s = session();
  s.run("mkdir -p a/b && echo hi > a/b/f.txt && mv a/b/f.txt a/g.txt && cp -r a /tmp/copy");
  assert.equal(s.env.vfs.get(`${HOME}/a/g.txt`)?.kind, "file");
  assert.equal(s.env.vfs.get(`${HOME}/a/b/f.txt`), null);
  assert.equal(s.env.vfs.get("/tmp/copy/g.txt")?.kind, "file");
  assert.equal(s.run("mv about.md x.md").status, 1, "portfolio files cannot be moved");
  assert.match(text(s.run("df"))[0], /^your files: [\d.]+ KB of 1024\.0 KB/);
});

test("launches are collected in order; reset and history -c are effects", () => {
  const s = session();
  const r = s.run("open about.md; open projects/beta.md; edit /tmp/n.txt");
  assert.deepEqual(r.launches, [{ open: { app: "about" } }, { open: { app: "projects", arg: "beta" } }, { edit: "/tmp/n.txt" }]);
  assert.deepEqual(r.open, { app: "projects", arg: "beta" });
  s.run("echo keep > /tmp/k.txt");
  const rf = s.run("reset files; ls /tmp | wc -l");
  assert.equal(rf.reset, "files");
  assert.deepEqual(text(rf).at(-1), "0", "the reset applies before the next command");
  assert.equal(s.run("reset").reset, undefined);
  assert.equal(s.run("reset everything").status, 2);
  assert.equal(s.run("history -c").reset, "history");
  assert.equal(s.run("clear; echo after").clear, true);
  assert.deepEqual(text(s.run("clear; echo after")), ["after"]);
});

test("nothing is evaluated: substitutions and globs are plain text", () => {
  const s = session();
  assert.deepEqual(text(s.run("echo $(whoami) `id` *")), ["$(whoami) `id` *"]);
  assert.deepEqual(text(s.run("echo 'rm -rf /' ; pwd")), ["rm -rf /", HOME]);
  assert.ok(s.env.vfs.get(`${HOME}/about.md`), "still there");
});

test("legacy commands still run, alone or in a chain, with their own text", () => {
  const calls: string[] = [];
  const s = session({
    fallback: (input) => {
      calls.push(input);
      return input === "projects" ? { lines: [{ text: "listing" }], navigateTo: "/projects" } : { lines: [{ text: "bash: nope: command not found", tone: "error" }] };
    },
  });
  const r = s.run("projects && echo ok; nope || echo recovered");
  assert.deepEqual(calls, ["projects", "nope"]);
  assert.deepEqual(text(r), ["listing", "ok", "ksh: nope: command not found", "recovered"]);
  assert.deepEqual(r.launches, [{ open: { app: "projects" } }]);
  // A remote session still receives the raw line, operators and all.
  s.run("ls; pwd");
  execute("ls && x", { ...s.env, session: "neurograsp", fallback: (i) => (calls.push(i), { lines: [] }) });
  assert.equal(calls.at(-1), "ls && x");
});

test("completion knows command position after an operator", () => {
  const e = { vfs: new VFS(data), cwd: HOME };
  assert.equal(complete("ls | gr", e).input, "ls | grep ");
  assert.equal(complete("ls && neo", e).input, "ls && neofetch ");
  assert.equal(complete("cat READ", e).input, "cat README.md ");
});
