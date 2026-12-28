// 0x85 payload byte 11. IDs are stable across all power profiles.
export const EDITIONS = ['white', 'blue', 'black'] as const;
export type Edition = (typeof EDITIONS)[number];

export function moduleEdition(id: number): Edition | undefined {
  if (id === 0) return undefined; // Legacy boards and the frozen measurement build.
  const edition = EDITIONS[id - 1];
  if (!edition) throw new Error('Unknown Module colour edition. Update the configurator before continuing.');
  return edition;
}
