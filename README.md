# Ghost Castle 3D

A family-friendly, spooky-fun multiplayer web board game inspired by the classic 1985 **Ghost Castle** board game — featuring both an interactive **3D Three.js Castle** and a crisp **2D Illustrated Board**, built to run on a single screen (Pass-and-Play) or across phones, tablets, and TVs hosted on a **Raspberry Pi**.

## Features
- **Multi-Device Lobby + 30s Auto-Roll Timer:** Browse active castle sessions, create/join rooms with a 4-letter code, and never stall a turn thanks to the server-authoritative 30-second countdown.
- **Pass-and-Play Mode:** Play with 2–4 explorers on a single screen even without a server.
- **3D Interactive Castle & 2D Illustrated View:** Switch between 3D and 2D anytime mid-game.
- **4 Classic Haunted Traps:** Secret Bookcase, Falling Axe, Haunted Portrait, and Grand Staircase + Glowing Whammy Skull.
- **Magic Items Mode & Classic 1985 Rules:** Ghost Shields, Turbo Boots, Skeleton Keys, and Boo Whistles.

## Run Locally (Development)
```bash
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
1. Push this repo to GitHub — the included [GitHub Actions workflow](.github/workflows/docker-publish.yml) automatically builds and publishes a **multi-arch (`linux/amd64` + `linux/arm64`)** Docker image to **GitHub Container Registry (`ghcr.io`)**.
2. In **Portainer** on your Raspberry Pi, create a new **Stack** using:
```yaml
services:
  ghost-castle:
    image: ghcr.io/<your-github-username>/ghost-castle-3d:latest
    container_name: ghost-castle-3d
    restart: unless-stopped
    ports:
      - "3000:3000"
    environment:
      - NODE_ENV=production
      - PORT=3000
```
3. Open `http://<raspberry-pi-ip>:3000` on everyone's phone, tablet, or living-room TV!
