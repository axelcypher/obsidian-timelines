---
weight: 3002
title: Frontmatter Events
icon: data_object
draft: false
---

Example of a Frontmatter event:
```
---
start-date: 2010-06-34
end-date: 2020-01-12
title: A Time Range
description: A note
type: range
color: blue
tags: [timeline, history]
---
```

Large years can be formatted per event with `yearScale`, `yearUnit`, `yearLocale`, `yearPrecision`, and
`yearAbsolute`. Kebab-case keys such as `year-scale` are also accepted. For example:

```yaml
---
start-date: -4560000000
year-scale: 1000000000
year-unit: Mrd
year-locale: de-DE
year-precision: 2
year-absolute: true
---
```

This displays `4,56 Mrd` while preserving `-4560000000` for sorting.

<br></br>

Things to note:
  - `showOnTimeline` is optional: `false` keeps the note off the timeline. If the note also contains HTML events, its frontmatter event is only shown with `showOnTimeline: true`.
  - if a `title` key is not provided, it will use the name of the note by default.
  - `color` supports the same values as the **Node Color (`data-color`)** argument for HTML events.
  - `type` supports the same values as the **Type (`data-type`)** argument for HTML events.
  - `start-date`, `end-date`, and `title` may all be customized to match other installed plugins that use tags such as **FC-Calendar** or **Digital Garden** within settings. It will default to the keys listed but will search in order of specification should the user wish to add values. Multiple values are also accepted when comma-separated. 

You can easily insert a frontmatter event using the Command Palette (`Ctrl + P`) and selecting the command: `Timelines (Revamped): Insert timeline event (frontmatter)`.

Check [HTML Arguments](../04_arguments/02_html_arguments.md) for more information on `type` and `color`.
