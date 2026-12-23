/**
 * Oil & Gas Visualization — Viewer Runtime (IIFE entry).
 *
 * Features:
 * - Three.js WebGL rendering with OrbitControls
 * - Web Worker for binary data decoding and color computation
 * - Dataset switching, property coloring, cell picking
 * - Colormap, opacity, wireframe controls
 * - I/J/K, region, property-range filters
 * - Component tree (grid/well/surface/network) with search and delete
 * - Local file import, workspace-tree import, drag-and-drop
 * - Right-hand inspector, readout HUD, plan-view well map
 * - Named views, orthographic camera, Z exaggeration, I/J/K slice player
 * - North arrow / scale bar, context menu, isolate/hide/show-all
 * - Time step switching (UNRST dynamic properties)
 * - Cross-view selection sync via store
 * - Coordinate origin rebase
 * - FPS/frame/draw calls/heap HUD
 * - Benchmark and leak test
 * - Authenticated API calls
 */

import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { CSS2DRenderer } from "three/addons/renderers/CSS2DRenderer.js";
import { ViewRouter } from "../app/view-router";
import { ViewerStore } from "../stores/viewerState";
import { viewerPersistenceKey } from "../stores/persistence";
import { ApiClient } from "../api/client";
import {
  decodeGeometry,
  scalarAssociation,
} from "../rendering/datasetGeometry";
import { computeScalarColors } from "../rendering/scalarColors";
import type { BenchmarkResult } from "../engines/base";
import {
  colormapCssGradient,
  COLORMAP_NAMES,
  sampleColormap as colormap,
} from "../rendering/colormaps";
import { propertyLabel, colorMapLabel } from "../ui/labels";
import {
  applyChromeOffsets,
  chromeInsets,
  responsiveChromeState,
  LAYOUT,
} from "../ui/layout";
import {
  type ComponentGroupId,
  renderComponentTree,
  updateComponentTreeSelection,
} from "../ui/componentTree";
import {
  createWellMapPanel,
  drawWellMap,
  hitTestWellMap,
  unionBounds,
  type MapBounds,
  type WellMapPoint,
} from "../ui/wellMap";
import { createReadoutPanel, updateReadout } from "../ui/readout";
import { organizeInspectorControls } from "../ui/contextInspector";
import {
  appendControlRow,
  createBoolSwitch,
  createControlTable,
  createInspectorTabs,
  inspectorActionButton,
} from "../ui/inspectorTabs";
import {
  bindDropImport,
  createHiddenFileInput,
  importLocalFiles,
  importWorkspaceFile,
  ImportRecoveryError,
  importErrorMessage,
  openWorkspacePicker,
  type ImportDialogHost,
} from "../ui/importDialog";
import {
  applyOrthographicFrustum,
  cameraAzimuthRad,
  metersPerPixel,
  namedViewPose,
  viewDistanceForBox,
  type NamedView,
} from "../ui/standardViews";
import {
  closeContextMenu,
  objectContextItems,
  showContextMenu,
} from "../ui/contextMenu";
import {
  createSlicePlayer,
  sliceRangeText,
  type SlicePlayer,
} from "../ui/slicePlayer";
import { createCompassHud, type CompassHud } from "../ui/compass";
import { createViewCluster } from "../ui/viewCluster";
import {
  createShortcutsOverlay,
  hideShortcutsOverlay,
  toggleShortcutsOverlay,
} from "../ui/shortcutsOverlay";
import {
  isDepthOnlyWell,
  isGridDataset,
  isSpatialWell,
  uniquePolyline,
  wellDisplayName,
} from "../wellClassification";
import { createDatasetObject } from "../scene/createDatasetObject";
import type { DatasetObject } from "../scene/datasetObject";
import {
  disposeObjectResources,
  visitObjectMaterials,
} from "../scene/objectResources";
import {
  datasetProfile,
  datasetSupportsView,
  preferredDatasetView,
} from "../capabilities/datasetProfile";
import { WorkerManager } from "../workers/workerManager";
import { ViewerCommandBridge } from "../commands/commandBridge";
import type {
  DatasetInfo,
  DatasetManifest,
  DomainSelection,
  ViewerMountOptions,
} from "../contracts/types";

// ─── Viewer Engine ──────────────────────────────────────────────────────────

export class ThreeViewerEngine {
  readonly store = new ViewerStore();
  ready: Promise<void>;
  private disposed = false;
  private lifetimeController = new AbortController();
  private catalogGeneration = 0;
  private responsiveTier = "";
  private resizeObserver: ResizeObserver | null = null;
  private options: ViewerMountOptions;
  private api: ApiClient;
  private overlayVisibility = new Map<string, boolean>();
  private benchmarkAnimation: number | null = null;
  private cancelBenchmark: (() => void) | null = null;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private modelRoot: THREE.Group;
  private perspectiveCamera: THREE.PerspectiveCamera;
  private orthoCamera: THREE.OrthographicCamera;
  private camera: THREE.PerspectiveCamera | THREE.OrthographicCamera;
  private controls: OrbitControls;
  private gridHelper: THREE.GridHelper;
  private axesHelper: THREE.AxesHelper;
  private mesh: THREE.Object3D | null = null;
  private currentObject: DatasetObject | null = null;
  private labelRenderer: CSS2DRenderer;
  private hexCornerPositions: Float32Array | null = null;
  /** Secondary objects (wells, surfaces and networks) shown alongside the active dataset. */
  private overlayMeshes = new Map<string, THREE.Object3D>();
  private overlayObjects = new Map<string, DatasetObject>();
  private overlayLoading = new Set<string>();
  private geometry: THREE.BufferGeometry | null = null;
  private cellIds: Uint32Array | null = null;
  private baseIndices: Uint32Array | null = null;
  private visibleCellOffsets: number[] = [];
  private currentScalarValues: Float32Array | Uint32Array | null = null;
  private cellCenters: Float32Array | null = null;
  private raycaster = new THREE.Raycaster();
  private mouse = new THREE.Vector2();
  private canvasPointerStart: { x: number; y: number } | null = null;
  private canvasDragged = false;
  private container: HTMLElement;
  private animationId: number | null = null;
  private frameTimes: number[] = [];
  private lastFrameTime = 0;
  private fpsInterval = 0;
  private abortController: AbortController | null = null;
  private loadGeneration = 0;
  private colorRequest = 0;
  private commandBridge: ViewerCommandBridge;
  private timestepTimer: number | null = null;
  private datasetLoading = false;

  private manifest: DatasetManifest | null = null;
  private currentDataset: DatasetInfo | null = null;
  private currentProperty = "porosity";
  private currentColormap = "viridis";
  private wireframe = false;
  private opacity = 0.85;
  private currentTimeStep = 0;
  private apiBase: string;
  private authToken: string | undefined;
  private readonly viewerId = `viewer-${
    globalThis.crypto?.randomUUID?.() || Math.random().toString(36).slice(2)
  }`;
  private origin: [number, number, number] = [0, 0, 0];

  // Filters
  private filterI: [number, number] = [0, Infinity];
  private filterJ: [number, number] = [0, Infinity];
  private filterK: [number, number] = [0, Infinity];
  private filterPropertyRange: [number, number] = [-Infinity, Infinity];
  private filterPropertyExclude = false;
  private filterBounds:
    | [number, number, number, number, number, number]
    | null = null;
  private zScale = 1;
  private useOrtho = false;
  private wellLabelsVisible = true;
  private sliceTimer: number | null = null;
  private filterUndoStack: string[] = [];
  private filterRedoStack: string[] = [];
  private lastFilterState = "";
  private restoringScene = false;
  private measureMode = false;
  private measurePoints: THREE.Vector3[] = [];
  private wellLogEl: HTMLCanvasElement | null = null;
  private histogramEl: HTMLCanvasElement | null = null;

  // Worker
  private workerManager: WorkerManager;

  // UI
  private sidebar: HTMLElement;
  private hudEl: HTMLElement;
  private infoEl: HTMLElement;
  private objectTree: HTMLElement;
  private detailsEl: HTMLElement;
  private legendEl: HTMLElement;
  private toolbarEl: HTMLElement;
  private viewRouter: ViewRouter;
  private sidebarCollapsed = false;
  private objectTreeCollapsed = false;
  private readoutEl: HTMLElement;
  private wellMapRoot: HTMLElement;
  private wellMapCanvas: HTMLCanvasElement;
  private wellPlanPoints = new Map<string, WellMapPoint>();
  private gridMapBounds: MapBounds | null = null;
  private treeQuery = "";
  private selectionRevision = 0;
  private treeMode: "data" | "layers" = "data";
  private contextInspector?: ReturnType<typeof organizeInspectorControls>;
  private inspectorTabs?: ReturnType<typeof createInspectorTabs>;
  private analysisStates = new Map<
    string,
    {
      filters: string;
      property: string;
      colorMap: string;
      timeStep: number;
      opacity: number;
      wireframe: boolean;
      clipEnabled: boolean;
      clipDepth: number;
      isolateK: boolean;
      kLayer: string;
    }
  >();
  private collapsedGroups = new Set<string>();
  private selectedObjectId: string | null = null;
  private hoverCoords: [number, number, number] | null = null;
  private fileInput: HTMLInputElement | null = null;
  private dropUnbind: (() => void) | null = null;
  private slicePlayer!: SlicePlayer;
  private compassHud!: CompassHud;
  private viewClusterEl!: HTMLElement;
  private shortcutsEl!: HTMLElement;
  private importBusy = false;
  private restoreControls: HTMLElement[] = [];
  private importControls: HTMLButtonElement[] = [];
  private closeWorkspacePicker: (() => void) | null = null;
  private highlightedOverlayId: string | null = null;
  private storeUnsubscribe: (() => void) | null = null;
  private scalarValidCount = 0;
  private scalarMin = 0;
  private scalarMax = 1;

  // Selection sync callback (for cross-view sync)
  private onSelectionCallback:
    | ((sel: {
        type: string;
        id: string;
        coords?: [number, number, number];
      }) => void)
    | null = null;

  constructor(container: HTMLElement, options: ViewerMountOptions) {
    this.container = container;
    this.options = { ...options };
    this.apiBase = options.apiBase;
    this.authToken = options.authToken;
    this.api = new ApiClient(options.apiBase, options.authToken, options);

    const w = Math.max(container.clientWidth, 1);
    const h = Math.max(container.clientHeight, 1);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: "high-performance",
    });
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.localClippingEnabled = true;
    container.appendChild(this.renderer.domElement);
    if (getComputedStyle(container).position === "static") {
      container.style.position = "relative";
    }
    this.labelRenderer = new CSS2DRenderer();
    this.labelRenderer.setSize(w, h);
    Object.assign(this.labelRenderer.domElement.style, {
      position: "absolute",
      inset: "0",
      pointerEvents: "none",
    });
    container.appendChild(this.labelRenderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0d1117);
    this.scene.fog = new THREE.Fog(0x0d1117, 2000, 8000);
    this.modelRoot = new THREE.Group();
    this.modelRoot.name = "oilgas-model";
    this.scene.add(this.modelRoot);

    this.perspectiveCamera = new THREE.PerspectiveCamera(50, w / h, 1, 20000);
    this.perspectiveCamera.position.set(3000, 3000, 3000);
    this.perspectiveCamera.up.set(0, 0, 1);
    this.orthoCamera = new THREE.OrthographicCamera(
      -w / 2,
      w / 2,
      h / 2,
      -h / 2,
      0.1,
      20000,
    );
    this.orthoCamera.position.copy(this.perspectiveCamera.position);
    this.orthoCamera.up.copy(this.perspectiveCamera.up);
    this.camera = this.perspectiveCamera;

    this.controls = this.createCameraControls();

    const ambient = new THREE.AmbientLight(0x404060, 1.5);
    this.scene.add(ambient);
    const dir1 = new THREE.DirectionalLight(0xffffff, 1.2);
    dir1.position.set(1000, 1000, 1000);
    this.scene.add(dir1);
    const dir2 = new THREE.DirectionalLight(0x8090ff, 0.5);
    dir2.position.set(-500, -500, -500);
    this.scene.add(dir2);
    this.gridHelper = new THREE.GridHelper(5000, 50, 0x30363d, 0x21262d);
    this.gridHelper.rotation.x = Math.PI / 2;
    this.scene.add(this.gridHelper);
    this.axesHelper = new THREE.AxesHelper(2000);
    this.scene.add(this.axesHelper);
    this.raycaster.params.Line = { threshold: 12 };

    this.renderer.domElement.addEventListener("click", this.onCanvasClick);
    this.renderer.domElement.addEventListener(
      "pointerdown",
      this.onCanvasPointerDown,
    );
    this.renderer.domElement.addEventListener(
      "pointermove",
      this.onCanvasPointerMove,
    );
    this.renderer.domElement.addEventListener(
      "pointerleave",
      this.onCanvasPointerLeave,
    );
    this.renderer.domElement.addEventListener(
      "dblclick",
      this.onCanvasDblClick,
    );
    this.renderer.domElement.addEventListener(
      "contextmenu",
      this.onCanvasContextMenu,
    );
    window.addEventListener("resize", this.onResize);
    if (typeof ResizeObserver !== "undefined") {
      this.resizeObserver = new ResizeObserver(this.onResize);
      this.resizeObserver.observe(container);
    }

    this.sidebar = this.buildSidebar();
    this.objectTree = this.buildObjectTree();
    this.hudEl = this.buildHud();
    this.infoEl = this.buildInfoBar();
    this.detailsEl = this.buildDetailsPanel();
    this.legendEl = this.buildLegend();
    this.histogramEl = this.buildHistogram();
    this.wellLogEl = this.buildWellLogPanel();
    this.toolbarEl = this.buildToolbar();
    this.readoutEl = this.buildReadout();
    const wellMap = createWellMapPanel();
    this.wellMapRoot = wellMap.root;
    this.wellMapCanvas = wellMap.canvas;
    this.wellMapCanvas.addEventListener("click", this.onWellMapClick);
    this.container.appendChild(this.wellMapRoot);
    this.slicePlayer = createSlicePlayer({
      onAxis: (axis) => this.applySliceAxis(axis),
      onIndex: (axis, index) => this.applySliceIndex(axis, index),
      onPlay: (playing) => this.setSlicePlaying(playing),
    });
    this.container.appendChild(this.slicePlayer.root);
    this.compassHud = createCompassHud();
    this.container.appendChild(this.compassHud.root);
    this.viewClusterEl = createViewCluster((view) => this.applyNamedView(view));
    this.container.appendChild(this.viewClusterEl);
    this.shortcutsEl = createShortcutsOverlay();
    this.container.appendChild(this.shortcutsEl);
    this.viewRouter = new ViewRouter(
      this.container,
      (view) => {
        void this.applyActiveView(view).catch((error) =>
          this.reportError(error),
        );
      },
      this.store,
    );
    const viewTabs = this.viewRouter.createTabs(
      ViewRouter.VIEWS.filter((view) => view !== "benchmark"),
    );
    viewTabs.className = "oilgas-view-tabs";
    Object.assign(viewTabs.style, {
      top: "48px",
      left: "276px",
      right: "288px",
      overflowX: "auto",
    });
    this.container.appendChild(viewTabs);
    this.storeUnsubscribe = this.store.subscribe(() =>
      this.syncChromeFromStore(),
    );
    this.applyResponsiveChrome();
    this.updatePanelOffsets();

    this.commandBridge = new ViewerCommandBridge({
      ...options,
      apiBase: this.apiBase,
      authToken: this.authToken,
      viewerId: this.viewerId,
      execute: (command, args) => this.executeCommand(command, args),
      onCommandError: (message) => {
        this.infoEl.textContent = `Agent 命令失败: ${message}`;
      },
    });

    this.fileInput = createHiddenFileInput((files) => {
      void this.handlePickedFiles(files);
    });
    this.container.appendChild(this.fileInput);
    this.container.tabIndex = 0;
    this.container.addEventListener("keydown", this.onViewerKeyDown);
    this.dropUnbind = bindDropImport(this.container, (files) => {
      void this.handlePickedFiles(files);
    });

    this.workerManager = new WorkerManager();
    this.startLoop();
    this.ready = this.init();
    void this.ready.catch((error) => this.reportError(error));
    if (options.enableCommands) this.commandBridge.start();
  }

  // ─── Auth helpers ──────────────────────────────────────────────────
  private authHeaders(): Record<string, string> {
    return {
      ...this.options.headers,
      ...(this.authToken ? { Authorization: `Bearer ${this.authToken}` } : {}),
    };
  }

  private request(path: string, init: RequestInit = {}): Promise<Response> {
    if (this.disposed) return Promise.reject(new Error("可视化引擎已关闭"));
    return this.api.request(path, {
      ...init,
      signal: init.signal || this.lifetimeController.signal,
    });
  }

  private async fetchJson(path: string, signal?: AbortSignal): Promise<any> {
    return this.api.fetchJson(path, signal || this.lifetimeController.signal);
  }

  private async fetchBinary(
    filename: string,
    signal?: AbortSignal,
  ): Promise<ArrayBuffer> {
    // Keep all I/O on the injected, scoped transport. Workers perform CPU work
    // only; worker-local fetch loses host headers and cannot share cancellation.
    return this.api.fetchBinary(
      filename,
      signal || this.lifetimeController.signal,
    );
  }

  private reportError(error: unknown): void {
    if (
      this.disposed ||
      (error instanceof Error && error.name === "AbortError")
    )
      return;
    this.infoEl.textContent = `加载失败：${
      error instanceof Error ? error.message : String(error)
    }`;
  }

  // ─── UI Construction ────────────────────────────────────────────────

  private buildSidebar(): HTMLElement {
    const sidebar = document.createElement("div");
    Object.assign(sidebar.style, {
      position: "absolute",
      top: "0",
      right: "0",
      bottom: "0",
      left: "auto",
      width: String(LAYOUT.inspectorWidth) + "px",
      background: "rgba(13,17,23,0.96)",
      borderLeft: "1px solid #30363d",
      borderRight: "0",
      overflow: "hidden",
      padding: "0",
      boxSizing: "border-box",
      zIndex: "100",
      fontFamily: "-apple-system, sans-serif",
      color: "#c9d1d9",
      fontSize: "13px",
      display: "flex",
      flexDirection: "column",
    } as CSSStyleDeclaration);
    sidebar.className = "oilgas-panel oilgas-inspector-panel";

    const collapseBtn = document.createElement("button");
    collapseBtn.type = "button";
    collapseBtn.textContent = "<";
    collapseBtn.title = "收起属性面板";
    collapseBtn.setAttribute("aria-label", "收起属性面板");
    Object.assign(collapseBtn.style, this.iconButtonStyle);
    collapseBtn.style.position = "absolute";
    collapseBtn.style.top = "8px";
    collapseBtn.style.left = "6px";
    collapseBtn.style.right = "auto";
    collapseBtn.style.zIndex = "2";
    collapseBtn.addEventListener("click", () =>
      this.toggleSidebar(collapseBtn),
    );
    sidebar.appendChild(collapseBtn);

    const body = document.createElement("div");
    body.id = "vis-inspector-body";
    body.style.cssText =
      "flex:1;min-height:0;display:flex;flex-direction:column;padding:12px 10px 8px;overflow:hidden;";

    const title = document.createElement("div");
    Object.assign(title.style, {
      fontSize: "15px",
      fontWeight: "600",
      marginBottom: "10px",
      color: "#58a6ff",
      padding: "0 0 8px 28px",
      borderBottom: "1px solid #30363d",
    });
    title.textContent = "对象与分析";
    body.appendChild(title);

    const objectCard = document.createElement("div");
    objectCard.id = "vis-inspector-object";
    objectCard.style.cssText =
      "margin:0 0 10px;padding:8px;background:#161b22;border:1px solid #30363d;border-radius:7px;flex:0 0 auto;";
    const objectName = document.createElement("div");
    objectName.dataset.objectName = "true";
    objectName.style.cssText =
      "font-weight:600;color:#e6edf3;margin-bottom:4px;";
    objectName.textContent = "未选中对象";
    const objectMeta = document.createElement("div");
    objectMeta.dataset.objectMeta = "true";
    objectMeta.style.cssText =
      "font-size:11px;color:#8b949e;margin-bottom:6px;";
    objectMeta.textContent = "在组件树或三维视图中点选";
    const openAnalysis = inspectorActionButton("打开分析", { tone: "primary" });
    openAnalysis.id = "vis-open-analysis";
    openAnalysis.addEventListener("click", () => {
      const dataset = this.datasetById(this.selectedObjectId || "");
      if (dataset)
        void this.openAnalysisDataset(dataset).catch((error) =>
          this.reportError(error),
        );
    });
    const context = document.createElement("div");
    context.id = "vis-inspector-context";
    context.style.cssText =
      "color:#8b949e;font-size:11px;line-height:1.5;margin:8px 0;";
    const visibleSwitch = createBoolSwitch(
      "vis-inspector-visible",
      true,
      (value) => {
        const dataset = this.datasetById(
          this.selectedObjectId || this.currentDataset?.id || "",
        );
        if (dataset) void this.toggleDatasetVisibility(dataset, value);
      },
    );
    const visibleRow = document.createElement("div");
    visibleRow.style.cssText =
      "display:grid;grid-template-columns:42% 1fr;gap:8px;align-items:center;";
    const visibleName = document.createElement("div");
    visibleName.textContent = "显示对象";
    visibleName.style.cssText = "color:#8b949e;font-size:11px;";
    visibleRow.append(visibleName, visibleSwitch);
    objectCard.append(
      objectName,
      objectMeta,
      context,
      openAnalysis,
      visibleRow,
    );
    body.appendChild(objectCard);

    const tabs = createInspectorTabs();
    this.inspectorTabs = tabs;
    body.appendChild(tabs.tabBar);

    const panes = document.createElement("div");
    panes.style.cssText = "flex:1;min-height:0;overflow:auto;";
    const controlsTable = createControlTable();
    const actionsTable = createControlTable();
    tabs.panes.controls.appendChild(controlsTable.table);
    tabs.panes.actions.appendChild(actionsTable.table);
    panes.append(tabs.panes.controls, tabs.panes.actions, tabs.panes.addons);
    body.appendChild(panes);

    const compact = (el: HTMLElement) => {
      Object.assign(el.style, this.selectStyle, {
        marginBottom: "0",
      } as CSSStyleDeclaration);
      return el;
    };

    const dsSelect = document.createElement("select");
    compact(dsSelect);
    dsSelect.id = "vis-dataset";
    dsSelect.setAttribute("aria-label", "数据集");
    dsSelect.addEventListener("change", () => {
      const dataset = this.datasetById(dsSelect.value);
      if (dataset)
        void this.openAnalysisDataset(dataset).catch((error) =>
          this.reportError(error),
        );
    });
    appendControlRow(controlsTable.body, "dataset", dsSelect);

    const propSelect = document.createElement("select");
    compact(propSelect);
    propSelect.id = "vis-property";
    propSelect.setAttribute("aria-label", "属性");
    for (const p of ["porosity", "permeability", "facies"]) {
      const opt = document.createElement("option");
      opt.value = p;
      opt.textContent = propertyLabel(p);
      propSelect.appendChild(opt);
    }
    propSelect.addEventListener("change", () => {
      this.currentProperty = propSelect.value;
      this.store.setProperty({
        name: this.currentProperty,
        displayName: propertyLabel(this.currentProperty, this.currentDataset),
        range: [this.scalarMin, this.scalarMax],
      });
      void this.reloadPropertyColors().catch((error) =>
        this.reportError(error),
      );
    });
    appendControlRow(controlsTable.body, "property", propSelect);

    const tsSelect = document.createElement("select");
    compact(tsSelect);
    tsSelect.id = "vis-timestep";
    tsSelect.setAttribute("aria-label", "时间步");
    tsSelect.innerHTML = '<option value="0">静态</option>';
    tsSelect.addEventListener("change", () => {
      this.currentTimeStep = parseInt(tsSelect.value);
      this.store.setTimeStep(this.currentTimeStep);
      void this.reloadPropertyColors().catch((error) =>
        this.reportError(error),
      );
    });
    appendControlRow(controlsTable.body, "timeStep", tsSelect);

    const playBtn = inspectorActionButton("播放时间步");
    playBtn.id = "vis-time-play";
    playBtn.title = "播放/暂停动态结果时间步";
    playBtn.style.marginBottom = "0";
    playBtn.addEventListener("click", () => {
      if (this.timestepTimer !== null) {
        window.clearInterval(this.timestepTimer);
        this.timestepTimer = null;
        playBtn.textContent = "播放时间步";
        this.infoEl.textContent = "已暂停时间步播放";
        return;
      }
      const options = Array.from(tsSelect.options).filter(
        (option) => option.value !== "0",
      );
      if (options.length < 1) {
        this.infoEl.textContent = "当前数据集没有可播放的时间步";
        return;
      }
      playBtn.textContent = "暂停时间步";
      this.timestepTimer = window.setInterval(() => {
        const next =
          this.currentTimeStep >= options.length ? 1 : this.currentTimeStep + 1;
        void this.executeCommand("set-timestep", { timeStep: next });
      }, 700);
    });
    appendControlRow(controlsTable.body, "play", playBtn);

    const cmSelect = document.createElement("select");
    compact(cmSelect);
    cmSelect.id = "vis-colormap";
    cmSelect.setAttribute("aria-label", "色图");
    for (const cm of COLORMAP_NAMES) {
      const opt = document.createElement("option");
      opt.value = cm;
      opt.textContent = colorMapLabel(cm);
      cmSelect.appendChild(opt);
    }
    cmSelect.addEventListener("change", () => {
      this.currentColormap = cmSelect.value;
      this.store.setColorMap({ name: this.currentColormap });
      void this.reloadPropertyColors().catch((error) =>
        this.reportError(error),
      );
    });
    appendControlRow(controlsTable.body, "colorRamp", cmSelect);

    const opacityWrap = document.createElement("div");
    const opacitySlider = document.createElement("input");
    opacitySlider.type = "range";
    opacitySlider.min = "10";
    opacitySlider.max = "100";
    opacitySlider.value = "85";
    opacitySlider.id = "vis-opacity";
    Object.assign(opacitySlider.style, { width: "100%", margin: "0" });
    const opacityValue = document.createElement("div");
    opacityValue.id = "vis-opacity-value";
    opacityValue.style.cssText =
      "font-size:11px;color:#8b949e;font-family:monospace;text-align:right;";
    opacityValue.textContent = "0.85";
    opacitySlider.addEventListener("input", () => {
      this.applyOpacity(parseInt(opacitySlider.value, 10) / 100);
    });
    opacityWrap.append(opacitySlider, opacityValue);
    appendControlRow(controlsTable.body, "opacity", opacityWrap);

    appendControlRow(
      controlsTable.body,
      "wireframe",
      createBoolSwitch("vis-wireframe", false, (value) => {
        this.wireframe = value;
        this.applyWireframeMode();
      }),
    );

    const filterDiv = document.createElement("div");
    filterDiv.style.cssText =
      "display:grid;grid-template-columns:1fr 1fr 1fr;gap:4px;";
    for (const axis of ["I", "J", "K"]) {
      const input = document.createElement("input");
      input.type = "text";
      input.placeholder = axis;
      input.id = "vis-filter-" + axis.toLowerCase();
      input.style.cssText =
        "width:100%;padding:4px;background:#161b22;border:1px solid #30363d;border-radius:4px;color:#c9d1d9;font-size:11px;text-align:center;box-sizing:border-box;";
      input.addEventListener("input", () => this.applyFilters());
      input.addEventListener("change", () => this.applyFilters());
      filterDiv.appendChild(input);
    }
    appendControlRow(controlsTable.body, "filterIJK", filterDiv);

    const propRangeDiv = document.createElement("div");
    propRangeDiv.style.cssText = "display:flex;gap:4px;";
    const minInput = document.createElement("input");
    minInput.type = "number";
    minInput.placeholder = "min";
    minInput.step = "0.01";
    minInput.id = "vis-filter-prop-min";
    compact(minInput);
    minInput.addEventListener("input", () => this.applyFilters());
    minInput.addEventListener("change", () => this.applyFilters());
    const maxInput = document.createElement("input");
    maxInput.type = "number";
    maxInput.placeholder = "max";
    maxInput.step = "0.01";
    maxInput.id = "vis-filter-prop-max";
    compact(maxInput);
    maxInput.addEventListener("input", () => this.applyFilters());
    maxInput.addEventListener("change", () => this.applyFilters());
    propRangeDiv.append(minInput, maxInput);
    appendControlRow(controlsTable.body, "propertyRange", propRangeDiv);
    appendControlRow(
      controlsTable.body,
      "excludeRange",
      createBoolSwitch("vis-filter-prop-exclude", false, (checked) => {
        this.filterPropertyExclude = checked;
        this.applyFilters();
      }),
    );

    const isolateK = document.createElement("input");
    isolateK.type = "range";
    isolateK.min = "1";
    isolateK.max = "1";
    isolateK.value = "1";
    isolateK.id = "vis-k-layer";
    Object.assign(isolateK.style, { width: "100%", margin: "0" });
    isolateK.addEventListener("input", () => {
      const kFilter = this.sidebar.querySelector(
        '[id="vis-filter-k"]',
      ) as HTMLInputElement | null;
      const isolate = (
        this.sidebar.querySelector(
          '[id="vis-isolate-k"]',
        ) as HTMLInputElement | null
      )?.checked;
      if (kFilter && isolate) {
        kFilter.value = isolateK.value + ":" + isolateK.value;
        this.applyFilters();
      }
    });
    appendControlRow(
      controlsTable.body,
      "isolateK",
      createBoolSwitch("vis-isolate-k", false, (checked) => {
        const kFilter = this.sidebar.querySelector(
          '[id="vis-filter-k"]',
        ) as HTMLInputElement | null;
        if (!kFilter) return;
        kFilter.value = checked ? isolateK.value + ":" + isolateK.value : "";
        this.applyFilters();
      }),
    );
    appendControlRow(controlsTable.body, "kLayer", isolateK);

    const zScaleWrap = document.createElement("div");
    const zScaleSlider = document.createElement("input");
    zScaleSlider.type = "range";
    zScaleSlider.min = "10";
    zScaleSlider.max = "800";
    zScaleSlider.value = "100";
    zScaleSlider.id = "vis-z-scale";
    Object.assign(zScaleSlider.style, { width: "100%", margin: "0" });
    const zScaleValue = document.createElement("div");
    zScaleValue.id = "vis-z-scale-value";
    zScaleValue.style.cssText =
      "font-size:11px;color:#8b949e;font-family:monospace;text-align:right;";
    zScaleValue.textContent = "1.00x";
    zScaleSlider.addEventListener("input", () => {
      this.setZScale(parseInt(zScaleSlider.value, 10) / 100);
    });
    zScaleWrap.append(zScaleSlider, zScaleValue);
    appendControlRow(controlsTable.body, "zScale", zScaleWrap);
    appendControlRow(
      controlsTable.body,
      "orthographic",
      createBoolSwitch("vis-ortho", false, (checked) =>
        this.setOrthographic(checked),
      ),
    );

    const clipSlider = document.createElement("input");
    clipSlider.type = "range";
    clipSlider.min = "0";
    clipSlider.max = "100";
    clipSlider.value = "50";
    clipSlider.id = "vis-clip-depth";
    Object.assign(clipSlider.style, { width: "100%", margin: "0" });
    const applyClip = () => {
      const clipCheck = this.sidebar.querySelector(
        '[id="vis-clip"]',
      ) as HTMLInputElement | null;
      this.applyClipPlane(
        Boolean(clipCheck?.checked),
        Number(clipSlider.value) / 100,
      );
    };
    clipSlider.addEventListener("input", applyClip);
    appendControlRow(
      controlsTable.body,
      "clipPlane",
      createBoolSwitch("vis-clip", false, () => applyClip()),
    );
    appendControlRow(controlsTable.body, "clipDepth", clipSlider);

    const polylineInput = document.createElement("input");
    polylineInput.type = "text";
    polylineInput.placeholder = "x,y; x,y; ...";
    polylineInput.id = "vis-polyline";
    compact(polylineInput);
    appendControlRow(actionsTable.body, "polyline", polylineInput);

    const zRangeDiv = document.createElement("div");
    zRangeDiv.style.cssText = "display:flex;gap:4px;";
    const zMinInput = document.createElement("input");
    zMinInput.type = "number";
    zMinInput.placeholder = "z min";
    zMinInput.value = "0";
    zMinInput.id = "vis-section-z-min";
    compact(zMinInput);
    const zMaxInput = document.createElement("input");
    zMaxInput.type = "number";
    zMaxInput.placeholder = "z max";
    zMaxInput.value = "5000";
    zMaxInput.id = "vis-section-z-max";
    compact(zMaxInput);
    zRangeDiv.append(zMinInput, zMaxInput);
    appendControlRow(actionsTable.body, "zRange", zRangeDiv);

    const sectionBtn = inspectorActionButton("生成垂直剖面");
    sectionBtn.style.marginBottom = "0";
    sectionBtn.addEventListener("click", () => this.createIntersectionFromUI());
    appendControlRow(actionsTable.body, "intersection", sectionBtn);

    for (const [id, name, label] of [
      ["vis-section-grid", "wellSectionGrid", "剖面目标网格"],
      ["vis-section-well", "wellSectionWell", "剖面井轨迹"],
    ]) {
      const select = document.createElement("select");
      select.id = id;
      select.setAttribute("aria-label", label);
      compact(select);
      appendControlRow(actionsTable.body, name, select);
    }
    const wellSecBtn = inspectorActionButton("沿井生成剖面");
    wellSecBtn.style.marginBottom = "0";
    wellSecBtn.addEventListener("click", () => {
      void this.createWellSectionFromUI();
    });
    appendControlRow(actionsTable.body, "wellSection", wellSecBtn);

    const sliceRow = document.createElement("div");
    sliceRow.style.cssText = "display:flex;gap:4px;";
    const axisSelect = document.createElement("select");
    axisSelect.id = "vis-slice-axis";
    compact(axisSelect);
    for (const axis of ["k", "i", "j"]) {
      const opt = document.createElement("option");
      opt.value = axis;
      opt.textContent = axis.toUpperCase();
      axisSelect.appendChild(opt);
    }
    const sliceIndex = document.createElement("input");
    sliceIndex.type = "number";
    sliceIndex.min = "1";
    sliceIndex.value = "1";
    sliceIndex.id = "vis-slice-index";
    compact(sliceIndex);
    sliceRow.append(axisSelect, sliceIndex);
    appendControlRow(actionsTable.body, "slice", sliceRow);

    const sliceBtn = inspectorActionButton("提取切片");
    sliceBtn.style.marginBottom = "0";
    sliceBtn.addEventListener("click", () => {
      void this.createSliceFromUI();
    });
    appendControlRow(actionsTable.body, "extractSlice", sliceBtn);

    const ssBtn = inspectorActionButton("截图", { tone: "primary" });
    ssBtn.style.marginBottom = "0";
    ssBtn.addEventListener("click", () => this.captureScreenshot());
    appendControlRow(actionsTable.body, "capture", ssBtn);

    const statsBtn = inspectorActionButton("属性统计");
    statsBtn.style.marginBottom = "0";
    statsBtn.addEventListener("click", () => this.showDatasetStats());
    appendControlRow(actionsTable.body, "stats", statsBtn);

    const exportBtn = inspectorActionButton("导出属性 CSV");
    exportBtn.style.marginBottom = "0";
    exportBtn.addEventListener("click", () => this.exportDataset());
    appendControlRow(actionsTable.body, "exportCsv", exportBtn);

    const sceneExportBtn = inspectorActionButton("导出场景 JSON");
    sceneExportBtn.style.marginBottom = "0";
    sceneExportBtn.addEventListener("click", () => this.exportSceneState());
    appendControlRow(actionsTable.body, "exportScene", sceneExportBtn);

    const importFileBtn = inspectorActionButton("导入本地文件", {
      tone: "primary",
    });
    importFileBtn.addEventListener("click", () => this.fileInput?.click());
    appendControlRow(actionsTable.body, "importFile", importFileBtn);
    const importWsBtn = inspectorActionButton("从工作区导入");
    importWsBtn.addEventListener("click", () => this.openWorkspaceImport());
    appendControlRow(actionsTable.body, "importWorkspace", importWsBtn);
    const deleteBtn = inspectorActionButton("删除当前对象", { tone: "danger" });
    deleteBtn.style.background = "transparent";
    deleteBtn.style.color = "#f85149";
    deleteBtn.style.borderColor = "#543435";
    deleteBtn.addEventListener("click", () => {
      const dataset = this.datasetById(
        this.selectedObjectId || this.currentDataset?.id || "",
      );
      if (dataset) void this.deleteCatalogDataset(dataset);
    });
    appendControlRow(actionsTable.body, "deleteObject", deleteBtn);

    const benchBtn = inspectorActionButton("运行基准测试", { tone: "primary" });
    benchBtn.addEventListener("click", () => {
      void this.runBenchmark().catch((error) => this.reportError(error));
    });
    const diagnostics = document.createElement("details");
    diagnostics.dataset.diagnostics = "true";
    const diagnosticTitle = document.createElement("summary");
    diagnosticTitle.textContent = "性能与诊断";
    diagnosticTitle.style.cssText =
      "cursor:pointer;padding:10px 0;color:#8b949e;";
    const performance = createBoolSwitch(
      "vis-show-performance",
      false,
      (on) => {
        this.hudEl.style.display = on ? "block" : "none";
      },
    );
    const performanceTable = createControlTable();
    appendControlRow(performanceTable.body, "性能读数", performance);
    diagnostics.append(diagnosticTitle, performanceTable.table, benchBtn);
    const dispBtn = inspectorActionButton("内存泄漏测试 (10x)", {
      tone: "danger",
    });
    dispBtn.addEventListener("click", () => this.runLeakTest());
    diagnostics.appendChild(dispBtn);
    const restoreBtn = inspectorActionButton("恢复内置示例");
    restoreBtn.addEventListener("click", () => {
      void this.restoreBuiltinExamples();
    });
    const catalogLabel = this.createLabel("目录");
    this.restoreControls.push(catalogLabel, restoreBtn);
    tabs.panes.addons.append(catalogLabel, restoreBtn);

    const displayTable = createControlTable();
    tabs.panes.addons.appendChild(displayTable.table);
    appendControlRow(
      displayTable.body,
      "axes",
      createBoolSwitch("vis-show-axes", true, (on) => {
        this.axesHelper.visible = on;
      }),
    );
    appendControlRow(
      displayTable.body,
      "floorGrid",
      createBoolSwitch("vis-show-grid", true, (on) => {
        this.gridHelper.visible = on;
      }),
    );
    appendControlRow(
      displayTable.body,
      "wellLabels",
      createBoolSwitch("vis-show-well-labels", true, (on) => {
        this.wellLabelsVisible = on;
        this.setWellLabelsVisible(on);
      }),
    );
    appendControlRow(
      displayTable.body,
      "legend",
      createBoolSwitch("vis-show-legend", true, (on) => {
        this.legendEl.style.display =
          on && this.currentProperty ? "block" : "none";
      }),
    );
    appendControlRow(
      displayTable.body,
      "histogram",
      createBoolSwitch("vis-show-histogram", true, (on) => {
        if (this.histogramEl)
          this.histogramEl.style.display =
            on && this.currentScalarValues ? "block" : "none";
      }),
    );
    appendControlRow(
      displayTable.body,
      "wellMap",
      createBoolSwitch("vis-show-wellmap", true, () => {
        this.refreshWellMap();
      }),
    );
    appendControlRow(
      displayTable.body,
      "compass",
      createBoolSwitch("vis-show-compass", true, (on) => {
        this.compassHud.root.style.display = on ? "flex" : "none";
      }),
    );
    const bgInput = document.createElement("input");
    bgInput.type = "color";
    bgInput.id = "vis-bg-color";
    bgInput.value = "#0d1117";
    bgInput.style.cssText =
      "width:100%;height:24px;padding:0;border:1px solid #30363d;background:#161b22;";
    bgInput.addEventListener("input", () =>
      this.setBackgroundColor(bgInput.value),
    );
    appendControlRow(displayTable.body, "background", bgInput);

    this.contextInspector = organizeInspectorControls(tabs.panes);
    tabs.panes.addons.appendChild(diagnostics);

    const saveBtn = inspectorActionButton("保存场景", { tone: "primary" });
    saveBtn.style.cssText += "flex:1;margin:0;width:auto;";
    saveBtn.addEventListener("click", () => this.saveScene());
    const resetBtn = inspectorActionButton("重置当前分析");
    resetBtn.id = "vis-reset-analysis";
    resetBtn.disabled = true;
    resetBtn.style.cssText += "flex:1;margin:0;width:auto;";
    resetBtn.addEventListener("click", () => {
      if (
        !this.currentObject ||
        this.datasetLoading ||
        (this.selectedObjectId &&
          this.selectedObjectId !== this.currentDataset?.id)
      )
        return;
      this.resetInspectorControls();
    });
    const footerHint = document.createElement("div");
    footerHint.style.cssText =
      "color:#6e7681;font-size:10px;white-space:nowrap;";
    footerHint.textContent = "场景";
    tabs.footer.append(saveBtn, resetBtn, footerHint);
    body.appendChild(tabs.footer);

    sidebar.appendChild(body);
    this.container.appendChild(sidebar);
    return sidebar;
  }

  private buildObjectTree(): HTMLElement {
    const tree = document.createElement("div");
    Object.assign(tree.style, {
      position: "absolute",
      top: "0",
      left: "0",
      bottom: "0",
      width: String(LAYOUT.treeWidth) + "px",
      background: "rgba(13,17,23,0.96)",
      borderRight: "1px solid #30363d",
      overflowY: "auto",
      padding: "8px",
      zIndex: "90",
      boxSizing: "border-box",
      fontFamily: "-apple-system, sans-serif",
      color: "#8b949e",
      fontSize: "12px",
    } as CSSStyleDeclaration);
    tree.className = "oilgas-panel oilgas-object-panel";

    const collapseBtn = document.createElement("button");
    collapseBtn.type = "button";
    collapseBtn.textContent = "<";
    collapseBtn.title = "收起组件树";
    collapseBtn.setAttribute("aria-label", "收起组件树");
    Object.assign(collapseBtn.style, this.iconButtonStyle);
    collapseBtn.style.position = "absolute";
    collapseBtn.style.top = "8px";
    collapseBtn.style.right = "6px";
    collapseBtn.addEventListener("click", () =>
      this.toggleObjectTree(collapseBtn),
    );
    tree.appendChild(collapseBtn);

    const title = document.createElement("div");
    title.style.cssText =
      "font-weight:600; color:#58a6ff; margin:2px 28px 8px 2px; font-size:13px; letter-spacing:.04em;";
    title.textContent = "数据与图层";
    tree.appendChild(title);

    const search = document.createElement("input");
    search.type = "search";
    search.id = "vis-object-search";
    search.placeholder = "查找组件...";
    search.setAttribute("aria-label", "查找组件");
    search.style.cssText =
      "width:100%;box-sizing:border-box;margin-bottom:8px;padding:6px 8px;background:#161b22;border:1px solid #30363d;border-radius:6px;color:#c9d1d9;font-size:12px;";
    search.addEventListener("input", () => {
      this.treeQuery = search.value;
      this.updateObjectTree();
    });
    tree.appendChild(search);
    const modes = document.createElement("div");
    modes.setAttribute("role", "tablist");
    modes.setAttribute("aria-label", "数据与图层");
    modes.style.cssText = "display:flex;gap:4px;margin-bottom:8px;";
    for (const [mode, label] of [
      ["data", "数据目录"],
      ["layers", "场景图层"],
    ] as const) {
      const button = inspectorActionButton(label);
      button.setAttribute("role", "tab");
      button.dataset.treeMode = mode;
      button.style.cssText += "flex:1;margin:0;padding:6px 4px;";
      button.addEventListener("click", () => {
        this.treeMode = mode;
        this.updateObjectTree();
      });
      button.addEventListener("keydown", (event) => {
        if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key))
          return;
        event.preventDefault();
        this.treeMode =
          event.key === "Home"
            ? "data"
            : event.key === "End"
            ? "layers"
            : mode === "data"
            ? "layers"
            : "data";
        this.updateObjectTree();
        modes
          .querySelector<HTMLButtonElement>(
            `[data-tree-mode="${this.treeMode}"]`,
          )
          ?.focus();
      });
      modes.appendChild(button);
    }
    tree.appendChild(modes);
    const summary = document.createElement("div");
    summary.id = "vis-catalog-summary";
    summary.style.cssText =
      "font-size:11px;line-height:1.5;color:#8b949e;margin:0 2px 8px;";
    tree.appendChild(summary);

    const treeActions = document.createElement("div");
    treeActions.style.cssText = "display:flex;gap:6px;margin-bottom:8px;";
    const addTreeBtn = (label: string, title: string, action: () => void) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.textContent = label;
      btn.title = title;
      btn.setAttribute("aria-label", title);
      btn.style.cssText =
        "flex:1;padding:4px 2px;background:#21262d;color:#c9d1d9;border:1px solid #30363d;border-radius:5px;cursor:pointer;font-size:11px;";
      btn.addEventListener("click", action);
      treeActions.appendChild(btn);
      return btn;
    };
    this.importControls.push(
      addTreeBtn("导入文件", "导入本地文件", () => this.fileInput?.click()),
      addTreeBtn("工作区导入", "从工作区导入", () =>
        this.openWorkspaceImport(),
      ),
    );
    this.restoreControls.push(
      addTreeBtn("恢复示例", "恢复已隐藏的内置示例", () => {
        void this.restoreBuiltinExamples();
      }),
    );
    tree.appendChild(treeActions);

    const list = document.createElement("div");
    list.id = "vis-object-list";
    list.innerHTML = '<div style="color:#484f58">加载中...</div>';
    tree.appendChild(list);

    this.container.appendChild(tree);
    return tree;
  }

  private createLabel(text: string): HTMLElement {
    const el = document.createElement("div");
    el.textContent = text;
    el.style.cssText =
      "margin: 14px 0 5px; padding-top: 8px; border-top: 1px solid rgba(48,54,61,.55); font-size: 11px; letter-spacing: .04em; color: #8b949e;";
    return el;
  }

  private iconButtonStyle: Partial<CSSStyleDeclaration> = {
    width: "24px",
    height: "24px",
    padding: "0",
    background: "#21262d",
    color: "#c9d1d9",
    border: "1px solid #484f58",
    borderRadius: "5px",
    cursor: "pointer",
    fontSize: "16px",
    lineHeight: "20px",
  };

  private toggleSidebar(button: HTMLButtonElement) {
    this.sidebarCollapsed = !this.sidebarCollapsed;
    if (
      !this.sidebarCollapsed &&
      this.container.clientWidth < 760 &&
      !this.objectTreeCollapsed
    ) {
      const other = this.objectTree.querySelector<HTMLButtonElement>("button");
      if (other) this.toggleObjectTree(other);
    }
    const width = this.sidebarCollapsed
      ? String(LAYOUT.inspectorCollapsed) + "px"
      : String(LAYOUT.inspectorWidth) + "px";
    this.sidebar.style.width = width;
    const body = this.sidebar.querySelector(
      '[id="vis-inspector-body"]',
    ) as HTMLElement | null;
    if (body) body.style.display = this.sidebarCollapsed ? "none" : "flex";
    button.style.display = "block";
    button.textContent = this.sidebarCollapsed ? "<" : ">";
    button.title = this.sidebarCollapsed ? "展开属性面板" : "收起属性面板";
    button.setAttribute("aria-label", button.title);
    this.updatePanelOffsets();
  }

  private toggleObjectTree(button: HTMLButtonElement) {
    this.objectTreeCollapsed = !this.objectTreeCollapsed;
    if (
      !this.objectTreeCollapsed &&
      this.container.clientWidth < 760 &&
      !this.sidebarCollapsed
    ) {
      const other = this.sidebar.querySelector<HTMLButtonElement>("button");
      if (other) this.toggleSidebar(other);
    }
    const width = this.objectTreeCollapsed
      ? String(LAYOUT.treeCollapsed) + "px"
      : String(LAYOUT.treeWidth) + "px";
    this.objectTree.style.width = width;
    this.objectTree.style.padding = this.objectTreeCollapsed ? "0" : "8px";
    for (const child of Array.from(this.objectTree.children)) {
      if (child !== button)
        (child as HTMLElement).style.display = this.objectTreeCollapsed
          ? "none"
          : "";
    }
    button.style.display = "block";
    button.style.right = this.objectTreeCollapsed ? "5px" : "6px";
    button.textContent = this.objectTreeCollapsed ? ">" : "<";
    button.title = this.objectTreeCollapsed ? "展开组件树" : "收起组件树";
    button.setAttribute("aria-label", button.title);
    this.updatePanelOffsets();
  }

  private updatePanelOffsets() {
    applyChromeOffsets({
      tree: this.objectTree,
      inspector: this.sidebar,
      toolbar: this.toolbarEl,
      tabs: this.container.querySelector<HTMLElement>(".oilgas-view-tabs"),
      info: this.infoEl,
      hud: this.hudEl,
      readout: this.readoutEl,
      wellMap: this.wellMapRoot,
      legend: this.legendEl,
      histogram: this.histogramEl,
      details: this.detailsEl,
      wellLog: this.wellLogEl,
      slicePlayer: this.slicePlayer?.root,
      compass: this.compassHud?.root,
      viewCluster: this.viewClusterEl,
      shortcuts: this.shortcutsEl,
      treeCollapsed: this.objectTreeCollapsed,
      inspectorCollapsed: this.sidebarCollapsed,
    });
  }

  private buildToolbar(): HTMLElement {
    const toolbar = document.createElement("div");
    Object.assign(toolbar.style, {
      position: "absolute",
      top: "8px",
      left: "276px",
      right: "288px",
      height: "34px",
      display: "flex",
      alignItems: "center",
      gap: "6px",
      padding: "4px 8px",
      background: "rgba(13,17,23,.78)",
      border: "1px solid #30363d",
      borderRadius: "7px",
      zIndex: "20",
      pointerEvents: "none",
      boxSizing: "border-box",
    } as CSSStyleDeclaration);
    toolbar.className = "oilgas-toolbar";
    const label = document.createElement("span");
    label.textContent = "场景";
    label.style.cssText = "font-size:11px;color:#8b949e;margin-right:4px;";
    toolbar.appendChild(label);
    const addButton = (text: string, title: string, action: () => void) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.textContent = text;
      btn.title = title;
      btn.setAttribute("aria-label", title);
      Object.assign(btn.style, {
        ...this.iconButtonStyle,
        width: "auto",
        padding: "0 8px",
        fontSize: "11px",
        pointerEvents: "auto",
      });
      btn.addEventListener("click", action);
      toolbar.appendChild(btn);
    };
    addButton("适配", "适配当前数据", () => this.fitView());
    addButton("测距", "测量两点之间的三维距离", () => {
      this.measureMode = !this.measureMode;
      this.measurePoints = [];
      this.infoEl.textContent = this.measureMode
        ? "测距模式：依次点击两个点"
        : "已退出测距模式";
    });
    addButton("撤销", "撤销上一次筛选", () => this.undoFilter());
    addButton("重做", "重做筛选", () => this.redoFilter());
    addButton("截图", "保存当前视图截图", () => this.captureScreenshot());
    addButton("更多", "更多场景操作", () => {
      const rect = toolbar.getBoundingClientRect();
      const actions: Array<[string, () => void]> = [
        ["顶视 (Alt+T)", () => this.applyNamedView("top")],
        ["重置视图与筛选", () => this.resetView()],
        ["保存用户视角", () => this.storeUserView()],
        ["恢复用户视角", () => this.recallUserView()],
        ["保存当前场景", () => this.saveScene()],
        [
          "恢复已保存场景",
          () => {
            void this.restoreScene();
          },
        ],
        ["导出场景 JSON", () => this.exportSceneState()],
        ["显示所有已加载对象", () => this.showAllVisible()],
        ["快捷键", () => toggleShortcutsOverlay(this.shortcutsEl)],
      ];
      showContextMenu(
        this.container,
        rect.right - 180,
        rect.bottom + 4,
        actions.map(([label], index) => ({ id: String(index), label })),
        (id) => actions[Number(id)]?.[1](),
      );
    });
    this.container.appendChild(toolbar);
    return toolbar;
  }

  private fitView() {
    const box = this.worldModelBox();
    if (box) {
      this.frameBox(box);
      return;
    }
    if (!this.geometry) return;
    this.geometry.computeBoundingBox();
    const local = this.geometry.boundingBox;
    if (!local) return;
    this.frameBox(local);
  }

  private worldModelBox(): THREE.Box3 | null {
    const box = new THREE.Box3();
    let any = false;
    if (this.mesh?.visible) {
      box.expandByObject(this.mesh);
      any = true;
    }
    for (const overlay of this.overlayMeshes.values()) {
      if (!overlay.visible) continue;
      box.expandByObject(overlay);
      any = true;
    }
    return any && !box.isEmpty() ? box : null;
  }

  private viewportAspect(): number {
    return Math.max(
      this.container.clientWidth / Math.max(this.container.clientHeight, 1),
      0.2,
    );
  }

  private createCameraControls(): OrbitControls {
    const previous = this.controls;
    const position = this.camera.position.clone();
    previous?.dispose();
    // OrbitControls caches its up-axis quaternion in the constructor. Rebuild
    // after a camera pose/projection change, also discarding pending inertia.
    const controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.camera.position.copy(position);
    if (previous) {
      controls.target.copy(previous.target);
      const distance = position.distanceTo(controls.target);
      controls.minDistance = Math.min(previous.minDistance, distance);
      controls.maxDistance = Math.max(previous.maxDistance, distance);
    }
    controls.enableDamping = true;
    controls.dampingFactor = 0.16;
    controls.rotateSpeed = 0.65;
    controls.update();
    if (previous) controls.target.copy(previous.target);
    this.camera.position.copy(position);
    this.camera.lookAt(controls.target);
    controls.addEventListener("change", this.onCameraChange);
    return controls;
  }

  private onCameraChange = () => {
    if (this.compassHud) this.updateCompassHud();
  };

  private applyCameraProjection() {
    const aspect = this.viewportAspect();
    if (this.camera instanceof THREE.PerspectiveCamera) {
      this.camera.aspect = aspect;
      this.camera.updateProjectionMatrix();
      return;
    }
    applyOrthographicFrustum(
      this.camera,
      Math.max(this.camera.position.distanceTo(this.controls.target), 1),
      aspect,
    );
  }

  private frameBox(box: THREE.Box3, view: NamedView = "iso") {
    const center = box.getCenter(new THREE.Vector3());
    const insets = chromeInsets(
      this.objectTreeCollapsed,
      this.sidebarCollapsed,
    );
    const availableWidth = Math.max(
      80,
      this.container.clientWidth - insets.left - insets.right - 16,
    );
    const availableHeight = Math.max(80, this.container.clientHeight - 140);
    const distance =
      viewDistanceForBox(
        box,
        availableWidth / availableHeight,
        this.perspectiveCamera.fov,
      ) * Math.max(1, this.container.clientHeight / availableHeight);
    const pose = namedViewPose(view, center, distance);
    this.camera.up.copy(pose.up);
    this.camera.position.copy(pose.position);
    this.controls.target.copy(center);
    this.applyCameraProjection();
    this.controls = this.createCameraControls();
  }

  private resetView() {
    this.fitView();
    this.resetInspectorControls();
  }

  private resetInspectorControls() {
    this.resetFilters();
    this.applyOpacity(0.85);
    const wireframe = this.sidebar.querySelector(
      '[id="vis-wireframe"]',
    ) as HTMLInputElement | null;
    if (wireframe) {
      wireframe.checked = false;
      wireframe.dispatchEvent(new Event("change"));
    }
    const clip = this.sidebar.querySelector(
      '[id="vis-clip"]',
    ) as HTMLInputElement | null;
    if (clip) {
      clip.checked = false;
      clip.dispatchEvent(new Event("change"));
    }
    const isolate = this.sidebar.querySelector(
      '[id="vis-isolate-k"]',
    ) as HTMLInputElement | null;
    if (isolate) {
      isolate.checked = false;
      isolate.dispatchEvent(new Event("change"));
    }
    this.currentColormap = "viridis";
    const select = this.sidebar.querySelector(
      '[id="vis-colormap"]',
    ) as HTMLSelectElement | null;
    if (select) select.value = this.currentColormap;
    void this.reloadPropertyColors().catch((error) => this.reportError(error));
    this.infoEl.textContent = "已重置显示与过滤";
  }

  private filterStateSnapshot(): string {
    const value = (selector: string) =>
      (this.sidebar.querySelector(selector) as HTMLInputElement | null)
        ?.value || "";
    return JSON.stringify({
      i: value("#vis-filter-i"),
      j: value("#vis-filter-j"),
      k: value("#vis-filter-k"),
      min: value("#vis-filter-prop-min"),
      max: value("#vis-filter-prop-max"),
      exclude: this.filterPropertyExclude,
      bounds: this.filterBounds,
    });
  }

  private restoreFilterSnapshot(snapshot: string) {
    const state = JSON.parse(snapshot) as {
      i?: string;
      j?: string;
      k?: string;
      min?: string;
      max?: string;
      exclude?: boolean;
      bounds?: number[] | null;
    };
    const fields: Record<string, string> = {
      "#vis-filter-i": state.i || "",
      "#vis-filter-j": state.j || "",
      "#vis-filter-k": state.k || "",
      "#vis-filter-prop-min": state.min || "",
      "#vis-filter-prop-max": state.max || "",
    };
    for (const [selector, value] of Object.entries(fields)) {
      const input = this.sidebar.querySelector(
        selector,
      ) as HTMLInputElement | null;
      if (input) input.value = value;
    }
    this.filterPropertyExclude = Boolean(state.exclude);
    const exclude = this.sidebar.querySelector(
      '[id="vis-filter-prop-exclude"]',
    ) as HTMLInputElement | null;
    if (exclude) {
      exclude.checked = this.filterPropertyExclude;
      exclude.dispatchEvent(new Event("ugsci-sync"));
    }
    this.filterBounds =
      Array.isArray(state.bounds) && state.bounds.length === 6
        ? (state.bounds as [number, number, number, number, number, number])
        : null;
  }

  private undoFilter() {
    if (!this.filterUndoStack.length) return;
    this.filterRedoStack.push(this.filterStateSnapshot());
    const snapshot = this.filterUndoStack.pop()!;
    this.restoringScene = true;
    this.restoreFilterSnapshot(snapshot);
    this.lastFilterState = snapshot;
    this.applyFilters();
    this.restoringScene = false;
  }

  private redoFilter() {
    if (!this.filterRedoStack.length) return;
    this.filterUndoStack.push(this.filterStateSnapshot());
    const snapshot = this.filterRedoStack.pop()!;
    this.restoringScene = true;
    this.restoreFilterSnapshot(snapshot);
    this.lastFilterState = snapshot;
    this.applyFilters();
    this.restoringScene = false;
  }

  private saveScene() {
    if (!this.currentDataset) return;
    const scene = {
      datasetId: this.currentDataset.id,
      property: this.currentProperty,
      colormap: this.currentColormap,
      opacity: this.opacity,
      wireframe: this.wireframe,
      timeStep: this.currentTimeStep,
      filters: this.filterStateSnapshot(),
      overlays: Array.from(this.overlayMeshes.entries())
        .filter(([, object]) => object.visible)
        .map(([datasetId]) => datasetId),
      zScale: this.zScale,
      ortho: this.useOrtho,
      camera: {
        position: this.camera.position.toArray(),
        target: this.controls.target.toArray(),
        up: this.camera.up.toArray(),
      },
    };
    localStorage.setItem(
      viewerPersistenceKey(this.options, "scene"),
      JSON.stringify(scene),
    );
    this.infoEl.textContent = "场景已保存";
  }

  private async restoreScene() {
    const scope = this.lifetimeController;
    const storageKey = viewerPersistenceKey(this.options, "scene");
    const isCurrent = () =>
      !this.disposed &&
      !scope.signal.aborted &&
      scope === this.lifetimeController &&
      storageKey === viewerPersistenceKey(this.options, "scene");
    const assertCurrent = () => {
      if (!isCurrent())
        throw new DOMException("场景恢复作用域已变化", "AbortError");
    };
    const inCurrentScope = async (operation: () => Promise<unknown>) => {
      assertCurrent();
      await operation();
      assertCurrent();
    };
    if (!isCurrent()) return;
    const raw = localStorage.getItem(storageKey);
    if (!raw) {
      this.infoEl.textContent = "没有已保存场景";
      return;
    }
    try {
      const scene = JSON.parse(raw);
      this.restoringScene = true;
      if (scene.datasetId)
        await inCurrentScope(() => this.loadDataset(String(scene.datasetId)));
      if (scene.property)
        await inCurrentScope(() =>
          this.executeCommand("set-property", { property: scene.property }),
        );
      if (scene.colormap)
        await inCurrentScope(() =>
          this.executeCommand("set-colormap", { colormap: scene.colormap }),
        );
      if (Number.isFinite(scene.opacity))
        await inCurrentScope(() =>
          this.executeCommand("set-opacity", { opacity: scene.opacity }),
        );
      if (typeof scene.wireframe === "boolean")
        await inCurrentScope(() =>
          this.executeCommand("set-wireframe", { enabled: scene.wireframe }),
        );
      if (Number.isInteger(scene.timeStep))
        await inCurrentScope(() =>
          this.executeCommand("set-timestep", { timeStep: scene.timeStep }),
        );
      assertCurrent();
      if (scene.filters) {
        this.restoreFilterSnapshot(scene.filters);
        this.lastFilterState = scene.filters;
        this.applyFilters();
      }
      if (Array.isArray(scene.overlays) && this.manifest) {
        for (const datasetId of scene.overlays) {
          const dataset = this.manifest.datasets.find(
            (item) => item.id === datasetId,
          );
          if (dataset && dataset.id !== this.currentDataset?.id)
            await inCurrentScope(() =>
              this.toggleDatasetVisibility(dataset, true),
            );
        }
      }
      assertCurrent();
      if (Number.isFinite(scene.zScale)) this.setZScale(Number(scene.zScale));
      if (typeof scene.ortho === "boolean") this.setOrthographic(scene.ortho);
      if (
        Array.isArray(scene.camera?.position) &&
        scene.camera.position.length === 3
      )
        this.camera.position.fromArray(scene.camera.position);
      if (
        Array.isArray(scene.camera?.target) &&
        scene.camera.target.length === 3
      )
        this.controls.target.fromArray(scene.camera.target);
      if (Array.isArray(scene.camera?.up) && scene.camera.up.length === 3)
        this.camera.up.fromArray(scene.camera.up);
      this.controls = this.createCameraControls();
      this.infoEl.textContent = "场景已恢复";
    } catch (err) {
      if (isCurrent() && !(err instanceof Error && err.name === "AbortError")) {
        this.showDetails(
          `场景恢复失败: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    } finally {
      if (isCurrent()) this.restoringScene = false;
    }
  }

  private exportSceneState() {
    if (!this.currentDataset) return;
    const state = {
      schema: "qwenpaw.oilgas-scene.v1",
      exportedAt: new Date().toISOString(),
      datasetId: this.currentDataset.id,
      property: this.currentProperty,
      colormap: this.currentColormap,
      opacity: this.opacity,
      wireframe: this.wireframe,
      timeStep: this.currentTimeStep,
      filters: JSON.parse(this.filterStateSnapshot()),
      overlays: Array.from(this.overlayMeshes.entries())
        .filter(([, object]) => object.visible)
        .map(([datasetId]) => datasetId),
      zScale: this.zScale,
      ortho: this.useOrtho,
      camera: {
        position: this.camera.position.toArray(),
        target: this.controls.target.toArray(),
        up: this.camera.up.toArray(),
      },
    };
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(state, null, 2)], { type: "application/json" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = `${this.currentDataset.id}.oilgas-scene.json`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    this.infoEl.textContent = "场景 JSON 已导出";
  }

  private selectStyle: Partial<CSSStyleDeclaration> = {
    width: "100%",
    padding: "6px 8px",
    background: "#161b22",
    border: "1px solid #30363d",
    borderRadius: "6px",
    color: "#c9d1d9",
    fontSize: "13px",
    marginBottom: "4px",
    cursor: "pointer",
  };

  private buildHud(): HTMLElement {
    const hud = document.createElement("div");
    Object.assign(hud.style, {
      position: "absolute",
      display: "none",
      top: "88px",
      right: "288px",
      background: "rgba(22,27,34,0.85)",
      border: "1px solid #30363d",
      borderRadius: "8px",
      padding: "8px 12px",
      fontSize: "11px",
      fontFamily: "monospace",
      pointerEvents: "none",
      zIndex: "10",
      minWidth: "148px",
    });
    for (const label of [
      "FPS",
      "Frame",
      "Draw Calls",
      "Triangles",
      "JS Heap",
    ]) {
      const row = document.createElement("div");
      row.style.cssText =
        "display: flex; justify-content: space-between; gap: 16px; margin: 2px 0;";
      const lbl = document.createElement("span");
      lbl.textContent = (
        {
          FPS: "帧率",
          Frame: "每帧耗时",
          "Draw Calls": "绘制调用",
          Triangles: "三角面",
          "JS Heap": "内存",
        } as Record<string, string>
      )[label];
      lbl.style.color = "#8b949e";
      const val = document.createElement("span");
      val.textContent = "—";
      val.style.color = "#58a6ff";
      val.style.fontWeight = "600";
      val.dataset.metric = label;
      row.appendChild(lbl);
      row.appendChild(val);
      hud.appendChild(row);
    }
    this.container.appendChild(hud);
    return hud;
  }

  private buildReadout(): HTMLElement {
    const el = createReadoutPanel();
    this.container.appendChild(el);
    return el;
  }

  private buildInfoBar(): HTMLElement {
    const el = document.createElement("div");
    Object.assign(el.style, {
      position: "absolute",
      bottom: "8px",
      left: "8px",
      background: "rgba(22,27,34,0.85)",
      border: "1px solid #30363d",
      borderRadius: "8px",
      padding: "8px 12px",
      fontSize: "12px",
      fontFamily: "monospace",
      color: "#8b949e",
      pointerEvents: "none",
      maxWidth: "500px",
      zIndex: "10",
    });
    el.setAttribute("role", "status");
    el.textContent = "加载中...";
    this.container.appendChild(el);
    return el;
  }

  private buildDetailsPanel(): HTMLElement {
    const el = document.createElement("div");
    Object.assign(el.style, {
      position: "absolute",
      right: "8px",
      bottom: "8px",
      width: "270px",
      maxHeight: "260px",
      overflowY: "auto",
      display: "none",
      background: "rgba(13,17,23,0.94)",
      border: "1px solid #30363d",
      borderRadius: "8px",
      padding: "10px",
      fontSize: "12px",
      lineHeight: "1.5",
      color: "#c9d1d9",
      zIndex: "12",
      whiteSpace: "pre-wrap",
    } as CSSStyleDeclaration);
    this.container.appendChild(el);
    return el;
  }

  private buildLegend(): HTMLElement {
    const el = document.createElement("div");
    Object.assign(el.style, {
      position: "absolute",
      right: "8px",
      bottom: "278px",
      width: "178px",
      padding: "9px 10px",
      background: "rgba(13,17,23,.88)",
      border: "1px solid #30363d",
      borderRadius: "7px",
      zIndex: "11",
      color: "#c9d1d9",
      fontSize: "11px",
      pointerEvents: "auto",
      cursor: "pointer",
      boxSizing: "border-box",
    } as CSSStyleDeclaration);
    el.title = "\u70b9\u51fb\u7f16\u8f91\u5c5e\u6027\u8303\u56f4";
    el.addEventListener("click", () => {
      const minInput = this.sidebar.querySelector(
        '[id="vis-filter-prop-min"]',
      ) as HTMLInputElement | null;
      minInput?.focus();
    });
    const title = document.createElement("div");
    title.dataset.legendTitle = "true";
    title.style.cssText =
      "display:flex;justify-content:space-between;gap:8px;margin-bottom:6px;color:#c9d1d9;font-weight:600;";
    el.appendChild(title);
    const gradient = document.createElement("div");
    gradient.dataset.legendGradient = "true";
    gradient.style.cssText =
      "height:8px;border-radius:4px;background:linear-gradient(90deg,#440154,#31688e,#35b779,#fde725);";
    el.appendChild(gradient);
    const range = document.createElement("div");
    range.dataset.legendRange = "true";
    range.style.cssText =
      "display:flex;justify-content:space-between;margin-top:4px;color:#8b949e;font-family:monospace;";
    el.appendChild(range);
    this.container.appendChild(el);
    this.updateLegend();
    return el;
  }

  private updateLegend() {
    if (!this.legendEl) return;
    const title = this.legendEl.querySelector("[data-legend-title]");
    const range = this.legendEl.querySelector("[data-legend-range]");
    if (title)
      title.textContent = `${
        propertyLabel(this.currentProperty, this.currentDataset) || "统一颜色"
      } · ${colorMapLabel(this.currentColormap)}`;
    if (range)
      range.textContent = this.scalarValidCount
        ? `${this.scalarMin.toPrecision(4)}  —  ${this.scalarMax.toPrecision(
            4,
          )}`
        : "全部缺测";
    const gradient = this.legendEl.querySelector(
      "[data-legend-gradient]",
    ) as HTMLElement | null;
    if (gradient)
      gradient.style.background = this.scalarValidCount
        ? colormapCssGradient(this.currentColormap)
        : "#737373";
    this.legendEl.style.display =
      this.currentProperty && this.legendVisible() ? "block" : "none";
    this.renderHistogram();
  }

  private legendVisible(): boolean {
    return (
      (
        this.sidebar.querySelector(
          '[id="vis-show-legend"]',
        ) as HTMLInputElement | null
      )?.checked !== false
    );
  }

  private histogramVisible(): boolean {
    return (
      (
        this.sidebar.querySelector(
          '[id="vis-show-histogram"]',
        ) as HTMLInputElement | null
      )?.checked !== false
    );
  }

  private buildHistogram(): HTMLCanvasElement {
    const canvas = document.createElement("canvas");
    canvas.width = 220;
    canvas.height = 72;
    Object.assign(canvas.style, {
      position: "absolute",
      right: "12px",
      bottom: "92px",
      width: "160px",
      height: "56px",
      background: "rgba(13,17,23,.82)",
      border: "1px solid #30363d",
      borderRadius: "6px",
      zIndex: "12",
    } as CSSStyleDeclaration);
    canvas.title =
      "\u70b9\u51fb\u8bbe\u6700\u5c0f\u503c\uff0cShift+\u70b9\u51fb\u8bbe\u6700\u5927\u503c\uff0c\u53cc\u51fb\u6e05\u9664";
    canvas.addEventListener("click", (event) => this.onHistogramClick(event));
    canvas.addEventListener("dblclick", () => {
      const minInput = this.sidebar.querySelector(
        '[id="vis-filter-prop-min"]',
      ) as HTMLInputElement | null;
      const maxInput = this.sidebar.querySelector(
        '[id="vis-filter-prop-max"]',
      ) as HTMLInputElement | null;
      if (minInput) minInput.value = "";
      if (maxInput) maxInput.value = "";
      this.applyFilters();
    });
    this.container.appendChild(canvas);
    return canvas;
  }

  private buildWellLogPanel(): HTMLCanvasElement {
    const canvas = document.createElement("canvas");
    canvas.width = 360;
    canvas.height = 720;
    Object.assign(canvas.style, {
      position: "absolute",
      top: "88px",
      right: "12px",
      bottom: "16px",
      width: "280px",
      background: "rgba(13,17,23,.94)",
      border: "1px solid #30363d",
      borderRadius: "8px",
      zIndex: "25",
      display: "none",
    } as CSSStyleDeclaration);
    canvas.title = "测井曲线";
    this.container.appendChild(canvas);
    return canvas;
  }

  private renderHistogram() {
    const canvas = this.histogramEl;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = "#0d1117";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const values = this.currentScalarValues;
    if (!values || values.length < 2) {
      canvas.style.display = "none";
      return;
    }
    canvas.style.display = this.histogramVisible() ? "block" : "none";
    const bins = 24;
    const counts = new Array(bins).fill(0);
    const min = this.scalarMin;
    const max = this.scalarMax;
    const span = max - min || 1;
    for (const value of values) {
      if (!Number.isFinite(value)) continue;
      const slot = Math.min(
        bins - 1,
        Math.max(0, Math.floor(((value - min) / span) * bins)),
      );
      counts[slot] += 1;
    }
    const peak = Math.max(...counts, 1);
    for (let index = 0; index < bins; index++) {
      const [r, g, b] = colormap(this.currentColormap, (index + 0.5) / bins);
      ctx.fillStyle = `rgb(${Math.round(r * 255)},${Math.round(
        g * 255,
      )},${Math.round(b * 255)})`;
      const height = (counts[index] / peak) * (canvas.height - 8);
      ctx.fillRect(
        index * (canvas.width / bins),
        canvas.height - height,
        canvas.width / bins - 1,
        height,
      );
    }
  }

  private renderWellLog() {
    const canvas = this.wellLogEl;
    if (!canvas || !this.currentDataset) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const width = canvas.width;
    const height = canvas.height;
    ctx.fillStyle = "#0d1117";
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = "#58a6ff";
    ctx.font = "14px sans-serif";
    ctx.fillText(this.currentDataset.name, 12, 22);
    // Only the selected curve has been fetched. Do not display empty tracks
    // under unrelated property names or plot the selected values as another log.
    const names = this.currentProperty
      ? [
          this.currentDataset.properties?.[this.currentProperty]?.label ||
            this.currentProperty,
        ]
      : [];
    if (!this.currentScalarValues || names.length === 0) {
      ctx.fillStyle = "#8b949e";
      ctx.fillText("当前数据集没有测井曲线", 12, 48);
      return;
    }
    const depths = this.geometry?.getAttribute("position");
    const n = this.currentScalarValues.length;
    const padTop = 40;
    const padBottom = 20;
    const trackHeight = height - padTop - padBottom;
    const trackWidth = (width - 20) / Math.max(names.length, 1);
    ctx.strokeStyle = "#30363d";
    for (let track = 0; track < names.length; track++) {
      const x0 = 10 + track * trackWidth;
      ctx.strokeRect(x0, padTop, trackWidth - 8, trackHeight);
      ctx.fillStyle = "#8b949e";
      ctx.font = "11px sans-serif";
      ctx.fillText(names[track], x0 + 4, padTop - 8);
    }
    const min = this.scalarMin;
    const span = this.scalarMax - this.scalarMin || 1;
    ctx.strokeStyle = "#58a6ff";
    ctx.beginPath();
    let penDown = false;
    const firstDepth = depths?.getZ(0) ?? 0;
    const depthSpan = depths ? depths.getZ(depths.count - 1) - firstDepth : 0;
    for (let index = 0; index < n; index++) {
      const value = this.currentScalarValues[index];
      if (!Number.isFinite(value)) {
        penDown = false;
        continue;
      }
      const t =
        depths && depthSpan !== 0 && index < depths.count
          ? (depths.getZ(index) - firstDepth) / depthSpan
          : n <= 1
          ? 0
          : index / (n - 1);
      const y = padTop + t * trackHeight;
      const x = 14 + ((value - min) / span) * (trackWidth - 16);
      if (!penDown) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
      penDown = true;
    }
    ctx.stroke();
    if (depths) {
      ctx.fillStyle = "#8b949e";
      ctx.font = "10px monospace";
      const top = Math.abs(depths.getZ(0) + this.origin[2]);
      const bottom = Math.abs(
        depths.getZ(Math.max(0, depths.count - 1)) + this.origin[2],
      );
      ctx.fillText(`${top.toFixed(1)}`, 12, padTop + 10);
      ctx.fillText(`${bottom.toFixed(1)}`, 12, height - 8);
    }
  }

  private applyClipPlane(enabled: boolean, fraction: number) {
    if (!this.mesh || !this.currentObject) return;
    this.mesh.userData.clipFraction = enabled
      ? Math.min(1, Math.max(0, fraction))
      : null;
    this.updateObjectClipping(this.currentObject);
  }

  private updateObjectClipping(handle: DatasetObject) {
    const object = handle.object;
    const box = handle.geometry.boundingBox;
    if (!object || !box) return;
    const fraction = object.userData.clipFraction;
    const planes: THREE.Plane[] = [];
    if (typeof fraction === "number") {
      object.updateWorldMatrix(true, false);
      const z = box.min.z + (box.max.z - box.min.z) * (1 - fraction);
      planes.push(
        new THREE.Plane(new THREE.Vector3(0, 0, -1), z).applyMatrix4(
          object.matrixWorld,
        ),
      );
    }
    this.visitObjectMaterials(object, (material) => {
      material.clippingPlanes = planes;
      material.needsUpdate = true;
    });
    this.renderer.localClippingEnabled = true;
  }

  private async applyActiveView(view: ReturnType<ViewRouter["getActiveView"]>) {
    this.store.setActiveView(view);
    this.infoEl.textContent = `当前视图: ${ViewRouter.VIEW_LABELS[view]}`;
    if (this.wellLogEl)
      this.wellLogEl.style.display = view === "welllog" ? "block" : "none";
    this.refreshWellMap();
    if (!this.manifest) return;
    if (view === "benchmark") return;
    const dataset =
      this.currentDataset && datasetSupportsView(this.currentDataset, view)
        ? this.currentDataset
        : this.manifest.datasets.find((item) =>
            datasetSupportsView(item, view),
          );
    if (dataset && dataset.id !== this.currentDataset?.id)
      await this.openAnalysisDataset(dataset);
    if (view === "welllog") this.renderWellLog();
    this.updatePanelOffsets();
    if (!dataset) {
      const emptyMessages = {
        reservoir: "没有储层网格数据。请先导入模型。",
        wellbore:
          "没有空间井轨迹。测井曲线请用「测井」页签；LAS 不会画在原点。",
        intersection: "没有剖面。请生成垂直剖面、井剖面或 IJK 切片。",
        welllog: "没有测井曲线。请导入 LAS/DLIS 文件。",
        network: "没有管网数据。请导入 CSV/JSON 管网。",
      };
      this.infoEl.textContent = emptyMessages[view];
    }
  }

  private updateSectionSources() {
    for (const [id, predicate, currentMatches] of [
      [
        "vis-section-grid",
        isGridDataset,
        this.currentDataset && isGridDataset(this.currentDataset),
      ],
      [
        "vis-section-well",
        isSpatialWell,
        this.currentDataset && isSpatialWell(this.currentDataset),
      ],
    ] as const) {
      const select = this.sidebar.querySelector<HTMLSelectElement>(`#${id}`);
      if (!select || !this.manifest) continue;
      const previous = select.value;
      const datasets = this.manifest.datasets.filter(predicate);
      select.replaceChildren(
        new Option(id.endsWith("grid") ? "选择目标网格" : "选择井轨迹", ""),
      );
      for (const dataset of datasets)
        select.add(new Option(dataset.name, dataset.id));
      select.value = datasets.some((item) => item.id === previous)
        ? previous
        : currentMatches
        ? this.currentDataset!.id
        : "";
    }
  }

  private async createWellSectionFromUI() {
    const grid = this.datasetById(
      this.sidebar.querySelector<HTMLSelectElement>("#vis-section-grid")
        ?.value || "",
    );
    const well = this.datasetById(
      this.sidebar.querySelector<HTMLSelectElement>("#vis-section-well")
        ?.value || "",
    );
    if (!grid || !isGridDataset(grid) || !well || !isSpatialWell(well)) {
      this.showDetails("请选择目标网格和空间井轨迹，再生成沿井剖面。");
      return;
    }
    try {
      const response = await this.request(
        `${this.apiBase}/datasets/${encodeURIComponent(grid.id)}/well-sections`,
        {
          method: "POST",
          headers: {
            ...this.authHeaders(),
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            well_dataset_id: well.id,
            offset: 50,
            property: grid.files.scalars[this.currentProperty]
              ? this.currentProperty
              : Object.keys(grid.files.scalars)[0],
            name: `wellsec_${Date.now()}`,
          }),
        },
      );
      if (!response.ok) {
        this.showDetails(`井剖面生成失败: HTTP ${response.status}`);
        return;
      }
      const result = await response.json();
      this.manifest = await this.fetchJson("/manifest");
      this.updateObjectTree();
      await this.loadDataset(result.id);
      this.viewRouter.switchTo("intersection");
      this.showDetails(`井剖面已生成：${result.name}`);
    } catch (err) {
      this.showDetails(
        `井剖面生成失败：${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  private async createSliceFromUI() {
    if (!this.currentDataset) return;
    const axis =
      (this.sidebar.querySelector('[id="vis-slice-axis"]') as HTMLSelectElement)
        ?.value || "k";
    const index = Number(
      (this.sidebar.querySelector('[id="vis-slice-index"]') as HTMLInputElement)
        ?.value || 1,
    );
    try {
      const response = await this.request(
        `${this.apiBase}/datasets/${encodeURIComponent(
          this.currentDataset.id,
        )}/slices`,
        {
          method: "POST",
          headers: {
            ...this.authHeaders(),
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            axis,
            index,
            property: this.currentProperty,
            name: `slice_${axis}${index}_${Date.now()}`,
          }),
        },
      );
      if (!response.ok) {
        this.showDetails(`切片生成失败: HTTP ${response.status}`);
        return;
      }
      const result = await response.json();
      this.manifest = await this.fetchJson("/manifest");
      this.updateObjectTree();
      await this.loadDataset(result.id);
      this.viewRouter.switchTo("intersection");
      this.showDetails(`切片已生成：${result.name}`);
    } catch (err) {
      this.showDetails(
        `切片生成失败：${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  private showDetails(text: string) {
    this.detailsEl.textContent = text;
    this.detailsEl.style.display = "block";
    this.updatePanelOffsets();
  }

  private async showDatasetStats() {
    if (!this.currentDataset || !this.currentProperty) {
      this.showDetails("当前数据集没有可统计属性");
      return;
    }
    try {
      const stats = await this.fetchJson(
        `/datasets/${encodeURIComponent(
          this.currentDataset.id,
        )}/stats?property=${encodeURIComponent(
          this.currentProperty,
        )}&time_step=${this.currentTimeStep}`,
      );
      this.showDetails(
        [
          `属性统计 · ${propertyLabel(stats.property, this.currentDataset)}`,
          `样本数: ${Number(stats.count).toLocaleString()}`,
          `最小值: ${Number(stats.min).toPrecision(6)}`,
          `P10: ${Number(stats.p10).toPrecision(6)}`,
          `中位数: ${Number(stats.p50).toPrecision(6)}`,
          `平均值: ${Number(stats.mean).toPrecision(6)}`,
          `P90: ${Number(stats.p90).toPrecision(6)}`,
          `最大值: ${Number(stats.max).toPrecision(6)}`,
        ].join("\n"),
      );
    } catch (err) {
      this.showDetails(
        `统计失败: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  private async exportDataset() {
    if (!this.currentDataset) return;
    const url = `${this.apiBase}/datasets/${encodeURIComponent(
      this.currentDataset.id,
    )}/export?format=csv&time_step=${this.currentTimeStep}`;
    const response = await this.request(url, { headers: this.authHeaders() });
    if (!response.ok) {
      this.showDetails(`导出失败: HTTP ${response.status}`);
      return;
    }
    const blob = await response.blob();
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = objectUrl;
    link.download = `${this.currentDataset.id}.csv`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    this.showDetails("属性 CSV 已导出");
  }

  private async createIntersectionFromUI() {
    if (!this.currentDataset) return;
    const input = this.sidebar.querySelector(
      '[id="vis-polyline"]',
    ) as HTMLInputElement;
    const zMin = Number(
      (
        this.sidebar.querySelector(
          '[id="vis-section-z-min"]',
        ) as HTMLInputElement
      )?.value || 0,
    );
    const zMax = Number(
      (
        this.sidebar.querySelector(
          '[id="vis-section-z-max"]',
        ) as HTMLInputElement
      )?.value || 5000,
    );
    const points = (input?.value || "")
      .split(";")
      .map((part) => part.trim())
      .filter(Boolean)
      .map((part) => {
        const [x, y] = part.split(",").map(Number);
        return [x, y] as [number, number];
      });
    if (
      points.length < 2 ||
      points.some(([x, y]) => !Number.isFinite(x) || !Number.isFinite(y)) ||
      !Number.isFinite(zMin) ||
      !Number.isFinite(zMax) ||
      zMax <= zMin
    ) {
      this.showDetails("剖面参数无效：至少需要两个 x,y 点，且 z max > z min");
      return;
    }
    try {
      const response = await this.request(
        `${this.apiBase}/datasets/${encodeURIComponent(
          this.currentDataset.id,
        )}/intersections`,
        {
          method: "POST",
          headers: {
            ...this.authHeaders(),
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            polyline_x: points.map(([x]) => x),
            polyline_y: points.map(([, y]) => y),
            z_min: zMin,
            z_max: zMax,
            name: `section_${Date.now()}`,
            property: this.currentProperty,
          }),
        },
      );
      if (!response.ok) {
        this.showDetails(`剖面生成失败: HTTP ${response.status}`);
        return;
      }
      const result = await response.json();
      this.manifest = await this.fetchJson("/manifest");
      this.updateObjectTree();
      this.showDetails(`剖面已生成：${result.name}`);
      await this.loadDataset(result.id);
      this.viewRouter.switchTo("intersection");
    } catch (err) {
      this.showDetails(
        `剖面生成失败：${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  // ─── Data loading ──────────────────────────────────────────────────

  private async init() {
    await this.refreshCatalog(
      this.options.initialDatasetId,
      this.options.autoLoad !== false,
    );
  }

  private syncDatasetSelect() {
    const dsSelect = this.sidebar.querySelector(
      '[id="vis-dataset"]',
    ) as HTMLSelectElement;
    if (!dsSelect || !this.manifest) return;
    const previous = dsSelect.value;
    dsSelect.innerHTML = "";
    for (const ds of this.manifest.datasets) {
      const opt = document.createElement("option");
      opt.value = ds.id;
      opt.textContent = `${ds.name}（${ds.n_cells.toLocaleString()} 单元）`;
      dsSelect.appendChild(opt);
    }
    if (this.manifest.datasets.some((item) => item.id === previous)) {
      dsSelect.value = previous;
    }
  }

  private preferredDatasetId(): string | null {
    if (!this.manifest || this.manifest.datasets.length === 0) return null;
    const preferred =
      this.manifest.datasets.find(
        (item) =>
          isGridDataset(item) &&
          Object.keys(item.files.scalars || {}).length > 0,
      ) ||
      this.manifest.datasets.find(isGridDataset) ||
      this.manifest.datasets.find(
        (item) =>
          !["intersection", "well-intersection"].includes(item.source || "") &&
          !isDepthOnlyWell(item) &&
          Object.keys(item.files.scalars || {}).length > 0,
      ) ||
      this.manifest.datasets[0];
    return preferred.id;
  }

  private async refreshCatalog(preferredId?: string, autoLoad = true) {
    const catalogGeneration = ++this.catalogGeneration;
    const manifest = (await this.fetchJson("/manifest")) as DatasetManifest;
    if (this.disposed || catalogGeneration !== this.catalogGeneration) return;
    if (!manifest || !Array.isArray(manifest.datasets))
      throw new Error("数据目录格式无效");
    this.manifest = manifest;
    this.syncDatasetSelect();
    this.updateObjectTree();
    const datasets = this.manifest?.datasets || [];
    if (datasets.length === 0) {
      this.clearSceneForEmptyCatalog();
      this.infoEl.textContent =
        "场景为空。请从数据目录导入本地文件或工作区文件。";
      return;
    }
    if (preferredId && !datasets.some((item) => item.id === preferredId)) {
      throw new Error(`数据集不存在：${preferredId}`);
    }
    if (!autoLoad && !preferredId) return;
    const requested =
      preferredId && datasets.some((item) => item.id === preferredId)
        ? preferredId
        : null;
    if (requested) {
      await this.loadDataset(requested);
      return;
    }
    if (
      this.currentDataset &&
      datasets.some((item) => item.id === this.currentDataset?.id)
    ) {
      return;
    }
    const next = this.preferredDatasetId();
    if (next) await this.loadDataset(next);
  }

  private clearSceneForEmptyCatalog() {
    this.loadGeneration++;
    this.abortController?.abort();
    this.datasetLoading = false;
    if (this.timestepTimer !== null) window.clearInterval(this.timestepTimer);
    this.timestepTimer = null;
    if (this.sliceTimer !== null) window.clearInterval(this.sliceTimer);
    this.sliceTimer = null;
    this.slicePlayer.setPlaying(false);
    this.slicePlayer.setDims(undefined);
    this.slicePlayer.root.style.display = "none";
    const playButton =
      this.sidebar.querySelector<HTMLButtonElement>("#vis-time-play");
    if (playButton) playButton.textContent = "播放时间步";
    if (this.wellLogEl) {
      this.wellLogEl
        .getContext("2d")
        ?.clearRect(0, 0, this.wellLogEl.width, this.wellLogEl.height);
      this.wellLogEl.style.display = "none";
    }
    this.currentDataset = null;
    this.selectedObjectId = null;
    this.disposeCurrentMesh();
    this.clearOverlays();
    this.store.setDataset(null);
    this.publishSelection(null);
    this.updateObjectTree();
  }

  private importDialogHost(): ImportDialogHost {
    const { signal } = this.lifetimeController;
    return {
      ...this.options,
      signal,
      apiBase: this.apiBase,
      authToken: this.authToken,
      container: this.container,
      onStatus: (message) => {
        if (!signal.aborted) this.infoEl.textContent = message;
      },
      onImported: async (datasetId) => {
        this.infoEl.textContent = "导入完成，正在加载三维场景";
        await this.refreshCatalog(datasetId);
        if (
          !signal.aborted &&
          !this.manifest?.datasets.some((item) => item.id === datasetId)
        ) {
          throw new Error("数据目录中暂未找到该数据集");
        }
      },
    };
  }

  private openWorkspaceImport() {
    if (this.importBusy) return;
    this.closeWorkspacePicker?.();
    this.closeWorkspacePicker = openWorkspacePicker(
      this.importDialogHost(),
      (path, root) =>
        this.runImport((host) => importWorkspaceFile(host, path, root)),
    );
  }

  private handlePickedFiles(files: File[]) {
    return this.runImport((host) => importLocalFiles(host, files));
  }

  private async runImport(task: (host: ImportDialogHost) => Promise<void>) {
    if (this.disposed) return;
    if (this.importBusy) {
      this.infoEl.textContent = "已有导入任务进行中";
      return;
    }
    this.importBusy = true;
    const host = this.importDialogHost();
    this.infoEl.textContent = "正在检查导入任务…";
    try {
      await task(host);
    } catch (error) {
      if (host.signal?.aborted) return;
      this.infoEl.textContent = importErrorMessage(error);
      if (error instanceof ImportRecoveryError) {
        const retry = document.createElement("button");
        retry.type = "button";
        retry.textContent = error.action;
        retry.style.cssText =
          "pointer-events:auto;color:#fff;background:#1f6feb;border:none;border-radius:5px;padding:5px 9px;margin-left:8px;cursor:pointer";
        retry.onclick = () => {
          if (!host.signal?.aborted) void this.runImport(error.resume);
        };
        this.infoEl.append(retry);
      }
    } finally {
      if (!host.signal?.aborted) this.importBusy = false;
    }
  }

  private async deleteCatalogDataset(dataset: DatasetInfo) {
    const managed = Boolean(dataset.metadata && dataset.metadata.managed);
    const confirmed = window.confirm(
      managed
        ? `删除「${dataset.name}」及其缓存文件？此操作不可恢复。`
        : `从场景移除「${dataset.name}」？内置示例可在数据目录「恢复」或「场景」中重新显示。`,
    );
    if (!confirmed) return;
    try {
      const response = await this.request(
        `${this.apiBase}/datasets/${encodeURIComponent(dataset.id)}`,
        { method: "DELETE", headers: this.authHeaders() },
      );
      if (!response.ok) throw new Error(`删除失败: HTTP ${response.status}`);
      const result = await response.json();
      this.infoEl.textContent =
        result.status === "removed"
          ? `已删除 ${dataset.name}`
          : `已从场景移除 ${dataset.name}（示例文件仍保留，可恢复）`;
      if (this.currentDataset?.id === dataset.id) this.currentDataset = null;
      if (this.selectedObjectId === dataset.id) this.selectedObjectId = null;
      this.overlayObjects.get(dataset.id)?.dispose();
      this.overlayObjects.delete(dataset.id);
      this.overlayMeshes.delete(dataset.id);
      this.overlayVisibility.delete(dataset.id);
      this.analysisStates.delete(dataset.id);
      this.overlayLoading.delete(dataset.id);
      if (this.wellPlanPoints.delete(dataset.id)) this.refreshWellMap();
      await this.refreshCatalog();
    } catch (error) {
      this.infoEl.textContent =
        error instanceof Error ? error.message : String(error);
    }
  }

  private async restoreBuiltinExamples() {
    try {
      const response = await this.request(
        `${this.apiBase}/catalog/restore-examples`,
        {
          method: "POST",
          headers: this.authHeaders(),
        },
      );
      if (!response.ok) throw new Error(`恢复失败: HTTP ${response.status}`);
      const result = await response.json();
      await this.refreshCatalog();
      this.infoEl.textContent = result.count
        ? `已恢复 ${result.count} 个内置示例`
        : "没有已隐藏的内置示例";
    } catch (error) {
      this.infoEl.textContent =
        error instanceof Error ? error.message : String(error);
    }
  }

  private onViewerKeyDown = (event: KeyboardEvent) => {
    const target = event.target as HTMLElement | null;
    if (target && ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))
      return;
    if (event.key === "Escape") {
      hideShortcutsOverlay(this.shortcutsEl);
      closeContextMenu(this.container);
      return;
    }
    if (event.key === "?" || (event.shiftKey && event.key === "/")) {
      event.preventDefault();
      toggleShortcutsOverlay(this.shortcutsEl);
      return;
    }
    if (event.key === "Delete" || event.key === "Backspace") {
      const dataset = this.datasetById(
        this.selectedObjectId || this.currentDataset?.id || "",
      );
      if (!dataset) return;
      event.preventDefault();
      void this.deleteCatalogDataset(dataset);
      return;
    }
    const key = event.key.toLowerCase();
    if (event.altKey) {
      const named: Record<string, NamedView> = {
        t: "top",
        b: "bottom",
        n: "north",
        s: "south",
        e: "east",
        w: "west",
        i: "iso",
      };
      if (named[key]) {
        event.preventDefault();
        this.applyNamedView(named[key]);
      }
      return;
    }
    if (event.ctrlKey || event.metaKey) return;
    if (key === "f") {
      event.preventDefault();
      this.fitView();
    } else if (key === "o") {
      event.preventDefault();
      this.setOrthographic(!this.useOrtho);
    } else if (key === "g") {
      event.preventDefault();
      this.gridHelper.visible = !this.gridHelper.visible;
      const input = this.sidebar.querySelector(
        '[id="vis-show-grid"]',
      ) as HTMLInputElement | null;
      if (input) {
        input.checked = this.gridHelper.visible;
        input.dispatchEvent(new Event("ugsci-sync"));
      }
    } else if (key === "i") {
      event.preventDefault();
      const dataset = this.datasetById(
        this.selectedObjectId || this.currentDataset?.id || "",
      );
      if (dataset) void this.isolateDataset(dataset);
    } else if (key === "h") {
      event.preventDefault();
      const dataset = this.datasetById(
        this.selectedObjectId || this.currentDataset?.id || "",
      );
      if (dataset) void this.toggleDatasetVisibility(dataset, false);
    } else if (key === "a") {
      event.preventDefault();
      this.showAllVisible();
    }
  };

  private updateObjectTree() {
    const list = this.objectTree.querySelector('[id="vis-object-list"]');
    if (!list || !this.manifest) return;
    const visibleIds = this.collectVisibleIds();
    for (const button of this.objectTree.querySelectorAll<HTMLElement>(
      "[data-tree-mode]",
    )) {
      const active = button.dataset.treeMode === this.treeMode;
      button.setAttribute("aria-selected", String(active));
      button.tabIndex = active ? 0 : -1;
      button.style.background = active ? "rgba(31,111,235,.25)" : "#21262d";
    }
    // Older hosts omit the count, so keep their restore action available.
    for (const control of this.restoreControls) {
      control.hidden = this.manifest.catalog?.hidden_count === 0;
    }
    // The empty catalog already offers both imports as full-width buttons.
    for (const control of this.importControls) {
      control.hidden = !this.manifest.datasets.length && !this.treeQuery.trim();
    }
    const summary = this.objectTree.querySelector('[id="vis-catalog-summary"]');
    if (summary)
      summary.textContent = `${this.manifest.datasets.length} 份数据 · ${visibleIds.size} 个可见图层`;
    renderComponentTree(list as HTMLElement, this.manifest.datasets, {
      onImportFile: () => this.fileInput?.click(),
      onImportWorkspace: () => this.openWorkspaceImport(),
      query: this.treeQuery,
      mode: this.treeMode,
      activeId: this.currentDataset?.id || null,
      selectedId: this.selectedObjectId,
      visibleIds,
      collapsedGroups: this.collapsedGroups,
      onToggleGroup: (groupId: ComponentGroupId) => {
        if (this.collapsedGroups.has(groupId))
          this.collapsedGroups.delete(groupId);
        else this.collapsedGroups.add(groupId);
        this.updateObjectTree();
      },
      onToggleVisible: (dataset, visible) => {
        void this.toggleDatasetVisibility(dataset, visible);
      },
      onSelect: (dataset) => {
        void this.selectDatasetFromTree(dataset).catch((error) =>
          this.reportError(error),
        );
      },
      onOpen: (dataset) => {
        void this.openAnalysisDataset(dataset).catch((error) =>
          this.reportError(error),
        );
      },
      onFocus: (dataset) => {
        void this.focusDataset(dataset).catch((error) =>
          this.reportError(error),
        );
      },
      onDelete: (dataset) => {
        void this.deleteCatalogDataset(dataset);
      },
      onContextMenu: (dataset, event) => {
        this.openObjectContextMenu(dataset, event.clientX, event.clientY);
      },
    });
  }

  private datasetById(id: string): DatasetInfo | undefined {
    return this.manifest?.datasets.find((dataset) => dataset.id === id);
  }

  private applyNamedView(view: NamedView) {
    const box = this.worldModelBox();
    if (!box) {
      this.infoEl.textContent = "没有可适配的对象";
      return;
    }
    this.frameBox(box, view);
    this.infoEl.textContent = "\u89c6\u89d2: " + view;
  }

  private setZScale(value: number) {
    this.zScale = Math.min(8, Math.max(0.1, value));
    this.modelRoot.scale.set(1, 1, this.zScale);
    if (this.currentObject) this.updateObjectClipping(this.currentObject);
    for (const handle of this.overlayObjects.values())
      this.updateObjectClipping(handle);
    const label = this.sidebar.querySelector('[id="vis-z-scale-value"]');
    if (label) label.textContent = this.zScale.toFixed(2) + "x";
    const slider = this.sidebar.querySelector(
      '[id="vis-z-scale"]',
    ) as HTMLInputElement | null;
    if (slider) slider.value = String(Math.round(this.zScale * 100));
  }

  private setOrthographic(enabled: boolean) {
    this.useOrtho = enabled;
    const current = this.camera;
    const next = enabled ? this.orthoCamera : this.perspectiveCamera;
    next.position.copy(current.position);
    next.up.copy(current.up);
    next.lookAt(this.controls.target);
    this.camera = next;
    this.applyCameraProjection();
    this.controls = this.createCameraControls();
    const input = this.sidebar.querySelector(
      '[id="vis-ortho"]',
    ) as HTMLInputElement | null;
    if (input && input.checked !== enabled) {
      input.checked = enabled;
      input.dispatchEvent(new Event("ugsci-sync"));
    }
    this.infoEl.textContent = enabled
      ? "\u6b63\u4ea4\u6295\u5f71"
      : "\u900f\u89c6\u6295\u5f71";
  }

  private setBackgroundColor(hex: string) {
    const color = new THREE.Color(hex);
    this.scene.background = color;
    const fog = this.scene.fog;
    if (fog instanceof THREE.Fog) fog.color.copy(color);
  }

  private setWellLabelsVisible(visible: boolean) {
    const visit = (object: THREE.Object3D | null) => {
      object?.traverse((node) => {
        if (node.name === "oilgas-well-label") node.visible = visible;
      });
    };
    visit(this.mesh);
    for (const overlay of this.overlayMeshes.values()) visit(overlay);
  }

  private applySliceAxis(axis: "i" | "j" | "k" | null) {
    const i = this.sidebar.querySelector(
      '[id="vis-filter-i"]',
    ) as HTMLInputElement | null;
    const j = this.sidebar.querySelector(
      '[id="vis-filter-j"]',
    ) as HTMLInputElement | null;
    const k = this.sidebar.querySelector(
      '[id="vis-filter-k"]',
    ) as HTMLInputElement | null;
    if (!axis) {
      if (i) i.value = "";
      if (j) j.value = "";
      if (k) k.value = "";
      this.applyFilters();
      return;
    }
    this.applySliceIndex(axis, this.slicePlayer.index());
  }

  private applySliceIndex(axis: "i" | "j" | "k", index: number) {
    const i = this.sidebar.querySelector(
      '[id="vis-filter-i"]',
    ) as HTMLInputElement | null;
    const j = this.sidebar.querySelector(
      '[id="vis-filter-j"]',
    ) as HTMLInputElement | null;
    const k = this.sidebar.querySelector(
      '[id="vis-filter-k"]',
    ) as HTMLInputElement | null;
    if (i) i.value = axis === "i" ? sliceRangeText(index) : "";
    if (j) j.value = axis === "j" ? sliceRangeText(index) : "";
    if (k) k.value = axis === "k" ? sliceRangeText(index) : "";
    this.applyFilters();
  }

  private setSlicePlaying(playing: boolean) {
    if (this.sliceTimer !== null) {
      window.clearInterval(this.sliceTimer);
      this.sliceTimer = null;
    }
    if (!playing) return;
    this.sliceTimer = window.setInterval(() => {
      const axis = this.slicePlayer.axis();
      if (!axis) {
        this.slicePlayer.setPlaying(false);
        this.setSlicePlaying(false);
        return;
      }
      const dims = this.currentDataset?.grid_dims;
      const max =
        axis === "i" ? dims?.[0] : axis === "j" ? dims?.[1] : dims?.[2];
      const limit = Math.max(1, Number(max) || 1);
      const next = (this.slicePlayer.index() % limit) + 1;
      this.slicePlayer.setIndex(next);
    }, 400);
  }

  private storeUserView() {
    const payload = {
      position: this.camera.position.toArray(),
      target: this.controls.target.toArray(),
      up: this.camera.up.toArray(),
      zScale: this.zScale,
      ortho: this.useOrtho,
    };
    localStorage.setItem(
      viewerPersistenceKey(this.options, "userView"),
      JSON.stringify(payload),
    );
    this.infoEl.textContent = "\u7528\u6237\u89c6\u89d2\u5df2\u4fdd\u5b58";
  }

  private recallUserView() {
    const raw = localStorage.getItem(
      viewerPersistenceKey(this.options, "userView"),
    );
    if (!raw) {
      this.infoEl.textContent = "\u6ca1\u6709\u5df2\u4fdd\u5b58\u89c6\u89d2";
      return;
    }
    try {
      const view = JSON.parse(raw);
      if (Number.isFinite(view.zScale)) this.setZScale(Number(view.zScale));
      if (typeof view.ortho === "boolean") this.setOrthographic(view.ortho);
      if (Array.isArray(view.position))
        this.camera.position.fromArray(view.position);
      if (Array.isArray(view.target))
        this.controls.target.fromArray(view.target);
      if (Array.isArray(view.up)) this.camera.up.fromArray(view.up);
      this.applyCameraProjection();
      this.controls = this.createCameraControls();
      this.infoEl.textContent = "\u5df2\u6062\u590d\u7528\u6237\u89c6\u89d2";
    } catch {
      this.infoEl.textContent = "\u89c6\u89d2\u6570\u636e\u65e0\u6548";
    }
  }

  private openObjectContextMenu(
    dataset: DatasetInfo | null,
    clientX: number,
    clientY: number,
  ) {
    showContextMenu(
      this.container,
      clientX,
      clientY,
      objectContextItems(Boolean(dataset)),
      (id) => {
        void this.handleObjectContext(dataset, id);
      },
    );
  }

  private async handleObjectContext(
    dataset: DatasetInfo | null,
    action: string,
  ) {
    if (action === "show-all") {
      this.showAllVisible();
      return;
    }
    if (!dataset) return;
    if (action === "focus") await this.focusDataset(dataset);
    else if (action === "isolate") await this.isolateDataset(dataset);
    else if (action === "hide")
      await this.toggleDatasetVisibility(dataset, false);
    else if (action === "delete") await this.deleteCatalogDataset(dataset);
  }

  private async isolateDataset(dataset: DatasetInfo) {
    for (const id of this.overlayVisibility.keys())
      this.overlayVisibility.set(id, id === dataset.id);
    if (this.mesh && this.currentDataset) {
      this.mesh.visible = this.currentDataset.id === dataset.id;
      this.overlayVisibility.set(this.currentDataset.id, this.mesh.visible);
    }
    for (const [id, overlay] of this.overlayMeshes) {
      overlay.visible = id === dataset.id;
      this.overlayVisibility.set(id, overlay.visible);
    }
    if (dataset.id !== this.currentDataset?.id) {
      await this.toggleDatasetVisibility(dataset, true, { quiet: true });
      const overlay = this.overlayMeshes.get(dataset.id);
      if (overlay) overlay.visible = true;
      if (this.mesh) this.mesh.visible = false;
    }
    this.infoEl.textContent = "\u4ec5\u663e\u793a " + dataset.name;
    this.updateObjectTree();
    this.updateInspectorObject();
    this.refreshWellMap();
  }

  private showAllVisible() {
    if (this.mesh && this.currentDataset) {
      this.mesh.visible = true;
      this.overlayVisibility.set(this.currentDataset.id, true);
    }
    for (const [id, overlay] of this.overlayMeshes) {
      overlay.visible = true;
      this.overlayVisibility.set(id, true);
    }
    this.updateObjectTree();
    this.updateInspectorObject();
    this.refreshWellMap();
    this.infoEl.textContent =
      "\u5df2\u663e\u793a\u5168\u90e8\u5df2\u52a0\u8f7d\u5bf9\u8c61";
  }

  private hitToModelPoint(world: THREE.Vector3): THREE.Vector3 {
    return this.modelRoot.worldToLocal(world.clone());
  }

  private onHistogramClick(event: MouseEvent) {
    if (event.detail > 1 || !this.histogramEl) return;
    const span = this.scalarMax - this.scalarMin;
    if (!Number.isFinite(span) || span === 0) return;
    const rect = this.histogramEl.getBoundingClientRect();
    const t = Math.min(
      1,
      Math.max(0, (event.clientX - rect.left) / Math.max(rect.width, 1)),
    );
    const value = this.scalarMin + t * span;
    const minInput = this.sidebar.querySelector(
      '[id="vis-filter-prop-min"]',
    ) as HTMLInputElement | null;
    const maxInput = this.sidebar.querySelector(
      '[id="vis-filter-prop-max"]',
    ) as HTMLInputElement | null;
    if (event.shiftKey) {
      if (maxInput) maxInput.value = String(value);
    } else if (minInput) {
      minInput.value = String(value);
    }
    this.applyFilters();
  }

  private onCanvasContextMenu = (event: MouseEvent) => {
    event.preventDefault();
    if (this.canvasDragged) return;
    this.canvasNdc(event);
    this.raycaster.setFromCamera(this.mouse, this.camera);
    const hit = this.raycaster.intersectObjects(this.pickables(), true)[0];
    const dataset = hit
      ? this.datasetFromHit(hit.object)
      : this.datasetById(
          this.selectedObjectId || this.currentDataset?.id || "",
        ) || null;
    this.openObjectContextMenu(dataset, event.clientX, event.clientY);
  };

  private updateCompassHud() {
    this.compassHud.setAzimuth(
      cameraAzimuthRad(this.camera.position, this.controls.target),
    );
    this.compassHud.setMetersPerPixel(
      metersPerPixel(
        this.camera,
        this.controls.target,
        this.container.clientHeight,
      ),
    );
  }

  private collectVisibleIds(): Set<string> {
    const ids = new Set<string>();
    if (this.mesh?.visible && this.currentDataset)
      ids.add(this.currentDataset.id);
    for (const [id, overlay] of this.overlayMeshes) {
      if (overlay.visible) ids.add(id);
    }
    return ids;
  }

  private selectionTypeFor(dataset: DatasetInfo): DomainSelection["type"] {
    return datasetProfile(dataset).selectionType;
  }

  private tagSceneObject(object: THREE.Object3D, dataset: DatasetInfo) {
    object.userData.datasetId = dataset.id;
    object.userData.kind = this.selectionTypeFor(dataset);
  }

  private applyOpacity(value: number) {
    this.opacity = value;
    const label = this.sidebar.querySelector('[id="vis-opacity-value"]');
    if (label) label.textContent = value.toFixed(2);
    const slider = this.sidebar.querySelector(
      '[id="vis-opacity"]',
    ) as HTMLInputElement | null;
    if (slider) slider.value = String(Math.round(value * 100));
    const selected =
      this.overlayObjects.get(this.selectedObjectId || "") ||
      this.currentObject;
    selected?.setOpacity(value);
  }

  private visitObjectMaterials(
    object: THREE.Object3D | null | undefined,
    callback: (material: THREE.Material) => void,
  ) {
    visitObjectMaterials(object, callback);
  }

  private publishSelection(selection: DomainSelection | null) {
    this.selectionRevision++;
    if (selection?.datasetId) {
      this.selectedObjectId = selection.datasetId;
    } else if (selection?.type === "cell") {
      this.selectedObjectId = this.currentDataset?.id || null;
    } else {
      this.selectedObjectId = selection?.id || null;
    }
    this.store.setSelection(selection);
    try {
      this.options.onSelection?.(selection);
    } catch (error) {
      console.error("[oilgas-vis] Selection listener failed", error);
    }
    if (selection && this.onSelectionCallback) {
      this.onSelectionCallback({
        type: selection.type,
        id: selection.id,
        coords: selection.coordinates,
      });
    }
    this.updateInspectorObject();
    this.updateReadoutHud();
    this.highlightSelection();
    this.refreshWellMap();
    updateComponentTreeSelection(this.objectTree, this.selectedObjectId);
  }

  private updateInspectorObject() {
    const nameEl = this.sidebar.querySelector("[data-object-name]");
    const metaEl = this.sidebar.querySelector("[data-object-meta]");
    const visible = this.sidebar.querySelector(
      '[id="vis-inspector-visible"]',
    ) as HTMLInputElement | null;
    const selected = this.store.getState().selected;
    const dataset = this.datasetById(
      this.selectedObjectId || this.currentDataset?.id || "",
    );
    const currentIsSelected = Boolean(
      dataset &&
        dataset.id === this.currentDataset?.id &&
        this.currentObject &&
        !this.datasetLoading,
    );
    const counts = this.contextInspector?.update({
      dataset: dataset ?? null,
      currentIsSelected,
    });
    if (counts)
      for (const tab of ["controls", "actions", "addons"] as const)
        this.inspectorTabs?.setBadge(tab, counts[tab]);
    const open =
      this.sidebar.querySelector<HTMLButtonElement>("#vis-open-analysis");
    if (open) {
      open.hidden = !dataset || currentIsSelected;
      open.disabled = this.datasetLoading;
    }
    const reset = this.sidebar.querySelector<HTMLButtonElement>(
      "#vis-reset-analysis",
    );
    if (reset) reset.disabled = !currentIsSelected;
    if (visible) {
      visible.checked = Boolean(
        dataset && this.collectVisibleIds().has(dataset.id),
      );
      visible.disabled = !dataset || !datasetProfile(dataset).spatialOverlay;
      visible.dispatchEvent(new Event("ugsci-sync"));
    }
    const context = this.sidebar.querySelector("#vis-inspector-context");
    if (context)
      context.textContent = dataset
        ? currentIsSelected
          ? "当前分析对象 · 下方设置应用于此数据"
          : "已选中查看。打开分析后可设置属性、筛选与计算；场景图层保持显示。"
        : "在数据目录中选择对象，或导入数据。";
    this.updateSectionSources();
    if (!dataset) {
      if (nameEl) nameEl.textContent = "未选中对象";
      if (metaEl) metaEl.textContent = "在组件树或三维视图中点选";
      return;
    }
    if (nameEl) {
      nameEl.textContent =
        isSpatialWell(dataset) || isDepthOnlyWell(dataset)
          ? wellDisplayName(dataset)
          : dataset.name;
    }
    if (metaEl) {
      const bits = [
        selected?.type === "cell"
          ? "cell " + selected.id
          : dataset.source || "object",
        dataset.n_cells ? dataset.n_cells.toLocaleString() + " 单元" : "",
        `${
          new Set([
            ...Object.keys(dataset.files.scalars || {}),
            ...(dataset.time_steps || []).flatMap((step) =>
              Object.keys(step.scalars || {}),
            ),
          ]).size
        } 个属性`,
        selected?.coordinates
          ? "E " +
            selected.coordinates[0].toFixed(1) +
            "  N " +
            selected.coordinates[1].toFixed(1)
          : "",
      ].filter(Boolean);
      metaEl.textContent = bits.join(" · ");
    }
  }

  private updateReadoutHud() {
    if (!this.readoutEl) return;
    const selected = this.store.getState().selected;
    const dataset = this.datasetById(
      this.selectedObjectId || this.currentDataset?.id || "",
    );
    updateReadout(this.readoutEl, {
      hover: this.hoverCoords,
      selectedLabel: dataset
        ? isSpatialWell(dataset) || isDepthOnlyWell(dataset)
          ? wellDisplayName(dataset)
          : dataset.name
        : "—",
      selectedMeta:
        selected?.type === "cell"
          ? "Cell " + selected.id
          : dataset?.source || "",
      pickKind: selected?.type || "",
    });
  }

  private highlightSelection() {
    if (this.highlightedOverlayId) {
      const previous = this.objectForId(this.highlightedOverlayId);
      this.setObjectHighlight(previous, false);
      this.highlightedOverlayId = null;
    }
    const selected = this.store.getState().selected;
    if (!selected || selected.type === "cell" || !this.selectedObjectId) return;
    const object = this.objectForId(this.selectedObjectId);
    if (!object) return;
    this.setObjectHighlight(object, true);
    this.highlightedOverlayId = this.selectedObjectId;
  }

  private objectForId(id: string): THREE.Object3D | null {
    if (this.overlayMeshes.has(id)) return this.overlayMeshes.get(id) || null;
    if (this.currentDataset?.id === id) return this.mesh;
    return null;
  }

  private setObjectHighlight(object: THREE.Object3D | null, on: boolean) {
    this.visitObjectMaterials(object, (material) => {
      const colored = material as THREE.MeshPhongMaterial;
      if (!colored.color) return;
      // Scalar colors must retain their exact legend mapping when selected.
      if (colored.vertexColors) {
        colored.color.setHex(0xffffff);
        if (colored.emissive) colored.emissive.setHex(0x000000);
        return;
      }
      if (on) {
        if (colored.userData._baseColor == null)
          colored.userData._baseColor = colored.color.getHex();
        colored.color.setHex(0xffd166);
        if (colored.emissive) colored.emissive.setHex(0x3a2a00);
      } else if (colored.userData._baseColor != null) {
        colored.color.setHex(colored.userData._baseColor);
        if (colored.emissive) colored.emissive.setHex(0x000000);
      }
    });
  }

  private recordWellPlan(dataset: DatasetInfo, localPositions: Float32Array) {
    const points = uniquePolyline(localPositions);
    if (!points.length) return;
    const origin = this.origin;
    const step = Math.max(1, Math.floor(points.length / 48));
    const path: Array<[number, number]> = [];
    for (let index = 0; index < points.length; index += step) {
      path.push([points[index][0] + origin[0], points[index][1] + origin[1]]);
    }
    const last = points[points.length - 1];
    const lastWorld: [number, number] = [
      last[0] + origin[0],
      last[1] + origin[1],
    ];
    if (
      !path.length ||
      path[path.length - 1][0] !== lastWorld[0] ||
      path[path.length - 1][1] !== lastWorld[1]
    ) {
      path.push(lastWorld);
    }
    const head = points[0];
    this.wellPlanPoints.set(dataset.id, {
      id: dataset.id,
      name: wellDisplayName(dataset),
      x: head[0] + origin[0],
      y: head[1] + origin[1],
      z: head[2] + origin[2],
      path,
    });
    this.refreshWellMap();
  }

  private refreshWellMap() {
    if (!this.wellMapCanvas) return;
    const enabled =
      this.sidebar.querySelector<HTMLInputElement>("#vis-show-wellmap")
        ?.checked !== false;
    const visibleIds = this.collectVisibleIds();
    const points = Array.from(this.wellPlanPoints.values()).filter((point) =>
      visibleIds.has(point.id),
    );
    this.wellMapRoot.style.display =
      enabled && points.length && this.viewRouter?.getActiveView() !== "welllog"
        ? "block"
        : "none";
    drawWellMap(
      this.wellMapCanvas,
      points,
      this.selectedObjectId,
      this.gridMapBounds,
    );
  }

  private updateGridMapBounds() {
    if (!this.geometry) {
      this.gridMapBounds = null;
      return;
    }
    this.geometry.computeBoundingBox();
    const box = this.geometry.boundingBox;
    if (!box) {
      this.gridMapBounds = null;
      return;
    }
    this.gridMapBounds = {
      minX: box.min.x + this.origin[0],
      minY: box.min.y + this.origin[1],
      maxX: box.max.x + this.origin[0],
      maxY: box.max.y + this.origin[1],
    };
    this.refreshWellMap();
  }

  private lastChromeKey = "";

  private syncChromeFromStore() {
    const state = this.store.getState();
    const key = [
      state.dataset?.id || "",
      state.activeView,
      state.selected?.type || "",
      state.selected?.id || "",
      state.property?.name || "",
    ].join("|");
    if (key === this.lastChromeKey) return;
    this.lastChromeKey = key;
    this.updateReadoutHud();
    this.updateInspectorObject();
  }

  private async focusDataset(dataset: DatasetInfo) {
    await this.selectDatasetFromTree(dataset);
    if (datasetProfile(dataset).spatialOverlay)
      await this.toggleDatasetVisibility(dataset, true, { quiet: true });
    const object = this.objectForId(dataset.id);
    if (object) this.frameObject(object);
  }

  private onWellMapClick = (event: MouseEvent) => {
    const visibleIds = this.collectVisibleIds();
    const points = Array.from(this.wellPlanPoints.values()).filter((point) =>
      visibleIds.has(point.id),
    );
    const bounds = unionBounds(points, this.gridMapBounds);
    if (!bounds) return;
    const rect = this.wellMapCanvas.getBoundingClientRect();
    const scaleX = this.wellMapCanvas.width / Math.max(rect.width, 1);
    const scaleY = this.wellMapCanvas.height / Math.max(rect.height, 1);
    const id = hitTestWellMap(
      points,
      bounds,
      this.wellMapCanvas.width,
      this.wellMapCanvas.height,
      (event.clientX - rect.left) * scaleX,
      (event.clientY - rect.top) * scaleY,
    );
    if (!id) return;
    const dataset = this.datasetById(id);
    if (dataset)
      void this.focusDataset(dataset).catch((error) => this.reportError(error));
  };

  private frameObject(object: THREE.Object3D) {
    const box = new THREE.Box3().setFromObject(object);
    if (!box.isEmpty()) this.frameBox(box);
  }

  private async selectDatasetFromTree(dataset: DatasetInfo) {
    // Selection is metadata inspection; visibility and analysis are explicit actions.
    this.publishSelection({
      type: this.selectionTypeFor(dataset),
      id: dataset.id,
    });
  }

  private async openAnalysisDataset(dataset: DatasetInfo) {
    if (dataset.id === this.currentDataset?.id && this.currentObject) {
      await this.selectDatasetFromTree(dataset);
      if (datasetProfile(dataset).spatialOverlay)
        await this.toggleDatasetVisibility(dataset, true, { quiet: true });
      this.viewRouter.switchTo(
        preferredDatasetView(dataset, this.viewRouter.getActiveView()),
        false,
      );
      return;
    }
    if (this.currentDataset && this.currentObject) {
      this.analysisStates.set(this.currentDataset.id, {
        filters: this.filterStateSnapshot(),
        property: this.currentProperty,
        colorMap: this.currentColormap,
        timeStep: this.currentTimeStep,
        opacity: this.opacity,
        wireframe: this.wireframe,
        clipEnabled: Boolean(
          this.sidebar.querySelector<HTMLInputElement>("#vis-clip")?.checked,
        ),
        clipDepth: Number(
          this.sidebar.querySelector<HTMLInputElement>("#vis-clip-depth")
            ?.value || 50,
        ),
        isolateK: Boolean(
          this.sidebar.querySelector<HTMLInputElement>("#vis-isolate-k")
            ?.checked,
        ),
        kLayer:
          this.sidebar.querySelector<HTMLInputElement>("#vis-k-layer")?.value ||
          "1",
      });
    }
    const restore = this.analysisStates.get(dataset.id);
    const loading = this.loadDataset(dataset.id, true);
    const generation = this.loadGeneration;
    try {
      await loading;
    } finally {
      if (!this.disposed && generation === this.loadGeneration) {
        this.updateObjectTree();
        this.updateInspectorObject();
      }
    }
    if (
      this.disposed ||
      generation !== this.loadGeneration ||
      this.currentDataset?.id !== dataset.id
    )
      return;
    if (restore) {
      this.currentProperty = restore.property;
      this.currentColormap = restore.colorMap;
      this.currentTimeStep = restore.timeStep;
      this.opacity = restore.opacity;
      this.wireframe = restore.wireframe;
      for (const [id, value] of [
        ["vis-property", restore.property],
        ["vis-colormap", restore.colorMap],
        ["vis-timestep", String(restore.timeStep)],
      ]) {
        const control = this.sidebar.querySelector<HTMLSelectElement>(`#${id}`);
        if (control) control.value = value;
      }
      this.store.setColorMap({ name: this.currentColormap });
      this.store.setTimeStep(this.currentTimeStep);
      this.applyOpacity(this.opacity);
      this.applyWireframeMode();
      const wireframe =
        this.sidebar.querySelector<HTMLInputElement>("#vis-wireframe");
      if (wireframe) {
        wireframe.checked = this.wireframe;
        wireframe.dispatchEvent(new Event("ugsci-sync"));
      }
      await this.reloadPropertyColors();
      if (this.disposed || generation !== this.loadGeneration) return;
      this.restoreFilterSnapshot(restore.filters);
      for (const [id, checked] of [
        ["vis-clip", restore.clipEnabled],
        ["vis-isolate-k", restore.isolateK],
      ] as const) {
        const input = this.sidebar.querySelector<HTMLInputElement>(`#${id}`);
        if (input) {
          input.checked = checked;
          input.dispatchEvent(new Event("ugsci-sync"));
        }
      }
      const clipDepth =
        this.sidebar.querySelector<HTMLInputElement>("#vis-clip-depth");
      if (clipDepth) clipDepth.value = String(restore.clipDepth);
      const kLayer =
        this.sidebar.querySelector<HTMLInputElement>("#vis-k-layer");
      if (kLayer) kLayer.value = restore.kLayer;
      this.applyClipPlane(restore.clipEnabled, restore.clipDepth / 100);
      this.applyFilters();
    }
    for (const [id, visible] of this.overlayVisibility) {
      if (generation !== this.loadGeneration || this.disposed) return;
      const item = this.datasetById(id);
      if (item && id !== dataset.id)
        await this.toggleDatasetVisibility(item, visible, { quiet: true });
    }
    this.updateObjectTree();
    this.updateInspectorObject();
  }

  private clearOverlays() {
    for (const overlay of this.overlayObjects.values()) overlay.dispose();
    this.overlayObjects.clear();
    this.overlayMeshes.clear();
    this.overlayLoading.clear();
    this.overlayVisibility.clear();
    this.wellPlanPoints.clear();
    this.highlightedOverlayId = null;
    for (const item of Array.from(
      this.objectTree.querySelectorAll<HTMLElement>("[data-dataset-id]"),
    )) {
      const checkbox = item.querySelector<HTMLInputElement>(
        'input[type="checkbox"]',
      );
      if (checkbox)
        checkbox.checked = item.dataset.datasetId === this.currentDataset?.id;
    }
  }

  private setTreeVisibility(datasetId: string, visible: boolean) {
    const item = Array.from(
      this.objectTree.querySelectorAll<HTMLElement>("[data-dataset-id]"),
    ).find((candidate) => candidate.dataset.datasetId === datasetId);
    const checkbox = item?.querySelector<HTMLInputElement>(
      'input[type="checkbox"]',
    );
    if (checkbox) checkbox.checked = visible;
  }

  private async toggleDatasetVisibility(
    dataset: DatasetInfo,
    visible: boolean,
    options?: { quiet?: boolean },
  ) {
    if (this.disposed) return;
    this.overlayVisibility.set(dataset.id, visible);
    if (!datasetProfile(dataset).spatialOverlay) {
      this.setTreeVisibility(dataset.id, false);
      if (!options?.quiet) {
        this.showDetails(
          `${dataset.name} 是仅深度测井，不在三维场图显示。请打开「测井」页签。`,
        );
      }
      return;
    }
    if (dataset.id === this.currentDataset?.id) {
      if (this.mesh) this.mesh.visible = visible;
      this.setTreeVisibility(dataset.id, visible);
      this.updateObjectTree();
      this.updateInspectorObject();
      this.refreshWellMap();
      return;
    }
    const existing = this.overlayMeshes.get(dataset.id);
    if (existing) {
      existing.visible = visible;
      this.setTreeVisibility(dataset.id, visible);
      this.updateObjectTree();
      this.updateInspectorObject();
      this.refreshWellMap();
      return;
    }
    if (!visible || this.overlayLoading.has(dataset.id)) return;
    this.overlayLoading.add(dataset.id);
    const generation = this.loadGeneration;
    try {
      const [posBuf, idxBuf] = await Promise.all([
        this.fetchBinary(dataset.files.positions, this.abortController?.signal),
        this.fetchBinary(dataset.files.indices, this.abortController?.signal),
      ]);
      if (
        this.disposed ||
        generation !== this.loadGeneration ||
        !this.overlayVisibility.get(dataset.id)
      )
        return;
      const { positions, indices } = decodeGeometry(dataset, posBuf, idxBuf);
      const handle = createDatasetObject({
        dataset,
        positions,
        indices,
        origin: this.origin,
        role: "overlay",
        opacity: this.opacity,
        wireframe: this.wireframe,
        wellLabelsVisible: this.wellLabelsVisible,
      });
      const overlay = handle.object;
      if (!overlay) {
        handle.dispose();
        throw new Error("数据没有可显示的空间几何");
      }
      const localPositions = handle.localPositions;
      overlay.name = `oilgas-overlay-${dataset.id}`;
      overlay.visible = visible;
      this.tagSceneObject(overlay, dataset);
      if (isSpatialWell(dataset)) this.recordWellPlan(dataset, localPositions);
      this.modelRoot.add(overlay);
      this.overlayMeshes.set(dataset.id, overlay);
      this.overlayObjects.set(dataset.id, handle);
      this.setTreeVisibility(dataset.id, visible);
      if (!options?.quiet) {
        this.showDetails(
          `已加入场景：${dataset.name}\n对象类型：${
            dataset.source || "unknown"
          }`,
        );
      }
    } catch (error) {
      if (
        !this.disposed &&
        generation === this.loadGeneration &&
        !(error instanceof Error && error.name === "AbortError")
      ) {
        this.showDetails(
          `对象加载失败：${
            error instanceof Error ? error.message : String(error)
          }`,
        );
        this.overlayVisibility.set(dataset.id, false);
        this.setTreeVisibility(dataset.id, false);
      }
    } finally {
      if (generation === this.loadGeneration) {
        this.overlayLoading.delete(dataset.id);
        this.updateObjectTree();
        this.updateInspectorObject();
        this.refreshWellMap();
      }
    }
  }

  private async loadDataset(datasetId: string, preserveScene = false) {
    if (this.disposed) throw new Error("可视化引擎已关闭");
    const ds = this.manifest?.datasets.find((d) => d.id === datasetId);
    if (!ds) throw new Error(`数据集不存在：${datasetId}`);
    if (this.timestepTimer !== null) window.clearInterval(this.timestepTimer);
    this.timestepTimer = null;
    if (this.sliceTimer !== null) window.clearInterval(this.sliceTimer);
    this.sliceTimer = null;
    this.slicePlayer.setPlaying(false);
    const playButton =
      this.sidebar.querySelector<HTMLButtonElement>("#vis-time-play");
    if (playButton) playButton.textContent = "播放时间步";
    if (
      preserveScene &&
      this.currentDataset &&
      this.currentObject?.object &&
      this.currentDataset.id !== ds.id
    ) {
      this.overlayVisibility.set(
        this.currentDataset.id,
        this.currentObject.object.visible,
      );
      this.overlayObjects.set(this.currentDataset.id, this.currentObject);
      this.overlayMeshes.set(this.currentDataset.id, this.currentObject.object);
      this.tagSceneObject(this.currentObject.object, this.currentDataset);
      this.currentObject = null;
    }
    this.disposeCurrentMesh();
    if (preserveScene) {
      this.overlayObjects.get(ds.id)?.dispose();
      this.overlayObjects.delete(ds.id);
      this.overlayMeshes.delete(ds.id);
      this.overlayLoading.clear();
    }
    this.currentDataset = ds;
    this.store.setDataset(ds);
    this.store.setLoading({
      stage: "loading-dataset",
      progress: 0.1,
      error: null,
    });
    if (!preserveScene) this.clearOverlays();
    // Filters are dataset-specific.  Clear them on a manual or Agent-driven
    // dataset switch so stale I/J/K/property values cannot appear active
    // while the newly loaded mesh is actually unfiltered.
    this.resetFilters();
    for (const id of ["vis-clip", "vis-isolate-k"]) {
      const input = this.sidebar.querySelector<HTMLInputElement>(`#${id}`);
      if (input) {
        input.checked = false;
        input.dispatchEvent(new Event("ugsci-sync"));
      }
    }
    this.detailsEl.style.display = "none";
    const datasetSelect = this.sidebar.querySelector(
      '[id="vis-dataset"]',
    ) as HTMLSelectElement;
    if (datasetSelect) datasetSelect.value = datasetId;
    // Only expose properties that actually exist for this dataset.  Keeping
    // unavailable properties selected made Three.js enable vertex colors
    // without a color buffer, rendering otherwise valid grids nearly black.
    const propSelect = this.sidebar.querySelector(
      '[id="vis-property"]',
    ) as HTMLSelectElement;
    const propertyNames = new Set(Object.keys(ds.files.scalars || {}));
    for (const step of ds.time_steps || []) {
      Object.keys(step.scalars || {}).forEach((name) =>
        propertyNames.add(name),
      );
    }
    if (propSelect) {
      propSelect.innerHTML = "";
      if (propertyNames.size === 0) {
        const opt = document.createElement("option");
        opt.value = "";
        opt.textContent = "无属性（统一颜色）";
        propSelect.appendChild(opt);
        propSelect.disabled = true;
        this.currentProperty = "";
      } else {
        propSelect.disabled = false;
        for (const name of propertyNames) {
          const opt = document.createElement("option");
          opt.value = name;
          opt.textContent = propertyLabel(name, ds);
          propSelect.appendChild(opt);
        }
        if (!propertyNames.has(this.currentProperty)) {
          this.currentProperty = propertyNames.values().next().value || "";
        }
        propSelect.value = this.currentProperty;
      }
    }

    // Update time step selector
    const tsSelect = this.sidebar.querySelector(
      '[id="vis-timestep"]',
    ) as HTMLSelectElement;
    if (tsSelect) {
      tsSelect.innerHTML = '<option value="0">静态</option>';
      if (ds.time_steps) {
        for (const ts of ds.time_steps) {
          const opt = document.createElement("option");
          opt.value = String(ts.index + 1);
          opt.textContent = `时间步 ${ts.index}（${ts.step_number}）`;
          tsSelect.appendChild(opt);
        }
      }
    }
    this.currentTimeStep = 0;

    this.infoEl.textContent = `正在加载 ${ds.name}...`;

    // Abort any in-flight fetches
    if (this.abortController) this.abortController.abort();
    this.abortController = new AbortController();
    const generation = ++this.loadGeneration;
    this.datasetLoading = true;
    this.updateInspectorObject();
    const loadSignal = this.abortController.signal;

    let posBuf: ArrayBuffer;
    let idxBuf: ArrayBuffer;
    let cellIdBuf: ArrayBuffer;
    try {
      [posBuf, idxBuf, cellIdBuf] = await Promise.all([
        this.fetchBinary(ds.files.positions, loadSignal),
        this.fetchBinary(ds.files.indices, loadSignal),
        this.fetchBinary(ds.files.cell_ids, loadSignal),
      ]);
    } catch (err) {
      if (generation === this.loadGeneration) {
        this.datasetLoading = false;
        this.store.setLoading({
          stage: "failed",
          progress: 0,
          error: err instanceof Error ? err.message : String(err),
        });
        this.infoEl.textContent = `加载失败：${
          err instanceof Error ? err.message : String(err)
        }`;
      }
      if (generation === this.loadGeneration) throw err;
      return;
    }
    if (generation !== this.loadGeneration || this.disposed) return;

    let decoded: ReturnType<typeof decodeGeometry>;
    try {
      decoded = decodeGeometry(ds, posBuf, idxBuf, cellIdBuf);
    } catch (error) {
      this.datasetLoading = false;
      this.store.setLoading({
        stage: "failed",
        progress: 0,
        error: String(error),
      });
      throw error;
    }
    const { positions, indices } = decoded;
    const nextCellIds = decoded.cellIds!;
    const nextObject = createDatasetObject({
      dataset: ds,
      positions,
      indices,
      role: "primary",
      opacity: this.opacity,
      wireframe: this.wireframe,
      wellLabelsVisible: this.wellLabelsVisible,
    });
    const nextGeometry = nextObject.geometry;
    const renderIndices = nextObject.baseIndices;
    const localPositions = nextObject.localPositions;
    const hexCornerBuffer = nextObject.hexCorners;
    const [cx, cy, cz] = nextObject.origin;
    const depthOnly = datasetProfile(ds).kind === "welllog";

    let hasVertexColors = false;
    try {
      const colorResult = await this.applyPropertyColors(
        nextGeometry,
        ds,
        renderIndices,
        generation,
      );
      if (colorResult === null) {
        if (generation !== this.loadGeneration) {
          nextObject.dispose();
          return;
        }
        // A newer property-color request superseded this one, but the
        // dataset itself is still current. Commit the geometry; the newer
        // request will populate colors on the active mesh.
        hasVertexColors = false;
      } else {
        hasVertexColors = colorResult;
      }
    } catch (err) {
      if (generation === this.loadGeneration) {
        this.showDetails(
          `属性加载失败：${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }
    if (generation !== this.loadGeneration) {
      nextObject.dispose();
      return;
    }

    this.cellIds = nextCellIds;
    this.baseIndices = renderIndices;
    this.hexCornerPositions = hexCornerBuffer;
    this.cellCenters = null;
    this.visibleCellOffsets = Array.from(
      { length: nextCellIds.length },
      (_, index) => index,
    );
    this.origin = [cx, cy, cz];
    if (preserveScene) {
      for (const handle of this.overlayObjects.values()) {
        handle.object?.position.set(
          handle.origin[0] - cx,
          handle.origin[1] - cy,
          handle.origin[2] - cz,
        );
        this.updateObjectClipping(handle);
      }
    }
    this.geometry = nextGeometry;
    this.currentObject = nextObject;
    this.datasetLoading = false;
    this.renderHistogram();
    this.store.setLoading({ stage: "ready", progress: 1, error: null });
    this.store.setProperty({
      name: this.currentProperty,
      displayName: propertyLabel(this.currentProperty, this.currentDataset),
      range: [this.scalarMin, this.scalarMax],
    });
    this.store.setTimeStep(this.currentTimeStep);

    nextObject.applyColors(
      hasVertexColors
        ? (nextGeometry.getAttribute("color") as THREE.BufferAttribute)
        : undefined,
    );
    this.mesh = nextObject.object;
    if (this.mesh) this.modelRoot.add(this.mesh);
    if (isSpatialWell(ds) && !depthOnly)
      this.recordWellPlan(ds, localPositions);
    this.updateGridMapBounds();

    const bbox = this.geometry.boundingSphere!;
    const radius = Math.max(bbox.radius, 1);
    if (!depthOnly) {
      const near = Math.max(radius / 10_000, 0.1);
      const far = Math.max(radius * 20, 20_000);
      this.perspectiveCamera.near = near;
      this.perspectiveCamera.far = far;
      this.orthoCamera.near = near;
      this.orthoCamera.far = far;
      this.applyCameraProjection();
      const bg =
        this.scene.background instanceof THREE.Color
          ? this.scene.background.clone()
          : new THREE.Color(0x0d1117);
      this.scene.fog = new THREE.Fog(bg, radius * 4, radius * 10);
      if (this.mesh && isSpatialWell(ds)) this.frameObject(this.mesh);
      else if (this.geometry.boundingBox)
        this.frameBox(this.geometry.boundingBox);
      this.controls.minDistance = radius * 0.01;
      this.controls.maxDistance = radius * 20;
      this.controls.update();
    }
    this.slicePlayer.setDims(ds.grid_dims);
    this.slicePlayer.root.style.display = ds.grid_dims ? "flex" : "none";
    this.setWellLabelsVisible(this.wellLabelsVisible);

    this.infoEl.textContent = depthOnly
      ? `${ds.name} — 仅深度测井，不在三维场图显示`
      : `${ds.name} — ${ds.n_cells.toLocaleString()} 单元 | 原点：(${cx.toFixed(
          0,
        )}, ${cy.toFixed(0)}, ${cz.toFixed(0)})`;
    const kSlider = this.sidebar.querySelector(
      '[id="vis-k-layer"]',
    ) as HTMLInputElement | null;
    if (kSlider && ds.grid_dims?.[2]) {
      kSlider.max = String(ds.grid_dims[2]);
      kSlider.value = kSlider.value || "1";
    }
    const sliceIndex = this.sidebar.querySelector(
      '[id="vis-slice-index"]',
    ) as HTMLInputElement | null;
    if (sliceIndex && ds.grid_dims?.[2])
      sliceIndex.max = String(ds.grid_dims[2]);
    if (isGridDataset(ds) && !preserveScene) {
      await this.attachSpatialWellOverlays(generation);
    }
    this.updateObjectTree();
    this.updateInspectorObject();
    this.updateReadoutHud();
    this.refreshWellMap();
    this.updatePanelOffsets();
    if (generation === this.loadGeneration) {
      // Synchronize the actual loaded dataset without asking the tab handler to
      // choose another dataset (which would recurse and lose the user's choice).
      const view = preferredDatasetView(ds, this.viewRouter.getActiveView());
      this.viewRouter.switchTo(view, false);
      if (this.wellLogEl)
        this.wellLogEl.style.display = view === "welllog" ? "block" : "none";
      this.refreshWellMap();
      this.publishSelection({ type: this.selectionTypeFor(ds), id: ds.id });
      if (view === "welllog") this.renderWellLog();
      this.updatePanelOffsets();
    }
  }

  private async attachSpatialWellOverlays(generation: number) {
    if (!this.manifest) return;
    const wells = this.manifest.datasets.filter(isSpatialWell);
    for (const well of wells) {
      if (generation !== this.loadGeneration) return;
      if (well.id === this.currentDataset?.id) continue;
      await this.toggleDatasetVisibility(well, true, { quiet: true });
    }
    if (wells.length && generation === this.loadGeneration) {
      this.infoEl.textContent = `${this.infoEl.textContent} · 已叠加 ${wells.length} 口井`;
    }
  }

  private resetFilters() {
    for (const id of [
      "#vis-filter-i",
      "#vis-filter-j",
      "#vis-filter-k",
      "#vis-filter-prop-min",
      "#vis-filter-prop-max",
    ]) {
      const input = this.sidebar.querySelector(id) as HTMLInputElement | null;
      if (input) input.value = "";
    }
    this.filterI = [0, Infinity];
    this.filterJ = [0, Infinity];
    this.filterK = [0, Infinity];
    this.filterPropertyRange = [-Infinity, Infinity];
    this.filterPropertyExclude = false;
    const exclude = this.sidebar.querySelector(
      '[id="vis-filter-prop-exclude"]',
    ) as HTMLInputElement | null;
    if (exclude) {
      exclude.checked = false;
      exclude.dispatchEvent(new Event("ugsci-sync"));
    }
    this.filterBounds = null;
    this.filterUndoStack = [];
    this.filterRedoStack = [];
    this.lastFilterState = this.filterStateSnapshot();
  }

  private async applyPropertyColors(
    geometry: THREE.BufferGeometry | null,
    dataset: DatasetInfo | null,
    indices: Uint32Array,
    generation = this.loadGeneration,
    requestId = ++this.colorRequest,
  ): Promise<boolean | null> {
    if (!geometry || !dataset) return false;
    const property = this.currentProperty;
    const timeStep = this.currentTimeStep;
    const colormapName = this.currentColormap;

    // Determine property file: static or time-step
    let propFile: string | undefined;
    const ts = timeStep;
    if (ts > 0 && dataset.time_steps) {
      const stepInfo = dataset.time_steps.find((s) => s.index === ts - 1);
      if (stepInfo) {
        propFile = stepInfo.scalars[property];
      }
    }
    if (!propFile) {
      propFile = dataset.files.scalars[property];
    }
    if (!propFile) {
      geometry.deleteAttribute("color");
      this.currentScalarValues = null;
      this.scalarValidCount = 0;
      this.scalarMin = 0;
      this.scalarMax = 1;
      this.updateLegend();
      return false;
    }

    const propBuf = await this.fetchBinary(
      propFile,
      this.abortController?.signal,
    );
    if (
      this.disposed ||
      generation !== this.loadGeneration ||
      requestId !== this.colorRequest
    )
      return null;
    if (!propBuf.byteLength || propBuf.byteLength % 4 !== 0)
      throw new Error("属性缓冲区字节长度无效");
    const isFloat = propFile.endsWith(".f32");
    if (!isFloat && !propFile.endsWith(".u32"))
      throw new Error("不支持的属性数据类型");
    const scalars = isFloat
      ? new Float32Array(propBuf)
      : new Uint32Array(propBuf);
    const vertexCount = geometry.getAttribute("position").count;
    const association = scalarAssociation(
      dataset,
      property,
      scalars.length,
      vertexCount,
    );
    const expectedCount =
      association === "point" ? vertexCount : dataset.n_cells;
    if (scalars.length !== expectedCount)
      throw new Error("属性数量与点／单元数量不一致");

    let result = this.workerManager.isAvailable()
      ? await this.workerManager.computeColors(
          propBuf.slice(0),
          indices.slice().buffer,
          colormapName,
          vertexCount,
          isFloat,
          association,
        )
      : null;
    if (
      this.disposed ||
      generation !== this.loadGeneration ||
      requestId !== this.colorRequest
    )
      return null;
    if (!result)
      result = computeScalarColors(
        scalars,
        indices,
        colormapName,
        vertexCount,
        association,
      );
    this.currentScalarValues = scalars;
    this.scalarValidCount = result.validCount;
    this.scalarMin = result.smin;
    this.scalarMax = result.smax;
    this.store.setProperty({
      name: property,
      displayName: propertyLabel(property, dataset),
      range: [result.smin, result.smax],
    });
    geometry.setAttribute("color", new THREE.BufferAttribute(result.colors, 3));
    this.updateLegend();
    return true;
  }

  private async reloadPropertyColors() {
    if (this.datasetLoading || !this.currentDataset || !this.geometry) return;
    // Re-color against the unfiltered topology.  The visible index buffer may
    // contain only a subset of cells after I/J/K or property filtering, which
    // would otherwise make the cell-to-vertex ratio incorrect.
    const indices =
      this.baseIndices ||
      ((this.geometry.getIndex() as THREE.BufferAttribute)
        .array as Uint32Array);
    let hasVertexColors = false;
    try {
      const colorResult = await this.applyPropertyColors(
        this.geometry,
        this.currentDataset,
        indices,
      );
      if (colorResult === null) return;
      hasVertexColors = colorResult;
    } catch (err) {
      this.showDetails(
        `属性加载失败：${err instanceof Error ? err.message : String(err)}`,
      );
      throw err;
    }
    this.currentObject?.applyColors(
      hasVertexColors
        ? (this.geometry.getAttribute("color") as THREE.BufferAttribute)
        : undefined,
    );
    this.applyFilters();
    this.renderHistogram();
    if (this.viewRouter.getActiveView() === "welllog") this.renderWellLog();
  }

  // ─── Filters ───────────────────────────────────────────────────────

  private getCellCenters(indicesPerCell: number): Float32Array | null {
    if (this.cellCenters) return this.cellCenters;
    if (
      !this.geometry ||
      !this.baseIndices ||
      !this.cellIds ||
      !Number.isInteger(indicesPerCell) ||
      indicesPerCell <= 0
    ) {
      return null;
    }
    const position = this.geometry.getAttribute(
      "position",
    ) as THREE.BufferAttribute;
    const centers = new Float32Array(this.cellIds.length * 3);
    for (let offset = 0; offset < this.cellIds.length; offset++) {
      const start = offset * indicesPerCell;
      let count = 0;
      let cx = 0;
      let cy = 0;
      let cz = 0;
      for (let index = start; index < start + indicesPerCell; index++) {
        const vertex = this.baseIndices[index];
        if (vertex >= position.count) continue;
        cx += position.getX(vertex);
        cy += position.getY(vertex);
        cz += position.getZ(vertex);
        count++;
      }
      if (count) {
        centers[offset * 3] = cx / count + this.origin[0];
        centers[offset * 3 + 1] = cy / count + this.origin[1];
        centers[offset * 3 + 2] = cz / count + this.origin[2];
      }
    }
    this.cellCenters = centers;
    return centers;
  }

  private applyFilters() {
    if (
      this.datasetLoading ||
      !this.geometry ||
      !this.currentDataset ||
      !this.cellIds ||
      !this.baseIndices
    )
      return;
    const nextFilterState = this.filterStateSnapshot();
    if (
      !this.restoringScene &&
      this.lastFilterState &&
      nextFilterState !== this.lastFilterState
    ) {
      this.filterUndoStack.push(this.lastFilterState);
      if (this.filterUndoStack.length > 50) this.filterUndoStack.shift();
      this.filterRedoStack = [];
    }
    this.lastFilterState = nextFilterState;
    const iVal = (
      this.sidebar.querySelector('[id="vis-filter-i"]') as HTMLInputElement
    )?.value;
    const jVal = (
      this.sidebar.querySelector('[id="vis-filter-j"]') as HTMLInputElement
    )?.value;
    const kVal = (
      this.sidebar.querySelector('[id="vis-filter-k"]') as HTMLInputElement
    )?.value;
    const minVal = (
      this.sidebar.querySelector(
        '[id="vis-filter-prop-min"]',
      ) as HTMLInputElement
    )?.value;
    const maxVal = (
      this.sidebar.querySelector(
        '[id="vis-filter-prop-max"]',
      ) as HTMLInputElement
    )?.value;

    // Parse I/J/K ranges (e.g., "1:10" means 1 to 10)
    this.filterI = this.parseRange(iVal);
    this.filterJ = this.parseRange(jVal);
    this.filterK = this.parseRange(kVal);
    this.filterPropertyRange = [
      minVal ? parseFloat(minVal) : -Infinity,
      maxVal ? parseFloat(maxVal) : Infinity,
    ];
    this.store.setFilters([
      {
        type: "ijk",
        enabled: true,
        values: [iVal || "", jVal || "", kVal || ""],
      },
      {
        type: "property-range",
        enabled: Boolean(minVal || maxVal),
        min: this.filterPropertyRange[0],
        max: this.filterPropertyRange[1],
      },
    ]);
    if (this.filterPropertyRange[0] > this.filterPropertyRange[1]) {
      this.infoEl.textContent = "属性范围无效：最小值不能大于最大值";
      return;
    }

    const dimensions = this.currentDataset.grid_dims;
    const indicesPerCell = this.cellIds.length
      ? this.baseIndices.length / this.cellIds.length
      : 0;
    if (!Number.isInteger(indicesPerCell) || indicesPerCell <= 0) {
      this.infoEl.textContent = "当前数据结构不支持单元过滤";
      return;
    }
    const centers = this.filterBounds
      ? this.getCellCenters(indicesPerCell)
      : null;

    const visible: number[] = [];
    for (let offset = 0; offset < this.cellIds.length; offset++) {
      const cellId = this.cellIds[offset];
      let passesIJK = true;
      if (dimensions?.length === 3) {
        const [nI, nJ] = dimensions;
        const i = (cellId % nI) + 1;
        const j = (Math.floor(cellId / nI) % nJ) + 1;
        const k = Math.floor(cellId / (nI * nJ)) + 1;
        passesIJK =
          i >= this.filterI[0] &&
          i <= this.filterI[1] &&
          j >= this.filterJ[0] &&
          j <= this.filterJ[1] &&
          k >= this.filterK[0] &&
          k <= this.filterK[1];
      }
      const scalar = this.currentScalarValues?.[offset];
      const propertyFilterActive =
        Number.isFinite(this.filterPropertyRange[0]) ||
        Number.isFinite(this.filterPropertyRange[1]);
      const passesProperty =
        !propertyFilterActive ||
        (scalar !== undefined &&
          Number.isFinite(scalar) &&
          (scalar >= this.filterPropertyRange[0] &&
            scalar <= this.filterPropertyRange[1]) !==
            this.filterPropertyExclude);
      let passesBounds = true;
      if (this.filterBounds && centers) {
        const cx = centers[offset * 3];
        const cy = centers[offset * 3 + 1];
        const cz = centers[offset * 3 + 2];
        const [xmin, xmax, ymin, ymax, zmin, zmax] = this.filterBounds;
        passesBounds =
          cx >= xmin &&
          cx <= xmax &&
          cy >= ymin &&
          cy <= ymax &&
          cz >= zmin &&
          cz <= zmax;
      }
      if (!passesIJK || !passesProperty || !passesBounds) continue;
      visible.push(offset);
    }
    this.visibleCellOffsets = visible;
    this.currentObject?.setVisibleCells(visible);
    this.infoEl.textContent = `筛选结果：${visible.length.toLocaleString()} / ${this.cellIds.length.toLocaleString()} 单元`;
  }

  private parseRange(val: string | undefined): [number, number] {
    if (!val || val.trim() === "") return [0, Infinity];
    const parts = val.split(":");
    if (parts.length === 2) {
      const parsedStart = Number.parseInt(parts[0], 10);
      const parsedEnd = Number.parseInt(parts[1], 10);
      return [
        Math.min(
          Number.isFinite(parsedStart) ? parsedStart : 0,
          Number.isFinite(parsedEnd) ? parsedEnd : Infinity,
        ),
        Math.max(
          Number.isFinite(parsedStart) ? parsedStart : 0,
          Number.isFinite(parsedEnd) ? parsedEnd : Infinity,
        ),
      ];
    }
    const n = parseInt(parts[0]);
    return isNaN(n) ? [0, Infinity] : [n, n];
  }

  // ─── Benchmark & Screenshot ─────────────────────────────────────────

  private runBenchmark(): Promise<BenchmarkResult> {
    if (this.disposed) return Promise.reject(new Error("可视化引擎已关闭"));
    this.cancelBenchmark?.();
    this.infoEl.textContent = "运行基准测试中... (5秒)";
    const times: number[] = [];
    const start = performance.now();
    const datasetId = this.currentDataset?.id || "unknown";
    let previous = 0;
    return new Promise((resolve, reject) => {
      this.cancelBenchmark = () => {
        if (this.benchmarkAnimation !== null)
          cancelAnimationFrame(this.benchmarkAnimation);
        this.benchmarkAnimation = null;
        this.cancelBenchmark = null;
        reject(new DOMException("基准测试已取消", "AbortError"));
      };
      const measure = () => {
        if (this.disposed) {
          this.cancelBenchmark?.();
          return;
        }
        const now = performance.now();
        if (previous > 0) times.push(now - previous);
        previous = now;
        if (now - start < 5000) {
          this.benchmarkAnimation = requestAnimationFrame(measure);
          return;
        }
        this.benchmarkAnimation = null;
        this.cancelBenchmark = null;
        times.sort((a, b) => a - b);
        const average = times.length
          ? times.reduce((a, b) => a + b, 0) / times.length
          : Infinity;
        const result: BenchmarkResult = {
          datasetId,
          p50: times[Math.floor(times.length * 0.5)] || 0,
          p95: times[Math.floor(times.length * 0.95)] || 0,
          p99: times[Math.floor(times.length * 0.99)] || 0,
          fps: Number.isFinite(average) && average > 0 ? 1000 / average : 0,
          drawCalls: this.renderer.info.render.calls,
          triangles: this.renderer.info.render.triangles,
          jsHeapMB:
            ((performance as any).memory?.usedJSHeapSize || 0) / 1024 / 1024,
          duration: now - start,
        };
        this.infoEl.textContent = `基准: P50=${result.p50.toFixed(
          1,
        )}ms P95=${result.p95.toFixed(1)}ms FPS=${result.fps.toFixed(0)}`;
        void this.request("/benchmarks", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(result),
        }).catch(() => {});
        resolve(result);
      };
      this.benchmarkAnimation = requestAnimationFrame(measure);
    });
  }

  private async runLeakTest() {
    this.infoEl.textContent = "内存泄漏测试中... (10次加载/卸载)";
    const before = (performance as any).memory?.usedJSHeapSize || 0;
    const beforeGpu = this.renderer.info.memory.geometries;
    for (let i = 0; i < 10; i++) {
      if (this.disposed) return;
      this.disposeCurrentMesh();
      if (this.currentDataset) {
        await this.loadDataset(this.currentDataset.id);
      }
      await new Promise((r) => setTimeout(r, 200));
    }
    // Chromium does not expose an explicit GC trigger in normal builds. Give
    // detached ArrayBuffers/render lists time to be reclaimed and use the
    // lowest post-run sample, avoiding a false leak report from a pending GC.
    if (this.disposed) return;
    this.renderer.renderLists.dispose();
    const samples: number[] = [];
    for (let sample = 0; sample < 4; sample++) {
      await new Promise((resolve) => setTimeout(resolve, 500));
      if (this.disposed) return;
      samples.push((performance as any).memory?.usedJSHeapSize || 0);
    }
    const after = samples.filter(Boolean).length
      ? Math.min(...samples.filter(Boolean))
      : 0;
    const delta = (after - before) / 1024 / 1024;
    const gpuDelta = this.renderer.info.memory.geometries - beforeGpu;
    this.infoEl.textContent = `泄漏测试: retained ${delta.toFixed(
      1,
    )} MiB · GPU geometry ${
      gpuDelta >= 0 ? "+" : ""
    }${gpuDelta} (阈值 ≤100 MiB / +1)`;
  }

  captureScreenshot(download = true): string {
    if (this.disposed) throw new Error("可视化引擎已关闭");
    this.renderer.render(this.scene, this.camera);
    const dataURL = this.renderer.domElement.toDataURL("image/png");
    if (!download) return dataURL;
    const link = document.createElement("a");
    link.download = `oilgas-screenshot-${Date.now()}.png`;
    // Blob URLs are handled consistently by Chromium download surfaces,
    // unlike large data: URLs which may be opened instead of downloaded.
    const binary = atob(dataURL.split(",", 2)[1]);
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index++)
      bytes[index] = binary.charCodeAt(index);
    const objectUrl = URL.createObjectURL(
      new Blob([bytes], { type: "image/png" }),
    );
    link.href = objectUrl;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    this.infoEl.textContent = "截图已保存";
    return dataURL;
  }

  // ─── Render loop ───────────────────────────────────────────────────

  private startLoop() {
    const animate = (time: number) => {
      if (this.disposed) return;
      this.animationId = requestAnimationFrame(animate);
      this.controls.update();
      this.renderer.render(this.scene, this.camera);
      this.labelRenderer.render(this.scene, this.camera);
      if (this.lastFrameTime > 0) {
        const dt = time - this.lastFrameTime;
        this.frameTimes.push(dt);
        if (this.frameTimes.length > 60) this.frameTimes.shift();
      }
      this.lastFrameTime = time;
      if (++this.fpsInterval >= 30) {
        this.fpsInterval = 0;
        this.updateHud();
        this.updateCompassHud();
      }
    };
    animate(0);
  }

  private updateHud() {
    const info = this.renderer.info;
    const times = this.frameTimes;
    const setMetric = (label: string, value: string) => {
      const el = this.hudEl.querySelector(`[data-metric="${label}"]`);
      if (el) el.textContent = value;
    };
    if (times.length > 0) {
      const avg = times.reduce((a, b) => a + b, 0) / times.length;
      setMetric("FPS", (1000 / avg).toFixed(0));
      setMetric("Frame", avg.toFixed(1) + "ms");
    }
    setMetric("Draw Calls", String(info.render.calls));
    setMetric("Triangles", info.render.triangles.toLocaleString());
    const heap = (performance as any).memory?.usedJSHeapSize;
    if (heap) setMetric("JS Heap", (heap / 1024 / 1024).toFixed(0) + " MB");
    this.store.setMetrics({
      fps:
        times.length > 0
          ? 1000 / (times.reduce((a, b) => a + b, 0) / times.length)
          : 0,
      frameTime:
        times.length > 0 ? times.reduce((a, b) => a + b, 0) / times.length : 0,
      drawCalls: info.render.calls,
      triangles: info.render.triangles,
      jsHeapMB: heap ? heap / 1024 / 1024 : 0,
    });
  }

  // ─── Picking with cross-view selection sync ─────────────────────────

  private canvasNdc(event: MouseEvent) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.mouse.x =
      ((event.clientX - rect.left) / Math.max(rect.width, 1)) * 2 - 1;
    this.mouse.y =
      -((event.clientY - rect.top) / Math.max(rect.height, 1)) * 2 + 1;
  }

  private pickables(): THREE.Object3D[] {
    const targets: THREE.Object3D[] = [];
    if (this.mesh?.visible) targets.push(this.mesh);
    for (const overlay of this.overlayMeshes.values()) {
      if (overlay.visible) targets.push(overlay);
    }
    return targets;
  }

  private datasetFromHit(object: THREE.Object3D): DatasetInfo | null {
    let node: THREE.Object3D | null = object;
    while (node) {
      const id = node.userData?.datasetId as string | undefined;
      if (id) return this.datasetById(id) || null;
      node = node.parent;
    }
    return this.currentDataset;
  }

  private onCanvasPointerDown = (event: PointerEvent) => {
    this.canvasPointerStart = { x: event.clientX, y: event.clientY };
    this.canvasDragged = false;
  };

  private onCanvasPointerMove = (event: PointerEvent) => {
    if (event.buttons !== 0) {
      const start = this.canvasPointerStart;
      if (
        start &&
        Math.hypot(event.clientX - start.x, event.clientY - start.y) > 4
      )
        this.canvasDragged = true;
      // Hover raycasts over the full model compete with camera interaction.
      return;
    }
    if (this.datasetLoading) return;
    this.canvasNdc(event);
    this.raycaster.setFromCamera(this.mouse, this.camera);
    const hit = this.raycaster.intersectObjects(this.pickables(), true)[0];
    if (!hit) {
      if (this.hoverCoords) {
        this.hoverCoords = null;
        this.updateReadoutHud();
      }
      return;
    }
    const local = this.hitToModelPoint(hit.point);
    this.hoverCoords = [
      local.x + this.origin[0],
      local.y + this.origin[1],
      local.z + this.origin[2],
    ];
    this.updateReadoutHud();
  };

  private onCanvasPointerLeave = () => {
    this.hoverCoords = null;
    this.updateReadoutHud();
  };

  private onCanvasDblClick = (event: MouseEvent) => {
    if (this.canvasDragged) return;
    this.canvasNdc(event);
    this.raycaster.setFromCamera(this.mouse, this.camera);
    const hit = this.raycaster.intersectObjects(this.pickables(), true)[0];
    if (!hit) return;
    const dataset = this.datasetFromHit(hit.object);
    if (dataset)
      void this.focusDataset(dataset).catch((error) => this.reportError(error));
  };

  private onCanvasClick = async (event: MouseEvent) => {
    if (this.datasetLoading || this.canvasDragged) return;
    this.canvasNdc(event);
    this.raycaster.setFromCamera(this.mouse, this.camera);
    const hit = this.raycaster.intersectObjects(this.pickables(), true)[0];
    if (!hit) return;
    const dataset = this.datasetFromHit(hit.object);
    const local = this.hitToModelPoint(hit.point);
    const realX = local.x + this.origin[0];
    const realY = local.y + this.origin[1];
    const realZ = local.z + this.origin[2];
    this.hoverCoords = [realX, realY, realZ];

    if (this.measureMode) {
      this.measurePoints.push(local.clone());
      if (this.measurePoints.length === 2) {
        const distance = this.measurePoints[0].distanceTo(
          this.measurePoints[1],
        );
        this.infoEl.textContent = `测距结果: ${distance.toFixed(
          3,
        )} | 再点击可重新测量`;
        this.measurePoints = [];
      } else {
        this.infoEl.textContent = "已选择第一个点，请选择第二个点";
      }
      this.updateReadoutHud();
      return;
    }

    if (
      dataset &&
      (isSpatialWell(dataset) || dataset.id !== this.currentDataset?.id)
    ) {
      this.infoEl.textContent = `${dataset.name} | 真实坐标: (${realX.toFixed(
        0,
      )}, ${realY.toFixed(0)}, ${realZ.toFixed(0)})`;
      this.publishSelection({
        type: this.selectionTypeFor(dataset),
        id: dataset.id,
        coordinates: [realX, realY, realZ],
      });
      return;
    }

    if (!this.mesh || !this.geometry) return;
    const primitiveIndex = hit.faceIndex ?? hit.index ?? 0;
    const primitivesPerCell = Math.max(
      1,
      (this.geometry.getIndex()?.count || 0) /
        Math.max(this.visibleCellOffsets.length, 1) /
        (this.mesh instanceof THREE.Mesh ? 3 : 1),
    );
    const visibleOffset = Math.floor(primitiveIndex / primitivesPerCell);
    const cellOffset = this.visibleCellOffsets[visibleOffset] ?? visibleOffset;
    const cellId = this.cellIds?.[cellOffset] ?? cellOffset;
    this.infoEl.textContent = `Cell ID: ${cellId} | 真实坐标: (${realX.toFixed(
      0,
    )}, ${realY.toFixed(0)}, ${realZ.toFixed(0)})`;
    const pickedDataset = this.currentDataset;
    const pickGeneration = this.loadGeneration;
    this.publishSelection({
      type:
        this.currentDataset &&
        datasetProfile(this.currentDataset).kind === "network"
          ? "segment"
          : "cell",
      datasetId: this.currentDataset?.id,
      id: String(cellId),
      coordinates: [realX, realY, realZ],
    });
    const pickRevision = this.selectionRevision;
    if (pickedDataset) {
      try {
        const details = await this.fetchJson(
          `/datasets/${encodeURIComponent(
            pickedDataset.id,
          )}/cells/${cellId}?time_step=${this.currentTimeStep}`,
        );
        if (
          this.disposed ||
          pickGeneration !== this.loadGeneration ||
          pickRevision !== this.selectionRevision
        )
          return;
        this.showDetails(
          [
            `Cell ${details.cell_id}`,
            details.ijk ? `I/J/K: ${details.ijk.join(" / ")}` : "I/J/K: —",
            details.center
              ? `中心: ${details.center
                  .map((v: number) => Number(v).toFixed(2))
                  .join(", ")}`
              : "中心: —",
            ...Object.entries(details.properties || {}).map(
              ([name, value]) =>
                `${propertyLabel(name, pickedDataset)}: ${
                  value == null || !Number.isFinite(Number(value))
                    ? "缺测"
                    : Number(value).toPrecision(6)
                }`,
            ),
          ].join("\n"),
        );
      } catch {
        // Picking remains useful even if the detail request is unavailable.
      }
    }
  };

  setOnSelection(
    cb: (sel: {
      type: string;
      id: string;
      coords?: [number, number, number];
    }) => void,
  ) {
    this.onSelectionCallback = cb;
  }

  // ─── External commands (for Command Bridge) ─────────────────────────

  private focusCell(objectId: string): boolean {
    if (!this.geometry || !this.cellIds) return false;
    const requested = Number(objectId);
    if (!Number.isInteger(requested)) return false;
    const cellOffset = this.cellIds.indexOf(requested);
    if (cellOffset < 0) return false;
    const positions = this.geometry.getAttribute(
      "position",
    ) as THREE.BufferAttribute;
    const corners = this.hexCornerPositions;
    if (corners && corners.length >= (cellOffset + 1) * 24) {
      const center = new THREE.Vector3();
      const first = cellOffset * 24;
      for (let index = 0; index < 8; index++) {
        center.x += corners[first + index * 3];
        center.y += corners[first + index * 3 + 1];
        center.z += corners[first + index * 3 + 2];
      }
      center.multiplyScalar(1 / 8);
      const radius = Math.max(this.geometry.boundingSphere?.radius || 1, 1);
      this.controls.target.copy(center);
      this.camera.position.copy(center).addScalar(radius * 0.08);
      this.controls = this.createCameraControls();
      this.infoEl.textContent = `已聚焦 Cell ID: ${requested}`;
      return true;
    }
    const vertsPerCell = this.cellIds.length
      ? Math.floor(positions.count / this.cellIds.length)
      : 0;
    const firstVertex = cellOffset * Math.min(8, Math.max(1, vertsPerCell));
    if (firstVertex + 7 >= positions.count) return false;
    const center = new THREE.Vector3();
    for (let index = firstVertex; index < firstVertex + 8; index++) {
      center.x += positions.getX(index);
      center.y += positions.getY(index);
      center.z += positions.getZ(index);
    }
    center.multiplyScalar(1 / 8);
    const radius = Math.max(this.geometry.boundingSphere?.radius || 1, 1);
    this.controls.target.copy(center);
    this.camera.position.copy(center).addScalar(radius * 0.08);
    this.controls = this.createCameraControls();
    this.infoEl.textContent = `已聚焦 Cell ID: ${requested}`;
    return true;
  }

  private async focusDatasetObject(
    objectType: "well" | "segment",
    objectId: string,
  ): Promise<boolean> {
    if (!this.manifest) return false;
    const needle = objectId.trim().toLowerCase();
    const matchesDomain = (dataset: DatasetInfo) => {
      const kind = datasetProfile(dataset).kind;
      return objectType === "well"
        ? kind === "well" || kind === "welllog"
        : kind === "network";
    };
    const candidates = this.manifest.datasets.filter((dataset) => {
      if (!matchesDomain(dataset)) return false;
      if (!needle) return true;
      const wellName =
        typeof dataset.metadata?.well_name === "string"
          ? dataset.metadata.well_name
          : "";
      return [dataset.id, dataset.name, wellName].some(
        (value) => value.toLowerCase() === needle,
      );
    });
    if (candidates.length > 1) return false;
    const dataset = candidates[0];
    if (!dataset) return false;

    if (objectType === "well" && isDepthOnlyWell(dataset)) {
      this.viewRouter.switchTo("welllog");
      if (dataset.id !== this.currentDataset?.id)
        await this.loadDataset(dataset.id);
      this.infoEl.textContent = `已打开测井: ${wellDisplayName(dataset)}`;
      return true;
    }

    if (
      objectType === "well" &&
      isSpatialWell(dataset) &&
      this.currentDataset &&
      isGridDataset(this.currentDataset)
    ) {
      await this.toggleDatasetVisibility(dataset, true, { quiet: true });
      const overlay = this.overlayMeshes.get(dataset.id);
      if (!overlay) return false;
      this.frameObject(overlay);
      this.infoEl.textContent = `已聚焦井: ${wellDisplayName(dataset)}`;
      this.publishSelection({ type: "well", id: dataset.id });
      return true;
    }

    if (dataset.id !== this.currentDataset?.id) {
      await this.loadDataset(dataset.id);
    }
    if (
      objectType === "well" &&
      this.mesh &&
      isSpatialWell(this.currentDataset || dataset)
    ) {
      this.frameObject(this.mesh);
      this.infoEl.textContent = `已聚焦井: ${objectId}`;
      return true;
    }
    if (
      !this.currentDataset ||
      !matchesDomain(this.currentDataset) ||
      !this.geometry ||
      !this.cellIds ||
      !this.baseIndices
    )
      return false;

    const positions = this.geometry.getAttribute(
      "position",
    ) as THREE.BufferAttribute;
    const points = new Set<number>();
    const requested = Number(objectId);
    if (!Number.isFinite(requested) && dataset) {
      for (let index = 0; index < positions.count; index++) points.add(index);
    } else {
      const perCell = this.baseIndices.length / this.cellIds.length;
      if (!Number.isInteger(perCell) || !Number.isFinite(requested))
        return false;
      for (let offset = 0; offset < this.cellIds.length; offset++) {
        if (this.cellIds[offset] !== requested) continue;
        const start = offset * perCell;
        for (let index = start; index < start + perCell; index++) {
          const vertex = this.baseIndices[index];
          if (vertex < positions.count) points.add(vertex);
        }
      }
    }
    if (points.size === 0) return false;
    const center = new THREE.Vector3();
    for (const vertex of points) {
      center.x += positions.getX(vertex);
      center.y += positions.getY(vertex);
      center.z += positions.getZ(vertex);
    }
    center.multiplyScalar(1 / points.size);
    const radius = Math.max(this.geometry.boundingSphere?.radius || 1, 1);
    this.controls.target.copy(center);
    this.camera.position.copy(center).addScalar(radius * 0.08);
    this.controls = this.createCameraControls();
    this.infoEl.textContent = `已聚焦 ${
      objectType === "well" ? "井" : "管段"
    }: ${objectId}`;
    return true;
  }

  private simulationRefreshGeneration = 0;

  private async refreshSimulationDataset(
    datasetId: string,
    followLatest: boolean,
  ) {
    const scope = this.lifetimeController;
    const generation = (this.simulationRefreshGeneration || 0) + 1;
    this.simulationRefreshGeneration = generation;
    const selectedId = this.currentDataset?.id;
    const isCurrent = () =>
      !this.disposed &&
      scope === this.lifetimeController &&
      !scope.signal.aborted &&
      generation === this.simulationRefreshGeneration;
    const manifest = (await this.fetchJson("/manifest")) as DatasetManifest;
    if (!isCurrent() || this.currentDataset?.id !== selectedId) return;
    const next = manifest.datasets.find((item) => item.id === datasetId);
    if (!next) throw new Error(`数据集不存在: ${datasetId}`);
    this.manifest = manifest;
    this.syncDatasetSelect();
    this.updateObjectTree();
    const previous = this.currentDataset;
    // An update for another run must not replace the model the user selected.
    if (previous && previous.id !== datasetId) return;
    const oldStep = previous?.time_steps?.find(
      (item) => item.index + 1 === this.currentTimeStep,
    );
    const targetStep = followLatest
      ? (next.time_steps?.[(next.time_steps?.length || 0) - 1]?.index ?? -1) + 1
      : oldStep
      ? (next.time_steps?.find(
          (item) => item.step_number === oldStep.step_number,
        )?.index ?? -1) + 1
      : 0;
    const sameRevision =
      previous?.metadata?.revision != null &&
      previous.metadata.revision === next.metadata?.revision;
    if (sameRevision) {
      if (targetStep !== this.currentTimeStep)
        await this.executeCommand("set-timestep", { timeStep: targetStep });
      return;
    }
    const camera = {
      position: this.camera.position.clone(),
      up: this.camera.up.clone(),
      target: this.controls.target.clone(),
      zoom: this.camera.zoom,
    };
    const property = this.currentProperty;
    const colormap = this.currentColormap;
    const filters = previous ? this.filterStateSnapshot() : null;
    const selection = this.store.getState().selected;
    await this.loadDataset(datasetId);
    if (!isCurrent() || this.currentDataset?.id !== datasetId) return;
    this.currentColormap = colormap;
    const available = new Set([
      ...Object.keys(next.files.scalars || {}),
      ...(next.time_steps || []).flatMap((item) =>
        Object.keys(item.scalars || {}),
      ),
    ]);
    if (available.has(property)) this.currentProperty = property;
    const select = this.sidebar.querySelector(
      '[id="vis-property"]',
    ) as HTMLSelectElement | null;
    if (select) select.value = this.currentProperty;
    await this.executeCommand("set-timestep", { timeStep: targetStep });
    if (!isCurrent() || this.currentDataset?.id !== datasetId) return;
    if (filters) {
      this.restoreFilterSnapshot(filters);
      this.lastFilterState = filters;
      this.applyFilters();
    }
    if (previous) {
      this.camera.position.copy(camera.position);
      this.camera.up.copy(camera.up);
      this.camera.zoom = camera.zoom;
      this.camera.updateProjectionMatrix();
      this.controls.target.copy(camera.target);
      this.controls = this.createCameraControls();
      this.store.setSelection(selection);
    }
    return {
      datasetId,
      revision: next.metadata?.revision,
      timeStep: targetStep,
    };
  }

  async executeCommand(
    command: string,
    args: Record<string, any>,
  ): Promise<any> {
    const scope = this.lifetimeController;
    await this.ready;
    if (scope !== this.lifetimeController)
      throw new DOMException("可视化作用域已变化", "AbortError");
    if (this.disposed) throw new Error("可视化引擎已关闭");
    switch (command) {
      case "refresh-dataset":
        return this.refreshSimulationDataset(
          String(args.datasetId || this.currentDataset?.id || ""),
          args.followLatest === true,
        );
      case "open":
        if (args.datasetId) {
          if (
            !this.manifest?.datasets.some(
              (dataset) => dataset.id === args.datasetId,
            )
          ) {
            throw new Error(`数据集不存在: ${args.datasetId}`);
          }
          await this.loadDataset(args.datasetId);
        }
        break;
      case "set-property":
        if (args.datasetId && args.datasetId !== this.currentDataset?.id) {
          await this.loadDataset(args.datasetId);
        }
        if (args.property) {
          const propSelect = this.sidebar.querySelector(
            '[id="vis-property"]',
          ) as HTMLSelectElement;
          const exists = propSelect
            ? Array.from(propSelect.options).some(
                (option) => option.value === args.property,
              )
            : false;
          if (!exists) {
            this.infoEl.textContent = `属性不存在: ${args.property}`;
            throw new Error(`属性不存在: ${args.property}`);
          }
          this.currentProperty = args.property;
          propSelect.value = args.property;
          await this.reloadPropertyColors();
        }
        break;
      case "set-timestep":
        if (args.timeStep !== undefined) {
          const tsSelect = this.sidebar.querySelector(
            '[id="vis-timestep"]',
          ) as HTMLSelectElement;
          const value = String(args.timeStep);
          if (
            !tsSelect ||
            !Array.from(tsSelect.options).some(
              (option) => option.value === value,
            )
          ) {
            this.infoEl.textContent = `时间步不存在: ${args.timeStep}`;
            throw new Error(`时间步不存在: ${args.timeStep}`);
          }
          this.currentTimeStep = Number(args.timeStep);
          this.store.setTimeStep(this.currentTimeStep);
          tsSelect.value = value;
          await this.reloadPropertyColors();
        }
        break;
      case "set-colormap": {
        const colormapSelect = this.sidebar.querySelector(
          '[id="vis-colormap"]',
        ) as HTMLSelectElement | null;
        const name = String(args.colormap || "");
        if (
          !colormapSelect ||
          !Array.from(colormapSelect.options).some(
            (option) => option.value === name,
          )
        ) {
          this.infoEl.textContent = `色图不存在: ${name}`;
          throw new Error(`色图不存在: ${name}`);
        }
        this.currentColormap = name;
        colormapSelect.value = name;
        await this.reloadPropertyColors();
        break;
      }
      case "set-opacity": {
        const opacity = Number(args.opacity);
        if (!Number.isFinite(opacity)) break;
        this.applyOpacity(
          Math.max(0.1, Math.min(1, opacity > 1 ? opacity / 100 : opacity)),
        );
        break;
      }
      case "set-wireframe": {
        this.wireframe = Boolean(args.enabled);
        this.applyWireframeMode();
        break;
      }
      case "set-view":
        if (
          ViewRouter.VIEWS.includes(String(args.view || "reservoir") as any)
        ) {
          this.viewRouter.switchTo(String(args.view || "reservoir") as any);
        } else {
          throw new Error(`视图不存在: ${String(args.view || "")}`);
        }
        break;
      case "set-filter": {
        if (args.datasetId && args.datasetId !== this.currentDataset?.id) {
          await this.loadDataset(args.datasetId);
        }
        const propSelect = this.sidebar.querySelector(
          '[id="vis-property"]',
        ) as HTMLSelectElement;
        if (
          args.property &&
          propSelect &&
          Array.from(propSelect.options).some(
            (option) => option.value === args.property,
          )
        ) {
          this.currentProperty = args.property;
          propSelect.value = args.property;
          await this.reloadPropertyColors();
        }
        const values: Record<string, string | undefined> = {
          "#vis-filter-i": args.i,
          "#vis-filter-j": args.j,
          "#vis-filter-k": args.k,
          "#vis-filter-prop-min":
            args.propertyMin == null ? "" : String(args.propertyMin),
          "#vis-filter-prop-max":
            args.propertyMax == null ? "" : String(args.propertyMax),
        };
        for (const [selector, value] of Object.entries(values)) {
          const input = this.sidebar.querySelector(
            selector,
          ) as HTMLInputElement;
          if (input && value !== undefined) input.value = value;
        }
        this.filterBounds =
          Array.isArray(args.bounds) && args.bounds.length === 6
            ? (args.bounds as [number, number, number, number, number, number])
            : null;
        this.applyFilters();
        break;
      }
      case "show-report":
        this.showDetails(
          [
            args.title || "油气可视化分析报告",
            `数据集: ${args.dataset || args.dataset_id || "—"}`,
            `属性: ${args.property || "—"}`,
            ...Object.entries(args.stats || {}).map(
              ([name, value]) =>
                `${name}: ${
                  value == null ? "—" : Number(value).toPrecision(6)
                }`,
            ),
          ].join("\n"),
        );
        break;
      case "focus":
        let focused = false;
        if (args.objectType === "cell") {
          focused = this.focusCell(String(args.objectId));
        } else if (
          args.objectType === "well" ||
          args.objectType === "segment"
        ) {
          focused = await this.focusDatasetObject(
            args.objectType,
            String(args.objectId),
          );
        }
        if (!focused) {
          this.infoEl.textContent = `无法聚焦 ${args.objectType || "object"}: ${
            args.objectId || ""
          }`;
          throw new Error(
            `无法聚焦 ${args.objectType || "object"}: ${args.objectId || ""}`,
          );
        }
        break;
      case "create-intersection": {
        const datasetId = args.datasetId || this.currentDataset?.id;
        if (!datasetId) break;
        const response = await this.request(
          `${this.apiBase}/datasets/${encodeURIComponent(
            datasetId,
          )}/intersections`,
          {
            method: "POST",
            headers: {
              ...this.authHeaders(),
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              polyline_x: args.polyline_x,
              polyline_y: args.polyline_y,
              z_min: args.z_min,
              z_max: args.z_max,
              name: args.name,
              property: args.property || this.currentProperty,
              time_step: args.timeStep ?? this.currentTimeStep,
            }),
          },
        );
        if (!response.ok) {
          this.infoEl.textContent = `剖面生成失败: HTTP ${response.status}`;
          throw new Error(`剖面生成失败: HTTP ${response.status}`);
        }
        const result = await response.json();
        this.manifest = await this.fetchJson("/manifest");
        this.updateObjectTree();
        this.infoEl.textContent = `剖面已生成: ${
          result.name || args.name || "section"
        }`;
        if (result.id) await this.loadDataset(result.id);
        this.viewRouter.switchTo("intersection");
        break;
      }
      case "create-well-section": {
        const datasetId = args.datasetId || this.currentDataset?.id;
        if (!datasetId) break;
        const response = await this.request(
          `${this.apiBase}/datasets/${encodeURIComponent(
            datasetId,
          )}/well-sections`,
          {
            method: "POST",
            headers: {
              ...this.authHeaders(),
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              well_dataset_id: args.wellDatasetId,
              offset: args.offset ?? 50,
              name: args.name,
              property: args.property || this.currentProperty,
              time_step: args.timeStep ?? this.currentTimeStep,
            }),
          },
        );
        if (!response.ok)
          throw new Error(`井剖面生成失败: HTTP ${response.status}`);
        const wellResult = await response.json();
        this.manifest = await this.fetchJson("/manifest");
        this.updateObjectTree();
        if (wellResult.id) await this.loadDataset(wellResult.id);
        this.viewRouter.switchTo("intersection");
        break;
      }
      case "create-slice": {
        const datasetId = args.datasetId || this.currentDataset?.id;
        if (!datasetId) break;
        const response = await this.request(
          `${this.apiBase}/datasets/${encodeURIComponent(datasetId)}/slices`,
          {
            method: "POST",
            headers: {
              ...this.authHeaders(),
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              axis: args.axis || "k",
              index: args.index,
              name: args.name,
              property: args.property || this.currentProperty,
              time_step: args.timeStep ?? this.currentTimeStep,
            }),
          },
        );
        if (!response.ok)
          throw new Error(`切片生成失败: HTTP ${response.status}`);
        const sliceResult = await response.json();
        this.manifest = await this.fetchJson("/manifest");
        this.updateObjectTree();
        if (sliceResult.id) await this.loadDataset(sliceResult.id);
        this.viewRouter.switchTo("intersection");
        break;
      }
      case "capture":
        return this.captureScreenshot();
      case "benchmark":
        return this.runBenchmark();
      default:
        throw new Error(`未知命令: ${command}`);
    }
    return { ok: true, command, datasetId: this.currentDataset?.id || null };
  }

  private applyResponsiveChrome() {
    const width = this.container.clientWidth;
    if (width <= 0) return;
    const tier =
      this.options.compact || width < 760
        ? "small"
        : width < 1100
        ? "medium"
        : "large";
    if (tier === this.responsiveTier) return;
    this.responsiveTier = tier;
    const defaults = responsiveChromeState(this.options.compact ? 600 : width);
    const treeButton =
      this.objectTree.querySelector<HTMLButtonElement>("button");
    const inspectorButton =
      this.sidebar.querySelector<HTMLButtonElement>("button");
    if (treeButton && this.objectTreeCollapsed !== defaults.treeCollapsed)
      this.toggleObjectTree(treeButton);
    if (
      inspectorButton &&
      this.sidebarCollapsed !== defaults.inspectorCollapsed
    )
      this.toggleSidebar(inspectorButton);
  }

  private onResize = () => {
    if (this.disposed) return;
    this.applyResponsiveChrome();
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    if (w <= 0 || h <= 0) return;
    this.renderer.setSize(w, h);
    this.labelRenderer.setSize(w, h);
    this.applyCameraProjection();
    this.updatePanelOffsets();
  };

  private applyWireframeMode() {
    this.currentObject?.setWireframe(this.wireframe);
  }

  // ─── Dispose ──────────────────────────────────────────────────────

  private disposeSceneResources() {
    disposeObjectResources(this.scene);
  }

  private disposeCurrentMesh() {
    this.currentObject?.dispose();
    this.currentObject = null;
    this.mesh = null;
    this.geometry = null;
    this.cellIds = null;
    this.baseIndices = null;
    this.currentScalarValues = null;
    this.cellCenters = null;
    this.visibleCellOffsets = [];
    this.hexCornerPositions = null;
    this.renderer.renderLists.dispose();
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.catalogGeneration++;
    this.loadGeneration++;
    this.lifetimeController.abort();
    this.resizeObserver?.disconnect();
    this.cancelBenchmark?.();
    this.commandBridge.dispose();
    if (this.timestepTimer !== null) {
      window.clearInterval(this.timestepTimer);
      this.timestepTimer = null;
    }
    if (this.sliceTimer !== null) {
      window.clearInterval(this.sliceTimer);
      this.sliceTimer = null;
    }
    if (this.animationId !== null) cancelAnimationFrame(this.animationId);
    if (this.abortController) this.abortController.abort();
    this.renderer.domElement.removeEventListener("click", this.onCanvasClick);
    this.renderer.domElement.removeEventListener(
      "pointerdown",
      this.onCanvasPointerDown,
    );
    this.renderer.domElement.removeEventListener(
      "pointermove",
      this.onCanvasPointerMove,
    );
    this.renderer.domElement.removeEventListener(
      "pointerleave",
      this.onCanvasPointerLeave,
    );
    this.renderer.domElement.removeEventListener(
      "dblclick",
      this.onCanvasDblClick,
    );
    this.renderer.domElement.removeEventListener(
      "contextmenu",
      this.onCanvasContextMenu,
    );
    this.wellMapCanvas?.removeEventListener("click", this.onWellMapClick);
    this.container.removeEventListener("keydown", this.onViewerKeyDown);
    this.dropUnbind?.();
    this.dropUnbind = null;
    closeContextMenu(this.container);
    this.closeWorkspacePicker?.();
    this.closeWorkspacePicker = null;
    this.storeUnsubscribe?.();
    window.removeEventListener("resize", this.onResize);
    this.workerManager.dispose();
    this.disposeCurrentMesh();
    this.clearOverlays();
    this.disposeSceneResources();
    this.controls.dispose();
    this.renderer.dispose();
    while (this.container.firstChild) {
      this.container.removeChild(this.container.firstChild);
    }
    console.info("[oilgas-vis] Viewer disposed");
  }

  update(options: Partial<ViewerMountOptions>) {
    if (this.disposed) return;
    const previousPersistenceKey = viewerPersistenceKey(this.options, "scene");
    const scopeChanged =
      (options.apiBase !== undefined && options.apiBase !== this.apiBase) ||
      (Object.prototype.hasOwnProperty.call(options, "authToken") &&
        options.authToken !== this.authToken) ||
      (options.headers !== undefined &&
        JSON.stringify(options.headers) !==
          JSON.stringify(this.options.headers)) ||
      (options.request !== undefined &&
        options.request !== this.options.request);
    this.options = { ...this.options, ...options };
    if (
      scopeChanged ||
      previousPersistenceKey !== viewerPersistenceKey(this.options, "scene")
    ) {
      this.restoringScene = false;
    }
    this.authToken = this.options.authToken;
    this.apiBase = this.options.apiBase;
    this.api.update(options);
    if (scopeChanged) this.commandBridge.update(options);
    if (this.options.enableCommands) this.commandBridge.start();
    else this.commandBridge.dispose();
    this.applyResponsiveChrome();
    if (scopeChanged) {
      this.cancelBenchmark?.();
      closeContextMenu(this.container);
      this.closeWorkspacePicker?.();
      this.closeWorkspacePicker = null;
      this.lifetimeController.abort();
      this.lifetimeController = new AbortController();
      this.importBusy = false;
      this.clearSceneForEmptyCatalog();
      this.manifest = null;
      this.store.reset();
      this.ready = this.init();
      void this.ready.catch((error) => this.reportError(error));
    } else if (
      options.initialDatasetId &&
      options.initialDatasetId !== this.currentDataset?.id
    ) {
      void this.executeCommand("open", {
        datasetId: options.initialDatasetId,
      }).catch((error) => this.reportError(error));
    }
  }
}
