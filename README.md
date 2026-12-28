# Ghost Castle 3D

A family-friendly, spooky-fun multiplayer web board game inspired by the classic 1985 **Ghost Castle** board game — featuring an interactive **3D Three.js Castle**, a crisp **2D Illustrated Board**, and three visual styles (**Modern**, **1985 Classic**, and **Scary Realistic**). Built to run on a single screen (Pass-and-Play), across phones/tablets/TVs, or **Hybrid Mode** hosted on a **Raspberry Pi**.

- **Repository:** https://github.com/ahmadalfy/ghost-castle-3d
- **Container Image:** `ghcr.io/ahmadalfy/ghost-castle-3d:latest`

## Features
- **Multi-Device Lobby + Hybrid Mode + 30s Auto-Roll Timer:** Browse active castle sessions, create/join rooms with a 4-letter code, add local co-players sharing one screen (`+ Add Local Player`), and never stall a turn thanks to the server-authoritative 30-second countdown.
- **Pass-and-Play Mode:** Play with 2–4 explorers on a single screen even without a server.
- **3D Interactive Castle & 2D Illustrated View:** Switch between 3D and 2D anytime mid-game.
- **3 Board Styles:** Switch live between **Modern**, **1985 Classic**, and **Scary Realistic** (with Grim Reaper wraith, Blood Moon, 3D rainstorm, lightning + thunder, and carved stone runes).
- **4 Classic Haunted Traps & Dramatic Cutscenes:** Secret Bookcase, Falling Axe, Haunted Portrait, and Grand Staircase + Glowing Whammy Skull.
- **Magic Items Mode & Classic 1985 Rules:** Ghost Shields, Turbo Boots, Skeleton Keys, and Boo Whistles.
- **Hybrid Audio Engine:** Built-in cartoon-spooky Web Audio synth + optional drop-in CC0 `.mp3` overrides in `public/sounds/`.

## Run Locally (Development)
```bash
git clone https://github.com/ahmadalfy/ghost-castle-3d.git
cd ghost-castle-3d
npm install
npm run build
npm start
```
Then open `http://localhost:3000` (or your computer's local IP on port `3000` from phones/tablets on the same Wi-Fi!).

For hot-reload frontend development alongside the live server:
```bash
# Terminal 1 (Server on :3000)
npm run dev:server

# Terminal 2 (Vite client on :5173, proxies /socket.io to :3000)
npm run dev
```

## Deploy to Raspberry Pi with Docker Compose / Portainer
1. Pushing to `main` or tagging a release (`v*.*.*`) triggers [`.github/workflows/docker-publish.yml`](.github/workflows/docker-publish.yml), which builds and publishes a **multi-arch (`linux/amd64` + `linux/arm64`)** Docker image to **GitHub Container Registry (`ghcr.io`)**.
2. In **Portainer** on your Raspberry Pi, create a new **Stack** using:
```yaml
services:
  ghost-castle:
    image: ghcr.io/ahmadalfy/ghost-castle-3d:latest
    container_name: ghost-castle-3d
    restart: unless-stopped
    ports:
      - "3000:3000"
    environment:
      - NODE_ENV=production
      - PORT=3000
```
3. Open `http://<raspberry-pi-ip>:3000` on everyone's phone, tablet, or living-room TV!
