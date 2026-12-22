import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as parser from "@typescript-eslint/parser";
import { RuleTester } from "@typescript-eslint/rule-tester";
import { Linter } from "eslint";
import { afterAll, describe, expect, it, vi } from "vitest";
import { noUnobservedReactRead } from "./no-unobserved-react-read.js";

RuleTester.afterAll = afterAll;
RuleTester.describe = describe;
RuleTester.it = it;
RuleTester.itOnly = it.only;
RuleTester.itSkip = it.skip;

const packageDirectory = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    "../.."
);
const fixtureFile = path.join(packageDirectory, "tests/fixture.tsx");
const wrapperFile = path.join(packageDirectory, "tests/wrapper.ts");

const ruleTester = new RuleTester({
    defaultFilenames: {
        ts: fixtureFile,
        tsx: fixtureFile,
    },
    languageOptions: {
        parser,
        parserOptions: {
            projectService: true,
            tsconfigRootDir: packageDirectory,
        },
    },
});

const types = `
interface Team { name: string }
interface Owner { name: string; team: Team }
interface Task { id: string; title: string }
interface Project { title: string; owner: Owner; tasks: Task[] }
`;

ruleTester.run("no-unobserved-react-read", noUnobservedReactRead, {
    valid: [
        {
            name: "allows direct fields owned by a useNode observation",
            code: `
                import { useNode } from "@retreejs/react";
                ${types}
                function ProjectTitle({ project }: { project: Project }) {
                    const state = useNode(project);
                    return <span>{state.title}</span>;
                }
            `,
        },
        {
            name: "allows a separately observed child node",
            code: `
                import { useNode } from "@retreejs/react";
                ${types}
                function ProjectOwner({ project }: { project: Project }) {
                    const state = useNode(project);
                    const owner = useNode(state.owner);
                    return <span>{owner.name}</span>;
                }
            `,
        },
        {
            name: "allows descendant reads under useTree",
            code: `
                import { useTree } from "@retreejs/react";
                ${types}
                function ProjectOwner({ project }: { project: Project }) {
                    const state = useTree(project);
                    return <span>{state.owner.team.name}</span>;
                }
            `,
        },
        {
            name: "suppresses ReactiveNode dependency paths until forwarding summaries are implemented",
            code: `
                import { ReactiveNode } from "@retreejs/core";
                import { useNode } from "@retreejs/react";
                ${types}
                class ProjectNode extends ReactiveNode {
                    owner: Owner = { name: "Ada", team: { name: "Core" } };
                    get dependencies() { return [this.owner]; }
                }
                function ProjectOwner({ project }: { project: ProjectNode }) {
                    const state = useNode(project);
                    return <span>{state.owner.name}</span>;
                }
            `,
        },
        {
            name: "recognizes an imported ReactiveNode subtype through its canonical base export",
            code: `
                import { useNode } from "@retreejs/react";
                import { WrappedProjectNode } from "./wrapper.js";
                function ProjectOwner({ project }: { project: WrappedProjectNode }) {
                    const state = useNode(project);
                    return <span>{state.owner.name}</span>;
                }
            `,
        },
        {
            name: "recognizes an instantiated generic ReactiveNode subtype",
            code: `
                import { ReactiveNode } from "@retreejs/core";
                import { useNode } from "@retreejs/react";
                ${types}
                class ValueNode<T> extends ReactiveNode {
                    owner: Owner = { name: "Ada", team: { name: "Core" } };
                    constructor(public value: T) { super(); }
                    get dependencies() { return [this.owner]; }
                }
                function ValueOwner({ node }: { node: ValueNode<string> }) {
                    const state = useNode(node);
                    return <span>{state.owner.name}</span>;
                }
            `,
        },
        {
            name: "links hooks on ReactiveNode children to outer observations",
            code: `
                import { ReactiveNode } from "@retreejs/core";
                import { useNode, useTree } from "@retreejs/react";
                ${types}
                class ValueNode<T> extends ReactiveNode {
                    owner: Owner = { name: "Ada", team: { name: "Core" } };
                    constructor(public value: T) { super(); }
                    get dependencies() { return []; }
                }
                function Sibling({ node }: { node: ValueNode<string> }) {
                    const state = useNode(node);
                    const child = state.owner;
                    const owner = useNode(child);
                    useNode(state.owner.team);
                    return <span>{owner.team.name}</span>;
                }
                function Tree({ parent }: { parent: { node: ValueNode<string> } }) {
                    const root = useTree(parent);
                    const owner = useNode(root.node.owner);
                    return <span>{owner.team.name}</span>;
                }
            `,
        },
        {
            name: "accepts an empty useRaw tuple pattern",
            code: `
                import { useRaw } from "@retreejs/react";
                ${types}
                function Empty({ project }: { project: Project }) {
                    const [] = useRaw(project);
                    return null;
                }
            `,
        },
        {
            name: "recognizes ReactiveNode through a re-export barrel",
            code: `
                import { ReactiveNode } from "./core-barrel.js";
                import { useNode } from "@retreejs/react";
                class ProjectNode extends ReactiveNode {
                    owner = { name: "Ada" };
                    get dependencies() { return [this.owner]; }
                }
                function ProjectOwner({ project }: { project: ProjectNode }) {
                    const state = useNode(project);
                    return <span>{state.owner.name}</span>;
                }
            `,
        },
        {
            name: "recognizes a direct ReactiveNode type through a re-export barrel",
            code: `
                import { ReactiveNode } from "./core-barrel.js";
                import { useNode } from "@retreejs/react";
                function DependencyCount({ node }: { node: ReactiveNode }) {
                    const state = useNode(node);
                    return <span>{state.dependencies.length}</span>;
                }
            `,
        },
        {
            name: "resolves aliased and namespace Retree imports",
            code: `
                import { useNode as observe } from "@retreejs/react";
                import * as RetreeReact from "@retreejs/react";
                ${types}
                function ProjectTitle({ project }: { project: Project }) {
                    const state = observe(project);
                    const owner = RetreeReact.useNode(state.owner);
                    return <span>{owner.name}</span>;
                }
            `,
        },
        {
            name: "ignores unrelated same-named functions",
            code: `
                ${types}
                function useNode<T>(value: T): T { return value; }
                function ProjectOwner({ project }: { project: Project }) {
                    const state = useNode(project);
                    return <span>{state.owner.name}</span>;
                }
            `,
        },
        {
            name: "does not inspect deferred callbacks",
            code: `
                import { useNode } from "@retreejs/react";
                import { useEffect } from "react";
                ${types}
                function ProjectOwner({ project }: { project: Project }) {
                    const state = useNode(project);
                    useEffect(() => console.log(state.owner.name), []);
                    return <button onClick={() => console.log(state.owner.name)}>Read</button>;
                }
            `,
        },
        {
            name: "does not inspect callbacks passed to an array-named method of another type",
            code: `
                import { useNode } from "@retreejs/react";
                ${types}
                declare const scheduler: { map(callback: () => void): void };
                function ProjectOwner({ project }: { project: Project }) {
                    const state = useNode(project);
                    scheduler.map(() => {
                        console.log(state.owner.name);
                    });
                    return <span>{state.title}</span>;
                }
            `,
        },
        {
            name: "allows node references transferred to child components",
            code: `
                import { useNode } from "@retreejs/react";
                ${types}
                declare function OwnerView(props: { owner: Owner }): JSX.Element;
                function ProjectOwner({ project }: { project: Project }) {
                    const state = useNode(project);
                    return <OwnerView owner={state.owner} />;
                }
            `,
        },
        {
            name: "exempts JSX keys by default",
            code: `
                import { useNode } from "@retreejs/react";
                ${types}
                function TaskList({ project }: { project: Project }) {
                    const tasks = useNode(project.tasks);
                    return tasks.map((task) => <span key={task.id}>Task</span>);
                }
            `,
        },
        {
            name: "allows tree-mode useRaw descendant reads",
            code: `
                import { useRaw } from "@retreejs/react";
                ${types}
                function ProjectOwner({ project }: { project: Project }) {
                    const [raw] = useRaw(project, { listenerType: "treeChanged" });
                    return <span>{raw.owner.team.name}</span>;
                }
            `,
        },
        {
            name: "allows direct-child toManaged conversion with a child observation",
            code: `
                import { useNode, useRaw } from "@retreejs/react";
                ${types}
                function ProjectOwner({ project }: { project: Project }) {
                    const [raw, toManaged] = useRaw(project);
                    const owner = useNode(toManaged(raw.owner)!);
                    return <span>{owner.name}</span>;
                }
            `,
        },
        {
            name: "supports a configured file hook by resolved import identity",
            code: `
                import { useProjectNode } from "./wrapper.js";
                ${types}
                function ProjectTitle({ project }: { project: Project }) {
                    const state = useProjectNode(project);
                    return <span>{state.title}</span>;
                }
            `,
            options: [
                {
                    additionalHooks: [
                        {
                            file: wrapperFile,
                            export: "useProjectNode",
                            observes: "own",
                        },
                    ],
                },
            ],
        },
        {
            name: "honors configured raw-tree tuple coverage without inventing a converter",
            code: `
                import { useProjectRaw } from "./wrapper.js";
                ${types}
                function ProjectOwner({ project }: { project: Project }) {
                    const [raw] = useProjectRaw(project);
                    return <span>{raw.owner.team.name}</span>;
                }
            `,
            options: [
                {
                    additionalHooks: [
                        {
                            file: wrapperFile,
                            export: "useProjectRaw",
                            observes: "raw-tree",
                            result: "tuple-first",
                        },
                    ],
                },
            ],
        },
    ],
    invalid: [
        {
            name: "does not confuse an application dependencies field with ReactiveNode semantics",
            code: `
                import { Retree } from "@retreejs/core";
                import { useNode } from "@retreejs/react";
                ${types}
                interface ProjectManifest extends Project {
                    dependencies: string[];
                }
                function ProjectOwner({ project }: { project: ProjectManifest }) {
                    const state = useNode(project);
                    return <span>{state.owner.name}</span>;
                }
            `,
            errors: [{ messageId: "unobservedNodeRead" }],
        },
        {
            name: "does not structurally classify a ReactiveNode-shaped application type",
            code: `
                import { Retree } from "@retreejs/core";
                import { useNode } from "@retreejs/react";
                ${types}
                interface ApplicationNode extends Project {
                    dependencies: unknown[];
                    dependency(value: unknown): unknown;
                    onChanged(): void;
                }
                function ProjectOwner({ project }: { project: ApplicationNode }) {
                    const state = useNode(project);
                    return <span>{state.owner.name}</span>;
                }
            `,
            errors: [{ messageId: "unobservedNodeRead" }],
        },
        {
            name: "reports an unresolved export for an encountered configured target",
            code: `
                import { useNode } from "@retreejs/react";
                ${types}
                function ProjectTitle({ project }: { project: Project }) {
                    const state = useNode(project);
                    return <span>{state.title}</span>;
                }
            `,
            options: [
                {
                    additionalHooks: [
                        {
                            package: "@retreejs/react",
                            export: "missingHook",
                            observes: "own",
                        },
                    ],
                },
            ],
            errors: [{ messageId: "invalidAdditionalHook" }],
        },
        {
            name: "reports the motivating nested read",
            code: `
                import { useNode } from "@retreejs/react";
                ${types}
                function ProjectOwner({ project }: { project: Project }) {
                    const state = useNode(project);
                    return <span>{state.owner.name}</span>;
                }
            `,
            errors: [
                {
                    messageId: "unobservedNodeRead",
                    data: {
                        observedPath: "project",
                        observingHook: "useNode",
                        ownerPath: "state.owner",
                        readPath: "state.owner.name",
                    },
                },
            ],
        },
        {
            name: "tracks local object aliases",
            code: `
                import { useNode } from "@retreejs/react";
                ${types}
                function ProjectOwner({ project }: { project: Project }) {
                    const state = useNode(project);
                    const owner = state.owner;
                    return <span>{owner.name}</span>;
                }
            `,
            errors: [{ messageId: "unobservedNodeRead" }],
        },
        {
            name: "tracks object destructuring",
            code: `
                import { useNode } from "@retreejs/react";
                ${types}
                function ProjectOwner({ project }: { project: Project }) {
                    const state = useNode(project);
                    const { owner } = state;
                    const { name } = owner;
                    return <span>{name}</span>;
                }
            `,
            errors: [{ messageId: "unobservedNodeRead" }],
        },
        {
            name: "tracks optional member chains",
            code: `
                import { useNode } from "@retreejs/react";
                ${types}
                function ProjectOwner({ project }: { project: Project }) {
                    const state = useNode(project);
                    return <span>{state.owner?.name}</span>;
                }
            `,
            errors: [{ messageId: "unobservedNodeRead" }],
        },
        {
            name: "reports an unobserved intermediate owner",
            code: `
                import { useNode } from "@retreejs/react";
                ${types}
                function TeamName({ project }: { project: Project }) {
                    const state = useNode(project);
                    const team = useNode(state.owner.team);
                    return <span>{team.name}</span>;
                }
            `,
            errors: [{ messageId: "unobservedNodeRead" }],
        },
        {
            name: "tracks array callback element provenance",
            code: `
                import { useNode } from "@retreejs/react";
                ${types}
                function TaskList({ project }: { project: Project }) {
                    const tasks = useNode(project.tasks);
                    return tasks.map((task) => <span>{task.title}</span>);
                }
            `,
            errors: [{ messageId: "unobservedNodeRead" }],
        },
        {
            name: "ignores writes and hook calls in callbacks of a non-array receiver",
            code: `
                import { useNode } from "@retreejs/react";
                ${types}
                declare const scheduler: { forEach(callback: () => void): void };
                function ProjectOwner({ project }: { project: Project }) {
                    const state = useNode(project);
                    let owner = state.owner;
                    scheduler.forEach(() => {
                        owner = useNode(state.owner);
                    });
                    return <span>{owner.name}</span>;
                }
            `,
            errors: [{ messageId: "unobservedNodeRead" }],
        },
        {
            name: "finds the longest observed ancestor among sibling observations",
            code: `
                import { useNode, useTree } from "@retreejs/react";
                ${types}
                function ProjectTeam({ project }: { project: Project }) {
                    const state = useNode(project);
                    useTree(state.tasks);
                    const owner = useNode(state.owner);
                    return <span>{state.tasks[0]?.id}{owner.team.name}</span>;
                }
            `,
            errors: [
                {
                    messageId: "unobservedNodeRead",
                    data: {
                        observedPath: "state.owner",
                        observingHook: "useNode",
                        ownerPath: "owner.team",
                        readPath: "owner.team.name",
                    },
                },
            ],
        },
        {
            name: "checks a component declared inside a non-array callback",
            code: `
                import { useNode } from "@retreejs/react";
                ${types}
                declare const registry: { map(callback: () => void): void };
                function Registry({ project }: { project: Project }) {
                    const state = useNode(project);
                    registry.map(() => {
                        const ProjectOwner = () => {
                            const inner = useNode(project);
                            return <span>{inner.owner.name}</span>;
                        };
                    });
                    return <span>{state.title}</span>;
                }
            `,
            errors: [{ messageId: "unobservedNodeRead" }],
        },
        {
            name: "reports past an observed ReactiveNode child",
            code: `
                import { ReactiveNode } from "@retreejs/core";
                import { useNode } from "@retreejs/react";
                ${types}
                class ProjectNode extends ReactiveNode {
                    owner: Owner = { name: "Ada", team: { name: "Core" } };
                    get dependencies() { return []; }
                }
                function ProjectTeam({ project }: { project: ProjectNode }) {
                    const state = useNode(project);
                    const owner = useNode(state.owner);
                    return <span>{owner.team.name}</span>;
                }
            `,
            errors: [{ messageId: "unobservedNodeRead" }],
        },
        {
            name: "checks for-of collection reads",
            code: `
                import { useNode } from "@retreejs/react";
                ${types}
                function TaskList({ project }: { project: Project }) {
                    const state = useNode(project);
                    const rows = [];
                    for (const task of state.tasks) {
                        rows.push(<span key={task.id}>Task</span>);
                    }
                    return rows;
                }
            `,
            errors: [{ messageId: "unobservedNodeRead" }],
        },
        {
            name: "checks shallow spread reads of child nodes",
            code: `
                import { useNode } from "@retreejs/react";
                ${types}
                function ProjectOwner({ project }: { project: Project }) {
                    const state = useNode(project);
                    return <pre>{JSON.stringify({ ...state.owner })}</pre>;
                }
            `,
            errors: [{ messageId: "unobservedNodeRead" }],
        },
        {
            name: "reports useRaw direct-child content with the safe conversion message",
            code: `
                import { useRaw } from "@retreejs/react";
                ${types}
                function ProjectOwner({ project }: { project: Project }) {
                    const [raw] = useRaw(project);
                    return <span>{raw.owner.name}</span>;
                }
            `,
            errors: [
                {
                    messageId: "unobservedDirectRawChildRead",
                    data: {
                        observedPath: "project",
                        rawOwnerPath: "raw.owner",
                        readPath: "raw.owner.name",
                    },
                },
            ],
        },
        {
            name: "does not treat a deep non-null toManaged call as a managed origin",
            code: `
                import { useNode, useRaw } from "@retreejs/react";
                ${types}
                function TeamName({ project }: { project: Project }) {
                    const [raw, toManaged] = useRaw(project);
                    const team = useNode(toManaged(raw.owner.team)!);
                    return <span>{team.name}</span>;
                }
            `,
            errors: [{ messageId: "unobservedDirectRawChildRead" }],
        },
        {
            name: "checks useMemo initializers",
            code: `
                import { useNode } from "@retreejs/react";
                import { useMemo } from "react";
                ${types}
                function ProjectOwner({ project }: { project: Project }) {
                    const state = useNode(project);
                    return useMemo(() => state.owner.name, [state]);
                }
            `,
            errors: [{ messageId: "unobservedNodeRead" }],
        },
        {
            name: "checks deferred hook dependency arrays",
            code: `
                import { useNode } from "@retreejs/react";
                import { useEffect } from "react";
                ${types}
                function ProjectOwner({ project }: { project: Project }) {
                    const state = useNode(project);
                    useEffect(() => console.log(state.owner.name), [state.owner.name]);
                    return null;
                }
            `,
            errors: [{ messageId: "unobservedNodeRead" }],
        },
        {
            name: "checks JSX keys when configured",
            code: `
                import { useNode } from "@retreejs/react";
                ${types}
                function TaskList({ project }: { project: Project }) {
                    const tasks = useNode(project.tasks);
                    return tasks.map((task) => <span key={task.id}>Task</span>);
                }
            `,
            options: [{ checkJsxKeys: true }],
            errors: [{ messageId: "unobservedNodeRead" }],
        },
    ],
});

describe("no-unobserved-react-read configuration", () => {
    function verifyWithOptions(
        options: Record<string, unknown>
    ): Linter.LintMessage[] {
        const linter = new Linter({ configType: "flat" });
        return linter.verify(
            "export {};",
            [
                {
                    files: ["**/*.ts"],
                    plugins: {
                        "@retreejs": {
                            rules: {
                                "no-unobserved-react-read":
                                    noUnobservedReactRead,
                            },
                        },
                    },
                    rules: {
                        "@retreejs/no-unobserved-react-read": [
                            "error",
                            options,
                        ],
                    },
                },
            ],
            { filename: "fixture.ts" }
        );
    }

    it("rejects a relative baseDirectory with a pinpointed error", () => {
        expect(() => verifyWithOptions({ baseDirectory: "." })).toThrow(
            '@retreejs/no-unobserved-react-read: baseDirectory must be absolute; received ".".'
        );
    });

    it("rejects each relative file target without baseDirectory", () => {
        expect(() =>
            verifyWithOptions({
                additionalHooks: [
                    {
                        file: "src/state.ts",
                        export: "useProjectNode",
                        observes: "own",
                    },
                ],
            })
        ).toThrow(
            '@retreejs/no-unobserved-react-read: additionalHooks[0].file is relative ("src/state.ts"), but baseDirectory is not configured. Fix: provide an absolute file path or set baseDirectory to an absolute path.'
        );
    });

    it("does not infer array receivers when no report depends on them", () => {
        const fileName = path.join(
            packageDirectory,
            "tests/array-callback.tsx"
        );
        const program = parser.createProgram(
            path.join(packageDirectory, "tests/tsconfig.json")
        );
        const getTypeAtLocation = vi.spyOn(
            program.getTypeChecker(),
            "getTypeAtLocation"
        );
        const linter = new Linter({ configType: "flat" });
        const messages = linter.verify(
            readFileSync(fileName, "utf8"),
            [
                {
                    files: ["**/*.tsx"],
                    languageOptions: {
                        parser,
                        parserOptions: { programs: [program] },
                    },
                    plugins: {
                        "@retreejs": {
                            rules: {
                                "no-unobserved-react-read":
                                    noUnobservedReactRead,
                            },
                        },
                    },
                    rules: { "@retreejs/no-unobserved-react-read": "error" },
                },
            ],
            { filename: fileName }
        );
        expect(messages).toEqual([]);
        expect(getTypeAtLocation).not.toHaveBeenCalled();
    });

    it("fails clearly when typed parser services are unavailable", () => {
        const linter = new Linter({ configType: "flat" });
        expect(() =>
            linter.verify(
                "export {};",
                [
                    {
                        files: ["**/*.ts"],
                        languageOptions: { parser },
                        plugins: {
                            "@retreejs": {
                                rules: {
                                    "no-unobserved-react-read":
                                        noUnobservedReactRead,
                                },
                            },
                        },
                        rules: {
                            "@retreejs/no-unobserved-react-read": "error",
                        },
                    },
                ],
                { filename: "fixture.ts" }
            )
        ).toThrow(
            "@retreejs/no-unobserved-react-read requires TypeScript parser services. Fix: configure @typescript-eslint/parser with parserOptions.projectService (or parserOptions.project) for every file using this rule."
        );
    });
});
