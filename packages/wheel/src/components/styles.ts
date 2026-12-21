export const focusRing =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500";

export const buttonClass =
  "rounded-md border border-zinc-300 px-2.5 py-1 text-sm font-medium text-zinc-800 transition-colors " +
  "hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent " +
  "dark:border-zinc-700 dark:text-zinc-100 dark:hover:bg-zinc-800 " +
  focusRing;

export const fieldClass =
  "rounded-md border border-zinc-300 bg-white px-2 py-1 text-sm text-zinc-900 " +
  "disabled:cursor-not-allowed disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 " +
  focusRing;

export const cx = (...names: (string | false | null | undefined)[]) => names.filter(Boolean).join(" ");
