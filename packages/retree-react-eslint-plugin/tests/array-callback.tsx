import { useNode } from "@retreejs/react";

interface Task {
    id: string;
    title: string;
}

declare function getLabels(): { key: string; text: string }[];

export function TaskTitle({ task }: { task: Task }) {
    const state = useNode(task);
    return (
        <span>
            {state.title}
            {getLabels().map((label) => label.text)}
        </span>
    );
}
