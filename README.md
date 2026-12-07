# archi.notes

Illustrated engineering notes, drawn clearly. Dark "blueprint" theme, Markdown lessons, React-rendered diagrams.
Built with **Astro + React**. First course: **System Design**.

```bash
npm install
npm run dev      # http://localhost:4321
npm run build
```

## Add a lesson

Create `src/content/courses/<course>/<lesson-slug>.md`. The slug must match an entry in that course's `outline.json`
(that file decides the chapter and the order; lessons without a note show as "soon").

```md
---
title: Availability
summary: One-sentence hook shown under the title.
readTime: 9
tags: [non-functional]
---
```

### Callouts

```md
> [!tldr]      > [!analogy]     > [!tip]     > [!note]     > [!warn]     > [!example]
```

### Diagrams

A fenced `diagram` block. Tiers flow left→right (or top→bottom with `layout: col`); `;` puts nodes in the same tier.
A node is `Name|subtitle|role`. Roles keep the same colour in every lesson:
`client` slate · `network` blue · `traffic` green · `compute` violet · `cache` orange · `storage` rose · `queue` yellow · `down` dashed grey.

````md
```diagram
caption: Fig 1 — what the figure shows
tier: Clients|browsers|client
step: 1 request
tier: Load balancer|one address|traffic
step: 2 pick
tier: Server A|healthy|compute ; Server B|healthy|compute
```
````

## Add a course

1. Make `src/content/courses/<new-course>/` with `course.json` (title, number, tagline, stages) and `outline.json` (chapters → lessons).
2. Drop `.md` lessons in it. No code changes: it appears on the home page, the library and the sidebar.
