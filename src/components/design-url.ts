"use client";

import { useState, useSyncExternalStore } from "react";
import { encodeDesign } from "@/lib/codec";
import type { Design } from "@/lib/design";

// Only navigation updates this snapshot, so live URL writes do not remount the editor.
let navigationHash: string | undefined;
function readHash() { return window.location.hash || (window.location.href.endsWith("#") ? "#" : ""); }
function snapshot() { return navigationHash ??= readHash(); }
function subscribe(callback: () => void) {
  navigationHash = readHash();
  const navigate = () => { navigationHash = readHash(); callback(); };
  window.addEventListener("hashchange", navigate);
  window.addEventListener("popstate", navigate);
  return () => {
    window.removeEventListener("hashchange", navigate);
    window.removeEventListener("popstate", navigate);
  };
}
export function useNavigationHash() {
  return useSyncExternalStore(subscribe, snapshot, () => "");
}

function createDesignUrlStore(initial: Design, sourceHash: string) {
  let ownedHash = sourceHash;
  let error = "";
  let initialized = false;
  const listeners = new Set<() => void>();
  const report = (message: string) => {
    if (error === message) return;
    error = message;
    listeners.forEach((listener) => listener());
  };
  const persist = (design: Design) => {
    try {
      if (readHash() !== ownedHash) throw new Error("Die URL hat sich geändert. Bitte warte, bis die neue Kutte geöffnet ist.");
      const hex = encodeDesign(design);
      if (window.location.hash !== `#${hex}`) {
        const url = new URL(window.location.href);
        url.hash = hex;
        // Preserve Next's history state; self-authored URL edits are not navigation events.
        window.history.replaceState(window.history.state, "", url);
      }
      ownedHash = `#${hex}`;
      report("");
      return hex;
    } catch (error) {
      report(error instanceof Error ? error.message : "Der URL-Speicherstand konnte nicht aktualisiert werden.");
      return null;
    }
  };
  return {
    persist,
    snapshot: () => error,
    subscribe: (callback: () => void) => {
      listeners.add(callback);
      if (!initialized) {
        initialized = true;
        // Hydration can still show the server's empty design before reading the real fragment.
        if (readHash() === sourceHash) persist(initial);
      }
      return () => { listeners.delete(callback); };
    },
  };
}

export function useDesignUrl(initial: Design, sourceHash: string) {
  const [store] = useState(() => createDesignUrlStore(initial, sourceHash));
  const error = useSyncExternalStore(store.subscribe, store.snapshot, () => "");
  return { persist: store.persist, error };
}
