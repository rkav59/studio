"use client";

import { createContext, useCallback, useContext, useLayoutEffect, useMemo, useState, type Dispatch, type ReactNode, type SetStateAction } from "react";

type Cache = { fields: Map<string, string | number>; positions: Map<string, number> };
const RegisterNavigation = createContext<{ cache: Cache; path: string } | null>(null);

export function RegisterNavigationProvider({ path, children }: { path: string; children: ReactNode }) {
  const [cache] = useState<Cache>(() => ({ fields: new Map(), positions: new Map() }));
  const value = useMemo(() => ({ cache, path }), [cache, path]);

  useLayoutEffect(() => {
    const pageKey = () => location.pathname + location.search;
    const current = pageKey();
    const target = cache.positions.get(current);
    let observer: ResizeObserver | undefined;
    const stop = () => observer?.disconnect();
    if (target && !location.hash) {
      const restore = () => {
        window.scrollTo({ top: target, behavior: "instant" });
        if (Math.abs(window.scrollY - target) < 2) stop();
      };
      observer = new ResizeObserver(restore);
      observer.observe(document.body);
      restore();
    }
    const remember = (event: MouseEvent) => {
      const link = event.target instanceof Element ? event.target.closest("a[href]") : null;
      if (!(link instanceof HTMLAnchorElement) || link.origin !== location.origin || event.button !== 0 ||
        event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || link.target === "_blank") return;
      if (link.pathname + link.search !== pageKey()) cache.positions.set(pageKey(), window.scrollY);
    };
    document.addEventListener("click", remember, true);
    window.addEventListener("wheel", stop, { passive: true });
    window.addEventListener("touchstart", stop, { passive: true });
    window.addEventListener("keydown", stop);
    return () => {
      stop();
      document.removeEventListener("click", remember, true);
      window.removeEventListener("wheel", stop);
      window.removeEventListener("touchstart", stop);
      window.removeEventListener("keydown", stop);
    };
  }, [cache, path]);

  return <RegisterNavigation.Provider value={value}>{children}</RegisterNavigation.Provider>;
}

/** Scoped to this signed-in workspace tab. Keep only list controls, never form drafts. */
type RegisterValue<T> = [T, Dispatch<SetStateAction<T>>];
export function useRegisterValue(name: string, initial: string): RegisterValue<string>;
export function useRegisterValue(name: string, initial: number): RegisterValue<number>;
export function useRegisterValue<T extends string | number>(name: string, initial: T): RegisterValue<T>;
export function useRegisterValue<T extends string | number>(name: string, initial: T): RegisterValue<T> {
  const context = useContext(RegisterNavigation);
  const key = context ? context.path + ":" + name : name;
  const [value, setValue] = useState<T>(() => (context?.cache.fields.get(key) as T | undefined) ?? initial);
  const update = useCallback<Dispatch<SetStateAction<T>>>(next => {
    setValue(previous => {
      const result = typeof next === "function" ? next(previous) : next;
      context?.cache.fields.set(key, result);
      return result;
    });
  }, [context, key]);
  return [value, update];
}
