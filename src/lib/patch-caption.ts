// Square local patches are 512px tall; ordinary patches keep the old caption line.
export function fallbackCaptionCenter(cover: boolean) {
  return cover ? 256 : 150;
}
