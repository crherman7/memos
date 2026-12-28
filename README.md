# Factory run logs

- `run/state.json`: the run's state: every stage dispatched, its result, the candidate commit.
- `run/run.err`, `run/run.json`: the runtime's own log and final result.
- `handoff/NN-<stage>/`: what each stage handed the next: `handoff.md`, `meta.json` (worker, model, start and finish times), and evidence (logs, screenshots, probe output).
- `transcripts/foreman.jsonl`: the foreman's session: why it dispatched each stage.
- `transcripts/NN-<stage>.jsonl`: each worker's full Claude Code session: every tool call, command and output. `-subagents/` holds the grill's answerer agents.

Secrets were redacted by pattern before publishing.
