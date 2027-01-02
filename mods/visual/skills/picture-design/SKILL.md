---
name: picture-design
description: Open before your first diagram, chart or table drawn with the visual mod's show, and before changing the project's palette or picture recipes: whether to draw, which component fits, how to make it readable, what to write beside it.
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

## Charts

Rules of the host's `dataviz` skill that are yours to apply:

- One number is a `Metric`, not a one-bar chart or a two-slice pie; a share of a target is a `Progress`.
- More than seven classes that carry meaning: a `Table`, or a `Table` beside the chart.
- Two measures on different scales: two charts, or both as an index to 100 at the first point; never one axis for both.
- No more series than palette colours (eight, or as many as the project's theme has): fold the rest into an "other" series or a second chart rather than repeat colours.
- A pie only for a few shares that differ visibly; close values read better as a `BarChart` sorted by value.
- When the point is one series or one number, show that one, not every series.

## Readable

The best move is usually deletion.

- Every node is one distinct idea; two nodes that always travel together are one node.
- Drop an edge another path already implies (a→c beside a→b→c) or a `Group` already expresses, and a label the tone or the shape already says.
- One or two focal elements in `active`; the rest keep `normal` or the tone of their state (`done`, `muted`, `error`).
- Tone is state, not decoration: `done`, `active`, `error`, `muted`.
- Shape is the kind of node: `cylinder` a store, `cloud` an outside system, `diamond` a decision, `round` a start, an end or a state, `box` the rest.
- Labels are a few words, an edge label at most 24 characters: a longer one crowds the lines. Details go into a `Table` or the card's note, not into nodes.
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

- The result lists errors and warnings, `over-budget` and `hard-to-read` too: fix them with a new call.
- The picture is the answer. Do not retell, introduce or summarise it in text, not even with a line like "the picture above shows ...".
- Write beside it only what it does not carry: a question to the person, a decision they must make, what you did.

## Project

**Recipes.** `.session-view/recipes.md` in the project root says how this project draws its recurring content. Read it before your first picture in a project when it exists; for the project's content a recipe wins over the table above. When the person settles how to draw such content (asks for another kind, approves a composition), add a recipe: a `##` heading naming the content, then the component, the composition, the `views` and a short sample description. Keep each recipe a few lines and the file short: it is read into context.

**Theme.** `.session-view/theme.json` sets the series palette every picture of the project is drawn with: `{"palette": {"light": ["#257de0", "#f47230"], "dark": ["#338ced", "#e76624"]}}`, 1 to 8 `#rrggbb` colours in series order, `dark[i]` replacing `light[i]` in a dark theme. Write it when the person asks, or from colours the project already has (a brand, design tokens). The mod checks each palette as `dataviz` does: the lightness band, the chroma floor, and neighbours under colour blindness and under normal vision. After writing it, check with a picture: the `theme` block of the result says what the mod took. Fix a warning (a colour, or the order of the slots) unless the person chose to keep it. Delete the file to return to the mod's palette.

## Not here

The layout of the session page is designed with the `session_view` op `help`, not with this skill.

Adapted from the diagram-design skill by Cathryn Lavery (MIT License): https://github.com/cathrynlavery/diagram-design
Chart form and colour rules retold from the dataviz skill built into Claude Code.
