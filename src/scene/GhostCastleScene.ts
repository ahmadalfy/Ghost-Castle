import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { BOARD_TILES } from '../game/boardData';
import { soundEngine } from '../game/soundEngine';
import { BoardTheme, CharacterAvatar, GameMode, PlayerState, RoomId } from '../game/types';
import {
  createAgedOakFloorTexture,
  createCheckerTileTexture,
  createGlowSpriteTexture,
  createHauntedPortraitTexture,
  createRealisticDungeonStoneTextures,
  createScaryPortraitTexture,
  createScaryRuneTileTexture,
  createStoneBrickTextures,
  createTileTopTexture,
  createWoodFloorTexture,
} from './textures';

export type CameraPreset = 'overview' | 'low' | 'top';

interface PawnVisual {
  group: THREE.Group;
  bodyMat: THREE.MeshStandardMaterial;
  shockedMouth: THREE.Mesh;
  shocked: boolean;
  currentPos: THREE.Vector3;
  tileIndex: number;
  isAnimating: boolean;
}

interface ActiveHop {
  playerId: string;
  path: THREE.Vector3[];
  segmentIndex: number;
  segmentProgress: number;
  durationPerStep: number;
  arcHeight: number;
  spin: boolean;
  onStep?: (stepIdx: number) => void;
  resolve: () => void;
}

interface SkullAnimation {
  room: RoomId;
  elapsed: number;
  totalDuration: number;
  trapFired: boolean;
  onTrapImpact?: () => void;
  resolve: () => void;
}

interface BurstParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
}

export class GhostCastleScene {
  private container: HTMLElement;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private renderer: THREE.WebGLRenderer;
  private controls: OrbitControls;
  private animationFrameId: number | null = null;
  private clock = new THREE.Clock();

  // Dynamic elements
  private pawns = new Map<string, PawnVisual>();
  private activeHops: ActiveHop[] = [];
  private activePlayerId: string | null = null;
  private activeRing: THREE.Mesh;

  // Haunted props for animation
  private ghostGroup!: THREE.Group;
  private towerGroup!: THREE.Group;
  private skullGroup!: THREE.Group;
  private skullLight!: THREE.PointLight;
  private skullAnim: SkullAnimation | null = null;

  // 4 Room Traps
  private axePivot!: THREE.Group;
  private bookcasePivot!: THREE.Group;
  private portraitPivot!: THREE.Group;
  private portraitGlowMat!: THREE.MeshStandardMaterial;
  private coffinLidPivot!: THREE.Group;
  private coffinClosed = false;

  // Trap animation timers (0 = idle, >0 = animating)
  private trapTimers: Record<RoomId, number> = {
    library: 0,
    hall: 0,
    gallery: 0,
    stairs: 0,
  };

  // Ambient sparkles, chests, ghost markers, torches & particles
  private fireflies!: THREE.Points;
  private starfield!: THREE.Points;
  private torchLights: THREE.PointLight[] = [];
  private torchSprites: THREE.Sprite[] = [];
  private chestMeshes: THREE.Group[] = [];
  private ghostTrapMarkers: THREE.Group[] = [];
  private roomHighlightMeshes = new Map<RoomId, THREE.Mesh>();
  private particles: BurstParticle[] = [];
  private victorySparkleTimer = 0;

  // Thunderstorm lightning & falling rain (Scary Realistic mode!)
  private lightningLight: THREE.DirectionalLight | null = null;
  private rainPoints: THREE.Points | null = null;
  private nextLightningAt = 3.5;
  private lightningFlash = 0;

  // Shared procedural textures
  private stoneTex = createStoneBrickTextures(3, 1.5);
  private towerStoneTex = createStoneBrickTextures(4, 3);
  private dungeonStoneTex = createRealisticDungeonStoneTextures(3, 1.5);
  private dungeonTowerTex = createRealisticDungeonStoneTextures(4, 3);
  private warmGlowTex = createGlowSpriteTexture('rgba(255,247,200,1)', 'rgba(251,146,60,0.55)');
  private greenGlowTex = createGlowSpriteTexture('rgba(220,252,231,1)', 'rgba(74,222,128,0.55)');

  // Camera transition
  private cameraLerpTargetPos: THREE.Vector3 | null = null;
  private cameraLerpTargetLook: THREE.Vector3 | null = null;
  private shakeIntensity = 0;

  private resizeObserver: ResizeObserver;
  private theme: BoardTheme;

  constructor(container: HTMLElement, mode: GameMode, theme: BoardTheme = 'simplified') {
    this.container = container;
    this.theme = theme;

    // Scene setup (Simplified Midnight vs Original 1985 vs Scary Realistic Manor!)
    this.scene = new THREE.Scene();
    const isClassic = theme === 'classic1985';
    const isScary = theme === 'scary';
    const bgHex = isScary ? '#030407' : isClassic ? '#14292e' : '#090518';
    this.scene.background = new THREE.Color(bgHex);
    this.scene.fog = new THREE.FogExp2(bgHex, isScary ? 0.028 : isClassic ? 0.011 : 0.017);

    // Camera
    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 160);
    this.camera.position.set(-14.5, 15.5, 17);

    // Renderer
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.18;
    container.appendChild(this.renderer.domElement);

    // Controls
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.07;
    this.controls.maxPolarAngle = Math.PI / 2 - 0.1;
    this.controls.minDistance = 8.5;
    this.controls.maxDistance = 35;
    this.controls.target.set(0, 1.8, 0);

    this.controls.addEventListener('start', () => {
      this.cameraLerpTargetPos = null;
      this.cameraLerpTargetLook = null;
    });

    // Active player glowing floor ring
    const ringGeo = new THREE.RingGeometry(0.48, 0.68, 28);
    const ringMat = new THREE.MeshBasicMaterial({
      color: '#fde047',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.92,
    });
    this.activeRing = new THREE.Mesh(ringGeo, ringMat);
    this.activeRing.rotation.x = -Math.PI / 2;
    this.activeRing.visible = false;
    this.scene.add(this.activeRing);

    // Build the enhanced 3D Haunted Castle world
    this.setupLights();
    this.buildSkyAndFireflies();
    this.buildFloatingCliffAndCastleBase();
    this.buildCastleExteriorProps();
    this.buildCentralGhostTower();
    this.buildFourRooms();
    this.buildBoardTiles(mode);
    this.buildGlowingSkull();

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    this.animate();
  }

  private setupLights() {
    const isClassic = this.theme === 'classic1985';
    const isScary = this.theme === 'scary';

    const ambient = new THREE.AmbientLight(
      isScary ? '#273043' : isClassic ? '#fef3c7' : '#7c6cb8',
      isScary ? 0.42 : isClassic ? 1.15 : 0.85
    );
    this.scene.add(ambient);

    const hemi = new THREE.HemisphereLight(
      isScary ? '#475569' : isClassic ? '#fef9c3' : '#a5b4fc',
      isScary ? '#09090b' : isClassic ? '#0f766e' : '#1e1038',
      isScary ? 0.35 : isClassic ? 0.9 : 0.7
    );
    this.scene.add(hemi);

    // Main directional light (Cold eerie storm-moon in Scary, Warm tabletop lamp in 1985, Moonlight in Modern)
    const moonLight = new THREE.DirectionalLight(
      isScary ? '#93c5fd' : isClassic ? '#fff7ed' : '#dbeafe',
      isScary ? 0.95 : isClassic ? 1.65 : 1.45
    );
    moonLight.position.set(14, 24, 12);
    moonLight.castShadow = true;
    moonLight.shadow.mapSize.width = 2048;
    moonLight.shadow.mapSize.height = 2048;
    moonLight.shadow.camera.near = 2;
    moonLight.shadow.camera.far = 55;
    const d = 13.5;
    moonLight.shadow.camera.left = -d;
    moonLight.shadow.camera.right = d;
    moonLight.shadow.camera.top = d;
    moonLight.shadow.camera.bottom = -d;
    moonLight.shadow.bias = -0.0005;
    this.scene.add(moonLight);

    // Rim light (Blood-crimson eerie glow in Scary mode, Purple rim otherwise)
    const rimLight = new THREE.DirectionalLight(isScary ? '#991b1b' : '#a855f7', isScary ? 0.55 : 0.65);
    rimLight.position.set(-16, 10, -14);
    this.scene.add(rimLight);

    // Periodic thunderstorm lightning flash light for Scary Realistic mode!
    if (isScary) {
      this.lightningLight = new THREE.DirectionalLight('#e0f2fe', 0);
      this.lightningLight.position.set(-12, 28, 16);
      this.scene.add(this.lightningLight);
    }
  }

  private addGlowingTorch(x: number, y: number, z: number, addLight = true) {
    // Iron brazier post
    const post = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.16, 1.1, 7),
      new THREE.MeshStandardMaterial({ color: '#1e293b', metalness: 0.7, roughness: 0.4 })
    );
    post.position.set(x, y - 0.55, z);
    this.scene.add(post);

    const bowl = new THREE.Mesh(
      new THREE.CylinderGeometry(0.26, 0.14, 0.22, 8),
      new THREE.MeshStandardMaterial({ color: '#334155', metalness: 0.7, roughness: 0.35 })
    );
    bowl.position.set(x, y, z);
    this.scene.add(bowl);

    // Inner bright flame cone
    const flame = new THREE.Mesh(
      new THREE.ConeGeometry(0.18, 0.48, 7),
      new THREE.MeshBasicMaterial({ color: '#fef08a' })
    );
    flame.position.set(x, y + 0.28, z);
    this.scene.add(flame);

    // Soft additive halo sprite so torches really GLOW!
    const spriteMat = new THREE.SpriteMaterial({
      map: this.warmGlowTex,
      blending: THREE.AdditiveBlending,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    const sprite = new THREE.Sprite(spriteMat);
    sprite.position.set(x, y + 0.32, z);
    sprite.scale.set(2.2, 2.2, 1);
    this.scene.add(sprite);
    this.torchSprites.push(sprite);

    if (addLight) {
      const light = new THREE.PointLight('#fb923c', 9, 13, 1.5);
      light.position.set(x, y + 0.45, z);
      this.scene.add(light);
      this.torchLights.push(light);
    }
  }

  private buildSkyAndFireflies() {
    // Starry night sky dome
    const starCount = 320;
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const r = 42 + Math.random() * 28;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI * 0.48;
      starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPos[i * 3 + 1] = r * Math.cos(phi) + 4;
      starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    this.starfield = new THREE.Points(
      starGeo,
      new THREE.PointsMaterial({ color: '#e2e8f0', size: 0.32, transparent: true, opacity: 0.85 })
    );
    this.scene.add(this.starfield);

    // Big luminous full moon (Looming BLOOD-RED MOON in Scary mode!)
    const isScary = this.theme === 'scary';
    const moonPos = new THREE.Vector3(18, 18, -28);
    const moon = new THREE.Mesh(
      new THREE.SphereGeometry(isScary ? 4.8 : 3.2, 28, 28),
      new THREE.MeshBasicMaterial({ color: isScary ? '#dc2626' : '#fef9c3' })
    );
    moon.position.copy(moonPos);
    this.scene.add(moon);

    const moonHalo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: createGlowSpriteTexture(
          isScary ? 'rgba(220,38,38,0.85)' : 'rgba(254,249,195,0.75)',
          isScary ? 'rgba(127,29,29,0.32)' : 'rgba(167,139,250,0.22)'
        ),
        blending: THREE.AdditiveBlending,
        transparent: true,
        depthWrite: false,
      })
    );
    moonHalo.position.copy(moonPos);
    moonHalo.scale.set(isScary ? 24 : 16, isScary ? 24 : 16, 1);
    this.scene.add(moonHalo);

    // 3D Falling Rainstorm streaks in Scary mode!
    if (isScary) {
      const rainCount = 420;
      const rainPos = new Float32Array(rainCount * 3);
      for (let i = 0; i < rainCount; i++) {
        rainPos[i * 3] = (Math.random() - 0.5) * 32;
        rainPos[i * 3 + 1] = Math.random() * 18;
        rainPos[i * 3 + 2] = (Math.random() - 0.5) * 32;
      }
      const rainGeo = new THREE.BufferGeometry();
      rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
      this.rainPoints = new THREE.Points(
        rainGeo,
        new THREE.PointsMaterial({
          color: '#94a3b8',
          size: 0.14,
          transparent: true,
          opacity: 0.6,
        })
      );
      this.scene.add(this.rainPoints);
    }

    // Floating ectoplasm fireflies
    const count = 110;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 30;
      positions[i * 3 + 1] = Math.random() * 12 + 0.6;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 30;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: '#bef264',
      size: 0.25,
      transparent: true,
      opacity: 0.82,
    });
    this.fireflies = new THREE.Points(geo, mat);
    this.scene.add(this.fireflies);
  }

  private buildFloatingCliffAndCastleBase() {
    // Craggy floating rocky island underneath the castle!
    const rockMat = new THREE.MeshStandardMaterial({
      color: '#1b162b',
      roughness: 0.92,
      flatShading: true,
    });
    const cliff = new THREE.Mesh(new THREE.ConeGeometry(13.2, 7.5, 9), rockMat);
    cliff.rotation.x = Math.PI;
    cliff.rotation.y = Math.PI / 9;
    cliff.position.y = -4.9;
    this.scene.add(cliff);

    // Secondary rocky outcrops under the cliff
    const outcropCoords: [number, number, number, number][] = [
      [-6.5, -3.2, 5.5, 2.8],
      [6.8, -3.5, -5.2, 3.1],
      [-5.8, -3.6, -6.0, 2.6],
      [6.2, -3.1, 6.2, 2.9],
    ];
    for (const [x, y, z, r] of outcropCoords) {
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 0), rockMat);
      rock.position.set(x, y, z);
      rock.scale.set(1.2, 0.85, 1.2);
      this.scene.add(rock);
    }

    // Thick stone courtyard foundation (Damp Weathered Dungeon Stone in Scary, Cream in 1985, Gothic in Modern)
    const isClassic = this.theme === 'classic1985';
    const isScary = this.theme === 'scary';
    const stoneWallMat = isScary
      ? new THREE.MeshStandardMaterial({
          map: this.dungeonStoneTex.map,
          bumpMap: this.dungeonStoneTex.bumpMap,
          bumpScale: 0.24,
          roughnessMap: this.dungeonStoneTex.roughnessMap,
          roughness: 0.85,
          metalness: 0.18,
        })
      : isClassic
        ? new THREE.MeshStandardMaterial({
            color: '#d6c39c',
            bumpMap: this.stoneTex.bumpMap,
            bumpScale: 0.08,
            roughness: 0.65,
            metalness: 0.05,
          })
        : new THREE.MeshStandardMaterial({
            map: this.stoneTex.map,
            bumpMap: this.stoneTex.bumpMap,
            bumpScale: 0.12,
            roughness: 0.8,
            metalness: 0.1,
          });

    const base = new THREE.Mesh(new THREE.BoxGeometry(17.0, 1.5, 17.0), stoneWallMat);
    base.position.y = -0.75;
    base.receiveShadow = true;
    this.scene.add(base);

    // Outer cutaway gothic stone walls with notched battlements (crenellations)
    const wallSegments: [number, number, number, number, number][] = [
      [0, -8.2, 16.8, 1.45, 0.48], // North wall
      [-8.2, 0, 0.48, 1.45, 16.8], // West wall
      [8.2, 0, 0.48, 1.45, 16.8], // East wall
      [2.3, 8.2, 12.2, 1.15, 0.48], // South wall (leaves gate open on SW)
    ];
    for (const [x, z, w, h, d] of wallSegments) {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), stoneWallMat);
      mesh.position.set(x, h / 2, z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.scene.add(mesh);

      // Add battlements along the top of the wall
      const horizontal = w > d;
      const length = horizontal ? w : d;
      const merlonCount = Math.floor(length / 1.5);
      for (let m = 0; m < merlonCount; m++) {
        const offset = -length / 2 + 0.75 + m * 1.5;
        const merlon = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.38, 0.56), stoneWallMat);
        merlon.position.set(
          horizontal ? x + offset : x,
          h + 0.18,
          horizontal ? z : z + offset
        );
        merlon.castShadow = true;
        this.scene.add(merlon);
      }
    }

    // 4 Corner Gothic Turrets with pointed roofs & glowing windows!
    const turretRoofMat = new THREE.MeshStandardMaterial({
      color: isScary ? '#18181b' : isClassic ? '#b91c1c' : '#31105e',
      roughness: isScary ? 0.6 : 0.45,
      metalness: isScary ? 0.35 : 0.15,
    });
    const windowMat = new THREE.MeshBasicMaterial({ color: '#fde047' });
    const cornerCoords: [number, number][] = [
      [-8.3, -8.3],
      [8.3, -8.3],
      [8.3, 8.3],
      [-8.3, 8.3],
    ];
    for (const [cx, cz] of cornerCoords) {
      const turret = new THREE.Group();
      const cyl = new THREE.Mesh(
        new THREE.CylinderGeometry(0.92, 1.05, 3.6, 10),
        stoneWallMat
      );
      cyl.position.y = 1.8;
      cyl.castShadow = true;
      cyl.receiveShadow = true;

      const roof = new THREE.Mesh(new THREE.ConeGeometry(1.22, 2.3, 10), turretRoofMat);
      roof.position.y = 4.65;
      roof.castShadow = true;

      const finial = new THREE.Mesh(
        new THREE.SphereGeometry(0.16, 8, 8),
        new THREE.MeshStandardMaterial({ color: '#facc15', metalness: 0.8, roughness: 0.2 })
      );
      finial.position.y = 5.85;

      // Glowing yellow window facing center
      const win = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.55, 0.14), windowMat);
      const angleToCenter = Math.atan2(-cx, -cz);
      win.position.set(Math.sin(angleToCenter) * 0.92, 2.3, Math.cos(angleToCenter) * 0.92);
      win.rotation.y = angleToCenter;

      turret.add(cyl, roof, finial, win);
      turret.position.set(cx, 0, cz);
      this.scene.add(turret);

      // Glowing torch right inside each corner!
      this.addGlowingTorch(cx * 0.87, 1.7, cz * 0.87, true);
    }

    // Cutaway interior divider walls between the 4 rooms (textured stone with arch pillars)
    const dividerSpecs: [number, number, number, number][] = [
      [0, -6.9, 0.4, 2.2],
      [0, -2.6, 0.4, 1.2],
      [0, 5.2, 0.4, 5.4],
      [-6.8, 0, 2.4, 0.4],
      [-2.7, 0, 1.4, 0.4],
      [6.8, 0, 2.4, 0.4],
      [2.7, 0, 1.4, 0.4],
    ];
    for (const [x, z, w, d] of dividerSpecs) {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, 1.45, d), stoneWallMat);
      mesh.position.set(x, 0.72, z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.scene.add(mesh);
    }
  }

  private buildCastleExteriorProps() {
    // Iron Front Gate Archway at Tile 0 (South-West entrance)
    const ironMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      metalness: 0.75,
      roughness: 0.35,
    });
    const gateGroup = new THREE.Group();
    gateGroup.position.set(-6.4, 0, 7.95);

    const postL = new THREE.Mesh(new THREE.BoxGeometry(0.32, 2.6, 0.32), ironMat);
    postL.position.set(-1.15, 1.3, 0);
    const postR = new THREE.Mesh(new THREE.BoxGeometry(0.32, 2.6, 0.32), ironMat);
    postR.position.set(1.15, 1.3, 0);
    const arch = new THREE.Mesh(
      new THREE.TorusGeometry(1.15, 0.14, 8, 16, Math.PI),
      ironMat
    );
    arch.position.set(0, 2.45, 0);
    gateGroup.add(postL, postR, arch);
    this.scene.add(gateGroup);

    // Exterior props: Crooked Cemetery Gravestones in Scary mode, Cute Jack-o'-Lanterns otherwise!
    const isScary = this.theme === 'scary';
    const propCoords: [number, number, number][] = [
      [-4.9, 0.36, 7.6],
      [-7.7, 0.36, 7.5],
      [7.4, 0.36, -7.4],
    ];
    if (isScary) {
      const graveMat = new THREE.MeshStandardMaterial({
        map: this.dungeonStoneTex.map,
        roughness: 0.9,
      });
      for (const [gx, , gz] of propCoords) {
        const grave = new THREE.Group();
        const slab = new THREE.Mesh(new THREE.BoxGeometry(0.68, 1.15, 0.2), graveMat);
        slab.position.y = 0.55;
        const archTop = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.2, 10), graveMat);
        archTop.rotation.x = Math.PI / 2;
        archTop.position.y = 1.12;
        grave.add(slab, archTop);
        grave.position.set(gx, 0.05, gz);
        grave.rotation.z = (Math.random() - 0.5) * 0.28;
        grave.rotation.y = (Math.random() - 0.5) * 0.4;
        this.scene.add(grave);
      }
    } else {
      for (const [px, py, pz] of propCoords) {
        const pumpkin = new THREE.Group();
        const body = new THREE.Mesh(
          new THREE.SphereGeometry(0.38, 12, 10),
          new THREE.MeshStandardMaterial({
            color: '#ea580c',
            emissive: '#c2410c',
            emissiveIntensity: 0.45,
            roughness: 0.6,
          })
        );
        body.scale.set(1.15, 0.85, 1.15);
        const stem = new THREE.Mesh(
          new THREE.CylinderGeometry(0.05, 0.08, 0.2, 6),
          new THREE.MeshStandardMaterial({ color: '#166534' })
        );
        stem.position.y = 0.34;
        const pEyeMat = new THREE.MeshBasicMaterial({ color: '#fef08a' });
        const e1 = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.12, 3), pEyeMat);
        e1.position.set(-0.12, 0.05, 0.38);
        const e2 = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.12, 3), pEyeMat);
        e2.position.set(0.12, 0.05, 0.38);
        pumpkin.add(body, stem, e1, e2);
        pumpkin.position.set(px, py, pz);
        this.scene.add(pumpkin);
      }
    }

    // Spooky gnarled bare trees perched on outer corners of the cliff
    const treeMat = new THREE.MeshStandardMaterial({ color: '#271729', roughness: 0.9 });
    const treeSpots: [number, number, number][] = [
      [-9.6, -0.3, 4.2],
      [9.6, -0.3, -3.5],
    ];
    for (const [tx, ty, tz] of treeSpots) {
      const tree = new THREE.Group();
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.38, 3.2, 7), treeMat);
      trunk.position.y = 1.6;
      trunk.rotation.z = 0.08;
      const b1 = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.15, 1.8, 6), treeMat);
      b1.position.set(0.55, 2.7, 0.2);
      b1.rotation.z = -0.85;
      const b2 = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.14, 1.6, 6), treeMat);
      b2.position.set(-0.55, 2.4, -0.2);
      b2.rotation.z = 0.9;
      tree.add(trunk, b1, b2);
      tree.position.set(tx, ty, tz);
      this.scene.add(tree);
    }
  }

  private buildCentralGhostTower() {
    this.towerGroup = new THREE.Group();
    const isClassic = this.theme === 'classic1985';
    const isScary = this.theme === 'scary';

    // Damp dungeon tower (Scary), Glow-in-the-dark green plastic (1985), or Gothic stone (Modern)
    const shaftMat = isScary
      ? new THREE.MeshStandardMaterial({
          map: this.dungeonTowerTex.map,
          bumpMap: this.dungeonTowerTex.bumpMap,
          bumpScale: 0.28,
          roughnessMap: this.dungeonTowerTex.roughnessMap,
          roughness: 0.85,
          metalness: 0.2,
        })
      : isClassic
        ? new THREE.MeshStandardMaterial({
            color: '#15803d',
            emissive: '#166534',
            emissiveIntensity: 0.45,
            roughness: 0.3,
            metalness: 0.1,
          })
        : new THREE.MeshStandardMaterial({
            map: this.towerStoneTex.map,
            bumpMap: this.towerStoneTex.bumpMap,
            bumpScale: 0.15,
            roughness: 0.72,
            metalness: 0.12,
          });
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.92, 5.7, 8), shaftMat);
    shaft.position.y = 2.85;
    shaft.castShadow = true;
    shaft.receiveShadow = true;
    this.towerGroup.add(shaft);

    // Ornamental stone crown battlements around top of tower
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.55, 0.35), shaftMat);
      tooth.position.set(Math.cos(a) * 1.48, 5.85, Math.sin(a) * 1.48);
      tooth.rotation.y = -a + Math.PI / 2;
      this.towerGroup.add(tooth);
    }

    // Glowing ectoplasm energy rim
    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(1.38, 0.16, 12, 24),
      new THREE.MeshStandardMaterial({
        color: '#4ade80',
        emissive: '#22c55e',
        emissiveIntensity: 1.25,
      })
    );
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 5.65;
    this.towerGroup.add(rim);

    // Glowing ectoplasm aura sprite above the chimney!
    const towerAura = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: this.greenGlowTex,
        blending: THREE.AdditiveBlending,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
      })
    );
    towerAura.position.set(0, 6.2, 0);
    towerAura.scale.set(5.2, 5.2, 1);
    this.towerGroup.add(towerAura);

    // Dark chute opening
    const hole = new THREE.Mesh(
      new THREE.CylinderGeometry(1.18, 1.18, 0.2, 16),
      new THREE.MeshBasicMaterial({ color: '#052e16' })
    );
    hole.position.y = 5.6;
    this.towerGroup.add(hole);

    // 4 Arched iron-trimmed exit chutes facing the 4 quadrants
    const chuteAngles = [Math.PI * 0.25, Math.PI * 0.75, -Math.PI * 0.75, -Math.PI * 0.25];
    const chuteMat = new THREE.MeshStandardMaterial({
      color: '#1e1b2e',
      metalness: 0.5,
      roughness: 0.6,
    });
    for (const angle of chuteAngles) {
      const arch = new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.15, 0.75), chuteMat);
      arch.position.set(Math.cos(angle) * 1.72, 0.65, Math.sin(angle) * 1.72);
      arch.rotation.y = -angle + Math.PI / 2;
      this.towerGroup.add(arch);
    }

    // Spooky-green inner tower point light
    const towerGlow = new THREE.PointLight('#4ade80', 14, 11, 1.4);
    towerGlow.position.set(0, 6.1, 0);
    this.towerGroup.add(towerGlow);

    // Central Tower Apparition: Hooded Grim Reaper Wraith in Scary mode vs Cute Ghost otherwise!
    this.ghostGroup = new THREE.Group();
    if (isScary) {
      const cloakMat = new THREE.MeshStandardMaterial({
        color: '#09090b',
        roughness: 0.9,
        transparent: true,
        opacity: 0.92,
      });
      const robe = new THREE.Mesh(new THREE.ConeGeometry(1.15, 2.5, 10), cloakMat);
      robe.position.y = 0.7;
      const hood = new THREE.Mesh(new THREE.ConeGeometry(0.75, 1.15, 8), cloakMat);
      hood.position.set(0, 1.9, -0.05);
      hood.rotation.x = 0.22;

      // Gaunt ivory skull face peering out from under the dark hood!
      const skullFace = new THREE.Mesh(
        new THREE.SphereGeometry(0.42, 14, 14),
        new THREE.MeshStandardMaterial({ color: '#d6d3d1', roughness: 0.6 })
      );
      skullFace.scale.set(0.88, 1.15, 0.85);
      skullFace.position.set(0, 1.55, 0.25);

      // Piercing glowing crimson eyes!
      const redEyeMat = new THREE.MeshBasicMaterial({ color: '#ff1e1e' });
      const re1 = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 8), redEyeMat);
      re1.position.set(-0.14, 1.62, 0.6);
      const re2 = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 8), redEyeMat);
      re2.position.set(0.14, 1.62, 0.6);

      // Long skeletal reaching arms
      const boneMat = new THREE.MeshStandardMaterial({ color: '#a8a29e', roughness: 0.7 });
      const armL = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 1.35, 6), boneMat);
      armL.position.set(-0.95, 1.05, 0.55);
      armL.rotation.set(0.95, 0, 0.45);
      const armR = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 1.35, 6), boneMat);
      armR.position.set(0.95, 1.05, 0.55);
      armR.rotation.set(0.95, 0, -0.45);

      const wraithGlow = new THREE.PointLight('#dc2626', 8, 7, 1.5);
      wraithGlow.position.set(0, 1.5, 0.8);

      this.ghostGroup.add(robe, hood, skullFace, re1, re2, armL, armR, wraithGlow);
    } else {
      const ghostMat = new THREE.MeshStandardMaterial({
        color: isClassic ? '#bef264' : '#f0fdf4',
        emissive: isClassic ? '#65a30d' : '#38bdf8',
        emissiveIntensity: isClassic ? 1.1 : 0.75,
        transparent: true,
        opacity: 0.9,
        roughness: 0.15,
      });

      const ghostHead = new THREE.Mesh(new THREE.SphereGeometry(0.88, 22, 22), ghostMat);
      ghostHead.position.y = 1.08;
      this.ghostGroup.add(ghostHead);

      const ghostBody = new THREE.Mesh(new THREE.CylinderGeometry(0.84, 1.12, 1.2, 18), ghostMat);
      ghostBody.position.y = 0.52;
      this.ghostGroup.add(ghostBody);

      const armGeo = new THREE.CapsuleGeometry(0.2, 0.55, 6, 10);
      const leftArm = new THREE.Mesh(armGeo, ghostMat);
      leftArm.position.set(-0.98, 0.82, 0.22);
      leftArm.rotation.z = 0.75;
      const rightArm = new THREE.Mesh(armGeo, ghostMat);
      rightArm.position.set(0.98, 0.82, 0.22);
      rightArm.rotation.z = -0.75;
      this.ghostGroup.add(leftArm, rightArm);

      const eyeMat = new THREE.MeshBasicMaterial({ color: '#0f172a' });
      const shineMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
      const leftEye = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 10), eyeMat);
      leftEye.position.set(-0.29, 1.2, 0.78);
      const rightEye = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 10), eyeMat);
      rightEye.position.set(0.29, 1.2, 0.78);
      const shineL = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 6), shineMat);
      shineL.position.set(-0.24, 1.25, 0.9);
      const shineR = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 6), shineMat);
      shineR.position.set(0.34, 1.25, 0.9);
      const mouth = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 10), eyeMat);
      mouth.scale.set(0.85, 1.3, 0.6);
      mouth.position.set(0, 0.82, 0.8);
      this.ghostGroup.add(leftEye, rightEye, shineL, shineR, mouth);
    }

    this.ghostGroup.position.set(0, 6.35, 0);
    this.towerGroup.add(this.ghostGroup);

    this.scene.add(this.towerGroup);
  }

  private buildFourRooms() {
    // Rich textured quadrant floors (Simplified Modern vs 1985 Vintage vs Scary Realistic Manor!)
    const isClassic = this.theme === 'classic1985';
    const isScary = this.theme === 'scary';
    const agedOak = isScary ? createAgedOakFloorTexture() : null;

    const libraryFloorTex = isScary
      ? agedOak!.map
      : isClassic
        ? createCheckerTileTexture('#b45309', '#78350f')
        : createWoodFloorTexture();
    const hallFloorTex = isScary
      ? createCheckerTileTexture('#18181b', '#09090b')
      : isClassic
        ? createCheckerTileTexture('#e7e5e4', '#1c1917')
        : createCheckerTileTexture('#2b1d2e', '#1a1120');
    const galleryFloorTex = isScary
      ? createCheckerTileTexture('#141c1b', '#080c0c')
      : isClassic
        ? createCheckerTileTexture('#14b8a6', '#0f766e')
        : createCheckerTileTexture('#13352f', '#0a1f1c');
    const stairsFloorTex = isScary
      ? createCheckerTileTexture('#241015', '#0f0709')
      : isClassic
        ? createCheckerTileTexture('#991b1b', '#7f1d1d')
        : createCheckerTileTexture('#2f194a', '#1b0e2e');

    const roomSpecs: {
      id: RoomId;
      x: number;
      z: number;
      tex: THREE.CanvasTexture;
      glowColor: string;
    }[] = [
      { id: 'library', x: -4, z: 4, tex: libraryFloorTex, glowColor: '#f59e0b' },
      { id: 'hall', x: -4, z: -4, tex: hallFloorTex, glowColor: '#ef4444' },
      { id: 'gallery', x: 4, z: -4, tex: galleryFloorTex, glowColor: '#10b981' },
      { id: 'stairs', x: 4, z: 4, tex: stairsFloorTex, glowColor: '#a855f7' },
    ];

    for (const r of roomSpecs) {
      const floor = new THREE.Mesh(
        new THREE.BoxGeometry(7.8, 0.1, 7.8),
        new THREE.MeshStandardMaterial({ map: r.tex, roughness: 0.72, metalness: 0.08 })
      );
      floor.position.set(r.x, 0.05, r.z);
      floor.receiveShadow = true;
      this.scene.add(floor);

      // Highlight flash plane when trap hits this room
      const hl = new THREE.Mesh(
        new THREE.PlaneGeometry(7.6, 7.6),
        new THREE.MeshBasicMaterial({
          color: r.glowColor,
          transparent: true,
          opacity: 0,
          side: THREE.DoubleSide,
        })
      );
      hl.rotation.x = -Math.PI / 2;
      hl.position.set(r.x, 0.12, r.z);
      this.scene.add(hl);
      this.roomHighlightMeshes.set(r.id, hl);
    }

    // === ROOM 1: HAUNTED LIBRARY (Secret Bookcase + Cozy Rug + Spell Table) ===
    const rug = new THREE.Mesh(
      new THREE.BoxGeometry(3.4, 0.04, 2.4),
      new THREE.MeshStandardMaterial({ color: '#7f1d1d', roughness: 0.9 })
    );
    rug.position.set(-4.3, 0.11, 4.7);
    const rugTrim = new THREE.Mesh(
      new THREE.BoxGeometry(3.6, 0.03, 2.6),
      new THREE.MeshStandardMaterial({ color: '#d97706', roughness: 0.7 })
    );
    rugTrim.position.set(-4.3, 0.1, 4.7);
    this.scene.add(rug, rugTrim);

    this.bookcasePivot = new THREE.Group();
    this.bookcasePivot.position.set(-7.6, 0.1, 4.7);
    const woodMat = new THREE.MeshStandardMaterial({ color: '#5c2d16', roughness: 0.65 });
    const shelfFrame = new THREE.Mesh(new THREE.BoxGeometry(0.78, 3.0, 2.8), woodMat);
    shelfFrame.position.set(0.36, 1.5, -1.4);
    shelfFrame.castShadow = true;
    this.bookcasePivot.add(shelfFrame);

    const bookColors = ['#ef4444', '#3b82f6', '#eab308', '#22c55e', '#a855f7', '#ec4899'];
    for (let row = 0; row < 3; row++) {
      for (let b = 0; b < 7; b++) {
        const bookH = 0.44 + ((row + b) % 3) * 0.07;
        const book = new THREE.Mesh(
          new THREE.BoxGeometry(0.45, bookH, 0.26),
          new THREE.MeshStandardMaterial({ color: bookColors[(row * 2 + b) % bookColors.length] })
        );
        book.position.set(0.6, 0.52 + row * 0.86, -0.35 - b * 0.34);
        this.bookcasePivot.add(book);
      }
    }
    this.scene.add(this.bookcasePivot);

    // === ROOM 2: GREAT HALL (Ectoplasm Pit + Wooden Bridge + Double-Bladed Falling Axe) ===
    const pitGlow = new THREE.Mesh(
      new THREE.PlaneGeometry(3.6, 2.2),
      new THREE.MeshBasicMaterial({ color: '#7e22ce', transparent: true, opacity: 0.45 })
    );
    pitGlow.rotation.x = -Math.PI / 2;
    pitGlow.position.set(-4.1, 0.12, -4.0);
    this.scene.add(pitGlow);

    const frameMat = new THREE.MeshStandardMaterial({ color: '#451a03', roughness: 0.78 });
    const leftPost = new THREE.Mesh(new THREE.BoxGeometry(0.38, 4.1, 0.38), frameMat);
    leftPost.position.set(-5.9, 2.05, -4.0);
    leftPost.castShadow = true;
    const rightPost = new THREE.Mesh(new THREE.BoxGeometry(0.38, 4.1, 0.38), frameMat);
    rightPost.position.set(-2.3, 2.05, -4.0);
    rightPost.castShadow = true;
    const crossBeam = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.42, 0.42), frameMat);
    crossBeam.position.set(-4.1, 4.0, -4.0);
    crossBeam.castShadow = true;
    this.scene.add(leftPost, rightPost, crossBeam);

    this.axePivot = new THREE.Group();
    this.axePivot.position.set(-4.1, 3.85, -4.0);
    const handle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.1, 0.1, 2.6, 10),
      new THREE.MeshStandardMaterial({ color: '#92400e', roughness: 0.6 })
    );
    handle.position.y = -1.3;
    const axeMat = new THREE.MeshStandardMaterial({
      color: '#f1f5f9',
      metalness: 0.85,
      roughness: 0.18,
      emissive: '#ef4444',
      emissiveIntensity: 0.25,
    });
    // Stylized curved double-bladed cartoon axe!
    const bladeCenter = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.55, 10), axeMat);
    bladeCenter.rotation.z = Math.PI / 2;
    bladeCenter.position.y = -2.45;
    const bladeLeft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.58, 0.58, 0.12, 14, 1, false, 0, Math.PI),
      axeMat
    );
    bladeLeft.rotation.x = Math.PI / 2;
    bladeLeft.rotation.z = Math.PI / 2;
    bladeLeft.position.set(-0.42, -2.45, 0);
    const bladeRight = bladeLeft.clone();
    bladeRight.rotation.z = -Math.PI / 2;
    bladeRight.position.set(0.42, -2.45, 0);

    this.axePivot.add(handle, bladeCenter, bladeLeft, bladeRight);
    this.axePivot.rotation.x = -0.95;
    this.scene.add(this.axePivot);

    // === ROOM 3: SPOOKY GALLERY (Painted Portrait: Chiaroscuro Horror in Scary mode!) ===
    const portraitTex = isScary ? createScaryPortraitTexture() : createHauntedPortraitTexture();
    this.portraitPivot = new THREE.Group();
    this.portraitPivot.position.set(4.1, 1.95, -7.8);

    const goldMat = new THREE.MeshStandardMaterial({
      color: isScary ? '#785a28' : '#eab308',
      metalness: 0.78,
      roughness: isScary ? 0.45 : 0.22,
    });
    const goldFrame = new THREE.Mesh(new THREE.BoxGeometry(2.6, 3.0, 0.24), goldMat);
    goldFrame.castShadow = true;

    this.portraitGlowMat = new THREE.MeshStandardMaterial({
      map: portraitTex,
      emissive: isScary ? '#7f1d1d' : '#10b981',
      emissiveIntensity: isScary ? 0.15 : 0.2,
      roughness: 0.45,
    });
    const canvas = new THREE.Mesh(new THREE.BoxGeometry(2.1, 2.5, 0.28), this.portraitGlowMat);

    // Glowing eyes protruding subtly from the painted portrait (blood-red in Scary mode!)
    const pEyeMat = new THREE.MeshBasicMaterial({ color: isScary ? '#ef4444' : '#fde047' });
    const pEye1 = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), pEyeMat);
    pEye1.position.set(-0.22, 0.22, 0.16);
    const pEye2 = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), pEyeMat);
    pEye2.position.set(0.22, 0.22, 0.16);
    this.portraitPivot.add(goldFrame, canvas, pEye1, pEye2);
    this.scene.add(this.portraitPivot);

    // === ROOM 4: GRAND STAIRCASE & HEXAGONAL GHOST COFFIN ===
    const stairStoneMat = new THREE.MeshStandardMaterial({
      map: this.stoneTex.map,
      bumpMap: this.stoneTex.bumpMap,
      bumpScale: 0.1,
      color: '#a78bfa',
      roughness: 0.75,
    });
    const carpetMat = new THREE.MeshStandardMaterial({
      color: isClassic ? '#dc2626' : '#7e22ce',
      roughness: 0.55,
      metalness: 0.1,
    });
    for (let i = 21; i <= 31; i++) {
      const t = BOARD_TILES[i];
      const pillarH = Math.max(0.22, t.y - 0.04);
      const pillar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.76, 0.88, pillarH, 8),
        stairStoneMat
      );
      pillar.position.set(t.x, pillarH / 2, t.z);
      pillar.castShadow = true;
      pillar.receiveShadow = true;
      this.scene.add(pillar);

      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, 0.09, 8), carpetMat);
      cap.position.set(t.x, t.y - 0.05, t.z);
      this.scene.add(cap);
    }

    // Classic Tapered Hexagonal Ghost Coffin at Tile 31 (Finish!)
    const finishTile = BOARD_TILES[31];
    const coffinShape = new THREE.Shape();
    coffinShape.moveTo(-0.36, -0.9);
    coffinShape.lineTo(0.36, -0.9);
    coffinShape.lineTo(0.62, -0.25);
    coffinShape.lineTo(0.42, 0.9);
    coffinShape.lineTo(-0.42, 0.9);
    coffinShape.lineTo(-0.62, -0.25);
    coffinShape.closePath();

    const coffinBaseGroup = new THREE.Group();
    coffinBaseGroup.position.set(finishTile.x + 0.08, finishTile.y + 0.06, finishTile.z + 0.08);
    coffinBaseGroup.rotation.y = Math.PI * 0.25;

    const coffinMat = new THREE.MeshStandardMaterial({
      color: '#4c1d95',
      roughness: 0.45,
      metalness: 0.3,
    });
    const coffinGeo = new THREE.ExtrudeGeometry(coffinShape, {
      depth: 0.48,
      bevelEnabled: true,
      bevelThickness: 0.04,
      bevelSize: 0.04,
    });
    coffinGeo.rotateX(-Math.PI / 2);
    const coffinBox = new THREE.Mesh(coffinGeo, coffinMat);
    coffinBox.castShadow = true;
    coffinBaseGroup.add(coffinBox);

    // Eerie glowing green ectoplasm inside the open coffin
    const insideGlow = new THREE.Mesh(
      new THREE.ShapeGeometry(coffinShape),
      new THREE.MeshBasicMaterial({ color: '#4ade80' })
    );
    insideGlow.rotation.x = -Math.PI / 2;
    insideGlow.scale.set(0.82, 0.82, 1);
    insideGlow.position.y = 0.53;
    coffinBaseGroup.add(insideGlow);

    // Hinged Hexagonal Coffin Lid (slams shut on victory!)
    this.coffinLidPivot = new THREE.Group();
    this.coffinLidPivot.position.set(-0.55, 0.54, 0);
    const lidGeo = new THREE.ExtrudeGeometry(coffinShape, {
      depth: 0.1,
      bevelEnabled: true,
      bevelThickness: 0.03,
      bevelSize: 0.03,
    });
    lidGeo.rotateX(-Math.PI / 2);
    const lidMesh = new THREE.Mesh(
      lidGeo,
      new THREE.MeshStandardMaterial({ color: '#6d28d9', metalness: 0.35, roughness: 0.35 })
    );
    lidMesh.position.set(0.55, 0, 0);
    const goldCross = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.16, 0.95),
      goldMat
    );
    goldCross.position.set(0.55, 0.08, 0);
    const goldCrossBar = new THREE.Mesh(
      new THREE.BoxGeometry(0.65, 0.16, 0.22),
      goldMat
    );
    goldCrossBar.position.set(0.55, 0.08, -0.18);
    this.coffinLidPivot.add(lidMesh, goldCross, goldCrossBar);
    this.coffinLidPivot.rotation.z = 1.65;
    coffinBaseGroup.add(this.coffinLidPivot);

    this.scene.add(coffinBaseGroup);
  }

  private buildBoardTiles(mode: GameMode) {
    const isScary = this.theme === 'scary';
    // Carved gothic stone runes in Scary mode vs bright kid-friendly icons otherwise!
    const topTextures = isScary
      ? {
          start: createScaryRuneTileTexture('start'),
          safe: createScaryRuneTileTexture('safe'),
          danger: createScaryRuneTileTexture('danger'),
          ghost: createScaryRuneTileTexture('ghost'),
          chest: createScaryRuneTileTexture('chest'),
          finish: createScaryRuneTileTexture('finish'),
        }
      : {
          start: createTileTopTexture('#0284c7', '#7dd3fc', '🚪'),
          safe: createTileTopTexture('#1d4ed8', '#60a5fa', '🛡️'),
          danger: createTileTopTexture('#b91c1c', '#f87171', '⚡'),
          ghost: createTileTopTexture('#15803d', '#4ade80', '💀'),
          chest: createTileTopTexture('#b45309', '#fde047', '✨'),
          finish: createTileTopTexture('#ca8a04', '#fef08a', '🏆'),
        };

    const sideColors = isScary
      ? {
          start: '#27272a',
          safe: '#1e3a5f',
          danger: '#450a0a',
          ghost: '#1a2e05',
          chest: '#451a03',
          finish: '#422006',
        }
      : {
          start: '#0369a1',
          safe: '#1e40af',
          danger: '#991b1b',
          ghost: '#166534',
          chest: '#92400e',
          finish: '#a16207',
        };

    for (let i = 0; i < BOARD_TILES.length; i++) {
      const tile = BOARD_TILES[i];
      const effectiveType = tile.type === 'chest' && mode === 'classic' ? 'safe' : tile.type;
      const radius = tile.type === 'start' || tile.type === 'finish' ? 0.74 : 0.58;

      const sideMat = new THREE.MeshStandardMaterial({
        color: sideColors[effectiveType],
        roughness: 0.5,
      });
      const topMat = new THREE.MeshStandardMaterial({
        map: topTextures[effectiveType],
        emissive: sideColors[effectiveType],
        emissiveIntensity: effectiveType === 'ghost' || effectiveType === 'finish' ? 0.45 : 0.18,
        roughness: 0.4,
      });

      const tileMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(radius, radius * 1.08, 0.15, 20),
        [sideMat, topMat, sideMat]
      );
      tileMesh.position.set(tile.x, tile.y - 0.06, tile.z);
      tileMesh.receiveShadow = true;
      tileMesh.castShadow = true;
      this.scene.add(tileMesh);

      // Decorative floating magic chest on gold chest tiles
      if (effectiveType === 'chest') {
        const chest = new THREE.Group();
        const box = new THREE.Mesh(
          new THREE.BoxGeometry(0.44, 0.3, 0.32),
          new THREE.MeshStandardMaterial({
            color: '#f59e0b',
            emissive: '#d97706',
            emissiveIntensity: 0.45,
            metalness: 0.55,
            roughness: 0.25,
          })
        );
        const lid = new THREE.Mesh(
          new THREE.CylinderGeometry(0.16, 0.16, 0.44, 8, 1, false, 0, Math.PI),
          new THREE.MeshStandardMaterial({ color: '#d97706', metalness: 0.5, roughness: 0.3 })
        );
        lid.rotation.z = Math.PI / 2;
        lid.position.y = 0.14;
        const band = new THREE.Mesh(
          new THREE.BoxGeometry(0.47, 0.08, 0.35),
          new THREE.MeshStandardMaterial({ color: '#fef08a', metalness: 0.85, roughness: 0.2 })
        );
        chest.add(box, lid, band);
        chest.userData.baseY = tile.y + 0.5;
        chest.position.set(tile.x, tile.y + 0.5, tile.z);
        this.scene.add(chest);
        this.chestMeshes.push(chest);
      }

      // Floating glowing mini-skull above green Ghost Trap tiles
      if (effectiveType === 'ghost') {
        const marker = new THREE.Group();
        const miniSkullMat = new THREE.MeshStandardMaterial({
          color: '#ecfccb',
          emissive: '#4ade80',
          emissiveIntensity: 1.0,
          roughness: 0.25,
        });
        const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 12), miniSkullMat);
        const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.12, 0.18), miniSkullMat);
        jaw.position.set(0, -0.15, 0.04);
        const eyeMat = new THREE.MeshBasicMaterial({ color: '#052e16' });
        const e1 = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), eyeMat);
        e1.position.set(-0.08, 0.02, 0.19);
        const e2 = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), eyeMat);
        e2.position.set(0.08, 0.02, 0.19);
        marker.add(head, jaw, e1, e2);
        marker.userData.baseY = tile.y + 0.58;
        marker.position.set(tile.x, tile.y + 0.58, tile.z);
        this.scene.add(marker);
        this.ghostTrapMarkers.push(marker);
      }

      // Glowing stepping-dot connector between consecutive tiles
      if (i < BOARD_TILES.length - 1) {
        const next = BOARD_TILES[i + 1];
        const dot = new THREE.Mesh(
          new THREE.SphereGeometry(0.09, 8, 8),
          new THREE.MeshBasicMaterial({ color: '#e2e8f0', transparent: true, opacity: 0.72 })
        );
        dot.position.set((tile.x + next.x) / 2, (tile.y + next.y) / 2, (tile.z + next.z) / 2);
        this.scene.add(dot);
      }
    }
  }

  private buildGlowingSkull() {
    this.skullGroup = new THREE.Group();
    const isScary = this.theme === 'scary';

    // Realistic aged ivory bone skull in Scary mode vs glowing neon-green Whammy Skull!
    const skullMat = isScary
      ? new THREE.MeshStandardMaterial({
          color: '#e7e5e4',
          emissive: '#44403c',
          emissiveIntensity: 0.25,
          roughness: 0.45,
          metalness: 0.08,
        })
      : new THREE.MeshStandardMaterial({
          color: '#f7fee7',
          emissive: '#84cc16',
          emissiveIntensity: 1.35,
          roughness: 0.2,
        });
    const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.44, 18, 18), skullMat);
    const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.25, 0.38), skullMat);
    jaw.position.set(0, -0.32, 0.1);

    const eyeMat = new THREE.MeshBasicMaterial({ color: '#052e16' });
    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 10), eyeMat);
    eyeL.position.set(-0.16, 0.05, 0.37);
    const eyeR = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 10), eyeMat);
    eyeR.position.set(0.16, 0.05, 0.37);

    // Glow halo around the Whammy Skull!
    const skullHalo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: this.greenGlowTex,
        blending: THREE.AdditiveBlending,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
      })
    );
    skullHalo.scale.set(2.4, 2.4, 1);

    this.skullLight = new THREE.PointLight('#a3e635', 16, 10, 1.4);
    this.skullGroup.add(cranium, jaw, eyeL, eyeR, skullHalo, this.skullLight);
    this.skullGroup.visible = false;
    this.scene.add(this.skullGroup);
  }

  private createPawnMesh(
    avatar: CharacterAvatar,
    color: string
  ): { group: THREE.Group; bodyMat: THREE.MeshStandardMaterial; shockedMouth: THREE.Mesh } {
    const group = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({
      color,
      roughness: 0.32,
      metalness: 0.18,
    });

    // Little boots/pedestal base
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(0.35, 0.38, 0.1, 16),
      new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.5 })
    );
    base.position.y = 0.05;
    group.add(base);

    // Tapered cape body + collar trim
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.36, 0.72, 16), bodyMat);
    body.position.y = 0.44;
    body.castShadow = true;
    group.add(body);

    const collar = new THREE.Mesh(
      new THREE.TorusGeometry(0.2, 0.05, 8, 16),
      new THREE.MeshStandardMaterial({ color: '#fef08a', metalness: 0.5, roughness: 0.3 })
    );
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 0.78;
    group.add(collar);

    // Expressive head
    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.25, 16, 16),
      new THREE.MeshStandardMaterial({ color: '#fde68a', roughness: 0.48 })
    );
    head.position.y = 0.96;
    head.castShadow = true;
    group.add(head);

    // Cute eyes with bright white highlights
    const eyeMat = new THREE.MeshBasicMaterial({ color: '#0f172a' });
    const shineMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
    const e1 = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), eyeMat);
    e1.position.set(-0.085, 0.99, 0.22);
    const e2 = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), eyeMat);
    e2.position.set(0.085, 0.99, 0.22);
    const s1 = new THREE.Mesh(new THREE.SphereGeometry(0.016, 6, 6), shineMat);
    s1.position.set(-0.07, 1.01, 0.26);
    const s2 = new THREE.Mesh(new THREE.SphereGeometry(0.016, 6, 6), shineMat);
    s2.position.set(0.1, 1.01, 0.26);
    // Shocked/sad wide-open O-mouth (shown during trap cutscenes!)
    const shockedMouth = new THREE.Mesh(
      new THREE.SphereGeometry(0.065, 8, 8),
      new THREE.MeshBasicMaterial({ color: '#0f172a' })
    );
    shockedMouth.scale.set(0.85, 1.35, 0.6);
    shockedMouth.position.set(0, 0.87, 0.22);
    shockedMouth.visible = false;
    group.add(e1, e2, s1, s2, shockedMouth);

    // Avatar-specific 3D accessories
    if (avatar === 'wizard') {
      const hatMat = new THREE.MeshStandardMaterial({
        color: '#4c1d95',
        emissive: '#7e22ce',
        emissiveIntensity: 0.35,
      });
      const hat = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.58, 14), hatMat);
      hat.position.y = 1.4;
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.05, 16), hatMat);
      brim.position.y = 1.13;
      const star = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.07, 0),
        new THREE.MeshBasicMaterial({ color: '#fde047' })
      );
      star.position.set(0, 1.38, 0.2);
      group.add(hat, brim, star);
    } else if (avatar === 'cat') {
      const earGeo = new THREE.ConeGeometry(0.095, 0.24, 6);
      const ear1 = new THREE.Mesh(earGeo, bodyMat);
      ear1.position.set(-0.15, 1.22, 0);
      ear1.rotation.z = 0.28;
      const ear2 = new THREE.Mesh(earGeo, bodyMat);
      ear2.position.set(0.15, 1.22, 0);
      ear2.rotation.z = -0.28;
      // Cute curved cat tail!
      const tail = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.34, 4, 8), bodyMat);
      tail.position.set(0, 0.36, -0.34);
      tail.rotation.x = -0.8;
      group.add(ear1, ear2, tail);
    } else if (avatar === 'detective') {
      const hatMat = new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.65 });
      const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.23, 0.22, 12), hatMat);
      crown.position.y = 1.24;
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.05, 12), hatMat);
      brim.position.y = 1.15;
      // Little golden magnifying glass!
      const lensRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.1, 0.025, 8, 14),
        new THREE.MeshStandardMaterial({ color: '#facc15', metalness: 0.8 })
      );
      lensRing.position.set(0.36, 0.65, 0.2);
      group.add(crown, brim, lensRing);
    } else {
      // Flashlight Kid: cap + glowing yellow flashlight with visible light beam cone!
      const cap = new THREE.Mesh(
        new THREE.SphereGeometry(0.26, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2),
        bodyMat
      );
      cap.position.y = 1.02;
      const flashlight = new THREE.Mesh(
        new THREE.CylinderGeometry(0.055, 0.065, 0.28, 8),
        new THREE.MeshStandardMaterial({ color: '#facc15', emissive: '#fde047', emissiveIntensity: 0.9 })
      );
      flashlight.rotation.x = Math.PI / 2;
      flashlight.position.set(0.34, 0.62, 0.2);
      const beam = new THREE.Mesh(
        new THREE.ConeGeometry(0.26, 0.85, 10, 1, true),
        new THREE.MeshBasicMaterial({
          color: '#fef08a',
          transparent: true,
          opacity: 0.24,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      beam.rotation.x = -Math.PI / 2;
      beam.position.set(0.34, 0.62, 0.72);
      group.add(cap, flashlight, beam);
    }

    return { group, bodyMat, shockedMouth };
  }

  private spawnBurstParticles(origin: THREE.Vector3, colorHex: string, count = 24) {
    const geo = new THREE.OctahedronGeometry(0.12, 0);
    const mat = new THREE.MeshBasicMaterial({ color: colorHex });
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.copy(origin);
      const angle = Math.random() * Math.PI * 2;
      const speed = 2.0 + Math.random() * 4.2;
      const vel = new THREE.Vector3(
        Math.cos(angle) * speed,
        2.5 + Math.random() * 4.5,
        Math.sin(angle) * speed
      );
      this.scene.add(mesh);
      this.particles.push({ mesh, vel, life: 0, maxLife: 0.75 + Math.random() * 0.55 });
    }
  }

  private getTilePositionWithOffset(
    tileIndex: number,
    playerId: string,
    allPlayers: PlayerState[]
  ): THREE.Vector3 {
    const tile = BOARD_TILES[tileIndex] || BOARD_TILES[0];
    const sameTilePlayers = allPlayers.filter((p) => p.tileIndex === tileIndex);
    if (sameTilePlayers.length <= 1) {
      return new THREE.Vector3(tile.x, tile.y, tile.z);
    }
    const slot = Math.max(0, sameTilePlayers.findIndex((p) => p.id === playerId));
    const angle = (slot / sameTilePlayers.length) * Math.PI * 2 + Math.PI / 4;
    const radius = 0.35;
    return new THREE.Vector3(
      tile.x + Math.cos(angle) * radius,
      tile.y,
      tile.z + Math.sin(angle) * radius
    );
  }

  public syncPlayers(players: PlayerState[], activePlayerId: string | null) {
    this.activePlayerId = activePlayerId;

    for (const p of players) {
      if (!this.pawns.has(p.id)) {
        const { group, bodyMat, shockedMouth } = this.createPawnMesh(p.avatar, p.color);
        const pos = this.getTilePositionWithOffset(p.tileIndex, p.id, players);
        group.position.copy(pos);
        this.scene.add(group);
        this.pawns.set(p.id, {
          group,
          bodyMat,
          shockedMouth,
          shocked: false,
          currentPos: pos.clone(),
          tileIndex: p.tileIndex,
          isAnimating: false,
        });
      }
    }

    for (const p of players) {
      const visual = this.pawns.get(p.id);
      if (visual && !visual.isAnimating) {
        const target = this.getTilePositionWithOffset(p.tileIndex, p.id, players);
        visual.currentPos.copy(target);
        visual.group.position.copy(target);
        visual.tileIndex = p.tileIndex;
      }
    }
  }

  public animatePawnMove(
    playerId: string,
    fromTile: number,
    toTile: number,
    allPlayers: PlayerState[],
    options?: { spooked?: boolean; onStep?: (stepIdx: number) => void }
  ): Promise<void> {
    const visual = this.pawns.get(playerId);
    if (!visual) return Promise.resolve();

    const path: THREE.Vector3[] = [];
    if (options?.spooked) {
      this.spawnBurstParticles(visual.currentPos.clone().add(new THREE.Vector3(0, 0.8, 0)), '#4ade80', 18);
      path.push(visual.currentPos.clone());
      path.push(this.getTilePositionWithOffset(toTile, playerId, allPlayers));
    } else {
      path.push(visual.currentPos.clone());
      const step = toTile >= fromTile ? 1 : -1;
      for (let i = fromTile + step; step > 0 ? i <= toTile : i >= toTile; i += step) {
        if (i === toTile) {
          path.push(this.getTilePositionWithOffset(i, playerId, allPlayers));
        } else {
          const t = BOARD_TILES[i];
          path.push(new THREE.Vector3(t.x, t.y, t.z));
        }
      }
    }

    if (path.length <= 1) return Promise.resolve();

    visual.isAnimating = true;
    visual.tileIndex = toTile;

    return new Promise((resolve) => {
      this.activeHops.push({
        playerId,
        path,
        segmentIndex: 0,
        segmentProgress: 0,
        durationPerStep: options?.spooked ? 0.65 : 0.28,
        arcHeight: options?.spooked ? 2.8 : 0.85,
        spin: Boolean(options?.spooked),
        onStep: options?.onStep,
        resolve: () => {
          visual.isAnimating = false;
          visual.group.rotation.y = 0;
          resolve();
        },
      });
    });
  }

  public animateSkullDrop(room: RoomId, onTrapImpact?: () => void): Promise<void> {
    const roomCamPos: Record<RoomId, THREE.Vector3> = {
      library: new THREE.Vector3(-13.5, 13.5, 14.5),
      hall: new THREE.Vector3(-14, 13.5, -13.5),
      gallery: new THREE.Vector3(14, 13.5, -13.5),
      stairs: new THREE.Vector3(14, 14.5, 14),
    };
    this.cameraLerpTargetPos = roomCamPos[room];
    this.cameraLerpTargetLook = new THREE.Vector3(0, 2.2, 0);

    this.skullGroup.visible = true;
    this.skullGroup.position.set(0, 9.4, 0);

    return new Promise((resolve) => {
      this.skullAnim = {
        room,
        elapsed: 0,
        totalDuration: 2.35,
        trapFired: false,
        onTrapImpact,
        resolve,
      };
    });
  }

  public triggerVictoryCoffin() {
    this.coffinClosed = true;
    this.victorySparkleTimer = 4.0;
    const finishTile = BOARD_TILES[31];
    this.spawnBurstParticles(
      new THREE.Vector3(finishTile.x, finishTile.y + 1.0, finishTile.z),
      '#facc15',
      36
    );
    this.cameraLerpTargetPos = new THREE.Vector3(8.5, 10.5, 8.5);
    this.cameraLerpTargetLook = new THREE.Vector3(1.5, 4.3, 1.5);
  }

  public resetCoffin() {
    this.coffinClosed = false;
    this.victorySparkleTimer = 0;
  }

  public setCameraPreset(preset: CameraPreset) {
    if (preset === 'overview') {
      this.cameraLerpTargetPos = new THREE.Vector3(-14.5, 15.5, 17);
      this.cameraLerpTargetLook = new THREE.Vector3(0, 1.8, 0);
    } else if (preset === 'top') {
      this.cameraLerpTargetPos = new THREE.Vector3(0, 24, 5);
      this.cameraLerpTargetLook = new THREE.Vector3(0, 0.5, 0);
    } else if (preset === 'low') {
      this.cameraLerpTargetPos = new THREE.Vector3(12, 9.5, 14);
      this.cameraLerpTargetLook = new THREE.Vector3(0, 2.2, 0);
    }
  }

  public setPawnShocked(playerId: string, shocked: boolean) {
    const visual = this.pawns.get(playerId);
    if (!visual) return;
    visual.shocked = shocked;
    visual.shockedMouth.visible = shocked;
  }

  public zoomOnVictim(playerId: string) {
    const visual = this.pawns.get(playerId);
    if (!visual) return;
    const p = visual.currentPos;
    const dir = new THREE.Vector3(p.x, 0, p.z);
    if (dir.lengthSq() < 0.1) dir.set(-1, 0, 1);
    dir.normalize();
    this.cameraLerpTargetPos = new THREE.Vector3(
      p.x + dir.x * 5.2,
      p.y + 3.4,
      p.z + dir.z * 5.2
    );
    this.cameraLerpTargetLook = new THREE.Vector3(p.x, p.y + 0.95, p.z);
  }

  public focusOnPlayer(playerId: string) {
    const visual = this.pawns.get(playerId);
    if (!visual) return;
    const p = visual.currentPos;
    const dir = new THREE.Vector3(p.x, 0, p.z);
    if (dir.lengthSq() < 0.1) dir.set(-1, 0, 1);
    dir.normalize();
    this.cameraLerpTargetPos = new THREE.Vector3(
      p.x + dir.x * 9.5,
      Math.max(8.5, p.y + 7.5),
      p.z + dir.z * 9.5
    );
    this.cameraLerpTargetLook = new THREE.Vector3(p.x, p.y + 0.8, p.z);
  }

  /**
   * Smoothly orbits the camera to frame the castle quadrant (quarter)
   * where the given board tile is located.
   */
  public focusOnQuarterForTile(tileIndex: number) {
    const tile = BOARD_TILES[tileIndex] ?? BOARD_TILES[0];
    const room = tile.room;

    if (room === 'entrance' || room === 'library') {
      // South-West quarter (Haunted Library & Front Gate)
      this.cameraLerpTargetPos = new THREE.Vector3(-13.5, 13.0, 14.0);
      this.cameraLerpTargetLook = new THREE.Vector3(-3.2, 1.0, 3.2);
    } else if (room === 'hall') {
      // North-West quarter (Great Hall & Falling Axe)
      this.cameraLerpTargetPos = new THREE.Vector3(-13.8, 13.0, -13.5);
      this.cameraLerpTargetLook = new THREE.Vector3(-3.2, 1.2, -3.2);
    } else if (room === 'gallery') {
      // North-East quarter (Spooky Gallery & Haunted Portrait)
      this.cameraLerpTargetPos = new THREE.Vector3(13.8, 13.0, -13.5);
      this.cameraLerpTargetLook = new THREE.Vector3(3.2, 1.2, -3.2);
    } else {
      // South-East quarter (Grand Staircase & Summit Ghost Coffin)
      this.cameraLerpTargetPos = new THREE.Vector3(13.5, 14.2, 13.5);
      this.cameraLerpTargetLook = new THREE.Vector3(3.0, 2.4, 3.0);
    }
  }

  private getSkullRoomExitPath(room: RoomId, t: number): THREE.Vector3 {
    if (room === 'library') {
      return new THREE.Vector3(-1.4 - t * 4.8, 0.55 + Math.abs(Math.sin(t * Math.PI * 3)) * 0.65, 1.4 + t * 3.8);
    }
    if (room === 'hall') {
      return new THREE.Vector3(-1.4 - t * 4.2, 0.55 + Math.abs(Math.sin(t * Math.PI * 2)) * 0.5, -1.4 - t * 4.0);
    }
    if (room === 'gallery') {
      return new THREE.Vector3(1.4 + t * 4.4, 0.55 + Math.abs(Math.sin(t * Math.PI * 3)) * 0.6, -1.4 - t * 4.2);
    }
    return new THREE.Vector3(
      1.6 + t * 4.2,
      2.6 * (1 - t) + 0.5 + Math.abs(Math.sin(t * Math.PI * 4)) * 0.75,
      1.6 + t * 3.6
    );
  }

  private updateAnimations(dt: number, elapsed: number) {
    // 1. Hovering Ghost above tower
    this.ghostGroup.position.y = 6.35 + Math.sin(elapsed * 2.4) * 0.35;
    this.ghostGroup.rotation.y = Math.sin(elapsed * 0.9) * 0.48;

    // 2. Flickering corner torches + pulsing glow sprites + Scary mode thunderstorm lightning!
    this.torchLights.forEach((light, i) => {
      light.intensity = 8.2 + Math.sin(elapsed * 9.5 + i * 2.1) * 1.6;
    });
    this.torchSprites.forEach((sprite, i) => {
      const s = 2.1 + Math.sin(elapsed * 11 + i * 1.7) * 0.25;
      sprite.scale.set(s, s, 1);
    });

    if (this.lightningLight) {
      if (elapsed >= this.nextLightningAt) {
        this.lightningFlash = 1.0;
        this.nextLightningAt = elapsed + 6.5 + Math.random() * 7.5;
        soundEngine.playThunder();
      }
      if (this.lightningFlash > 0) {
        this.lightningFlash = Math.max(0, this.lightningFlash - dt * 3.8);
        // Realistic double-flash flicker curve!
        const flicker =
          this.lightningFlash > 0.65 || (this.lightningFlash > 0.25 && this.lightningFlash < 0.45)
            ? 6.5 * this.lightningFlash
            : 0.2;
        this.lightningLight.intensity = flicker;
      } else {
        this.lightningLight.intensity = 0;
      }
    }

    // Falling rain animation in Scary mode!
    if (this.rainPoints) {
      const posAttr = this.rainPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < posAttr.count; i++) {
        let y = posAttr.getY(i) - dt * 16;
        if (y < -2) y = 16 + Math.random() * 4;
        posAttr.setY(i, y);
      }
      posAttr.needsUpdate = true;
    }

    // 3. Drifting fireflies & slow starfield rotation
    this.fireflies.rotation.y = elapsed * 0.065;
    this.starfield.rotation.y = elapsed * 0.008;

    // 4. Floating rotating magic chests & ghost trap mini-skulls
    this.chestMeshes.forEach((chest, i) => {
      chest.rotation.y = elapsed * 1.6 + i;
      chest.position.y = (chest.userData.baseY as number) + Math.sin(elapsed * 3 + i) * 0.1;
    });

    this.ghostTrapMarkers.forEach((marker, i) => {
      marker.rotation.y = elapsed * 2.1 + i * 1.5;
      marker.position.y = (marker.userData.baseY as number) + Math.sin(elapsed * 3.5 + i) * 0.14;
    });

    // 5. Active player glowing ring, gentle idle bob & shocked shiver!
    for (const [id, pawn] of this.pawns) {
      if (!pawn.isAnimating) {
        const bob = id === this.activePlayerId ? Math.abs(Math.sin(elapsed * 4.2)) * 0.16 : 0;
        const shiverX = pawn.shocked ? Math.sin(elapsed * 48) * 0.08 : 0;
        const shiverZ = pawn.shocked ? Math.cos(elapsed * 44) * 0.08 : 0;
        pawn.group.position.set(
          pawn.currentPos.x + shiverX,
          pawn.currentPos.y + bob,
          pawn.currentPos.z + shiverZ
        );
      }
      if (id === this.activePlayerId) {
        this.activeRing.visible = true;
        this.activeRing.position.set(pawn.group.position.x, pawn.currentPos.y + 0.05, pawn.group.position.z);
        const s = 1 + Math.sin(elapsed * 5) * 0.12;
        this.activeRing.scale.set(s, s, 1);
      }
    }

    // 6. Pawn hop-by-hop animations
    for (let i = this.activeHops.length - 1; i >= 0; i--) {
      const hop = this.activeHops[i];
      const pawn = this.pawns.get(hop.playerId);
      if (!pawn) {
        this.activeHops.splice(i, 1);
        continue;
      }

      hop.segmentProgress += dt / hop.durationPerStep;
      const from = hop.path[hop.segmentIndex];
      const to = hop.path[hop.segmentIndex + 1];

      if (hop.segmentProgress >= 1) {
        pawn.currentPos.copy(to);
        pawn.group.position.copy(to);
        hop.segmentIndex++;
        hop.segmentProgress = 0;
        hop.onStep?.(hop.segmentIndex);

        if (hop.segmentIndex >= hop.path.length - 1) {
          this.activeHops.splice(i, 1);
          hop.resolve();
        }
      } else {
        const t = hop.segmentProgress;
        const x = THREE.MathUtils.lerp(from.x, to.x, t);
        const z = THREE.MathUtils.lerp(from.z, to.z, t);
        const baseY = THREE.MathUtils.lerp(from.y, to.y, t);
        const arc = Math.sin(t * Math.PI) * hop.arcHeight;
        pawn.group.position.set(x, baseY + arc, z);
        if (hop.spin) {
          pawn.group.rotation.y = t * Math.PI * 6;
        }
      }
    }

    // 7. Glowing Skull Drop & Trap Sequence
    if (this.skullAnim) {
      const anim = this.skullAnim;
      anim.elapsed += dt;
      const t = anim.elapsed;

      if (t < 0.55) {
        const p = t / 0.55;
        this.skullGroup.position.set(0, THREE.MathUtils.lerp(9.4, 5.2, p * p), 0);
        this.skullGroup.rotation.y += dt * 8;
      } else if (t < 1.35) {
        this.skullGroup.visible = false;
        const rattle = Math.sin(t * 55) * 0.09;
        this.towerGroup.position.x = rattle;
        this.towerGroup.position.z = Math.cos(t * 48) * 0.09;
      } else if (t < anim.totalDuration) {
        this.towerGroup.position.set(0, 0, 0);
        this.skullGroup.visible = true;
        if (!anim.trapFired) {
          anim.trapFired = true;
          this.trapTimers[anim.room] = 1.6;
          this.shakeIntensity = 0.28;
          const burstCenters: Record<RoomId, THREE.Vector3> = {
            library: new THREE.Vector3(-4.2, 1.2, 4.2),
            hall: new THREE.Vector3(-4.1, 1.5, -4.0),
            gallery: new THREE.Vector3(4.1, 1.8, -5.5),
            stairs: new THREE.Vector3(4.2, 2.2, 4.2),
          };
          this.spawnBurstParticles(burstCenters[anim.room], '#a3e635', 26);
          anim.onTrapImpact?.();
        }
        const p = Math.min(1, (t - 1.35) / (anim.totalDuration - 1.35));
        const pos = this.getSkullRoomExitPath(anim.room, p);
        this.skullGroup.position.copy(pos);
        this.skullGroup.rotation.x += dt * 12;
        this.skullGroup.rotation.z += dt * 9;
      } else {
        this.towerGroup.position.set(0, 0, 0);
        this.skullGroup.visible = false;
        const done = anim.resolve;
        this.skullAnim = null;
        done();
      }
    }

    // 8. Individual 3D Room Trap Animations
    if (this.trapTimers.hall > 0) {
      this.trapTimers.hall = Math.max(0, this.trapTimers.hall - dt);
      const p = this.trapTimers.hall / 1.6;
      const swing =
        p > 0.7
          ? THREE.MathUtils.lerp(-0.95, 0.25, (1 - p) / 0.3)
          : THREE.MathUtils.lerp(0.25, -0.95, (0.7 - p) / 0.7);
      this.axePivot.rotation.x = swing;
    }

    if (this.trapTimers.library > 0) {
      this.trapTimers.library = Math.max(0, this.trapTimers.library - dt);
      const p = this.trapTimers.library / 1.6;
      this.bookcasePivot.rotation.y = Math.sin(p * Math.PI) * 1.15;
    } else {
      this.bookcasePivot.rotation.y = 0;
    }

    if (this.trapTimers.gallery > 0) {
      this.trapTimers.gallery = Math.max(0, this.trapTimers.gallery - dt);
      const p = this.trapTimers.gallery / 1.6;
      this.portraitPivot.rotation.x = Math.sin(p * Math.PI) * 0.75;
      this.portraitGlowMat.emissiveIntensity = 0.2 + Math.sin(p * Math.PI) * 1.8;
    } else {
      this.portraitPivot.rotation.x = 0;
      this.portraitGlowMat.emissiveIntensity = 0.2;
    }

    if (this.trapTimers.stairs > 0) {
      this.trapTimers.stairs = Math.max(0, this.trapTimers.stairs - dt);
    }

    (['library', 'hall', 'gallery', 'stairs'] as RoomId[]).forEach((roomId) => {
      const hl = this.roomHighlightMeshes.get(roomId);
      if (hl) {
        const mat = hl.material as THREE.MeshBasicMaterial;
        mat.opacity =
          this.trapTimers[roomId] > 0 ? Math.sin((this.trapTimers[roomId] / 1.6) * Math.PI) * 0.4 : 0;
      }
    });

    // 9. Coffin lid smooth close & victory sparkles
    const targetLidRot = this.coffinClosed ? 0 : 1.65;
    this.coffinLidPivot.rotation.z = THREE.MathUtils.lerp(
      this.coffinLidPivot.rotation.z,
      targetLidRot,
      dt * 6
    );
    if (this.victorySparkleTimer > 0) {
      this.victorySparkleTimer -= dt;
      if (Math.random() < dt * 4) {
        const f = BOARD_TILES[31];
        const colors = ['#facc15', '#4ade80', '#c084fc', '#38bdf8'];
        this.spawnBurstParticles(
          new THREE.Vector3(f.x, f.y + 1.1, f.z),
          colors[Math.floor(Math.random() * colors.length)],
          10
        );
      }
    }

    // 10. Burst particle physics
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life += dt;
      if (pt.life >= pt.maxLife) {
        this.scene.remove(pt.mesh);
        this.particles.splice(i, 1);
        continue;
      }
      pt.vel.y -= 9.5 * dt;
      pt.mesh.position.addScaledVector(pt.vel, dt);
      pt.mesh.rotation.x += dt * 6;
      pt.mesh.rotation.y += dt * 5;
      const scale = 1 - pt.life / pt.maxLife;
      pt.mesh.scale.setScalar(Math.max(0.01, scale));
    }

    // 11. Smooth camera transitions & fun trap shake
    if (this.cameraLerpTargetPos && this.cameraLerpTargetLook) {
      this.camera.position.lerp(this.cameraLerpTargetPos, dt * 3.2);
      this.controls.target.lerp(this.cameraLerpTargetLook, dt * 3.8);
      if (this.camera.position.distanceTo(this.cameraLerpTargetPos) < 0.15) {
        this.cameraLerpTargetPos = null;
        this.cameraLerpTargetLook = null;
      }
    }

    if (this.shakeIntensity > 0.005) {
      this.camera.position.x += (Math.random() - 0.5) * this.shakeIntensity;
      this.camera.position.y += (Math.random() - 0.5) * this.shakeIntensity;
      this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 0.75);
    }
  }

  private animate = () => {
    this.animationFrameId = requestAnimationFrame(this.animate);
    const dt = Math.min(this.clock.getDelta(), 0.05);
    const elapsed = this.clock.elapsedTime;

    this.updateAnimations(dt, elapsed);
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  };

  private handleResize() {
    const width = this.container.clientWidth;
    const height = this.container.clientHeight;
    if (width === 0 || height === 0) return;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  public dispose() {
    if (this.animationFrameId !== null) {
      cancelAnimationFrame(this.animationFrameId);
    }
    this.resizeObserver.disconnect();
    this.controls.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
