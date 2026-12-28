# Ghost Castle 3D — Roadmap

## Completed
- [x] **Core 3D Ghost Castle** — Rotatable Three.js haunted castle with 4 rooms, glowing Whammy Skull, animated traps, and Ghost's Coffin finish.
- [x] **Magic Items & Classic Rules** — Ghost Shield, Turbo Boots, Skeleton Key, Boo Whistle, plus Classic 1985 rules toggle.
- [x] **Tumbling 3D Haunted Die & Dismissible Event Cards** — Animated 6-sided 3D die, floating mini-skulls on Ghost Trap tiles, and 5-second dismissible callout cards.
- [x] **Upgraded 3D Graphics & Auto-Camera** — Procedural stone/wood/marble textures, corner turrets, floating cliff island, painted Haunted Portrait, particle bursts, and automatic camera focus on each player's quarter at turn start.
- [x] **Step 1: 2D Illustrated Board View** — Crisp top-down SVG board with live `2D / 3D` switching and animated skull impact beams.
- [x] **Step 2: Mobile Screen Polish** — Responsive `100dvh` layout, compact player strip, and thumb-friendly controls for phones & tablets.

## Up Next (Core Release)
- [x] **Step 3: Multi-Device Server & Lobby**
  - Single-container Node + Express + Socket.IO server serving the web app + live WebSocket rooms.
  - Active Sessions Lobby: browse open games, create a new castle, join from phones/tablets/TV, plus Local Pass-and-Play option.
  - Server-authoritative **30-second turn timer** with automatic dice roll if time expires.
- [x] **Step 4: Open-Source Release & Raspberry Pi / Portainer Deployment**
  - Multi-stage `Dockerfile` and `docker-compose.yml`.
  - GitHub Actions workflow building multi-arch images (`linux/amd64`, `linux/arm64`) to `ghcr.io` for one-click Portainer deployment on Raspberry Pi.
- [x] **Step 5: Royalty-Free Audio & Visual Polish**
  - Hybrid audio engine with automatic CC0 `.mp3` loading from `public/sounds/` + upgraded procedural cartoon screams, wah-wah crying, spooky ghost giggles, metallic axe clangs, cheering fanfare, and optional haunted music-box ambience.

## Future Enhancements (Post-v1.0)
- [x] **Dramatic Trap Cutscenes** — Zoom in on the caught explorer, switch their face to a cartoon shocked/sad expression, and animate the specific trap launching them (Axe launch, Bookcase knockback, Portrait scare, Stairs bowling).
- [x] **Board Style Selector (`Simplified` vs `Original 1985 Castle`)** — Switch live in the HUD between the clean simplified castle and a vintage 1985 MB Games *Ghost Castle* palette in both 2D and 3D.
