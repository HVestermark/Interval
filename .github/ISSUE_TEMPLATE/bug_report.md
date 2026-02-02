---
name: Bug report
about: Report a bug to help improve the Interval Arithmetic library
title: '[BUG] '
labels: bug
assignees: ''
---

## Describe the bug
A clear and concise description of what the bug is.

## To Reproduce
Steps to reproduce the behavior:
```javascript
// Your code example here
const a = new Interval(3, 4);
const b = new Interval(1, 2);
const result = Interval.add(a, b);
console.log(result.toString());
```

## Expected behavior
What you expected to happen.

**Expected output:**
```
[4, 6]
```

## Actual behavior
What actually happened.

**Actual output:**
```
[4.1, 5.9]
```

## Environment
- **JavaScript Engine:** [e.g., Node.js 18.0, Chrome 120, Firefox 115]
- **Library Version:** [e.g., 1.5.0]
- **Operating System:** [e.g., Windows 11, macOS 14, Linux Ubuntu 22.04]

## Additional context
Add any other context about the problem here (browser console errors, stack traces, etc.)
