import { BoardTile, CharacterAvatar, MagicItemInfo, MagicItemType, RoomId } from './types.js';

export const ROOM_METADATA: Record<
  RoomId,
  {
    name: string;
    trapName: string;
    color: string;
    emoji: string;
    spookMessage: string;
  }
> = {
  library: {
    name: 'Haunted Library',
    trapName: 'Secret Bookcase',
    color: '#f59e0b',
    emoji: '📚',
    spookMessage: 'The Secret Bookcase burst open!',
  },
  hall: {
    name: 'Great Hall',
    trapName: 'Falling Axe',
    color: '#ef4444',
    emoji: '🪓',
    spookMessage: 'CLANG! The Falling Axe slammed the bridge!',
  },
  gallery: {
    name: 'Spooky Gallery',
    trapName: 'Haunted Portrait',
    color: '#10b981',
    emoji: '🖼️',
    spookMessage: 'The Haunted Portrait swung out with a BOO!',
  },
  stairs: {
    name: 'Grand Staircase',
    trapName: 'Tumbling Skull',
    color: '#a855f7',
    emoji: '🪜',
    spookMessage: 'The Glowing Skull bounced down the stairs!',
  },
};

export const MAGIC_ITEMS: Record<MagicItemType, MagicItemInfo> = {
  shield: {
    id: 'shield',
    name: 'Ghost Shield',
    emoji: '🛡️',
    description: 'Automatically blocks the next trap that tries to spook you!',
    timing: 'passive',
  },
  boost: {
    id: 'boost',
    name: 'Turbo Boots',
    emoji: '⚡',
    description: 'Adds +2 bonus steps to your next dice roll!',
    timing: 'active',
  },
  key: {
    id: 'key',
    name: 'Skeleton Key',
    emoji: '🔑',
    description: 'Unlock a secret shortcut and zip forward 4 spaces!',
    timing: 'active',
  },
  whistle: {
    id: 'whistle',
    name: 'Boo Whistle',
    emoji: '👻',
    description: 'Drop the Glowing Skull right now to spook other players!',
    timing: 'active',
  },
};

export const AVATAR_OPTIONS: {
  id: CharacterAvatar;
  label: string;
  emoji: string;
  defaultColor: string;
}[] = [
  { id: 'explorer', label: 'Flashlight Kid', emoji: '🔦', defaultColor: '#38bdf8' },
  { id: 'wizard', label: 'Little Wizard', emoji: '🧙', defaultColor: '#c084fc' },
  { id: 'cat', label: 'Brave Cat', emoji: '🐱', defaultColor: '#fb923c' },
  { id: 'detective', label: 'Mini Detective', emoji: '🕵️', defaultColor: '#4ade80' },
];

export const PLAYER_COLORS = [
  '#38bdf8', // Sky blue
  '#c084fc', // Magic purple
  '#fb923c', // Pumpkin orange
  '#4ade80', // Ectoplasm green
  '#f472b6', // Bubblegum pink
  '#facc15', // Flashlight gold
];

/**
 * 32-tile 3D path winding clockwise around the 4 haunted rooms
 * and climbing the Grand Staircase to the Ghost's Coffin!
 */
export const BOARD_TILES: BoardTile[] = [
  // Entrance (Front-Left Porch)
  { index: 0, x: -6.4, y: 0.25, z: 6.4, type: 'start', room: 'entrance', label: 'Castle Gate' },

  // Room 1: Haunted Library (South-West: x < 0, z > 0)
  { index: 1, x: -4.6, y: 0.25, z: 6.2, type: 'safe', room: 'library' },
  { index: 2, x: -3.0, y: 0.25, z: 5.5, type: 'danger', room: 'library' },
  { index: 3, x: -3.4, y: 0.25, z: 3.8, type: 'danger', room: 'library' },
  { index: 4, x: -5.2, y: 0.25, z: 4.0, type: 'chest', room: 'library', label: 'Magic Chest' },
  { index: 5, x: -6.2, y: 0.25, z: 2.5, type: 'danger', room: 'library' },
  { index: 6, x: -4.8, y: 0.25, z: 1.3, type: 'safe', room: 'library' },

  // Room 2: Great Hall & Falling Axe (North-West: x < 0, z < 0)
  { index: 7, x: -4.8, y: 0.25, z: -1.3, type: 'safe', room: 'hall' },
  { index: 8, x: -6.2, y: 0.25, z: -2.6, type: 'danger', room: 'hall' },
  { index: 9, x: -5.5, y: 0.25, z: -4.6, type: 'ghost', room: 'hall', label: 'Ghost Trap!' },
  { index: 10, x: -3.7, y: 0.25, z: -5.6, type: 'danger', room: 'hall' },
  { index: 11, x: -3.3, y: 0.25, z: -3.7, type: 'danger', room: 'hall' },
  { index: 12, x: -1.8, y: 0.25, z: -5.8, type: 'chest', room: 'hall', label: 'Magic Chest' },
  { index: 13, x: -1.2, y: 0.25, z: -4.2, type: 'safe', room: 'hall' },

  // Room 3: Spooky Gallery & Haunted Portrait (North-East: x > 0, z < 0)
  { index: 14, x: 1.2, y: 0.25, z: -4.2, type: 'safe', room: 'gallery' },
  { index: 15, x: 2.6, y: 0.25, z: -5.8, type: 'danger', room: 'gallery' },
  { index: 16, x: 4.6, y: 0.25, z: -5.6, type: 'danger', room: 'gallery' },
  { index: 17, x: 6.0, y: 0.25, z: -4.2, type: 'ghost', room: 'gallery', label: 'Ghost Trap!' },
  { index: 18, x: 5.2, y: 0.25, z: -2.4, type: 'danger', room: 'gallery' },
  { index: 19, x: 3.4, y: 0.25, z: -2.6, type: 'chest', room: 'gallery', label: 'Magic Chest' },
  { index: 20, x: 4.8, y: 0.25, z: -1.1, type: 'safe', room: 'gallery' },

  // Room 4: Grand Staircase (South-East: x > 0, z > 0) — climbs upward!
  { index: 21, x: 4.8, y: 0.35, z: 1.3, type: 'safe', room: 'stairs' },
  { index: 22, x: 6.1, y: 0.65, z: 2.6, type: 'danger', room: 'stairs' },
  { index: 23, x: 6.1, y: 1.05, z: 4.5, type: 'danger', room: 'stairs' },
  { index: 24, x: 4.8, y: 1.45, z: 6.0, type: 'chest', room: 'stairs', label: 'Magic Chest' },
  { index: 25, x: 3.0, y: 1.85, z: 6.0, type: 'danger', room: 'stairs' },
  { index: 26, x: 1.8, y: 2.25, z: 4.8, type: 'ghost', room: 'stairs', label: 'Ghost Trap!' },
  { index: 27, x: 3.3, y: 2.65, z: 3.6, type: 'danger', room: 'stairs' },
  { index: 28, x: 4.3, y: 3.05, z: 2.4, type: 'safe', room: 'stairs' },

  // Final Tower Balcony & Ghost Coffin
  { index: 29, x: 3.4, y: 3.45, z: 1.4, type: 'danger', room: 'stairs' },
  { index: 30, x: 2.4, y: 3.85, z: 2.2, type: 'safe', room: 'summit' },
  { index: 31, x: 1.5, y: 4.25, z: 1.5, type: 'finish', room: 'summit', label: 'Ghost Coffin!' },
];

export const FINISH_TILE_INDEX = BOARD_TILES.length - 1;
