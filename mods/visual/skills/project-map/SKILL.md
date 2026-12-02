---
name: project-map
description: Open when the visual mod says the project has no map, or when asked to make or update .session-view/map.json: which objects and links to put in the project map, how to bind them to files, how to check it and keep it current.
---

# Project map

The session page of the visual mod shows where the work goes: the objects of the project the agents read and change. The objects come from the project map, a file in the repository that outlives sessions. Without it the page can only list the folders you touch. This skill says how to make that file and keep it true.

## When

- The mod tells you the project has no map (a line in a tool result, once per session, only while the page is open): make it now as a short side step, then go back to the task.
- The person asks for a map, or for a change of it.
- You add, move, rename or delete a module or a document set the map names: fix the map in the same change.

Do not make a map when `.session-view/map.json` exists, even with an empty `objects` list: an empty map is how a project says it wants none. When the mod's hint asks for the map, do not ask the person first; tell them in one line afterwards that you added the file, and that an empty `objects` list turns the map off.

## The file

`.session-view/map.json` in the project root, committed with the project:

```json
{
  "version": 1,
  "objects": [
    { "id": "api", "name": "HTTP API", "kind": "component", "about": "Routes and request handlers", "bind": ["src/api/**"] },
    { "id": "api.auth", "name": "Authentication", "kind": "module", "about": "Sessions, tokens, password reset", "bind": ["src/api/auth/**", "id:SP_AUTH"] }
  ],
  "links": [
    { "from": "api.auth", "to": "api", "kind": "partOf" },
    { "from": "api", "to": "db", "kind": "uses" }
  ]
}
```

- `id`: lower-case letters, digits, `.` and `-`, at most 40 characters, starting with a letter or a digit. Give a child its parent's id as a prefix (`api.auth`): ids stay readable in a diff.
- `name` (at most 60 characters) and `about` (at most 200): written for a person outside the task, in the language of the project's documents. A name is what the thing is, not its path: "Authentication", not "auth dir". `about` is one plain sentence on what it holds or does.
- `kind`: `component` (a deployable or loadable unit: an app, a service, a plugin), `module` (a part of the code inside one), `document` (specs, guides, plans), `entity` (a thing of the domain: an order, an invoice), `system` (something outside the repository: a database, a third-party API, the host), `other`.
- Limits: 1000 objects, 2000 links, 10 binds per object, 1 MiB.

## What to put in

Survey first: the top-level folders, the build or package manifests, the README and the index of the documents, then one level into each large source folder. `git ls-files | cut -d/ -f1-3 | sort | uniq -c | sort -rn | head -60` shows where the files are.

- **Aim for 15–40 objects.** A map is read at a glance: an object per thing a person would name when explaining the project. Fewer than 10 says little; more than 60 is a file listing.
- **Two levels, three at most.** The top level is the parts a newcomer hears about first (applications, libraries, the documents, the tooling). Under each, its modules: group files by what they do, not one object per file. A folder of 30 small files of one purpose is one object.
- **Every tracked file belongs somewhere.** After the modules, give each top-level object the binds of what is left of its folder. Root files (README, manifests, CI) go to one object for the repository root.
- **Documents by set**, not by file: the specification of one feature, the user guide, the plans.
- **Outside systems** the code talks to (`system`, no bind) when they matter for the picture; skip the standard library and common tooling.
- Leave out generated, vendored and ignored paths: an object bound only to files git ignores counts as bound to nothing.

## Binds

A bind ties files to an object, so a Read or an Edit of a file lights the object on the page.

- A glob relative to the project root: `*` matches inside one path segment, `**` any number of folders, `?` one character. `src/api/**` takes the whole folder; `src/api/*` only its own files; `src/*.config.js` a pattern.
- `id:<ID>`: a document that holds the anchor `{#<ID>}` or `{#<ID>_…}` under `docs/` — for projects whose documents carry traceable ids.
- A file may match several objects (a parent's `src/**` and a child's `src/api/**`): every one of them is lit. Prefer binds that do not overlap between siblings; give the parent only what its children do not take.
- An object without binds is shown only when you name it with the focus operation, or when the plan or one of your notes mentions its name.

## Links

- `partOf`, from the part to the whole, is the structure: the page draws the tree and the tiles from it. One `partOf` per object; no circles.
- `uses` and `dependsOn`, from the one that depends to the one it depends on; `creates` from a producer to what it produces; `refines` from the detailed thing to the general one (code to its specification, a plan to its concept).
- Link what a person would draw as an arrow: 1–3 links per object. A link between two modules of one parent is worth more than a link every module has to the same utility.

## Check

1. Write the file, then call `session_view` with `{"op": "map"}` and nothing else. The answer counts the objects of the project map; `MAP_INVALID` names what is wrong with the file; a line `no file matches the binds of …` lists the objects whose binds found nothing — fix the globs. The mod compares binds with git's file list: in a folder without git, or with a list too long for it to read, that line never comes, so check the globs yourself.
2. See what is left outside: `git ls-files -co --exclude-standard` lists the files a bind can match. Single unbound files are not an error; a whole folder no bind takes is an object you forgot.

## Keeping it

- The map changes with the structure, not with every file: a new module, a moved folder, a renamed document set. Do it in the same commit.
- Objects of one task only (a temporary script, a domain entity you reason about) do not belong in the file: declare them with `session_view` op `map` (`objects`, `links`) — the task map lives in the session and may link to project objects by id.
- Work with no file to show for it (a design question, an outside system): `session_view` op `focus` with the object's id or name.

## On the page

The block "Project map" has three views the person switches: a tree of the structure (the default), tiles, and a graph of the links. The tree and the tiles open the groups the session touched and fold the rest into one line each, so a large map stays short; the graph shows only the touched objects and the links between them. A click on a touched object opens its card: the explanation, the binds, who read and changed it. Names and explanations are what the presentation mode shows to an audience — one more reason to write them for a person outside the task.
