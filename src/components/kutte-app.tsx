"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { decodeDesign, encodeDesign } from "@/lib/codec";
import { designSchema, designWear, duplicateItem, EXTRA_ICONS, EXTRA_TYPES, fitPatch, imageUrl, isRocker, ITEM_NAMES, MAX_EXTRAS, MAX_PATCHES, maxFittingScale, promoteMainPatch, upgradeDesign, validItemUpdate, WEAR_NAMES, withShape, type Category, type Design, type Item, type Patch, type PatchShape, type Side } from "@/lib/design";
import { LOCAL_PATCHES, localPatchThumbUrl } from "@/lib/local-patches";
import type { CatalogItem } from "@/lib/catalog";
import { emptyDesign, randomSeed, rollDesign } from "@/lib/seed";
import CatalogSearch from "./catalog-search";
import Popup, { Action } from "./popup";
import { useDesignUrl, useNavigationHash } from "./design-url";

const KutteScene = dynamic(() => import("./kutte-scene"), { ssr: false, loading: () => <div className="scene-loading" role="status">Lädt …</div> });

export default function KutteApp({ editor = false }: { editor?: boolean }) {
  const hash = useNavigationHash();
  const decoded = useMemo(() => {
    try { return { design: !hash ? emptyDesign() : decodeDesign(hash.slice(1)), error: null }; }
    catch (error) { return { design: null, error: error instanceof Error ? error.message : "Der Link ist nicht lesbar." }; }
  }, [hash]);
  if (!decoded.design) return <main className="fatal-error"><h1>Ungültiger Link</h1><p role="alert">{decoded.error}</p><Link href="/editor">Neue Kutte</Link></main>;
  return editor
    ? <Editor key={hash} sourceHash={hash} initial={decoded.design} />
    : <Viewer key={hash} sourceHash={hash} design={decoded.design} />;
}

function Viewer({ design, sourceHash }: { design: Design; sourceHash: string }) {
  const { error } = useDesignUrl(design, sourceHash);
  const [imageErrors, setImageErrors] = useState<{ id: string; source: string }[]>([]);
  const reportImageError = useCallback((id: string, source: string) => {
    setImageErrors((previous) => previous.some((entry) => entry.id === id && entry.source === source) ? previous : [...previous, { id, source }]);
  }, []);
  const reportImageLoad = useCallback((id: string, source: string) => {
    setImageErrors((previous) => previous.filter((entry) => entry.id !== id || entry.source !== source));
  }, []);
  const visibleImageErrors = imageErrors.filter((entry) => design.items.some((item) => item.kind === "patch" && item.id === entry.id && !item.shape && item.image && imageUrl(item.image) === entry.source));
  return <main className="viewer" aria-label="Geteilte Kutte"><KutteScene design={design} onImageError={reportImageError} onImageLoad={reportImageLoad} />
    {visibleImageErrors.length > 0 && <p className="notice" role="status">{visibleImageErrors.length} Bild(er) nicht verfügbar. Beschriftung bleibt sichtbar.</p>}
    {error && <p className="notice" role="alert">{error}</p>}
  </main>;
}

type PopupName = "patch" | "deco" | "help" | "share" | "seed" | "edit";
const popupTitles: Record<PopupName, string> = { patch: "Patch", deco: "Deko", help: "Hilfe", share: "Teilen", seed: "Neue Kutte", edit: "Bearbeiten" };
const SHAPES: readonly { shape?: PatchShape; icon: string; name: string }[] = [
  { icon: "▭", name: "Rechteck" },
  { shape: "rocker-top", icon: "⌒", name: "Bogen oben" },
  { shape: "rocker-bottom", icon: "⌣", name: "Bogen unten" },
];
const HISTORY_LIMIT = 100;
// Quick repeats of one control (a drag, a slider, typing) form a single undo step.
const GROUP_WINDOW_MS = 1200;
// Only edits read this clock. Keeping it at module level stops the compiler from treating it as a render-time call.
const editClock = () => performance.now();
type Timeline = { past: Design[]; future: Design[] };
type Placement = Partial<Pick<Item, "x" | "y" | "scale" | "rotation" | "side">>;
type MotifChoice = { id: string; category: Category; title: string; image?: Patch["image"] };

function canonical(design: Design) {
  const parsed = designSchema.safeParse(upgradeDesign(design));
  return parsed.success ? JSON.stringify(parsed.data) : "";
}

function itemName(item: Item) {
  if (item.kind !== "patch") return ITEM_NAMES[item.kind];
  const mark = item.main ? "Hauptpatch · " : item.shape === "rocker-top" ? "⌒ " : item.shape === "rocker-bottom" ? "⌣ " : "";
  return mark + item.label;
}

function isTextEntry(target: EventTarget | null) {
  if (target instanceof HTMLTextAreaElement) return true;
  if (target instanceof HTMLInputElement) return !["range", "color", "button", "checkbox", "radio"].includes(target.type);
  return target instanceof HTMLElement && target.isContentEditable;
}

function isFormControl(target: EventTarget | null) {
  return target instanceof HTMLElement && Boolean(target.closest("input, select, textarea"));
}

function Editor({ initial, sourceHash }: { initial: Design; sourceHash: string }) {
  const { persist, error: urlError } = useDesignUrl(initial, sourceHash);
  const [design, setDesign] = useState(initial);
  const [timeline, setTimeline] = useState<Timeline>({ past: [], future: [] });
  const lastEdit = useRef<{ group: string; time: number } | null>(null);
  const [side, setSide] = useState<Side>("front");
  const [placing, setPlacing] = useState(false);
  const [selectedId, setSelectedId] = useState<string>();
  const [notice, setNotice] = useState("");
  const [shareUrl, setShareUrl] = useState("");
  const [label, setLabel] = useState("");
  const [imageErrors, setImageErrors] = useState<{ id: string; source: string }[]>([]);
  const [popup, setPopup] = useState<PopupName | null>(null);
  const [patchTarget, setPatchTarget] = useState<string | null>(null);
  const [motifDraft, setMotifDraft] = useState<{ id: string; value: string } | null>(null);
  const [capturing, setCapturing] = useState(false);
  const designKey = useMemo(() => canonical(design), [design]);
  const selected = design.items.find((item) => item.id === selectedId);
  const patchCount = design.items.filter((item) => item.kind === "patch").length;
  const motifTarget = patchTarget ? design.items.find((item) => item.id === patchTarget) : undefined;
  const motifIsRocker = motifTarget?.kind === "patch" && motifTarget.shape !== undefined;
  const extraCount = design.items.length - patchCount;
  const wear = designWear(design);
  const replaceItem = (next: Item): Design => ({ ...design, items: design.items.map((item) => item.id === next.id ? next : item) });
  const commit = (next: Design, group?: string) => {
    const parsed = designSchema.safeParse(upgradeDesign(next));
    if (!parsed.success) { setNotice(parsed.error.issues[0].message); return false; }
    const unchanged = JSON.stringify(parsed.data) === designKey;
    // Persisting an unchanged design keeps its exact link bytes and clears a stale URL error.
    if (!persist(unchanged ? design : parsed.data)) { setNotice(""); return false; }
    setNotice("");
    if (unchanged) return true;
    const now = editClock();
    const last = lastEdit.current;
    const merge = group !== undefined && last?.group === group && now - last.time < GROUP_WINDOW_MS;
    lastEdit.current = group === undefined ? null : { group, time: now };
    setTimeline((previous) => ({ past: merge ? previous.past : [...previous.past, design].slice(-HISTORY_LIMIT), future: [] }));
    setDesign(parsed.data); setShareUrl("");
    return true;
  };
  const travel = (direction: "undo" | "redo") => {
    const undo = direction === "undo";
    const source = undo ? timeline.past : timeline.future;
    const target = source.at(-1);
    if (!target || !persist(target)) return;
    const rest = source.slice(0, -1);
    const other = [...(undo ? timeline.future : timeline.past), design].slice(-HISTORY_LIMIT);
    setTimeline(undo ? { past: rest, future: other } : { past: other, future: rest });
    lastEdit.current = null;
    setDesign(target); setShareUrl(""); setNotice(""); setMotifDraft(null);
    const item = target.items.find((entry) => entry.id === selectedId);
    if (!item) setSelectedId(undefined);
    else if (item.side !== side) setSide(item.side);
  };
  const removeSelected = () => {
    if (!selected || !commit({ ...design, items: design.items.filter((item) => item.id !== selected.id) })) return;
    setSelectedId(undefined); setMotifDraft(null); setPlacing(false);
    if (popup === "edit") setPopup(null);
  };
  const duplicate = () => {
    if (!selected) return;
    const isPatch = selected.kind === "patch";
    if (isPatch ? patchCount >= MAX_PATCHES : extraCount >= MAX_EXTRAS) {
      setNotice(isPatch ? `Maximal ${MAX_PATCHES} Patches. Entferne zuerst einen Patch.` : `Maximal ${MAX_EXTRAS} Extras. Entferne zuerst ein Extra.`); return;
    }
    const copy = duplicateItem(selected, crypto.randomUUID());
    if (!copy) { setNotice("Kein Platz für eine Kopie. Verschiebe oder verkleinere das Objekt."); return; }
    if (commit({ ...design, items: [...design.items, copy] })) { setSelectedId(copy.id); setMotifDraft(null); }
  };
  const onShortcut = useEffectEvent((event: KeyboardEvent) => {
    if (popup || event.altKey || isTextEntry(event.target)) return;
    if (!event.ctrlKey && !event.metaKey) {
      if (event.key === "Escape" && selected) { event.preventDefault(); setSelectedId(undefined); setPlacing(false); setMotifDraft(null); }
      else if ((event.key === "Delete" || event.key === "Backspace") && selected && !isFormControl(event.target)) { event.preventDefault(); removeSelected(); }
      return;
    }
    const key = event.key.toLowerCase();
    const direction = key === "z" ? (event.shiftKey ? "redo" : "undo") : key === "y" && event.ctrlKey && !event.shiftKey ? "redo" : null;
    if (!direction) return;
    event.preventDefault();
    travel(direction);
  });
  useEffect(() => {
    const listener = (event: KeyboardEvent) => onShortcut(event);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);
  const open = (name: PopupName) => { setNotice(""); setPopup(name); setPatchTarget(null); };
  const update = (change: Placement, group?: string) => {
    if (!selected) return;
    const next = validItemUpdate(selected, change);
    if (!next) { setNotice("Das Objekt muss auf dem Stoff bleiben. Verschiebe es nach innen oder verkleinere es."); return; }
    commit(replaceItem(next), group);
  };
  const reshape = (shape?: PatchShape) => {
    if (selected?.kind !== "patch" || selected.shape === shape) return;
    const next = withShape(selected, shape);
    if (!next) { setNotice("Kein Platz für diese Form. Verschiebe oder verkleinere den Patch."); return; }
    commit(replaceItem(next));
  };
  const add = (kind: Item["kind"], catalog?: MotifChoice) => {
    if (kind === "patch" && patchTarget) {
      const target = design.items.find((item) => item.id === patchTarget);
      if (!target || target.kind !== "patch") { setNotice("Der Patch ist nicht mehr vorhanden."); return; }
      const replacement: Patch = { id: target.id, kind: "patch", side: target.side, x: target.x, y: target.y, scale: target.scale, rotation: target.rotation,
        main: target.main, color: target.color, category: catalog?.category ?? target.category, label: catalog?.title ?? label.trim(),
        ...(target.shape ? { shape: target.shape } : {}), ...(catalog ? { sourceId: catalog.id, image: catalog.image } : {}) };
      const fitted = fitPatch(replacement);
      if (!fitted) { setNotice("Kein Platz für dieses Motiv. Verschiebe oder verkleinere den Patch."); return; }
      if (!commit(replaceItem(fitted))) return;
      setMotifDraft(null); setPatchTarget(null); setPopup(null); return;
    }
    if (kind === "patch" ? patchCount >= MAX_PATCHES : extraCount >= MAX_EXTRAS) {
      setNotice(kind === "patch" ? `Maximal ${MAX_PATCHES} Patches. Entferne zuerst einen Patch.` : `Maximal ${MAX_EXTRAS} Extras. Entferne zuerst ein Extra.`); return;
    }
    const common = { id: crypto.randomUUID(), side, x: side === "front" ? -0.53 : 0, y: 0, scale: kind === "patch" ? 0.6 : 0.22, rotation: 0 };
    const created: Item = kind === "patch"
      ? { ...common, kind, category: catalog?.category ?? "band", label: catalog?.title ?? label.trim(), color: "#e6d5a4", ...(catalog ? { sourceId: catalog.id, image: catalog.image } : {}) }
      : { ...common, kind };
    const item = created.kind === "patch" ? fitPatch(created) : created;
    if (!item) { setNotice("Kein Platz für diesen Patch. Verschiebe oder verkleinere ein vorhandenes Objekt."); return; }
    if (!commit({ ...design, items: [...design.items, item] })) return;
    setSelectedId(item.id); setMotifDraft(null); setPlacing(true); setPopup(null); if (!catalog) setLabel("");
  };
  const makeMain = () => {
    if (!selected) return;
    try { if (commit(promoteMainPatch(design, selected.id))) { setSide("back"); setPlacing(false); } }
    catch (error) { setNotice(error instanceof Error ? error.message : "Der Hauptpatch konnte nicht gesetzt werden."); }
  };
  const roll = () => {
    if (!commit(rollDesign())) return;
    setSelectedId(undefined); setMotifDraft(null); setPlacing(false);
  };
  const select = (id: string) => {
    setSelectedId(id); setNotice(""); setMotifDraft(null);
    const item = design.items.find((entry) => entry.id === id);
    if (item) setSide(item.side);
  };
  const changeSide = (value: Side) => { setSide(value); setPlacing(false); setSelectedId(undefined); };
  const reportImageError = useCallback((id: string, source: string) => {
    setImageErrors((previous) => previous.some((entry) => entry.id === id && entry.source === source) ? previous : [...previous, { id, source }]);
  }, []);
  const reportImageLoad = useCallback((id: string, source: string) => {
    setImageErrors((previous) => previous.filter((entry) => entry.id !== id || entry.source !== source));
  }, []);
  const saveImage = (blob: Blob | null) => {
    setCapturing(false);
    if (!blob) { setNotice("Das Bild konnte nicht erstellt werden."); return; }
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url; link.download = "kutte.png";
    document.body.append(link); link.click(); link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
  };
  const share = async () => {
    if (motifDraft && !motifDraft.value.trim()) { setNotice("Der Patch braucht eine Beschriftung. Ergänze das Motiv vor dem Teilen."); return; }
    if (motifDraft && design.items.some((item) => item.id === motifDraft.id && item.kind === "patch" && item.label !== motifDraft.value.trim())) {
      setNotice("Das neue Motiv konnte nicht gespeichert werden. Kürze es vor dem Teilen."); return;
    }
    const hex = persist(design);
    if (!hex) { setNotice(""); return; }
    const url = `${window.location.origin}${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/#${hex}`;
    setShareUrl(url); setPopup("share");
    try {
      if (!navigator.clipboard) { setNotice("Bitte kopiere den Link manuell."); return; }
      await navigator.clipboard.writeText(url);
      setNotice("Link kopiert.");
    } catch { setNotice("Automatisches Kopieren nicht möglich. Bitte kopiere den Link manuell."); }
  };
  const visibleImageErrors = imageErrors.filter((entry) => design.items.some((item) => item.kind === "patch" && item.id === entry.id && !item.shape && item.image && imageUrl(item.image) === entry.source));
  const pendingMotif = motifDraft && design.items.some((item) => item.id === motifDraft.id && item.kind === "patch" && item.label !== motifDraft.value.trim());
  const feedback = notice || urlError || (pendingMotif ? "Das Motiv ist noch nicht gespeichert. Ergänze oder kürze die Beschriftung." : "");
  const main = selected?.kind === "patch" && selected.main === true;
  const rocker = selected !== undefined && isRocker(selected);
  const sizeMax = selected ? maxFittingScale(selected) : 0.85;
  const localArtVisible = selected?.kind === "patch" && selected.image?.provider === "local" && !selected.shape
    && !visibleImageErrors.some((entry) => entry.id === selected.id);
  const settings = selected && <div className="object-settings">
    {selected.kind === "patch" && <>
      <button className="change-motif" onClick={() => { setPatchTarget(selected.id); setLabel(selected.label); setNotice(""); setPopup("patch"); }}>Motiv ändern</button>
      {!selected.main && <div className="segmented shape-setting" role="group" aria-label="Form">
        {SHAPES.map((option) => <button key={option.name} title={option.name} aria-label={option.name} aria-pressed={selected.shape === option.shape} onClick={() => reshape(option.shape)}>{option.icon}</button>)}
      </div>}
      {!rocker && <div className="main-patch-setting">{selected.main
        ? <Action hint="Den mittigen Hauptpatch wieder verkleinern" aria-label="Zum normalen Patch machen" onClick={() => commit(replaceItem({ ...selected, main: false, scale: 0.62 }))}>Hauptpatch ✓</Action>
        : <Action hint="Diesen Patch groß und mittig auf den Rücken setzen" aria-label="Als Rücken-Hauptpatch setzen" onClick={makeMain}>Hauptpatch</Action>}</div>}
    </>}
    <label>Horizontal<input aria-label="Horizontal" type="range" disabled={main} min="-0.96" max="0.96" step="0.01" value={selected.x} onChange={(event) => update({ x: Number(event.target.value) }, `x:${selected.id}`)} /></label>
    <label>Vertikal<input aria-label="Vertikal" type="range" min="-1.43" max="0.92" step="0.01" value={selected.y} onChange={(event) => update({ y: Number(event.target.value) }, `y:${selected.id}`)} /></label>
    <label>Größe<input aria-label="Größe" type="range" min={main ? "0.9" : "0.12"} max={sizeMax} step="0.01" value={selected.scale} onChange={(event) => update({ scale: Number(event.target.value) }, `scale:${selected.id}`)} /></label>
    <label>Drehung <span>{selected.rotation}°</span><input aria-label="Drehung" type="range" disabled={main} min="-180" max="180" step="1" value={selected.rotation} onChange={(event) => update({ rotation: Number(event.target.value) }, `rotation:${selected.id}`)} /></label>
    {selected.kind === "patch" && !localArtVisible && <label>Motiv<input aria-label="Patch-Motiv" value={motifDraft?.id === selected.id ? motifDraft.value : selected.label} maxLength={100}
      aria-invalid={motifDraft?.id === selected.id && motifDraft.value.trim() !== selected.label}
      onChange={(event) => {
        setMotifDraft({ id: selected.id, value: event.target.value });
        if (!event.target.value.trim()) { setNotice("Der Patch braucht eine Beschriftung."); return; }
        commit(replaceItem({ ...selected, label: event.target.value }), `label:${selected.id}`);
      }} /></label>}
    {selected.kind === "patch" && <label className="color-label">Garn<input aria-label="Garnfarbe" type="color" value={selected.color} onChange={(event) => commit(replaceItem({ ...selected, color: event.target.value }), `color:${selected.id}`)} /></label>}
    <div className="object-actions">
      <Action hint="Kopie neben dem Objekt anlegen" aria-label="Objekt duplizieren" onClick={duplicate}>Duplizieren</Action>
      <button className="remove-button" aria-label="Objekt entfernen" title="Entfernen (Entf)" onClick={removeSelected}>Entfernen</button>
    </div>
  </div>;
  return (
    <main className="atelier">
      <header className="atelier-header">
        <span className="wordmark">KUTTE <span>DOOMSDAY RADIO</span></span>
        <div className="header-actions">
          <Action hint="Rückgängig (Strg+Z)" aria-label="Rückgängig" className="icon-button" disabled={!timeline.past.length} onClick={() => travel("undo")}>↶</Action>
          <Action hint="Wiederholen (Strg+Umschalt+Z)" aria-label="Wiederholen" className="icon-button" disabled={!timeline.future.length} onClick={() => travel("redo")}>↷</Action>
          <Action hint="Würfeln: Crew, Zone, Patches und Spuren für einen neuen Charakter" aria-label="Würfeln" className="icon-button" onClick={roll}>⚄</Action>
          <Action hint="Bedienung, Links und Quellen" aria-label="Hilfe öffnen" className="icon-button" onClick={() => open("help")}>?</Action>
          <Action hint="Deine Kutte als unveränderlichen Link teilen" className="share-button" aria-label="DEINE KUTTE TEILEN" onClick={share}>Teilen ↗</Action>
        </div>
      </header>
      <section className="workbench">
        <div className="editor-canvas">
          <KutteScene design={design} side={side} placing={placing} selected={capturing ? undefined : selectedId} onSelect={(id) => {
            select(id); if (window.matchMedia("(max-width: 700px), (max-height: 500px)").matches) setPopup("edit");
          }}
            onPlace={(x, y) => { if (selected) update({ x: main ? 0 : Number(x.toFixed(3)), y: Number(y.toFixed(3)) }, `place:${selected.id}`); }}
            onImageError={reportImageError} onImageLoad={reportImageLoad} onCapture={capturing ? saveImage : undefined} />
        </div>
        <div className="scene-toolbar">
          <div className="segmented"><button aria-pressed={side === "front"} onClick={() => changeSide("front")}>Vorne</button><button aria-pressed={side === "back"} onClick={() => changeSide("back")}>Hinten</button></div>
          <Action hint={placing ? "Zur Rotation der Kutte wechseln" : "Patches und Deko auf dem Stoff verschieben"} className="mode-button" onClick={() => setPlacing((value) => !value)}>{placing ? "↻ Drehen" : "✛ Verschieben"}</Action>
        </div>
      </section>
      <aside className="editor-panel" aria-label="Kutte gestalten">
        <div className="material-picker" aria-label="Material">
          <Action hint="Jeansstoff" aria-pressed={design.material === "denim"} onClick={() => commit({ ...design, material: "denim" })}><span className="swatch denim" />Jeans</Action>
          <Action hint="Leder" aria-pressed={design.material === "leather"} onClick={() => commit({ ...design, material: "leather" })}><span className="swatch leather" />Leder</Action>
        </div>
        <label className="wear-setting" title="Was deine Kutte im Ödland erlebt hat">Spuren <span>{WEAR_NAMES[wear]}</span>
          <input aria-label="Spuren" aria-valuetext={WEAR_NAMES[wear]} type="range" min="0" max={WEAR_NAMES.length - 1} step="1" value={wear}
            onChange={(event) => commit({ ...design, wear: Number(event.target.value) }, "wear")} /></label>
        <div className="add-actions">
          <Action hint="Bands, Filme, Bücher oder eigenen Text hinzufügen" aria-label="Patch hinzufügen" onClick={() => open("patch")}>＋ Patch</Action>
          <Action hint="Nieten, Ketten und weitere Extras hinzufügen" aria-label="Deko hinzufügen" onClick={() => open("deco")}>＋ Deko</Action>
        </div>
        <section className="selection-section">
          <label htmlFor="item-select" className="sr-only">Objekt auswählen</label>
          <select id="item-select" value={selectedId ?? ""} onChange={(event) => {
            select(event.target.value);
            if (event.target.value && window.matchMedia("(max-width: 700px), (max-height: 500px)").matches) setPopup("edit");
          }}>
            <option value="">Auswählen …</option>
            {design.items.map((item) => <option key={item.id} value={item.id}>{item.side === "front" ? "Vorne" : "Hinten"} · {itemName(item)}</option>)}
          </select>
          {popup !== "edit" && settings}
        </section>
        {visibleImageErrors.length > 0 && <p className="inline-error" role="status">{visibleImageErrors.length} Bild(er) nicht verfügbar. Beschriftung bleibt sichtbar.</p>}
        {feedback && !popup && <p className="notice" role="status">{feedback}</p>}
      </aside>
      {popup && <Popup title={popup === "patch" && patchTarget ? "Motiv ändern" : popupTitles[popup]} onClose={() => setPopup(null)}>
        {popup === "edit" && settings}
        {popup === "patch" && <>
          {!motifIsRocker && <>
            <h3 className="local-patches-heading">Eigene Patches</h3>
            <div className="local-patches">
            {LOCAL_PATCHES.map((patch) => (
              <button key={patch.id} type="button" aria-label={patch.label} onClick={() => add("patch", { id: patch.id, category: "band", title: patch.label, image: { provider: "local", id: patch.id } })}>
                <Image src={localPatchThumbUrl(patch.id)} alt="" width={80} height={80} unoptimized />
                <span>{patch.label}</span>
              </button>
            ))}
            </div>
          </>}
          {process.env.NEXT_PUBLIC_KUTTE_STATIC !== "1" && <CatalogSearch onAdd={(item: CatalogItem) => add("patch", item)} />}
          <form className="text-patch-form" onSubmit={(event) => { event.preventDefault(); if (!label.trim()) { setNotice("Bitte gib einen Patch-Text ein."); return; } add("patch"); }}>
            <label htmlFor="patch-label" className="sr-only">Oder deine eigenen Worte</label>
            <div className="input-with-button"><input id="patch-label" value={label} maxLength={100} onChange={(event) => setLabel(event.target.value)} placeholder="Eigener Text …" /><button type="submit" aria-label={patchTarget ? "Patch-Motiv speichern" : "Text-Patch hinzufügen"}>{patchTarget ? "✓" : "＋"}</button></div>
          </form>
        </>}
        {popup === "deco" && <div className="extras-picker">{EXTRA_TYPES.map((kind) => <button key={kind} onClick={() => add(kind)}><span aria-hidden="true">{EXTRA_ICONS[kind]}</span>{ITEM_NAMES[kind]}</button>)}</div>}
        {popup === "help" && <div className="help-content">
          <h3>Gestalten</h3><p>Ziehen dreht die Kutte. Ein Klick auf einen Patch öffnet seine Bearbeitung; „Motiv ändern“ ersetzt Text, Katalogmotiv oder einen eigenen Patch und passt Größe oder Lage an, wenn das neue Motiv sonst über den Stoff ragt. Bei einem sichtbaren eigenen Bild bleibt die Beschriftung im Hintergrund; das Feld „Motiv“ erscheint wieder, wenn das Bild fehlt. „＋ Patch“ bietet die eigenen Motive{process.env.NEXT_PUBLIC_KUTTE_STATIC !== "1" ? ", die Katalogsuche" : ""} und freien Text. „Verschieben“ aktivieren, dann auf den Stoff tippen oder ziehen. Im Verschiebemodus drehen die Pfeiltasten die Kutte nicht. „Drehen“ schaltet zurück zur Rotation. Der Größenregler endet an der größten Größe, die an der aktuellen Stelle noch auf den Stoff passt.</p>
          <h3>Charakter</h3><p>Die Formen ⌒ und ⌣ machen aus einem Patch einen Schriftzug: oben deine Crew, unten deine Zone. „Spuren“ zeigt, was deine Kutte im Ödland erlebt hat. ⚄ würfelt einen ganzen Charakter.</p>
          <h3>Teilen</h3><p>Jede gültige Änderung steckt sofort im Hex-Code deiner URL. Kopiere die Adresse oder nutze „Teilen“. Kein Konto, keine Datenbank. Ein bereits kopierter Link bleibt sein eigener Stand; spätere Änderungen erzeugen einen neuen Code. „Bild speichern“ lädt deine Kutte als PNG.</p>
          <h3>Tasten</h3><p>Strg+Z rückgängig · Strg+Umschalt+Z wiederholen · Entf entfernt das gewählte Objekt, außer der Fokus liegt auf einem Regler, einer Liste oder einem Eingabefeld · Esc hebt die Auswahl auf · Pfeiltasten drehen die Kutte, außer im Verschiebemodus.</p>
          <h3>Grenzen</h3><p>{patchCount}/{MAX_PATCHES} Patches · {extraCount}/{MAX_EXTRAS} Extras. Maximal 8.192 Hex-Zeichen. Der Rücken-Hauptpatch bleibt mittig.</p>
          <button onClick={() => open("seed")}>Neue Kutte</button>
          <Link href="/credits">Quellen & Datenschutz</Link>
        </div>}
        {popup === "share" && <div className="share-output">
          <label htmlFor="share-url">Link</label>
          <textarea id="share-url" aria-label="Dein unveränderlicher Link" readOnly value={shareUrl} onFocus={(event) => event.target.select()} />
          <div className="share-actions">
            <a href={shareUrl} target="_blank" rel="noreferrer">Ansehen ↗</a>
            {typeof navigator.share === "function" && <button onClick={() => { navigator.share({ title: "Meine Kutte", url: shareUrl }).catch(() => undefined); }}>Senden</button>}
            <button disabled={capturing} onClick={() => { setNotice(""); setCapturing(true); }}>Bild speichern</button>
          </div>
        </div>}
        {popup === "seed" && <div className="seed-tools">
          <p>Ersetzt deinen Entwurf. Zurück im Browser holt ihn wieder.</p>
          <button onClick={() => { window.location.hash = encodeDesign(emptyDesign(randomSeed())); }}>Leer starten</button>
        </div>}
        {feedback && <p className="notice" role="status">{feedback}</p>}
      </Popup>}
    </main>
  );
}
