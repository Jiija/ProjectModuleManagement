import { CheckCircle2, FileText, GitBranch, ListTodo } from "lucide-react";

import { SPACE_KEYS, type SpaceKey } from "@/lib/module-model";

type SpaceMeta = {
  /** Compact form, for tab strips. */
  label: string;
  title: string;
  icon: React.ComponentType<{ className?: string }>;
  /** Line-oriented spaces get item counts and progress in reports. */
  isChecklist: boolean;
};

/** Shared by the inspector tabs, the full-surface editor and the reports. */
export const SPACE_META: Record<SpaceKey, SpaceMeta> = {
  requirements: {
    label: "Requirements",
    title: "Requirements",
    icon: FileText,
    isChecklist: false,
  },
  tasks: { label: "Tasks", title: "Tasks", icon: ListTodo, isChecklist: true },
  verification: {
    label: "Verify",
    title: "Verification",
    icon: CheckCircle2,
    isChecklist: true,
  },
  stateTransitions: {
    label: "Transitions",
    title: "State transitions",
    icon: GitBranch,
    isChecklist: false,
  },
};

export const SPACE_TABS = SPACE_KEYS.map((key) => ({ key, ...SPACE_META[key] }));
