---
"@retreejs/react-eslint-plugin": patch
---

`no-unobserved-react-read` uses less memory and time on large apps, with the same reports.

It no longer infers the type of every `.map`, `.filter` or `.find` receiver, only those a report depends on. The `ReactiveNode` lookup and the coverage checks no longer grow quadratically. The TypeScript preset also skips `.d.ts` files, and the README explains how to load a smaller TypeScript program.
