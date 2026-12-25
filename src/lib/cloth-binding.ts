import { designWear, type Design, type Item } from "./design";

function itemKey(item: Item) {
  if (item.kind === "patch") {
    const image = item.image;
    const source = !image ? "" : image.provider === "tmdb" ? image.path : String(image.id);
    return [item.id, item.kind, item.side, item.x, item.y, item.scale, item.rotation, item.shape ?? "", item.main ? 1 : 0, item.color, image?.provider ?? "", source].join(":");
  }
  return [item.id, item.kind, item.side, item.x, item.y, item.scale, item.rotation].join(":");
}

// Cloth bindings follow mesh identity and rest pose. Labels and catalog text do not move vertices.
export function clothBindingKey(design: Design, selected?: string) {
  return [design.material, designWear(design), design.seed, selected ?? "", design.items.map(itemKey).join("|")].join(";");
}
