/** Damage types you can drop on the vehicle diagram, with the letter shown in the pin. */
export const DAMAGE_TYPES = [
  { key: "scratch", label: "Scratch", letter: "S", color: "#e11d48" },
  { key: "dent", label: "Dent", letter: "D", color: "#7c3aed" },
  { key: "chip", label: "Chip", letter: "C", color: "#ea580c" },
  { key: "scuff", label: "Scuff", letter: "Sc", color: "#ca8a04" },
  { key: "swirls", label: "Swirls", letter: "Sw", color: "#0891b2" },
  { key: "crack", label: "Crack", letter: "Cr", color: "#be123c" },
  { key: "stain", label: "Stain", letter: "St", color: "#65a30d" },
  { key: "tear", label: "Tear", letter: "T", color: "#9333ea" },
  { key: "other", label: "Other", letter: "?", color: "#475569" },
] as const;

export const damageType = (key: string) => DAMAGE_TYPES.find((d) => d.key === key) ?? DAMAGE_TYPES[DAMAGE_TYPES.length - 1];
export const inspectionTitle = (kind: string) => (kind === "after" ? "After inspection" : "Before inspection");
