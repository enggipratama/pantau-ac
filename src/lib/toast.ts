import { useSyncExternalStore } from "react";

export type Toast = { id: number; text: string };

let current: Toast | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((listener) => listener());

/** One success toast at a time; it hides itself after 4 seconds. */
export function showToast(text: string) {
  current = { id: Date.now(), text };
  clearTimeout(timer);
  timer = setTimeout(hideToast, 4000);
  emit();
}

export function hideToast() {
  clearTimeout(timer);
  current = null;
  emit();
}

export function useToast(): Toast | null {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => current,
    () => null,
  );
}
