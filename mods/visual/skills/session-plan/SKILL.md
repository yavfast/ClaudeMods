---
name: session-plan
description: Open before your first session_view plan in a session: how to split the work into stages, mark each boundary in the same step as your other records, put a subagent in the right stage, write notes, and finish with no stage open.
---

# Session plan

The visual mod's tool `session_view` keeps your working plan for the task: its stages with their status, work items and short notes. It is your own todo list, and the person sees it on the session page and in the strip above the prompt. The mod measures the rest itself: it counts time, tokens and tool calls into the stage that runs at each moment. So the page is only as true as your marks: a stage still marked running after the work moved on takes the time of the next one.

## Stages

- Declare the plan as soon as you know the steps, with one call: `op plan` with `stages: [{id, title, status?}]`. A task of one or two steps needs no plan.
- A stage is a phase the work goes through. When you follow a process with named phases (a pipeline, a checklist, a workflow skill), its phases are your stages: the same names, the same order. Three to eight stages read well.
- Give each stage a short `id` (`design`, `implement`, `review`) and pass the same `id` in every later call: `stage`, `note`, `item` and `state` take it.
- Work done before the plan goes in with its status: `"done"` for a stage already passed, `"running"` for the one in progress. One stage runs at a time.

## Mark each boundary in the same step

The mark belongs to the step that crosses the boundary, not to a later moment.

- Finishing a stage and starting the next is one call: `op stage` with `stage: "<id>", action: "done", then: "<next id>"`.
- When you record the boundary anywhere else (a task file, a todo list, a line to the person, a phase start record your process asks for), mark it in `session_view` in that same step. That record and the plan are two views of one fact, not a main record and an optional copy.
- A late mark costs: the time and calls of the work in between stay with the stage that was still running. Catching up in one go puts every boundary at that moment: the stages in between have no time of their own, and the page shows them together with the stage that holds the work. Mark as you go; catching up is a repair, not the routine.

## Subagents

- A subagent counts in the stage that runs at its launch: its time, tokens and calls go there. Start the stage first, then launch the subagent for it: `stage: "implement", action: "done", then: "review"`, then the reviewer.
- If you launched it first, mark the stage right after the launch, in the same turn, before any other tool call (other launches and `session_view` calls may come between): the mod moves a subagent still at work into the stage that now runs, and the answer says `moved to <id>: subagent "…"`. After another call or the end of your turn, or once the subagent ended, it stays where it was launched.
- What you did in this turn before a mark while no stage ran (reading before the plan, its subagents too) goes to the first stage the mark ends or starts; the answer says `counted in <id>: …`.
- A subagent keeps its own plan under its node in the agent tree; it never marks the stages of the task's plan for you, and you never mark its stages.

## Which stage is current

- Every answer of `plan`, `stage` and `note` ends with the plan's state line: the stages with their status and the one that runs. Read it before the next mark.
- `op state` shows the whole view, and `stage: "<id>"` one stage in full. Call it when you are not sure where you are: after a context compaction, a long stretch of work, or a resumed session.
- The mod does not remind you of the plan's age; the page shows the person how old your last note is. After a subagent ends or a commit, it may remind you to mark the boundary: do it then, or note the result.

## Going back, changing course

- A check fails and sends you back (a review finding, a failing test): `action: "return"` with `reason` on the stage to redo; it runs again as a new attempt.
- The task itself changes (scope, approach): `op plan` again with the new stages. A kept stage keeps its status and attempts; set one back to `planned` (or `action: "restart"`) with `reason` to redo it.
- A new task in the same session: `op plan` with `new: true`; the earlier task's stages and notes leave the page. Once your plan is finished, the mod asks for a new one beside the person's next request.
- A stage you will not do: `action: "skip"`; one that failed for good: `action: "fail"`.

## Notes and items

- A note (`op note`, up to 300 characters) is a decision, a result or an obstacle: one or two plain sentences a person outside the task understands, with no paths or ids unless the audience needs them. Write it when it happens, on the stage it belongs to.
- An item (`op item`) is a piece of work of the running stage the person may want to follow; close it with `close`.
- Correct your own note with `edit: "<note id>"`, or take it away with `remove: "<note id>"`.

## Finishing

Before your final answer, leave no stage `planned` or `running`: mark the last one `done`, and each stage you did not do `skipped`. The page then shows the task as finished, and its totals stand.

## As a subagent

When your own task has several steps, declare your own plan with `op plan`: it shows under your node, and the main agent sees it. The same rules hold: mark each boundary in the same step, a note for a result, nothing left running at the end. The task's plan belongs to the main agent.
