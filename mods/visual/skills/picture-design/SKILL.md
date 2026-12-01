---
name: picture-design
description: Open before your first diagram, chart or table drawn with the visual mod's show: whether to draw at all, which component fits the content and the place, how to make it readable, and what to write beside the picture.
---

# Picture design

How to pick, build and hand over a picture of the `show` tool so that it answers by itself.

## Draw or not

Draw whenever the answer has a visual form: a state, a structure, a process, numbers, a table. Not only when asked: information shown visually reads better. A table goes into `Table`, not into a Markdown table. Text alone is for what has no visual form: a single fact, yes or no, a question, one number in passing; a one-shape picture is a sentence.

## Place

- `chat` (the default): the card stands where you answer.
- `pane`: the person asks to keep the picture aside, or will come back to it while you work.
- A request from the session page: a picture whenever the answer has a visual form; the page shows only pictures, so even a single number is a `Metric`.
- A file for a document: the `export` tool, not `show`.

## Component by content

Pick by what the content is, not by what looks rich. When two kinds fit, follow the dominant axis: time, structure or amount.

| Content | Component | How |
|---|---|---|
| Steps, a pipeline, a process | `Flow` | `right` for a short chain, `down` for a long or branching one |
| Decision logic | `Flow` | `diamond` nodes for decisions, edge labels for the answers |
| Architecture: parts and their connections | `Flow` with `Group` | groups for boundaries; `cylinder` for stores, `cloud` for outside systems |
| States and transitions | `Flow` | `round` nodes, edge labels for the events |
| Dependencies | `Flow` | all arrows one way, from the dependent to what it uses; `dashed` for optional ones |
| Messages between actors over time | `Sequence` | `reply` for answers, `note` for a remark |
| Hierarchy, ownership, decomposition | `Tree` | the tone of an `Item` for its state |
| Amounts compared across categories | `BarChart` | sorted by value unless the categories have their own order |
| A trend over time | `LineChart` | one `Series` per measure; the labels are the time points |
| Shares of a whole | `PieChart` | only for a few parts; with many, a `BarChart` |
| Work over time: phases, tasks, steps with a start and an end | `Gantt` | rows in their order; take the times as the source gives them (commit times, log lines) |
| A few headline numbers | `Metric` in a `Row` | `delta` for the change, `unit` for the unit |
| Movement toward a target | `Progress` | the label says what moves |
| Exact values, attributes, a matrix, before and after | `Table` | the column that matters first; units in the header |
| The state of a plan | `Card` | `Progress` on top, a `Flow` of the stages with tones, a `Table` of what matters per stage |
| Code or configuration | `Code` | the language, for highlighting |
| A choice the person makes | `Choices`, or a `Form` for values | short option texts |

A kind the vocabulary has no component for (Venn, quadrant, Sankey, heatmap) takes the nearest one: usually a `Table`, a `BarChart` or a `Flow`. `Svg` is only for a free drawing no component gives. `Diagram` is only for showing an existing mermaid, dot, d2 or PlantUML text, and it needs an installed program.

When the same data also reads well another way, list that kind in the chart's `views`: the person can switch the picture to it without asking you. A trend also as bars; one series of shares also as a pie; a `Gantt` also as bars of the durations; exact values also as a table. List only kinds the data holds: no pie for several series or for values below 0, no line for one label.

## Readable

The best move is usually deletion.

- Every node is one distinct idea; two nodes that always travel together are one node.
- Drop an edge another path already implies (a→c beside a→b→c) or a `Group` already expresses, and a label the tone or the shape already says.
- One or two focal elements in `active`; the rest keep `normal` or the tone of their state (`done`, `muted`, `error`).
- Tone is state, not decoration: `done`, `active`, `error`, `muted`.
- Shape is the kind of node: `cylinder` a store, `cloud` an outside system, `diamond` a decision, `round` a start, an end or a state, `box` the rest.
- Labels are a few words. Details go into a `Table` or the card's note, not into nodes.
- Label an edge only when the relation is not obvious.
- The title names the subject the reader sees. The card's note carries the source or a caveat; a `Text` with `warn` carries a warning.
- Compose inside a `Card`: headline numbers first, then the diagram, then the details. Never show the same data twice.

## Size

The tool's description gives each diagram's readable size. Above it, split into an overview and a detail: two `show` calls, or a `Card` with two diagrams. A long table keeps only the rows that matter, and the card's note says what was left out. Two clear pictures beat one dense picture.

## Avoid

- Identical nodes with no hierarchy.
- An accent on every "important" node: it erases the signal.
- Color as decoration.
- A diagram where a `Table` reads better.
- A Markdown table where a `Table` can stand.
- Facts hidden behind interaction: the picture carries every fact without a click.
- Retelling the picture in text.

## Before the call

- Is this the right kind for the content? Would a `Table` read better than a diagram?
- Can a node, an edge or a label go? Can two nodes merge?
- At most two accents?
- Within the readable size?
- Does the title name the subject?
- Is the `alt` input of `show` left out? The mod writes the text alternative from your description, with its data; your `alt` would replace all of it.

## After the call

- The result lists errors and warnings, `over-budget` too: fix them with a new call.
- The picture is the answer. Do not retell, introduce or summarise it in text, not even with a line like "the picture above shows ...".
- Write beside it only what it does not carry: a question to the person, a decision they must make, what you did.

## Not here

The layout of the session page is designed with the `session_view` op `help`, not with this skill.

Adapted from the diagram-design skill by Cathryn Lavery (MIT License): https://github.com/cathrynlavery/diagram-design
