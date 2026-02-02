---
name: Feature request
about: Suggest an idea for the Interval Arithmetic library
title: '[FEATURE] '
labels: enhancement
assignees: ''
---

## Is your feature request related to a problem?
A clear description of what the problem is. Ex. I'm always frustrated when [...]

## Describe the solution you'd like
A clear description of what you want to happen.

## Describe alternatives you've considered
Other solutions or features you've considered.

## Additional context
Add any other context, code examples, or mathematical references about the feature request here.
```

## What This Does

Once these templates are in place:
- When someone clicks "New Issue" in your repo
- They'll see options: "Bug report" or "Feature request"
- The template pre-fills the issue with the structure
- Makes it much easier for people to give you useful information

## You'll Get Email Like This:
```
[yourusername/interval] New issue: [BUG] Division by zero interval returns NaN instead of NaI

John Doe opened issue #1:

Describe the bug:
When dividing by an interval containing zero, I get NaN instead of NaI.

To Reproduce:
const a = new Interval(1, 2);
const b = new Interval(-1, 1);
const result = Interval.div(a, b);
...
