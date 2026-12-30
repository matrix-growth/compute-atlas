import * as THREE from 'three';
import { mesh as topoMesh } from 'topojson-client';
import world from 'world-atlas/countries-110m.json';

const DEG = Math.PI / 180;
const FOV = 28;
const AUTO_SPEED = 0.052;
const Z_AXIS = new THREE.Vector3(0, 0, 1);
const INITIAL_VIEW = { lat: 21, lng: 57 };
const STATUS_COLORS = {
  operating: 0xffb45e,
  construction: 0x6be0d2,
  planned: 0xc5adff,
};
const MOBILE_BREAKPOINT = 900;

const clamp = (value, min, max) => Math.min(Math.max(value, min), max);
const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const prefersReducedMotion = () =>
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Equirectangular lat/lng -> point on a sphere of radius r. Matches SphereGeometry UVs. */
export function latLngToVector3(lat, lng, radius = 1) {
  const phi = (90 - lat) * DEG;
  const theta = (lng + 180) * DEG;
  return new THREE.Vector3(
    -radius * Math.sin(phi) * Math.cos(theta),
    radius * Math.cos(phi),
    radius * Math.sin(phi) * Math.sin(theta),
  );
}

function makeGlowTexture() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, 'rgba(255,255,255,1)');
  gradient.addColorStop(0.16, 'rgba(255,255,255,0.98)');
  gradient.addColorStop(0.36, 'rgba(255,255,255,0.42)');
  gradient.addColorStop(0.66, 'rgba(255,255,255,0.09)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function seededRandom(seed) {
  let value = seed >>> 0;
  return () => {
    value = (value * 1664525 + 1013904223) >>> 0;
    return value / 4294967296;
  };
}

function shortestAngleDelta(from, to) {
  return ((((to - from) % (Math.PI * 2)) + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
}

function roundRectPath(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function beaconHeight(center) {
  const scale = center.scale || {};
  let mw = null;
  if (scale.unit === 'GW' && Number.isFinite(scale.value)) mw = scale.value * 1000;
  if (scale.unit === 'MW' && Number.isFinite(scale.value)) mw = scale.value;
  if (!mw || mw <= 0) return 0.045;
  const normalized = clamp(Math.log10(Math.max(mw, 30) / 30) / Math.log10(35), 0, 1);
  return 0.045 + normalized * 0.085;
}

export class ComputeGlobe {
  constructor({ stage, canvas, markerLayer, callbacks = {} }) {
    this.stage = stage;
    this.canvas = canvas;
    this.markerLayer = markerLayer;
    this.callbacks = callbacks;

    this.centers = [];
    this.pinViews = new Map();
    this.visibleIds = new Set();
    this.activeId = null;
    this.hoveredId = null;
    this.baseArcs = null;
    this.activeArcsGroup = null;
    this.activeArcTravelers = [];
    this.activeArcCurves = [];
    this.selectionRing = null;
    this.selectionPulse = null;

    this.yaw = 0;
    this.pitch = 0;
    this.zoom = 1;
    this.targetYaw = 0;
    this.targetPitch = 0;
    this.targetZoom = 1;
    this.baseDistance = 4.5;
    this.fly = null;
    this.initialized = false;
    this.earthReady = false;
    this.reducedMotion = prefersReducedMotion();
    this.autoRotateEnabled = !this.reducedMotion;
    this.hoverFine = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

    this.width = 0;
    this.height = 0;
    this.rect = { left: 0, top: 0, width: 0, height: 0 };
    this.pointers = new Map();
    this.isDragging = false;
    this.dragMoved = false;
    this.suppressClick = false;
    this.downPinId = null;
    this.pinchDistance = null;
    this.lastInteraction = -Infinity;

    this.clockTime = 0;
    this._tmp = new THREE.Vector3();
    this._tmpNormal = new THREE.Vector3();
    this._tmpToCam = new THREE.Vector3();

    this.setView(INITIAL_VIEW.lat, INITIAL_VIEW.lng);
  }

  setView(lat, lng) {
    this.yaw = -Math.PI / 2 - lng * DEG;
    this.pitch = lat * DEG;
    this.targetYaw = this.yaw;
    this.targetPitch = this.pitch;
  }

  async init() {
    try {
      this.renderer = new THREE.WebGLRenderer({
        canvas: this.canvas,
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch (error) {
      this.callbacks.onError?.(error);
      return;
    }

    this.renderer.setClearColor(0x000000, 0);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NoToneMapping;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 90);
    this.camera.position.set(0, 0, this.baseDistance);
    this.camera.lookAt(0, 0, 0);

    this.globeGroup = new THREE.Group();
    // 'XYZ' applies yaw around the polar axis first, then pitch around the screen X axis,
    // so desiredYaw + desiredPitch place any (lat, lng) precisely on the viewing axis.
    this.globeGroup.rotation.order = 'XYZ';
    this.scene.add(this.globeGroup);

    this.glowTexture = makeGlowTexture();

    this.buildStars();
    this.buildOrbits();

    this.resize();
    this.bindEvents();

    this.timer = new THREE.Timer();
    this.timer.connect(document);

    this.initialized = true;
    this.tick();
    this.renderer.setAnimationLoop(() => this.tick());

    try {
      const loader = new THREE.TextureLoader();
      const assetUrl = (file) => new URL(`textures/${file}`, document.baseURI).href;
      const [night, day] = await Promise.all([
        loader.loadAsync(assetUrl('earth-night.jpg')),
        loader.loadAsync(assetUrl('earth-day.jpg')),
      ]);
      night.colorSpace = THREE.SRGBColorSpace;
      day.colorSpace = THREE.SRGBColorSpace;
      const maxAniso = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
      night.anisotropy = maxAniso;
      day.anisotropy = maxAniso;

      this.buildEarth(night, day);
      this.buildBorders();
      this.buildAtmosphere();
      this.earthReady = true;
      this.stage.classList.add('is-globe-ready');
      this.resize();
      this.callbacks.onReady?.();
    } catch (error) {
      console.error('[ComputeGlobe] 无法载入地球纹理', error);
      this.callbacks.onError?.(error);
    }
  }

  buildStars() {
    const random = seededRandom(20261230);
    const isSmall = window.innerWidth <= MOBILE_BREAKPOINT;
    const count = isSmall ? 520 : 1100;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const palette = [
      new THREE.Color(0xfff1dc),
      new THREE.Color(0xffc792),
      new THREE.Color(0x9dd7ef),
      new THREE.Color(0xdfe9ff),
      new THREE.Color(0xffa68f),
    ];
    for (let i = 0; i < count; i += 1) {
      const x = (random() - 0.5) * 42;
      const y = (random() - 0.5) * 25;
      const z = -8 - random() * 22;
      positions[i * 3] = x;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = z;
      const color = palette[Math.floor(random() * palette.length)];
      const intensity = 0.45 + random() * 0.55;
      colors[i * 3] = color.r * intensity;
      colors[i * 3 + 1] = color.g * intensity;
      colors[i * 3 + 2] = color.b * intensity;
      sizes[i] = 0.06 + Math.pow(random(), 3) * 0.36;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
    geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));

    const material = new THREE.ShaderMaterial({
      uniforms: { uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) } },
      vertexShader: `
        attribute float aSize;
        attribute vec3 aColor;
        varying vec3 vColor;
        uniform float uPixelRatio;
        void main() {
          vColor = aColor;
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mvPosition;
          gl_PointSize = aSize * uPixelRatio * (340.0 / max(1.0, -mvPosition.z));
        }
      `,
      fragmentShader: `
        varying vec3 vColor;
        void main() {
          vec2 p = gl_PointCoord - 0.5;
          float d = length(p);
          float core = smoothstep(0.34, 0.0, d);
          float halo = smoothstep(0.5, 0.1, d) * 0.22;
          float alpha = core + halo;
          if (alpha < 0.015) discard;
          gl_FragColor = vec4(vColor * (0.75 + core * 0.7), alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.stars = new THREE.Points(geometry, material);
    this.stars.frustumCulled = false;
    this.scene.add(this.stars);
  }

  buildOrbits() {
    this.orbitGroup = new THREE.Group();
    this.scene.add(this.orbitGroup);
    this.orbitSprites = [];

    const makeRing = (radius, { rotX, rotZ, color, opacity, dash, gap, solid = false }) => {
      const points = [];
      const segments = 220;
      for (let i = 0; i <= segments; i += 1) {
        const angle = (i / segments) * Math.PI * 2;
        points.push(new THREE.Vector3(Math.cos(angle) * radius, 0, Math.sin(angle) * radius));
      }
      const geometry = new THREE.BufferGeometry().setFromPoints(points);
      const material = solid
        ? new THREE.LineBasicMaterial({
            color,
            transparent: true,
            opacity,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
          })
        : new THREE.LineDashedMaterial({
            color,
            transparent: true,
            opacity,
            dashSize: dash,
            gapSize: gap,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
          });
      const line = new THREE.Line(geometry, material);
      if (!solid) line.computeLineDistances();
      const pivot = new THREE.Group();
      pivot.rotation.set(rotX, 0, rotZ);
      pivot.add(line);
      this.orbitGroup.add(pivot);
      return { pivot, radius };
    };

    const ringA = makeRing(1.28, {
      rotX: 1.12,
      rotZ: 0.31,
      color: 0xf3d2ad,
      opacity: 0.3,
      dash: 0.035,
      gap: 0.06,
    });
    const ringB = makeRing(1.42, {
      rotX: -1.02,
      rotZ: -0.42,
      color: 0x8ccfe5,
      opacity: 0.16,
      solid: true,
    });
    const ringC = makeRing(1.14, {
      rotX: 1.52,
      rotZ: -0.12,
      color: 0xffb27d,
      opacity: 0.13,
      dash: 0.02,
      gap: 0.11,
    });

    const addSprite = (ring, angle, speed, color, size) => {
      const material = new THREE.SpriteMaterial({
        map: this.glowTexture,
        color,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(material);
      sprite.scale.setScalar(size);
      ring.pivot.add(sprite);
      this.orbitSprites.push({ sprite, ring, angle, speed });
    };

    addSprite(ringA, 0.6, 0.055, 0xffd49b, 0.085);
    addSprite(ringA, 3.7, 0.055, 0xff8c72, 0.055);
    addSprite(ringB, 1.9, -0.036, 0x7dd8f0, 0.075);
    addSprite(ringC, 4.4, 0.07, 0xffb45e, 0.05);
  }

  buildEarth(night, day) {
    const geometry = new THREE.SphereGeometry(1, 128, 88);
    const material = new THREE.ShaderMaterial({
      uniforms: {
        uNight: { value: night },
        uDay: { value: day },
        uTime: { value: 0 },
      },
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vWorldNormal;
        varying vec3 vWorldPos;
        void main() {
          vUv = uv;
          vWorldNormal = normalize(mat3(modelMatrix) * normal);
          vec4 worldPosition = modelMatrix * vec4(position, 1.0);
          vWorldPos = worldPosition.xyz;
          gl_Position = projectionMatrix * viewMatrix * worldPosition;
        }
      `,
      fragmentShader: `
        uniform sampler2D uNight;
        uniform sampler2D uDay;
        varying vec2 vUv;
        varying vec3 vWorldNormal;
        varying vec3 vWorldPos;

        void main() {
          vec3 N = normalize(vWorldNormal);
          vec3 V = normalize(cameraPosition - vWorldPos);
          float ndv = clamp(dot(N, V), 0.0, 1.0);
          float rim = 1.0 - ndv;

          vec3 dayColor = texture2D(uDay, vUv).rgb;
          vec3 nightColor = texture2D(uNight, vUv).rgb;

          // Midnight side: cool, desaturated terrain that stays legible under the city lights.
          float dayLum = dot(dayColor, vec3(0.299, 0.587, 0.114));
          vec3 terrain = mix(vec3(dayLum), dayColor, 0.72);
          vec3 base = terrain * vec3(0.34, 0.58, 0.76) * 0.36;

          // Ocean depth and a soft terminator-ish falloff toward the limb.
          float ocean = smoothstep(0.02, 0.10, dayColor.b - dayColor.r * 0.55);
          base += vec3(0.004, 0.018, 0.032) * ocean * (0.4 + rim);
          base *= 0.80 + 0.34 * ndv;

          // City lights, warmed and lifted out of the dark.
          vec3 lightsRaw = max(nightColor - 0.012, 0.0) * 2.75;
          vec3 lights = pow(lightsRaw, vec3(1.12));
          vec3 lightColor = lights * vec3(1.75, 1.20, 0.80) * 1.16;
          lightColor += pow(lightsRaw, vec3(2.4)) * vec3(0.22, 0.20, 0.16);

          // Atmospheric limb: warm rose on the north/light side, cool cyan opposite.
          float side = smoothstep(-0.55, 0.6, N.y * 0.85 + N.x * 0.35);
          vec3 aura = mix(vec3(0.10, 0.58, 0.86), vec3(1.0, 0.47, 0.31), side);
          vec3 col = base + lightColor;
          col += aura * pow(rim, 4.4) * 0.55;
          col += vec3(0.004, 0.010, 0.014);

          gl_FragColor = vec4(col, 1.0);
          #include <colorspace_fragment>
        }
      `,
    });
    this.earthMaterial = material;
    this.earth = new THREE.Mesh(geometry, material);
    this.earth.renderOrder = 1;
    this.globeGroup.add(this.earth);
  }

  buildBorders() {
    const borders = topoMesh(world, world.objects.countries);
    const polylines = [];
    if (borders.type === 'MultiLineString') polylines.push(...borders.coordinates);
    else if (borders.type === 'LineString') polylines.push(borders.coordinates);
    else if (borders.type === 'GeometryCollection') {
      for (const geometry of borders.geometries) {
        if (geometry.type === 'LineString') polylines.push(geometry.coordinates);
        if (geometry.type === 'MultiLineString') polylines.push(...geometry.coordinates);
      }
    }
    const positions = [];
    const radius = 1.0055;
    for (const line of polylines) {
      for (let i = 0; i < line.length - 1; i += 1) {
        const [lngA, latA] = line[i];
        const [lngB, latB] = line[i + 1];
        if (Math.abs(lngA - lngB) > 180) continue; // skip antimeridian streaks
        const a = latLngToVector3(latA, lngA, radius);
        const b = latLngToVector3(latB, lngB, radius);
        positions.push(a.x, a.y, a.z, b.x, b.y, b.z);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    const material = new THREE.LineBasicMaterial({
      color: 0xffc0a6,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.borders = new THREE.LineSegments(geometry, material);
    this.borders.renderOrder = 2;
    this.globeGroup.add(this.borders);
  }

  buildAtmosphere() {
    const atmosphereGroup = new THREE.Group();

    const makeShell = (radius, strength, power) => {
      const geometry = new THREE.SphereGeometry(radius, 96, 64);
      const material = new THREE.ShaderMaterial({
        uniforms: { uStrength: { value: strength }, uPower: { value: power } },
        vertexShader: `
          varying vec3 vWorldNormal;
          varying vec3 vWorldPos;
          void main() {
            vWorldNormal = normalize(mat3(modelMatrix) * normal);
            vec4 worldPosition = modelMatrix * vec4(position, 1.0);
            vWorldPos = worldPosition.xyz;
            gl_Position = projectionMatrix * viewMatrix * worldPosition;
          }
        `,
        fragmentShader: `
          uniform float uStrength;
          uniform float uPower;
          varying vec3 vWorldNormal;
          varying vec3 vWorldPos;
          void main() {
            vec3 N = normalize(vWorldNormal);
            vec3 V = normalize(cameraPosition - vWorldPos);
            float d = clamp(dot(N, V), -1.0, 1.0);
            float halo = pow(clamp(1.0 - abs(d), 0.0, 1.0), uPower);
            float side = smoothstep(-0.6, 0.65, N.y * 0.85 + N.x * 0.35);
            vec3 tint = mix(vec3(0.16, 0.64, 0.95), vec3(1.0, 0.52, 0.36), side);
            float alpha = clamp(halo * uStrength, 0.0, 1.0);
            gl_FragColor = vec4(tint * alpha * 1.55, alpha);
          }
        `,
        side: THREE.BackSide,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const mesh = new THREE.Mesh(geometry, material);
      mesh.renderOrder = 0;
      return mesh;
    };

    atmosphereGroup.add(makeShell(1.055, 0.62, 5.0));
    atmosphereGroup.add(makeShell(1.17, 0.34, 4.2));
    this.scene.add(atmosphereGroup);
    this.atmosphereGroup = atmosphereGroup;
  }

  setCenters(centers) {
    this.centers = centers;
    this.visibleIds = new Set(centers.map((center) => center.id));
    this.rebuildNodes();
  }

  rebuildNodes() {
    if (!this.globeGroup) return;
    for (const view of this.pinViews.values()) {
      view.el.remove();
      this.globeGroup.remove(view.line, view.sprite);
      view.line.geometry.dispose();
      view.line.material.dispose();
      view.sprite.material.dispose();
    }
    this.pinViews.clear();
    this.markerLayer.replaceChildren();

    this.centers.forEach((center, index) => {
      const colorHex = STATUS_COLORS[center.status] || STATUS_COLORS.operating;
      const color = new THREE.Color(colorHex);
      const base = latLngToVector3(center.lat, center.lng, 1.006);
      const height = beaconHeight(center);
      const tip = latLngToVector3(center.lat, center.lng, 1.006 + height);

      const lineGeometry = new THREE.BufferGeometry().setFromPoints([base, tip]);
      const lineMaterial = new THREE.LineBasicMaterial({
        color,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const line = new THREE.Line(lineGeometry, lineMaterial);
      line.renderOrder = 4;
      this.globeGroup.add(line);

      const spriteMaterial = new THREE.SpriteMaterial({
        map: this.glowTexture,
        color,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(spriteMaterial);
      sprite.position.copy(tip);
      sprite.scale.setScalar(0.078);
      sprite.renderOrder = 5;
      this.globeGroup.add(sprite);

      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'pin';
      button.dataset.id = center.id;
      button.dataset.status = center.status;
      if (center.featured) button.classList.add('pin--featured');
      button.setAttribute(
        'aria-label',
        `${center.nameZh}，${center.city || center.country}，${center.statusLabel}，点击展开介绍`,
      );
      button.innerHTML = '<span class="pin__halo" aria-hidden="true"></span><span class="pin__core" aria-hidden="true"></span><span class="pin__label" aria-hidden="true"></span>';
      button.querySelector('.pin__label').textContent = center.nameZh;
      button.addEventListener('click', (event) => {
        event.stopPropagation();
        // Pointer clicks are handled centrally on this.stage because setPointerCapture
        // retargets click to the stage. Keyboard / programmatic clicks have detail === 0.
        if (event.detail === 0) {
          this.callbacks.onPinSelect?.(center.id);
        }
      });
      button.addEventListener('pointerenter', () => {
        if (!this.hoverFine) return;
        this.hoveredId = center.id;
        this.syncPinClasses();
        this.callbacks.onHover?.(center.id);
      });
      button.addEventListener('pointerleave', () => {
        if (!this.hoverFine) return;
        if (this.hoveredId === center.id) {
          this.hoveredId = null;
          this.syncPinClasses();
          this.callbacks.onHover?.(null);
        }
      });
      button.addEventListener('focus', () => {
        if (!button.matches(':focus-visible')) return;
        this.hoveredId = center.id;
        this.syncPinClasses();
        this.callbacks.onHover?.(center.id);
      });
      button.addEventListener('blur', () => {
        if (this.hoveredId === center.id) {
          this.hoveredId = null;
          this.syncPinClasses();
          this.callbacks.onHover?.(null);
        }
      });
      this.markerLayer.appendChild(button);

      this.pinViews.set(center.id, {
        el: button,
        center,
        index,
        base,
        tip,
        line,
        sprite,
        visible: true,
        onScreen: false,
        screenX: 0,
        screenY: 0,
        facing: 0,
      });
    });

    this.createSelectionVisuals();
    this.rebuildBaseArcs();
    this.updatePinVisibility();
    this.syncPinClasses();
    this.measureLabelSizes();
  }

  createSelectionVisuals() {
    const ringGeometry = new THREE.RingGeometry(0.026, 0.030, 56);
    this.selectionRing = new THREE.Mesh(
      ringGeometry,
      new THREE.MeshBasicMaterial({
        color: 0xffd299,
        transparent: true,
        opacity: 0.88,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    this.selectionRing.visible = false;
    this.selectionRing.renderOrder = 6;
    this.globeGroup.add(this.selectionRing);

    this.selectionPulse = new THREE.Mesh(
      new THREE.RingGeometry(0.034, 0.036, 56),
      new THREE.MeshBasicMaterial({
        color: 0xffc07a,
        transparent: true,
        opacity: 0.7,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    this.selectionPulse.visible = false;
    this.selectionPulse.renderOrder = 6;
    this.globeGroup.add(this.selectionPulse);

    this.activeArcsGroup = new THREE.Group();
    this.activeArcsGroup.visible = false;
    this.globeGroup.add(this.activeArcsGroup);
    this.activeArcTravelers = [];
    this.activeArcCurves = [];
  }

  arcCurve(a, b) {
    const start = latLngToVector3(a.lat, a.lng, 1.01);
    const end = latLngToVector3(b.lat, b.lng, 1.01);
    const chord = start.distanceTo(end);
    const lift = 1.04 + chord * 0.27;
    const middle = start.clone().add(end).normalize().multiplyScalar(lift);
    return new THREE.QuadraticBezierCurve3(start, middle, end);
  }

  rebuildBaseArcs() {
    if (!this.globeGroup) return;
    if (this.baseArcs) {
      this.globeGroup.remove(this.baseArcs);
      this.baseArcs.geometry.dispose();
      this.baseArcs.material.dispose();
      this.baseArcs = null;
    }
    const visibleCenters = this.centers.filter((center) => this.visibleIds.has(center.id));
    if (visibleCenters.length < 2) return;

    const pairs = new Map();
    const vectorByCenter = new Map(
      visibleCenters.map((center) => [center.id, latLngToVector3(center.lat, center.lng, 1)]),
    );
    for (const center of visibleCenters) {
      const origin = vectorByCenter.get(center.id);
      let best = null;
      let bestScore = Infinity;
      for (const other of visibleCenters) {
        if (other.id === center.id) continue;
        const target = vectorByCenter.get(other.id);
        const angular = origin.angleTo(target);
        const score = angular + (other.featured && !center.featured ? 0.05 : 0);
        if (score < bestScore) {
          bestScore = score;
          best = other;
        }
      }
      if (!best || bestScore > 1.55) continue;
      const key = [center.id, best.id].sort().join('::');
      if (!pairs.has(key)) pairs.set(key, { a: center, b: best, score: bestScore });
    }

    const positions = [];
    const colors = [];
    const colorWarm = new THREE.Color(0xffb37b);
    const colorCool = new THREE.Color(0xffe1bb);
    for (const { a, b } of pairs.values()) {
      const curve = this.arcCurve(a, b);
      const points = curve.getPoints(44);
      for (let i = 0; i < points.length - 1; i += 1) {
        const t = i / (points.length - 1);
        const fade = 0.22 + Math.sin(Math.PI * t) * 0.95;
        const color = colorWarm.clone().lerp(colorCool, t * 0.55).multiplyScalar(fade * 0.72);
        const p0 = points[i];
        const p1 = points[i + 1];
        positions.push(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z);
        colors.push(color.r, color.g, color.b, color.r, color.g, color.b);
      }
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    const material = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.baseArcs = new THREE.LineSegments(geometry, material);
    this.baseArcs.renderOrder = 3;
    this.globeGroup.add(this.baseArcs);
  }

  rebuildActiveArcs() {
    if (!this.activeArcsGroup) return;
    for (const child of [...this.activeArcsGroup.children]) {
      this.activeArcsGroup.remove(child);
      if (child.geometry) child.geometry.dispose();
      if (child.material) child.material.dispose();
    }
    this.activeArcTravelers = [];
    this.activeArcCurves = [];
    const center = this.centers.find((item) => item.id === this.activeId);
    if (!center) {
      this.activeArcsGroup.visible = false;
      return;
    }
    const origin = latLngToVector3(center.lat, center.lng, 1);
    const others = this.centers
      .filter((item) => item.id !== center.id && this.visibleIds.has(item.id))
      .map((item) => ({ item, angular: origin.angleTo(latLngToVector3(item.lat, item.lng, 1)) }))
      .sort((a, b) => a.angular - b.angular)
      .slice(0, 5);
    if (!others.length) {
      this.activeArcsGroup.visible = false;
      return;
    }

    const startColor = new THREE.Color(STATUS_COLORS[center.status] || STATUS_COLORS.operating);
    others.forEach(({ item }, index) => {
      const curve = this.arcCurve(center, item);
      const points = curve.getPoints(56);
      const endColor = new THREE.Color(STATUS_COLORS[item.status] || STATUS_COLORS.operating);
      const positions = [];
      const colors = [];
      for (let i = 0; i < points.length - 1; i += 1) {
        const t = i / (points.length - 1);
        const fade = 0.35 + Math.sin(Math.PI * t) * 1.0;
        const color = startColor.clone().lerp(endColor, t).multiplyScalar(fade * 1.25);
        const p0 = points[i];
        const p1 = points[i + 1];
        positions.push(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z);
        colors.push(color.r, color.g, color.b, color.r, color.g, color.b);
      }
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
      const material = new THREE.LineBasicMaterial({
        vertexColors: true,
        transparent: true,
        opacity: 0.78,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const line = new THREE.LineSegments(geometry, material);
      line.renderOrder = 4;
      this.activeArcsGroup.add(line);
      this.activeArcCurves.push(curve);

      if (index < 3) {
        const traveler = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: this.glowTexture,
            color: startColor.clone().lerp(endColor, 0.5).lerp(new THREE.Color(0xfff1dc), 0.35),
            transparent: true,
            opacity: 0.95,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          }),
        );
        traveler.scale.setScalar(0.05);
        traveler.userData = { curve, offset: index * 0.31, speed: 0.16 + index * 0.025 };
        this.activeArcsGroup.add(traveler);
        this.activeArcTravelers.push(traveler);
      }
    });
    this.activeArcsGroup.visible = true;
  }

  updatePinVisibility() {
    for (const view of this.pinViews.values()) {
      const id = view.center.id;
      const isVisible = this.visibleIds.has(id);
      view.visible = isVisible;
      view.el.hidden = !isVisible;
      view.line.visible = isVisible;
      view.sprite.visible = isVisible;
      if (this.activeId && !isVisible) {
        // Keep state consistent if a filter removes the active node.
        this.setActive(null);
      }
    }
  }

  setVisibleIds(ids) {
    this.visibleIds = new Set(ids);
    this.updatePinVisibility();
    this.rebuildBaseArcs();
    this.rebuildActiveArcs();
  }

  syncPinClasses() {
    for (const view of this.pinViews.values()) {
      const el = view.el;
      el.classList.toggle('is-active', view.center.id === this.activeId);
      el.classList.toggle('is-hovered', view.center.id === this.hoveredId);
      el.setAttribute('aria-pressed', view.center.id === this.activeId ? 'true' : 'false');
    }
  }

  setActive(id) {
    if (this.activeId === id) return;
    if (this.activeId) {
      const prev = this.pinViews.get(this.activeId);
      if (prev?.sprite) prev.sprite.scale.setScalar(0.078);
    }
    this.activeId = id || null;
    this.hoveredId = null;
    this.syncPinClasses();

    const view = this.activeId ? this.pinViews.get(this.activeId) : null;
    if (!view || !this.selectionRing || !this.selectionPulse || !this.activeArcsGroup) {
      if (this.selectionRing) this.selectionRing.visible = false;
      if (this.selectionPulse) this.selectionPulse.visible = false;
      if (this.activeArcsGroup) this.activeArcsGroup.visible = false;
      return;
    }
    view.sprite.scale.setScalar(0.128);
    const normal = view.base.clone().normalize();
    const ringPosition = latLngToVector3(view.center.lat, view.center.lng, 1.009);
    this.selectionRing.position.copy(ringPosition);
    this.selectionRing.quaternion.setFromUnitVectors(Z_AXIS, normal);
    this.selectionPulse.position.copy(ringPosition);
    this.selectionPulse.quaternion.copy(this.selectionRing.quaternion);
    this.selectionRing.visible = true;
    this.selectionPulse.visible = true;
    this.rebuildActiveArcs();
  }

  flyTo(center, { zoom = 0.86, duration = 1050 } = {}) {
    if (!center) return;
    const isMobile = window.innerWidth <= MOBILE_BREAKPOINT;
    const desiredYaw = -Math.PI / 2 - center.lng * DEG;
    const deltaYaw = shortestAngleDelta(this.yaw, desiredYaw);
    const targetZ = typeof zoom === 'number' ? zoom : this.targetZoom;
    const clampedZoom = clamp(Math.min(this.targetZoom, targetZ), 0.72, 1.4);
    let desiredPitch = center.lat * DEG;
    if (isMobile) {
      // Place the focused pin in the clear band between the top title and bottom sheet.
      const camZ = this.baseDistance * clampedZoom;
      const tanHalf = Math.tan((FOV * DEG) / 2);
      const drawerTop = this.height - 8 - Math.min(this.height * 0.6, 640);
      const targetScreenY = clamp(Math.min(this.height * 0.3, drawerTop - 64), 188, drawerTop - 36);
      const ny = 1 - (2 * targetScreenY) / Math.max(1, this.height);
      let delta = 0.35;
      for (let i = 0; i < 10; i += 1) {
        delta = Math.asin(clamp(ny * tanHalf * (camZ - Math.cos(delta)), -0.95, 0.95));
      }
      desiredPitch = center.lat * DEG - delta;
    }
    desiredPitch = clamp(desiredPitch, -1.12, 1.12);
    if (this.reducedMotion) {
      this.fly = null;
      this.yaw = this.targetYaw = desiredYaw;
      this.pitch = this.targetPitch = desiredPitch;
      this.zoom = this.targetZoom = clampedZoom;
      return;
    }
    this.fly = {
      start: performance.now(),
      duration,
      fromYaw: this.yaw,
      deltaYaw,
      fromPitch: this.pitch,
      toPitch: desiredPitch,
      fromZoom: this.zoom,
      toZoom: clampedZoom,
    };
  }

  resetView({ duration = 1100 } = {}) {
    const desiredYaw = -Math.PI / 2 - INITIAL_VIEW.lng * DEG;
    const deltaYaw = shortestAngleDelta(this.yaw, desiredYaw);
    const desiredPitch = INITIAL_VIEW.lat * DEG;
    if (this.reducedMotion) {
      this.fly = null;
      this.yaw = this.targetYaw = desiredYaw;
      this.pitch = this.targetPitch = desiredPitch;
      this.zoom = this.targetZoom = 1;
      return;
    }
    this.fly = {
      start: performance.now(),
      duration,
      fromYaw: this.yaw,
      deltaYaw,
      fromPitch: this.pitch,
      toPitch: desiredPitch,
      fromZoom: this.zoom,
      toZoom: 1,
    };
  }

  setAutoRotate(enabled) {
    this.autoRotateEnabled = Boolean(enabled);
  }

  zoomBy(factor) {
    this.targetZoom = clamp(this.targetZoom * factor, 0.72, 1.4);
  }

  shouldAutoRotate() {
    return (
      this.autoRotateEnabled &&
      !this.reducedMotion &&
      !this.isDragging &&
      !this.fly &&
      !this.activeId &&
      !this.hoveredId &&
      !document.hidden
    );
  }

  tick() {
    this.timer.update();
    const dt = clamp(this.timer.getDelta(), 0, 0.05);
    this.clockTime += dt;

    if (this.fly) {
      const elapsed = performance.now() - this.fly.start;
      const raw = clamp(elapsed / this.fly.duration, 0, 1);
      const eased = easeInOutCubic(raw);
      this.yaw = this.fly.fromYaw + this.fly.deltaYaw * eased;
      this.pitch = this.fly.fromPitch + (this.fly.toPitch - this.fly.fromPitch) * eased;
      this.zoom = this.fly.fromZoom + (this.fly.toZoom - this.fly.fromZoom) * eased;
      this.targetYaw = this.yaw;
      this.targetPitch = this.pitch;
      this.targetZoom = this.zoom;
      if (raw >= 1) this.fly = null;
    } else {
      if (this.shouldAutoRotate()) this.targetYaw += AUTO_SPEED * dt;
      const follow = 1 - Math.exp(-dt * 9.5);
      this.yaw += (this.targetYaw - this.yaw) * follow;
      this.pitch += (this.targetPitch - this.pitch) * follow;
      this.zoom += (this.targetZoom - this.zoom) * (1 - Math.exp(-dt * 7.5));
    }

    this.globeGroup.rotation.y = this.yaw;
    this.globeGroup.rotation.x = this.pitch;
    this.camera.position.z = this.baseDistance * this.zoom;
    this.camera.lookAt(0, 0, 0);
    this.globeGroup.updateMatrixWorld(true);
    this.camera.updateMatrixWorld(true);

    if (this.earthMaterial) this.earthMaterial.uniforms.uTime.value = this.clockTime;
    if (this.orbitGroup) {
      this.orbitGroup.rotation.y = this.clockTime * 0.012;
      this.orbitGroup.rotation.z = Math.sin(this.clockTime * 0.08) * 0.025;
      for (const orbit of this.orbitSprites) {
        orbit.angle += orbit.speed * dt;
        orbit.sprite.position.set(
          Math.cos(orbit.angle) * orbit.ring.radius,
          0,
          Math.sin(orbit.angle) * orbit.ring.radius,
        );
      }
    }
    if (this.stars) this.stars.rotation.z = this.clockTime * 0.0025;

    if (this.selectionRing?.visible) {
      const pulse = (this.clockTime * 0.58) % 1;
      this.selectionRing.scale.setScalar(1 + Math.sin(this.clockTime * 3.2) * 0.12);
      this.selectionPulse.scale.setScalar(1.15 + pulse * 2.25);
      this.selectionPulse.material.opacity = (1 - pulse) * 0.68;
    }
    for (const traveler of this.activeArcTravelers) {
      const { curve, offset, speed } = traveler.userData;
      const t = (this.clockTime * speed + offset) % 1;
      curve.getPointAt(t, traveler.position);
    }

    this.updatePins();
    this.renderer.render(this.scene, this.camera);
  }

  updatePins() {
    if (!this.width || !this.height) return;
    const w = this.width;
    const h = this.height;
    let activeAnchor = null;
    const renderRect = this.rect;
    const stillRect = this.stage.getBoundingClientRect();
    const left = stillRect.left;
    const top = stillRect.top;

    for (const view of this.pinViews.values()) {
      this._tmp.copy(view.tip).applyMatrix4(this.globeGroup.matrixWorld);
      this._tmpNormal.copy(this._tmp).normalize();
      this._tmpToCam.copy(this.camera.position).sub(this._tmp).normalize();
      const facing = this._tmpNormal.dot(this._tmpToCam);
      const worldTip = this._tmp.clone();
      this._tmp.project(this.camera);
      const x = (this._tmp.x * 0.5 + 0.5) * w;
      const y = (-this._tmp.y * 0.5 + 0.5) * h;
      const onScreen =
        view.visible &&
        facing > 0.12 &&
        x > -14 &&
        x < w + 14 &&
        y > -14 &&
        y < h + 14;
      view.screenX = x;
      view.screenY = y;
      view.facing = facing;
      view.onScreen = onScreen;

      const el = view.el;
      el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
      el.classList.toggle('is-behind', !onScreen);
      el.tabIndex = onScreen ? 0 : -1;
      el.setAttribute('aria-hidden', onScreen ? 'false' : 'true');

      if (view.center.id === this.activeId) {
        activeAnchor = {
          id: view.center.id,
          x: left + x,
          y: top + y,
          visible: onScreen && facing > 0.08,
        };
      }
    }
    this.layoutPinLabels();
    let viewLng = (-this.yaw - Math.PI / 2) / DEG;
    viewLng = ((((viewLng + 180) % 360) + 360) % 360) - 180;
    this.callbacks.onFrame?.(activeAnchor, { lat: this.pitch / DEG, lng: viewLng });
  }

  /**
   * Greedy, collision-free label placement for featured landmarks and the active node.
   * Priority: active node first, then featured nodes by scale magnitude. Labels avoid each
   * other, the hero title block, the filter dock, scene tools, and an open detail card.
   */
  layoutPinLabels() {
    const w = this.width;
    const h = this.height;
    const isMobile = window.innerWidth <= MOBILE_BREAKPOINT;
    const coarse = window.matchMedia('(pointer: coarse)').matches;
    const pinOffset = coarse ? 27 : 24;
    const pinHalf = coarse ? 22 : 19;
    const pad = isMobile ? 8 : 5;

    this._labelFrame = (this._labelFrame || 0) + 1;
    if (!this._labelAvoidRects || this._labelFrame % 20 === 1) {
      const stageRect = this.stage.getBoundingClientRect();
      const rects = [];
      const pushRect = (el) => {
        if (!el) return;
        const r = el.getBoundingClientRect();
        if (r.width > 4 && r.height > 4) {
          rects.push({
            left: r.left - stageRect.left - 6,
            right: r.right - stageRect.left + 6,
            top: r.top - stageRect.top - 4,
            bottom: r.bottom - stageRect.top + 4,
          });
        }
      };
      pushRect(document.querySelector('#hero'));
      pushRect(document.querySelector('#hero-controls'));
      pushRect(document.querySelector('.scene-tools'));
      this._labelAvoidRects = rects;
    }
    const avoid = [...this._labelAvoidRects];
    const detailEl = document.querySelector('#detail-card.is-open');
    if (detailEl) {
      const r = detailEl.getBoundingClientRect();
      const stageRect = this.stage.getBoundingClientRect();
      if (r.width > 4) avoid.push({
        left: r.left - stageRect.left - 8,
        right: r.right - stageRect.left + 8,
        top: r.top - stageRect.top - 6,
        bottom: r.bottom - stageRect.top + 6,
      });
    }

    const overlaps = (a, b) =>
      !(a.right + pad <= b.left || a.left - pad >= b.right || a.bottom + pad <= b.top || a.top - pad >= b.bottom);
    const maxBottom = h - (isMobile ? 128 : 82);
    const blocked = (rect) =>
      rect.left < 10 ||
      rect.right > w - 10 ||
      rect.top < 62 ||
      rect.bottom > maxBottom ||
      avoid.some((r) => overlaps(rect, r));

    const placed = [];
    const activeView = this.activeId ? this.pinViews.get(this.activeId) : null;

    const hideLabel = (view, clearInline = false) => {
      if (!view?.el) return;
      view.el.classList.remove('pin--label-visible', 'pin--label-left');
      const el = view.el.querySelector('.pin__label');
      if (!el) return;
      if (clearInline) {
        el.style.left = '';
        el.style.right = '';
        el.style.top = '';
        el.style.width = '';
        el.style.transform = '';
      }
    };

    const applyLabel = (view, rect, onLeft) => {
      const el = view.el.querySelector('.pin__label');
      view.el.classList.add('pin--label-visible');
      view.el.classList.toggle('pin--label-left', onLeft);
      if (onLeft) {
        el.style.right = `${(view.screenX + pinHalf - rect.right).toFixed(1)}px`;
        el.style.left = 'auto';
      } else {
        el.style.left = `${(rect.left - (view.screenX - pinHalf)).toFixed(1)}px`;
        el.style.right = 'auto';
      }
      el.style.top = `${(rect.top - (view.screenY - pinHalf)).toFixed(1)}px`;
      el.style.width = `${view.labelWidth}px`;
      el.style.transform = 'none';
      placed.push(rect);
    };

    if (activeView && activeView.onScreen && activeView.visible) {
      const lw = activeView.labelWidth;
      const labelHeight = activeView.labelHeight;
      const onLeft = activeView.screenX + pinOffset + lw > w - 14;
      const left = onLeft ? activeView.screenX - pinOffset - lw : activeView.screenX + pinOffset;
      applyLabel(activeView, {
        left,
        right: left + lw,
        top: activeView.screenY - labelHeight / 2,
        bottom: activeView.screenY + labelHeight / 2,
      }, onLeft);
    } else if (activeView) {
      hideLabel(activeView, true);
    }

    const candidates = [];
    for (const view of this.pinViews.values()) {
      if (!view.center.featured || view === activeView) continue;
      if (!(view.visible && view.onScreen && view.facing > 0.2)) {
        hideLabel(view, true);
        continue;
      }
      candidates.push(view);
    }
    const priority = (c) => (c.scale && Number.isFinite(c.scale.value) ? c.scale.value : 0);
    candidates.sort((a, b) => priority(b.center) - priority(a.center));

    for (const view of candidates) {
      const lw = view.labelWidth;
      const labelHeight = view.labelHeight;
      const x = view.screenX;
      const y = view.screenY;
      const options = [
        { left: x + pinOffset, top: y - labelHeight / 2, onLeft: false },
        { left: x - pinOffset - lw, top: y - labelHeight / 2, onLeft: true },
        {
          left: Math.min(w - lw - 14, Math.max(14, x - lw / 2)),
          top: y + 16,
          onLeft: false,
        },
      ];
      let chosen = null;
      for (const opt of options) {
        const rect = { left: opt.left, right: opt.left + lw, top: opt.top, bottom: opt.top + labelHeight };
        if (blocked(rect)) continue;
        if (placed.some((p) => overlaps(rect, p))) continue;
        chosen = { rect, onLeft: opt.onLeft };
        break;
      }
      if (chosen) applyLabel(view, chosen.rect, chosen.onLeft);
      else hideLabel(view, true);
    }
  }

  /** Measure real rendered label dimensions so collision rects match the DOM pixel-for-pixel. */
  measureLabelSizes() {
    for (const view of this.pinViews.values()) {
      const el = view.el.querySelector('.pin__label');
      const prevDisplay = el.style.display;
      el.style.display = 'block';
      el.style.width = '';
      el.style.left = '';
      el.style.right = '';
      el.style.top = '';
      el.style.transform = '';
      view.labelWidth = Math.min(270, Math.max(48, Math.ceil(el.getBoundingClientRect().width)));
      view.labelHeight = Math.max(20, Math.ceil(el.getBoundingClientRect().height));
      el.style.display = prevDisplay;
      view.el.classList.remove('pin--label-visible', 'pin--label-left');
    }
  }

  resize() {
    if (!this.renderer) return;
    const rect = this.stage.getBoundingClientRect();
    const width = Math.max(1, Math.round(rect.width));
    const height = Math.max(1, Math.round(rect.height));
    this.rect = { left: rect.left, top: rect.top, width, height };
    this.width = width;
    this.height = height;
    const isMobile = window.innerWidth <= MOBILE_BREAKPOINT;
    const dpr = Math.min(window.devicePixelRatio || 1, isMobile ? 1.6 : 1.8);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();

    const tanHalf = Math.tan((FOV * DEG) / 2);
    const targetDiameter = isMobile
      ? Math.min(width * 0.9, height * 0.5)
      : Math.min(width * 0.62, height * 0.72);
    const ratio = height / Math.max(1, targetDiameter * tanHalf);
    this.baseDistance = Math.sqrt(1 + ratio * ratio);
    if (this.stars) this.stars.material.uniforms.uPixelRatio.value = dpr;
    this.camera.position.z = this.baseDistance * this.zoom;
    this._labelAvoidRects = null;
    this.measureLabelSizes();
  }

  bindEvents() {
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(this.stage);
    window.addEventListener('resize', () => this.resize());

    this.stage.addEventListener('pointerdown', (event) => this.onPointerDown(event));
    this.stage.addEventListener('pointermove', (event) => this.onPointerMove(event));
    this.stage.addEventListener('pointerup', (event) => this.onPointerUp(event));
    this.stage.addEventListener('pointercancel', (event) => this.onPointerUp(event));
    this.stage.addEventListener('wheel', (event) => this.onWheel(event), { passive: false });
    this.stage.addEventListener('click', (event) => {
      // Pointer taps are handled directly on pointerup; pointer capture suppresses or
      // retargets compatibility mouse click events, so ignore detail > 0 clicks here.
      if (event.detail !== 0 || this.suppressClick) {
        this.suppressClick = false;
        return;
      }
    });
    this.stage.addEventListener('keydown', (event) => this.onKeyDown(event));
  }

  onPointerDown(event) {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    this.callbacks.onUserInteract?.();
    this.hoveredId = null;
    this.callbacks.onHover?.(null);
    this.pointers.set(event.pointerId, {
      x: event.clientX,
      y: event.clientY,
      startX: event.clientX,
      startY: event.clientY,
    });
    this.downPinId = event.target.closest('.pin')?.dataset.id || null;
    try {
      this.stage.setPointerCapture(event.pointerId);
    } catch {
      /* ignore */
    }
    this.fly = null;
    if (this.pointers.size === 1) {
      this.isDragging = true;
      this.dragMoved = false;
      this.suppressClick = false;
      this.stage.classList.add('is-dragging');
    } else if (this.pointers.size === 2) {
      this.pinchDistance = this.getPinchDistance();
      this.dragMoved = true;
    }
  }

  getPinchDistance() {
    const values = [...this.pointers.values()];
    if (values.length < 2) return null;
    return Math.hypot(values[0].x - values[1].x, values[0].y - values[1].y);
  }

  onPointerMove(event) {
    if (!this.pointers.has(event.pointerId)) return;
    const previous = this.pointers.get(event.pointerId);
    const dx = event.clientX - previous.x;
    const dy = event.clientY - previous.y;
    this.pointers.set(event.pointerId, {
      x: event.clientX,
      y: event.clientY,
      startX: previous.startX,
      startY: previous.startY,
    });

    if (this.pointers.size >= 2) {
      const distance = this.getPinchDistance();
      if (distance && this.pinchDistance) {
        this.targetZoom = clamp(this.targetZoom * (this.pinchDistance / distance), 0.72, 1.4);
      }
      this.pinchDistance = distance;
      return;
    }
    if (!this.isDragging) return;
    this.targetYaw += dx * 0.0046;
    // Follow-cursor pitch (requires globeGroup.rotation.order = 'XYZ'):
    // dragging up moves the surface up on screen (screenY decreases); dragging down moves it down.
    this.targetPitch = clamp(this.targetPitch + dy * 0.0036, -1.22, 1.22);
    if (Math.hypot(dx, dy) > 0.5) {
      this.dragMoved = this.dragMoved || Math.abs(dx) + Math.abs(dy) > 4;
    }
    if (this.dragMoved) this.suppressClick = true;
  }

  onPointerUp(event) {
    if (!this.pointers.has(event.pointerId)) return;
    const entry = this.pointers.get(event.pointerId);
    const wasSingle = this.pointers.size === 1;
    const movedPx = Math.hypot(event.clientX - entry.startX, event.clientY - entry.startY);
    const pinId = this.downPinId;
    this.pointers.delete(event.pointerId);
    if (this.pointers.size === 0) {
      this.isDragging = false;
      this.pinchDistance = null;
      this.stage.classList.remove('is-dragging');
      if (this.dragMoved) this.suppressClick = true;
    } else if (this.pointers.size === 1) {
      this.pinchDistance = null;
    }
    if (event.type !== 'pointerup' || !wasSingle) {
      if (this.pointers.size === 0) this.downPinId = null;
      return;
    }
    if (!this.dragMoved && movedPx <= 8) {
      // Tap without drag: select pin (or background) immediately, immune to click retargeting.
      this.suppressClick = true;
      this.downPinId = null;
      if (pinId) this.callbacks.onPinSelect?.(pinId);
      else this.callbacks.onBackgroundClick?.();
    }
  }

  onWheel(event) {
    event.preventDefault();
    this.callbacks.onUserInteract?.();
    this.fly = null;
    this.targetZoom = clamp(this.targetZoom * Math.exp(event.deltaY * 0.0011), 0.72, 1.4);
  }

  onKeyDown(event) {
    if (event.target !== this.stage) return;
    const handled = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', '+', '=', '-', '_', 'Home'];
    if (!handled.includes(event.key)) return;
    event.preventDefault();
    this.fly = null;
    this.callbacks.onUserInteract?.();
    if (event.key === 'ArrowLeft') this.targetYaw -= 0.14;
    if (event.key === 'ArrowRight') this.targetYaw += 0.14;
    if (event.key === 'ArrowUp') this.targetPitch = clamp(this.targetPitch - 0.1, -1.22, 1.22);
    if (event.key === 'ArrowDown') this.targetPitch = clamp(this.targetPitch + 0.1, -1.22, 1.22);
    if (event.key === '+' || event.key === '=') this.zoomBy(0.9);
    if (event.key === '-' || event.key === '_') this.zoomBy(1.1);
    if (event.key === 'Home') this.callbacks.onResetView?.();
  }
}
