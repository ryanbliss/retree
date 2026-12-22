---
"@retreejs/react-eslint-plugin": patch
---

`no-unobserved-react-read` uses less memory and time on large apps, without losing reports.

It no longer infers the type of every `.map`, `.filter` or `.find` receiver, only those a report depends on. The `ReactiveNode` lookup and the coverage checks no longer grow quadratically. The TypeScript preset also skips `.d.ts` files, and the README explains how to load a smaller TypeScript program.

Fixes false reports on nodes typed as an instantiated generic `ReactiveNode` subclass, such as `ValueNode<string>`.

Hooks called on a child of a `ReactiveNode` now count towards the parent's observations, so `useTree(parent)` covers reads through `useNode(parent.node.owner)`. An empty `const [] = useRaw(node)` no longer crashes the rule.
