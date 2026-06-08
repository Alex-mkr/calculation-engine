
const { spawn, execSync } = require("child_process");
const fs   = require("fs");
const path = require("path");

// ─── Paths ───────────────────────────────────────────────────────────────────

const ROOT_DIR   = __dirname;
const CLIENT_DIR = path.join(ROOT_DIR, "client");
const STATE_FILE = path.join(ROOT_DIR, "task_queue_state_121.json");
const PLAN_FILE  = path.join(CLIENT_DIR, "FRONTEND_RELEASE_PLAN.md");
const LOG_FILE   = path.join(ROOT_DIR, "task_queue_runner_121.log");

const STATE_BASENAME = path.basename(STATE_FILE);
const LOG_BASENAME   = path.basename(LOG_FILE);

// ─── Tuning ──────────────────────────────────────────────────────────────────

const MAX_CONSECUTIVE_FAILURES  = 3;
const SESSION_TIMEOUT_MS        = 90 * 60 * 1000;  // 90 min — wiring + mandatory test runs
const RATE_LIMIT_SLEEP_MS       = 60 * 60 * 1000;  // 1 h backoff on rate limit
const INTER_SESSION_COOLDOWN_MS = 15 * 1000;        // 15 s breath between sessions
const CIRCUIT_BREAKER_SLEEP_MS  = 15 * 60 * 1000;  // 15 min cooldown after circuit break
const CLAUDE_MODEL              = "claude-opus-4-7";
const CLAUDE_EFFORT             = "max";

// ─── Logger ──────────────────────────────────────────────────────────────────

function log(msg) {
  const ts   = new Date().toISOString();
  const line = `[${ts}] ${msg}`;
  console.log(line);
  fs.appendFileSync(LOG_FILE, line + "\n");
}

// ─── State Management ────────────────────────────────────────────────────────

function readState() {
  if (!fs.existsSync(STATE_FILE)) return null;
  try {
    const raw   = fs.readFileSync(STATE_FILE, "utf-8");
    const clean = raw.replace(/```json\n?|\n?```/gi, "").trim();
    return JSON.parse(clean);
  } catch {
    return null;
  }
}

function getRawState() {
  return fs.existsSync(STATE_FILE) ? fs.readFileSync(STATE_FILE, "utf-8") : null;
}

function writeState(state) {
  fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2));
}

function isQueueComplete() {
  return readState()?.status === "completed";
}

function initState() {
  if (!fs.existsSync(STATE_FILE)) {
    writeState({
      status:          "in-progress",
      sprint:          "1.21.x",
      current_task:    null,
      completed_tasks: [],
      failed_tasks:    [],
      session_log:     [],
      last_updated:    new Date().toISOString(),
    });
    log(`Created ${STATE_BASENAME}.`);
    return;
  }

  const state = readState();
  if (!state) {
    log("Could not parse existing state file — leaving it untouched.");
    return;
  }

  let migrated = false;
  if (!("current_task"  in state)) { state.current_task  = null; migrated = true; }
  if (!("failed_tasks"  in state)) { state.failed_tasks  = [];   migrated = true; }
  if (!("session_log"   in state)) { state.session_log   = [];   migrated = true; }

  if (migrated) {
    writeState(state);
    log("Migrated state file to current schema.");
  } else {
    log(`Resuming from existing ${STATE_BASENAME}.`);
  }

  // ── Orphan detection ──────────────────────────────────────────────────────
  if (state.current_task) {
    const lastMsg = getLastCommitMessage().toLowerCase();
    const taskKey = state.current_task.toLowerCase();

    if (isGitClean() && lastMsg.includes(taskKey)) {
      log(`Orphan: "${state.current_task}" was committed but state not updated. Repairing.`);
      state.completed_tasks.push(state.current_task);
      state.session_log.push({
        task:         state.current_task,
        status:       "success",
        completed_at: new Date().toISOString(),
        note:         "recovered by runner on restart",
      });
      state.current_task = null;
      state.last_updated = new Date().toISOString();
      writeState(state);
    } else if (!isGitClean()) {
      log(`Orphan: "${state.current_task}" was in progress but git is dirty. Reverting.`);
      resetWorkspace();
      state.current_task = null;
      state.last_updated = new Date().toISOString();
      writeState(state);
    } else {
      log(`Stale current_task "${state.current_task}" (no matching commit). Clearing.`);
      state.current_task = null;
      state.last_updated = new Date().toISOString();
      writeState(state);
    }
  }
}

// ─── Git Utilities ───────────────────────────────────────────────────────────

function isGitClean() {
  try {
    const out = execSync("git status --porcelain", { encoding: "utf-8" });
    // The runner appends to its OWN log file after every session (see the
    // close handler in runClaude), which would otherwise leave the tree
    // permanently dirty and starve branch E (clean success). The log is not
    // the session's work product, so exclude it when judging cleanliness.
    const dirty = out
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean)
      .filter((l) => !l.endsWith(LOG_BASENAME));
    return dirty.length === 0;
  } catch {
    return false;
  }
}

function getLastCommitMessage() {
  try {
    return execSync("git log -1 --format=%s", { encoding: "utf-8" }).trim();
  } catch {
    return "";
  }
}

function resetWorkspace() {
  log("Hard-resetting to last clean commit...");
  try {
    execSync(
      `git reset --hard HEAD && git clean -fd -e ${LOG_BASENAME} -e ${STATE_BASENAME}`,
      { stdio: "ignore" },
    );
    log("Workspace clean.");
  } catch {
    log("git reset failed. Manual intervention may be needed.");
  }
}

// ─── Release Plan Parsing ─────────────────────────────────────────────────────
// The Sprint 1.21.x execution queue uses a markdown table row format:
//   | 1.21.0 | Wire login (auth) | (auth)/login/page.jsx + admin login | [spec](docs/releases/1.21.0-wire-login.md) |
// This parser extracts every 1.21.x entry from that table. The 1.20.x rows above
// it are intentionally ignored — this runner drives the wiring sprint in isolation
// per the plan's "swap to 1\.21\.\d+" note. Column 3 is the release scope/files
// blurb rather than a route, but the positional parse is identical.

function parseReleases(planText) {
  const releases = [];
  for (const line of planText.split("\n")) {
    const m = line.match(
      /^\|\s*(1\.21\.\d+)\s*\|\s*([^|]+?)\s*\|\s*([^|]+?)\s*\|\s*\[spec\]\(([^)]+)\)\s*\|/,
    );
    if (!m) continue;
    releases.push({
      version:  m[1].trim(),
      name:     m[2].trim(),
      scope:    m[3].trim(),
      specPath: m[4].trim(), // relative to client/
    });
  }
  return releases;
}

function getNextTask() {
  const state    = readState() ?? {};
  const plan     = fs.readFileSync(PLAN_FILE, "utf-8");
  const releases = parseReleases(plan);
  const done     = new Set([...(state.completed_tasks ?? []), ...(state.failed_tasks ?? [])]);
  const next     = releases.find((r) => !done.has(r.version));
  if (!next) return { allDone: true };

  const specAbsPath = path.join(CLIENT_DIR, next.specPath);
  const specContent = fs.existsSync(specAbsPath)
    ? fs.readFileSync(specAbsPath, "utf-8")
    : "(spec file not found — fall back to the PRD and the release plan table row)";

  if (!fs.existsSync(specAbsPath)) {
    log(`Warning: spec file not found at ${specAbsPath}`);
  }

  return { ...next, specContent };
}

// ─── Prompt Builder ──────────────────────────────────────────────────────────

function buildPrompt({ version, name, scope, specPath, specContent }) {
  const sep = "─".repeat(56);
  return [
    `Complete EXACTLY ONE release then exit. Do not begin a second.`,
    ``,
    `TASK: ${version} — ${name}  |  Scope: ${scope}  |  Sprint: 1.21.x (Backend Wiring)`,
    ``,
    `SPEC (client/${specPath})`,
    sep,
    specContent,
    sep,
    ``,
    `SPRINT MODE — 1.21.x Backend Wiring (overrides the CLAUDE.md §0.1 mockup-mode rules):`,
    `  This is NOT a mockup. Replace the 1.20.x hardcoded "const" dummy data with live backend integration.`,
    `  The visual surface and component choices stay PIXEL-IDENTICAL to 1.20.x — only the data source changes.`,
    `  REQUIRED this sprint: API wiring, Zustand reads/writes, TanStack hooks, form onSubmit handlers, route`,
    `  guards, CASL <Can> gating, 4xx/5xx error mapping, and test files. All are MANDATORY — none are optional.`,
    ``,
    `READ FIRST (in order, before any code):`,
    `  1. client/CLAUDE.md §0, §0.1 (Sprint 1.21.x), §3, §4 (test infra + per-release coverage checklist), §5 (the SOP)`,
    `  2. server/docs/Backend_API_doc.md — the exact contracts (paths, payloads, response shapes) for this release`,
    `  3. This spec's "Existing Feature Files (USE)" list — import and reuse them; never duplicate or rewrite`,
    `  4. An existing wired feature dir (e.g. features/sentinel/auth/) as the pattern for service/queries/mutations/__tests__`,
    `  5. .claude/agents/claude-frontend-engineer.md and .claude/agents/claude-qa.md — the engineer + QA personas`,
    `  Read a component's source only when about to use it. The 1.20.x visual surface is the contract — do not redesign it.`,
    ``,
    `HARD CONSTRAINTS:`,
    `  - All API interaction lives in src/features/[domain]/[entity]/: service.js (raw Axios) + queries/ + mutations/.`,
    `    Pages/components import the hooks — never call Axios directly. A new feature dir = the kebab-case plural of the entity.`,
    `  - Every page that declared "const X = {...}" replaces those locals with the matching useXQuery output and handles`,
    `    isLoading / isError via StateScreens.`,
    `  - Every modal/drawer Confirm wires to a useXMutation: success → AlertProvider success toast + close + invalidate the`,
    `    relevant query keys; error → error toast + stay open with field-level Zod errors (422 → Input errorText).`,
    `  - 4xx/5xx mapping per the spec: 401 → clearAuth()+redirect (already in api-client.js interceptor); 403 → forbidden`,
    `    StateScreen (page guard) or disabled CTA + Tooltip (action guard); 404 → notFound StateScreen; 409 → OCC`,
    `    "Refresh to continue" modal; 422 → field-level errors. OCC: every PUT on a version:true resource sends "version".`,
    `  - CASL: every action button is wrapped in <Can I="<action>" a="<Subject>"> from src/lib/casl; a failing check renders`,
    `    the control DISABLED with an explaining Tooltip — hidden controls are forbidden. Route guards short-circuit to the`,
    `    login route when useAuthStore().token is absent.`,
    `  - FROZEN: do NOT modify src/components/ or design-tokens.json (the component library is frozen at the end of 1.20.x).`,
    `    Keep frozen backend contracts frozen (URL /databases, CASL subject "Database") per server/docs/changes/*.`,
    `  - .js / .jsx only (no TypeScript); "use client" at the top of every UI file.`,
    ``,
    `SERVER ESCAPE HATCH — frontend-first by default; work inside /client/. You MAY make a minimum surgical change in`,
    `  /server/ ONLY when a backend defect is a TOTAL BLOCKER for this release (missing endpoint the spec requires, wrong`,
    `  response shape, broken validation, contract violation). No opportunistic refactors, no "while I'm here" cleanups.`,
    `  Keep frozen contracts frozen. If server tests exist for the area, run them and keep them green. Note the server-side`,
    `  change in the commit body. If the blocker is NOT total (workaround / alternate endpoint exists), stay in /client/`,
    `  and flag it in the FINALISE output instead — do not touch the server.`,
    ``,
    `STEPS:`,
    `  1. CLAIM     — write "${version}" → ${STATE_BASENAME} "current_task", update "last_updated". Save before code.`,
    `  2. BLUEPRINT — CLAUDE.md §5 Phase 1+2: a brief architectural blueprint (feature dirs, service/query/mutation map,`,
    `                 store reads, route guards) plus a short UI Design Brief confirming the frozen 1.20.x surface + reuse.`,
    `  3. BUILD     — CLAUDE.md §5 Phase 3: write service.js, queries/, mutations/, then wire the page(s)/modals to the`,
    `                 hooks. Handle isLoading/isError via StateScreens. Feature-specific components live in features/, not components/.`,
    `  4. TEST      — CLAUDE.md §5 Phase 4 + the §4 coverage checklist: write EVERY test file listed in this spec's "Tests"`,
    `                 section (service, query, mutation, page, feature component). Mock next/navigation; reset Zustand stores`,
    `                 in beforeEach; override MSW per-test with server.use(...). Then RUN them: "pnpm test:ci" (in client/)`,
    `                 MUST pass before you commit. If the tests cannot be made green, abort to ON FAILURE — do not commit red.`,
    `  5. COMMIT    — git add -A && git commit -m "wire ${version}: ${name}"  (exclude ${STATE_BASENAME})`,
    `  6. FINALISE  — ${STATE_BASENAME}: current_task→null, append "${version}" to completed_tasks,`,
    `                 append {"task":"${version}","status":"success","completed_at":"<ISO>"} to session_log, update last_updated.`,
    `                 git add ${STATE_BASENAME} && git commit -m "chore: wiring queue state — ${version} complete"`,
    `                 Output the §5 Phase 5 checklist: (1) UI Design Brief  (2) Feature files  (3) Test files. EXIT.`,
    ``,
    `ON FAILURE — null current_task, append "${version}" to failed_tasks, append {task,status:"failed",reason,timestamp} to`,
    `  session_log, commit state (git add ${STATE_BASENAME}), exit. Do NOT leave a half-wired page or red tests committed.`,
  ].join("\n");
}

// ─── Claude Worker ───────────────────────────────────────────────────────────

function runClaude(task) {
  return new Promise((resolve) => {
    const claudeArgs = [
      "-p", buildPrompt(task),
      "--model",  CLAUDE_MODEL,
      "--effort", CLAUDE_EFFORT,
      "--no-session-persistence",
      "--dangerously-skip-permissions",
    ];

    let fullOutput = "";
    let timedOut   = false;

    const claude = spawn("claude", claudeArgs, { shell: false, cwd: ROOT_DIR });

    const timeout = setTimeout(() => {
      timedOut = true;
      log(`SESSION TIMEOUT: exceeded ${SESSION_TIMEOUT_MS / 60000} min. Killing process.`);
      claude.kill("SIGKILL");
    }, SESSION_TIMEOUT_MS);

    claude.stdout.on("data", (data) => {
      process.stdout.write(data);
      fullOutput += data.toString();
    });
    claude.stderr.on("data", (data) => {
      process.stderr.write(data);
      fullOutput += data.toString();
    });
    claude.on("close", (code) => {
      clearTimeout(timeout);
      const tail = fullOutput.slice(-3000).trim();
      if (tail) {
        fs.appendFileSync(
          LOG_FILE,
          `\n---- claude output tail (exit ${code}) ----\n${tail}\n---- end ----\n`,
        );
      }
      resolve({ code, output: fullOutput.toLowerCase(), timedOut });
    });
  });
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function sessionBanner(failures, total) {
  const state     = readState();
  const completed = state?.completed_tasks?.length ?? 0;
  const failed    = state?.failed_tasks?.length    ?? 0;
  log("=".repeat(60));
  log(`WIRING SESSION  |  completed: ${completed}/${total}  failed: ${failed}  consecutive-failures: ${failures}/${MAX_CONSECUTIVE_FAILURES}`);
  log("=".repeat(60));
}

// ─── Main Loop ───────────────────────────────────────────────────────────────

async function runWiringQueue() {
  log("\nMirage Systems 1.21.x backend-wiring queue runner starting");
  log(`  Root:    ${ROOT_DIR}`);
  log(`  Client:  ${CLIENT_DIR}`);
  log(`  State:   ${STATE_FILE}`);
  log(`  Log:     ${LOG_FILE}`);
  log(`  Model:   ${CLAUDE_MODEL}  |  effort: ${CLAUDE_EFFORT}`);
  log(`  Timeout: ${SESSION_TIMEOUT_MS / 60000} min per session`);

  initState();

  if (isQueueComplete()) {
    log("Wiring queue is already marked complete. Nothing to do.");
    return;
  }

  const total = parseReleases(fs.readFileSync(PLAN_FILE, "utf-8")).length;
  log(`  Releases in the 1.21.x queue: ${total}`);

  let isComplete          = false;
  let consecutiveFailures = 0;

  while (!isComplete) {
    const task = getNextTask();

    if (task.allDone) {
      const state = readState();
      if (state && state.status !== "completed") {
        state.status       = "completed";
        state.last_updated = new Date().toISOString();
        writeState(state);
        try {
          execSync(
            `git add ${STATE_BASENAME} && git commit -m "chore: wiring queue complete - all 1.21.x releases done"`,
            { cwd: ROOT_DIR, stdio: "ignore" },
          );
        } catch { /* nothing staged is fine */ }
      }
      log("All 1.21.x wiring releases complete.");
      isComplete = true;
      break;
    }

    sessionBanner(consecutiveFailures, total);
    log(`Next task: ${task.version} - ${task.name}  (${task.scope})`);
    log(`  Spec: client/${task.specPath}`);

    const preRunState = getRawState();
    const preState    = readState();

    const result = await runClaude(task);

    const postRunState = getRawState();
    const postState    = readState();
    const stateChanged = preRunState !== postRunState;
    const gitClean     = isGitClean();

    log(`  exit code: ${result.code}  |  state changed: ${stateChanged}  |  git clean: ${gitClean}`);

    // ── A: Session timed out ─────────────────────────────────────────────────
    if (result.timedOut) {
      log("Timed out mid-task. Reverting workspace.");
      resetWorkspace();
      if (preRunState) writeState(JSON.parse(preRunState));
      consecutiveFailures++;
    }

    // ── B: API rate / quota limit ────────────────────────────────────────────
    // A genuine limit aborts the CLI with a NON-ZERO exit and an explicit error.
    // Two guards keep this from firing on the model's own output: (1) require a
    // non-zero exit — a session that ran to completion (exit 0, full checklist)
    // is by definition not rate-limited; (2) match only real limit signatures.
    // Bare tokens like "429"/"quota" are removed because every 1.21.x wiring
    // release describes HTTP 401/429/5xx error mapping in its prose.
    else if (
      result.code !== 0 &&
      result.output.match(
        /session limit|usage limit|rate.?limit|overloaded|too many requests|quota (?:exceeded|exhausted)|insufficient_quota/,
      )
    ) {
      log(`Rate limit hit. Reverting and sleeping ${RATE_LIMIT_SLEEP_MS / 60000} min.`);
      resetWorkspace();
      if (preRunState) writeState(JSON.parse(preRunState));
      await sleep(RATE_LIMIT_SLEEP_MS);
      log("Waking from rate limit sleep. Retrying.");
    }

    // ── C: Queue fully complete ──────────────────────────────────────────────
    else if (isQueueComplete()) {
      if (!gitClean) {
        log("Status set to 'completed' but git is dirty. Reverting.");
        resetWorkspace();
        if (preRunState) writeState(JSON.parse(preRunState));
        consecutiveFailures++;
      } else {
        log("All wiring releases complete.");
        isComplete = true;
      }
    }

    // ── D: Claude reported a task failure gracefully ─────────────────────────
    else if ((postState?.failed_tasks?.length ?? 0) > (preState?.failed_tasks?.length ?? 0)) {
      const newFail = postState.failed_tasks.slice(-1)[0];
      log(`Claude reported "${newFail}" as failed. Logged and skipping.`);
      consecutiveFailures = 0;
      log(`Cooling down ${INTER_SESSION_COOLDOWN_MS / 1000}s before next session...`);
      await sleep(INTER_SESSION_COOLDOWN_MS);
    }

    // ── E: Clean success ─────────────────────────────────────────────────────
    else if (result.code === 0 && stateChanged && gitClean) {
      const last = postState?.session_log?.slice(-1)[0];
      log(`"${last?.task ?? task.version}" completed cleanly.`);
      consecutiveFailures = 0;
      log(`Cooling down ${INTER_SESSION_COOLDOWN_MS / 1000}s before next session...`);
      await sleep(INTER_SESSION_COOLDOWN_MS);
    }

    // ── F: State updated but git dirty (commit skipped) ─────────────────────
    else if (result.code === 0 && stateChanged && !gitClean) {
      const taskCompleted =
        (postState?.completed_tasks?.length ?? 0) > (preState?.completed_tasks?.length ?? 0);

      if (taskCompleted) {
        const completedTask = postState.completed_tasks.slice(-1)[0] ?? "unknown";
        log(`"${completedTask}" marked complete but git is dirty — auto-committing leftover files.`);
        try {
          execSync(
            `git add -A && git commit -m "chore: auto-commit remaining changes from wire ${completedTask}"`,
            { cwd: ROOT_DIR, stdio: "ignore" },
          );
          log("Auto-commit succeeded. Treating as clean success.");
          consecutiveFailures = 0;
          log(`Cooling down ${INTER_SESSION_COOLDOWN_MS / 1000}s before next session...`);
          await sleep(INTER_SESSION_COOLDOWN_MS);
        } catch {
          log("Auto-commit failed. Reverting to preserve consistency.");
          resetWorkspace();
          if (preRunState) writeState(JSON.parse(preRunState));
          consecutiveFailures++;
        }
      } else {
        log("State updated but git is dirty — commit was skipped. Reverting.");
        resetWorkspace();
        if (preRunState) writeState(JSON.parse(preRunState));
        consecutiveFailures++;
      }
    }

    // ── G: Exited cleanly but state was not touched ──────────────────────────
    else if (result.code === 0 && !stateChanged) {
      log("Claude exited without updating state. Session stalled or hallucinated.");
      consecutiveFailures++;
    }

    // ── H: Unknown non-zero exit ─────────────────────────────────────────────
    else {
      log(`Unknown error (exit code ${result.code}). Reverting workspace.`);
      resetWorkspace();
      if (preRunState) writeState(JSON.parse(preRunState));
      consecutiveFailures++;
    }

    // ── Circuit breaker ──────────────────────────────────────────────────────
    if (!isComplete && consecutiveFailures >= MAX_CONSECUTIVE_FAILURES) {
      log(`CIRCUIT BREAKER: ${MAX_CONSECUTIVE_FAILURES} consecutive failures.`);
      log(`Cooling down ${CIRCUIT_BREAKER_SLEEP_MS / 60000} min before resuming...`);
      await sleep(CIRCUIT_BREAKER_SLEEP_MS);
      consecutiveFailures = 0;
      log("Circuit breaker cooldown complete. Resuming.");
    }
  }

  log("\nWiring queue runner exited.");
}

// ─── Graceful shutdown ────────────────────────────────────────────────────────

process.on("SIGINT",  () => { log("SIGINT received - shutting down.");  process.exit(0); });
process.on("SIGTERM", () => { log("SIGTERM received - shutting down."); process.exit(0); });

// ─── Boot ─────────────────────────────────────────────────────────────────────

runWiringQueue();
