# @retreejs/react-eslint-plugin

## 0.1.2

### Patch Changes

-   2247530: `no-unobserved-react-read` uses less memory and time on large apps, without losing reports.

    It no longer infers the type of every `.map`, `.filter` or `.find` receiver, only those a report depends on. The `ReactiveNode` lookup and the coverage checks no longer grow quadratically. The TypeScript preset also skips `.d.ts` files, and the README explains how to load a smaller TypeScript program.

    Fixes false reports on nodes typed as an instantiated generic `ReactiveNode` subclass, such as `ValueNode<string>`.

    Hooks called on a child of a `ReactiveNode` now count towards the parent's observations, so `useTree(parent)` covers reads through `useNode(parent.node.owner)`. An empty `const [] = useRaw(node)` no longer crashes the rule.

## 0.1.1

### Patch Changes

-   4c62f50: Teach the Retree installer to detect compatible React, ESLint, and TypeScript projects, offer the React observation rule by default, install it as a development dependency, and safely update recognizable `eslint.config.mjs` files with a warning-only fallback for custom configs.

    Document the now-published React ESLint plugin and its TypeScript preset.
