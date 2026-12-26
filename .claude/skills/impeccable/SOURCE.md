`SKILL.md` and `reference/` are copied unchanged from
https://github.com/pbakaus/impeccable (folder `.claude/skills/impeccable`,
version 4.13.21, commit db524262c0fb5816e768eb54929d5ff7bcd0b143,
Apache-2.0: `LICENSE`, `NOTICE.md`).

Left out on purpose:

- `scripts/`: its launcher downloads a program (the "engine") from GitHub on
  first use. The engine can contact impeccable.style, including for usage data
  and saved reports.
- The hooks in `.claude/settings.json`, which run that engine at session start,
  after each file edit and at the end of each turn.
- The helper agents in `.claude/agents/`.

So every `scripts/impeccable ...` command is unavailable here: the automatic
detector, `live`, `generate`, `shot`, `pin`, `doctor` and saved reports. Do not
install the engine to get them without the owner's approval. Follow "Launcher
unavailable" in `SKILL.md`: read the guides and check pages with the project's
own tools.

To update, replace the files with a newer copy after reading what changed.
