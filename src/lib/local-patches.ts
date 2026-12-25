export const LOCAL_PATCH_IDS = ["astro", "chaos-cruiser", "motoradschweine", "nagelbrett", "prime-mate", "rat-aim", "shakespeare", "stoergeist"] as const;
export type LocalPatchId = (typeof LOCAL_PATCH_IDS)[number];

export const LOCAL_PATCHES: readonly { id: LocalPatchId; label: string }[] = [
  { id: "astro", label: "ASTRO" },
  { id: "chaos-cruiser", label: "CHAOS CRUISER" },
  { id: "motoradschweine", label: "MOTORADSCHWEINE" },
  { id: "nagelbrett", label: "NAGELBRETT" },
  { id: "prime-mate", label: "PRIME MATE" },
  { id: "rat-aim", label: "RAT AIM" },
  { id: "shakespeare", label: "SHAKESPEARE" },
  { id: "stoergeist", label: "STOERGEIST" },
];

export function localPatchUrl(id: LocalPatchId): string {
  return `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/patches/${id}.webp`;
}

export function localPatchThumbUrl(id: LocalPatchId): string {
  return `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/patches/thumbs/${id}.webp`;
}
