const DEFAULT_FRAMING = Object.freeze({ posY: 0, scale: 1 });

/**
 * Per-sprite framing adjustments (`object-position` Y% + CSS scale) so full-body Gal
 * portraits share consistent head height and eye-line scale without modifying native PNG hashes.
 */
const SPRITE_FRAMING = Object.freeze({
  // Companions & protagonists
  'protagonist-female-full-v1.png': {
    fit: 'contain',
    posY: 100,
    origin: '50% 100%',
    scale: 0.98,
  },
  'protagonist-male-full-v1.png': {
    fit: 'contain',
    posY: 100,
    origin: '50% 100%',
    scale: 1.0,
  },
  'sunflower-angel-full-v1.png': { posY: 5, scale: 1.05 },

  // Adult NPCs with top transparent margins or overhead weapons
  'mechanic-woman.png': { posY: 42, scale: 1.18 },
  'noble-lady-woman.png': { posY: 39, scale: 1.16 },
  'rodris-king.png': { posY: 34, scale: 1.15 },
  'tavern-server-woman.png': { posY: 34, scale: 1.14 },
  'healer-woman.png': { posY: 31, scale: 1.13 },
  'mercenary-knight-man.png': { posY: 30, scale: 1.14 },
  'elf-herbalist-woman.png': { posY: 22, scale: 1.11 },
  'dragonkin-hunter-man.png': { posY: 20, scale: 1.1 },
  'ranger-scout-woman.png': { posY: 19, scale: 1.1 },
  'elder-woman.png': { posY: 18, scale: 1.08 },
  'alley-informant-man.png': { posY: 18, scale: 1.1 },
  'blacksmith-artisan-man.png': { posY: 18, scale: 1.1 },
  'merchant-man.png': { posY: 18, scale: 1.1 },
  'noble-official-man.png': { posY: 18, scale: 1.1 },
  'scholar-woman.png': { posY: 17, scale: 1.08 },
  'town-guard-man.png': { posY: 14, scale: 1.08 },
  'town-guard-woman.png': { posY: 12, scale: 1.08 },
  'villager-man.png': { posY: 2, scale: 1.05 },
  'shadow-man.png': { posY: 3, scale: 1.03 },

  // Shorter-stature characters (trimmed excess margin while keeping shorter proportion)
  'dwarf-artisan-man.png': { posY: 22, scale: 1.08 },
  'goblin-tinker.png': { posY: 16, scale: 1.06 },
});

export function galSpriteFraming(spritePath) {
  if (typeof spritePath !== 'string' || !spritePath) return DEFAULT_FRAMING;
  const clean = spritePath.split('?')[0].split('/').pop();
  return SPRITE_FRAMING[clean] || DEFAULT_FRAMING;
}
