# `@retreejs/react-eslint-plugin`

Type-aware ESLint rules for Retree React applications. This package is an
early feasibility implementation published on npm.

## Install

```bash
npm install --save-dev @retreejs/react-eslint-plugin
```

Running `npm create @retreejs@latest` in an existing React + ESLint +
TypeScript project also offers this package by default and can update a
recognizable `eslint.config.mjs` automatically.

## `no-unobserved-react-read`

Detects render-time reads that cross beyond the node observed by `useNode` or
the default mode of `useRaw`:

```tsx
const state = useNode(project);
return <span>{state.owner.name}</span>;
//                         ^ owner is not observed
```

Observe the child, select the value, or deliberately subscribe to the subtree:

```tsx
const state = useNode(project);
const owner = useNode(state.owner);
return <span>{owner.name}</span>;
```

## Setup

The TypeScript preset is a complete flat-config array: it selects TypeScript
and TSX files, configures typed parsing, registers the plugin, and enables the
rule as an error.

```js
import { defineConfig } from "eslint/config";
import retree from "@retreejs/react-eslint-plugin/typescript";

export default defineConfig([
    // ...other configs
    ...retree,
]);
```

Declaration, spec, and test files are excluded from this preset. Import the
default export from `@retreejs/react-eslint-plugin` when you need to register the plugin in a
custom typed configuration instead. The rule requires TypeScript parser
services even when configured manually; `.js` and `.jsx` source files are not
supported by the convenience preset yet.

## Large apps

The rule is type-aware, so TypeScript loads every file your `tsconfig.json`
includes and everything those files import, including declarations in
`node_modules`. ESLint `ignores` only choose which files are linted. They don't
shrink that program.

If linting a large app runs out of memory, give ESLint a tsconfig whose
`include` matches only the files you lint:

```json
{
    "extends": "./tsconfig.json",
    "include": ["src/**/*.tsx", "src/**/*.d.ts"]
}
```

Save it as `tsconfig.eslint.json` and point the preset at it:

```js
...retree.map((config) => ({
    ...config,
    files: ["src/**/*.tsx"],
    languageOptions: {
        ...config.languageOptions,
        parserOptions: {
            project: "./tsconfig.eslint.json",
            tsconfigRootDir: import.meta.dirname,
        },
    },
})),
```

Imported files still load, so types resolve as before. Keep any global `.d.ts`
files in `include`. If you call Retree hooks from `.ts` files, add those files
to both `files` and `include`.

Two settings can cut more:

-   **Monorepos:** build `.d.ts` files for your workspace packages and point
    `compilerOptions.paths` in the lint tsconfig at them. Declarations take less
    memory than source. They also drop decorators, so the rule may report
    decorated members of classes that don't extend `ReactiveNode`.
-   **JSDoc:** add `jsDocParsingMode: "none"` to `parserOptions`. Skip this if
    other rules on these files read JSDoc, such as
    `@typescript-eslint/no-deprecated`.

To leave out an imported folder such as generated backend types, put a stub like
`api.lint.d.ts` next to `api.d.ts` and set
`"moduleSuffixes": [".lint", ""]` in the lint tsconfig's `compilerOptions`. If
`include` matches the original file, add it to `exclude`.
Values typed as `any` by a stub are skipped by the rule, so it can miss reads.

## Coverage

The first implementation covers direct Retree hooks, local aliases and
destructuring, array render callbacks, JSX, hook dependency arrays, and paired
direct-child `useRaw` conversions. It deliberately skips uncertain values and
does not yet summarize `ReactiveNode.dependencies`, decorators, getters, or
methods. Map/Set provenance, `Object.*`/`JSON.stringify`/`structuredClone`
whole-value consumers, same-file custom-hook return summaries, and nested named
components that close over an outer component's hook result are also deferred.
