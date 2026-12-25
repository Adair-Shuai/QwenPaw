using System;
using System.Collections.Generic;
using System.Linq;
using Slb.Ocean.Basics;
using Slb.Ocean.Core;
using Slb.Ocean.Geometry;
using Slb.Ocean.Petrel;
using Slb.Ocean.Petrel.DomainObject;
using Slb.Ocean.Petrel.DomainObject.PillarGrid;
using Slb.Ocean.Petrel.DomainObject.Seismic;
using Slb.Ocean.Petrel.DomainObject.SeismicGeobody;
using Slb.Ocean.Petrel.DomainObject.Shapes;
using Slb.Ocean.Petrel.DomainObject.Well;
using AnalysisRoot = Slb.Ocean.Petrel.DomainObject.Analysis.AnalysisRoot;
using Collection = Slb.Ocean.Petrel.DomainObject.Collection;
using SimulationRoot = Slb.Ocean.Petrel.DomainObject.Simulation.SimulationRoot;

namespace UGSci.PetrelBridge
{
    internal static partial class Operations
    {
        // Only plain identifiers survive a call. Never retain an Ocean object or
        // infer ownership merely from matching display names or folder names.
        private static GeoImportHistory geologyHistory = new GeoImportHistory();

        private sealed class SceneObject
        {
            internal string Kind, Name;
            internal object Value;
            internal GeoIdentity Identity;
            internal string Id { get { return Identity.Id; } }
        }

        // A survey and the project root can expose the same collection. Use
        // permanent IDs only for deduplicating these overlapping inventory
        // views. Never discard unidentified data or relax Register below.
        internal sealed class GeoInventory
        {
            private readonly HashSet<string> seen = new HashSet<string>(StringComparer.Ordinal);

            internal bool Include(Droid id)
            {
                return Object.ReferenceEquals(id, null) || id.IsEmpty || seen.Add(id.ToString());
            }

            internal int Count(IEnumerable<IIdentifiable> data)
            {
                return data.Count(item => Include(item.Droid));
            }

            internal static IEnumerable<T> Unique<T>(IEnumerable<T> items) where T : IIdentifiable
            {
                var inventory = new GeoInventory();
                foreach (var item in items)
                    if (inventory.Include(item.Droid)) yield return item;
            }

            internal bool IncludeModel(bool pillarGrid, Droid id, ISet<string> registeredGrids)
            {
                if (pillarGrid && !Object.ReferenceEquals(id, null) && !id.IsEmpty &&
                    registeredGrids.Contains(id.ToString())) return false;
                return Include(id);
            }

            // Well Tops can contain stratigraphic definitions before any
            // picks exist. Interfaces can overlap the horizon/fault views.
            internal static bool HasStratigraphy(int interfaces, int horizons, int faults, int zones)
            {
                return interfaces != 0 || horizons != 0 || faults != 0 || zones != 0;
            }

            // Each counted kind belongs to exactly one TSV stage. Apply the
            // bound to the imported objects only, never to default children.
            internal static void CheckObjectCount(string kind, int count)
            {
                if (count > GeoBatch.MaxObjects)
                    throw new BridgeException("GEOLOGY_TEST_PROJECT_REQUIRED",
                        kind + " inventory contains at least " + count + " objects, exceeding the " +
                        GeoBatch.MaxObjects + " object limit for a single import stage.", kind);
            }

            internal static int CountValue(string kind, int count)
            {
                if (count < 0)
                    throw new BridgeException("GEOLOGY_INVENTORY_UNAVAILABLE",
                        "Ocean returned an invalid inventory count for " + kind + ".", kind);
                return count;
            }

            // An observed data set may exist without a borehole and an
            // aquifer or volume calculation without an enumerated case.
            // Count concrete records, not the presence of root containers.
            internal static void IndependentData(IDictionary<string, int> counts, int observedSets,
                int wellIntersections, int aquifers, int volumes)
            {
                counts["OBSERVED_DATA_SET"] = CountValue("OBSERVED_DATA_SET", observedSets);
                counts["WELL_INTERSECTION"] = CountValue("WELL_INTERSECTION", wellIntersections);
                counts["AQUIFER"] = CountValue("AQUIFER", aquifers);
                counts["VOLUME_CALCULATION"] = CountValue("VOLUME_CALCULATION", volumes);
            }

            // Persist the actual post-commit cardinalities. A default child
            // created by Ocean is allowed; a later addition is not. No values,
            // record arrays, or lazily created collections are requested.
            internal static string ChildCounts(params int[] counts)
            {
                return String.Join("/", counts.Select(value => CountValue("children", value)
                    .ToString(System.Globalization.CultureInfo.InvariantCulture)));
            }
        }

        internal static void RequireStableRead(IDictionary<string, int> before, IDictionary<string, int> after,
            IEnumerable<GeoIdentity> initial, IEnumerable<GeoIdentity> final, GeoReference reference, GeoReference current)
        {
            if (reference.Signature != current.Signature)
                throw new BridgeException("GEOLOGY_REFERENCE_CHANGED", "Units or CRS changed during readback.", "project");
            foreach (var pair in before)
            {
                int n;
                if (!after.TryGetValue(pair.Key, out n) || n != pair.Value)
                    throw new BridgeException("GEOLOGY_READ_CHANGED", "Inventory count changed for " + pair.Key, pair.Key);
            }
            if (before.Count != after.Count)
                throw new BridgeException("GEOLOGY_READ_CHANGED", "Inventory categories changed during readback.", "project");
            if (!new HashSet<string>(initial.Select(x => x.Key), StringComparer.Ordinal).SetEquals(final.Select(x => x.Key)))
                throw new BridgeException("GEOLOGY_READ_CHANGED", "Object IDs, names or child objects changed during readback.", "project");
        }

        private sealed partial class GeoScene
        {
            internal readonly List<SceneObject> Objects = new List<SceneObject>();
            internal readonly Dictionary<string, int> Counts = new Dictionary<string, int>();
            internal readonly bool Unnamed, Writable, NameBlank, Dirty;
            internal readonly int? WorkflowCount;
            internal readonly GeoReference Reference;
            internal bool SameReference { get { return geologyHistory.SameReference(Reference); } }
            // Raw pick/stratigraphy totals are reported independently. Their
            // collection owns all descendants as one immutable stage identity.
            internal int Total { get { return checked(Counts.Values.Sum() - Counts["MARKER"] -
                Counts["STRATIGRAPHY_COLLECTIONS"] - Counts["WELL_LOG"]); } }
            internal readonly HashSet<string> TopNames = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            internal GeoFaultFolders FaultFolders { get; private set; }
            internal IEnumerable<GeoIdentity> Identities { get { return Objects.Select(x => x.Identity); } }
            private readonly HashSet<string> droids = new HashSet<string>();
            private int wellIntersections;

            private string Register(string id, string target)
            {
                if (!droids.Add(id))
                    throw new BridgeException("GEOLOGY_DUPLICATE_ID", "Repeated permanent Ocean object ID.", target);
                return id;
            }

            private void Add<T>(string kind, IEnumerable<T> objects, Func<T, string> name, Func<T, Droid> id,
                Func<T, string> children = null)
            {
                Counts[kind] = 0;
                foreach (var obj in objects)
                {
                    Counts[kind]++;
                    GeoInventory.CheckObjectCount(kind, Counts[kind]);
                    string label = name(obj);
                    var identity = new GeoIdentity(kind, label, id(obj),
                        children != null && Unnamed && Writable ? children(obj) : "");
                    Register(identity.Id, label);
                    Objects.Add(new SceneObject { Kind = kind, Name = label, Identity = identity, Value = obj });
                }
            }

            private IEnumerable<Borehole> SurveyWells(WellRoot root)
            {
                if (!root.HasBoreholeCollection) yield break;
                foreach (var folder in Tree(new[] { root.BoreholeCollection }, c => c.BoreholeCollections))
                {
                    // Visit even folders that have no wells. Do not enumerate
                    // intersection geometry or walk the well tree a second time.
                    wellIntersections = checked(wellIntersections +
                        GeoInventory.CountValue("WELL_INTERSECTION", folder.GeneralIntersectionCount));
                    foreach (var well in folder) yield return well;
                }
            }

            private static string LineChildren(PolylineSet line)
            {
                var properties = line.PropertyCollection;
                if (Object.ReferenceEquals(properties, null) || Object.Equals(properties, PolylinePropertyCollection.NullObject))
                    return GeoInventory.ChildCounts(0, 0);
                return GeoInventory.ChildCounts(properties.PropertyCount, properties.DictionaryPropertyCount);
            }

            private string WellChildren(Borehole well)
            {
                var logs = well.Logs;
                var group = well.Trajectory.TrajectoryCollection;
                var survey = group.DefinitiveSurvey as ExplicitTrajectory;
                string id = survey == null ? "" : Register(GeoIdentity.PermanentId(survey.Droid, well.Name), well.Name);
                var active = group.WorkingTrajectory as IIdentifiable;
                string working = active == null ? "" : Convert.ToString(active.Droid);
                // Ordinary WellLogs are independently counted and identified
                // by version. Their creation must not invalidate the survey.
                return String.Join("/", id, working, group.TrajectoryCount,
                    logs.DictionaryWellLogCount, logs.PointWellLogCount, logs.CheckShotCount,
                    logs.MultitraceWellLogCount, logs.CommentWellLogCount, logs.BitmapWellLogCount,
                    GeoInventory.ChildCounts(logs.BoreholeSeismogramCount, logs.WellLogTimeSeriesCount,
                        logs.DictionaryWellLogTimeSeriesCount, well.ReferenceLevelsCount,
                        well.LateralBoreholeCount, well.ObservedDataSetCount));
            }

            private string GridChildren(Grid grid)
            {
                var keys = grid.Properties.Select(p =>
                    Register(GeoIdentity.PermanentId(p.Droid, p.Name), p.Name) + "/" + p.Name)
                    .Concat(grid.DictionaryProperties.Select(p =>
                        Register(GeoIdentity.PermanentId(p.Droid, p.Name), p.Name) + "/" + p.Name));
                return GeoInventory.ChildCounts(grid.ContactSetCount, grid.LocalGridSetCount,
                    grid.FractureNetworkCount, grid.GeneralIntersectionCount) + "\n" +
                    String.Join("\n", keys.OrderBy(key => key, StringComparer.Ordinal));
            }

            private static int OtherInputs(Collection c, GeoInventory data)
            {
                return data.Count(c.Functions) + data.Count(c.GeoReferencedImages) +
                    data.Count(c.CorrelationData2Ds) + data.Count(c.GeneralIntersections);
            }

            private int OtherModels(Project p)
            {
                var grids = new HashSet<string>(Objects.Where(x => x.Kind == "GRID").Select(x => x.Id),
                    StringComparer.Ordinal);
                var models = new GeoInventory();
                return p.ModelCollections.SelectMany(c => c.Models).Count(model => {
                    var identifiable = model as IIdentifiable;
                    return models.IncludeModel(model is Grid,
                        identifiable == null ? null : identifiable.Droid, grids);
                });
            }

            private void InspectSeismic(SeismicRoot root, GeoInventory data)
            {
                var patches = Tree(root.FaultPatchSetCollections, c => c.FaultPatchSetCollections);
                int interpretation = data.Count(root.FaultPatchSets) +
                    data.Count(patches.SelectMany(c => c.FaultPatchSets));
                var top = root.InterpretationCollections.ToArray();
                var direct = new HashSet<string>(top.Select(c => GeoIdentity.PermanentId(c.Droid, c.Name)),
                    StringComparer.Ordinal);
                var interpretations = Tree(top, c => c.InterpretationCollections);
                var faults = new List<FaultInterpretation>();
                string projectId = null;
                int seismic = 0;
                if (root.HasSeismicProject)
                {
                    var sp = root.SeismicProject;
                    projectId = GeoIdentity.PermanentId(sp.Droid, "SeismicProject");
                    interpretations = interpretations.Concat(sp.AllInterpretationCollections);
                    var surveys = GeoInventory.Unique(Tree(sp.SurveyCollections, c => c.SurveyCollections)).ToList();
                    var roots = sp.SeismicCollections.Concat(surveys.SelectMany(c => c.SeismicCollections));
                    var volumes = GeoInventory.Unique(Tree(roots, c => c.SeismicCollections)).ToList();
                    var cubes = Tree(volumes.SelectMany(c => c.SeismicCubes), c => c.SeismicCubes);
                    var lines = Tree(volumes.SelectMany(c => c.SeismicLine2DCollections), c => c.SeismicLine2DCollections);
                    seismic = data.Count(sp.Wavelets) + data.Count(cubes) +
                        surveys.Sum(c => data.Count(c.PointSets) + data.Count(c.PolylineSets)) +
                        volumes.Sum(c => data.Count(c.PointSets) + data.Count(c.PolylineSets) + data.Count(c.Wavelets)) +
                        GeoInventory.Unique(lines).Sum(c => data.Count(c));
                }
                FaultFolders = new GeoFaultFolders(projectId);
                foreach (var c in GeoInventory.Unique(interpretations))
                {
                    string id = GeoIdentity.PermanentId(c.Droid, c.Name);
                    FaultFolders.Add(id, c.Name, direct.Contains(id));
                    foreach (var fault in c.FaultInterpretations)
                    {
                        GeoInventory.CheckObjectCount("FAULT", faults.Count + 1);
                        faults.Add(fault);
                    }
                    // FaultInterpretations are now full, individually owned
                    // scene objects; never count them again as other data.
                    interpretation += data.Count(c.MultiZInterpretations) +
                        data.Count(c.HorizonInterpretations) + data.Count(c.PointSets) + data.Count(c.PolylineSets) +
                        data.Count(c.StructuredSurfaces) + data.Count(c.RegularHeightFieldSurfaces) +
                        data.Count(c.Functions) + data.Count(c.CorrelationData2Ds);
                    foreach (var folder in Tree(c.Collections, f => f.Collections))
                        interpretation += OtherInputs(folder, data) + data.Count(folder.PointSets) +
                            data.Count(folder.PolylineSets) + data.Count(folder.Surfaces) + data.Count(folder.Wavelets);
                }
                Add("FAULT", faults, f => f.Name, f => f.Droid, FaultChildren);
                Counts["SEISMIC"] = seismic;
                Counts["INTERPRETATION"] = interpretation;
            }

            internal GeoScene()
            {
                Project p = Current();
                Unnamed = UnnamedWorkspace(workspace, p.Name);
                NameBlank = String.IsNullOrWhiteSpace(p.Name);
                Writable = p.IsWritable;
                try { Dirty = PetrelProject.IsProjectDirty(p); }
                catch (Exception e)
                {
                    throw new BridgeException("GEOLOGY_INVENTORY_UNAVAILABLE",
                        "Cannot read IsProjectDirty (" + e.GetType().Name + ").", "dirty");
                }
                Reference = GeoReference.Read(p);
                var folders = Tree(p.Collections, c => c.Collections).ToList();
                var wellRoot = WellRoot.Get(p);
                Add("SURFACE", Surfaces(), s => s.Name, s => s.Droid,
                    s => GeoInventory.ChildCounts(s.PropertyCount, s.DictionaryPropertyCount));
                Add("LINE", Polylines(), s => s.Name, s => s.Droid, LineChildren);
                Add("POINTS", p.PointSets.Concat(folders.SelectMany(c => c.PointSets)), s => s.Name, s => s.Droid,
                    s => GeoInventory.ChildCounts(s.PropertyCount, s.DictionaryPropertyCount));
                Add("WELL", SurveyWells(wellRoot), s => s.Name, s => s.Droid, WellChildren);
                InspectLogs(wellRoot);
                Add("GRID", Grids(), s => s.Name, s => s.Droid, GridChildren);
                Counts["CASE"] = Cases().Count();
                var simulation = SimulationRoot.Get(p);
                GeoInventory.IndependentData(Counts, wellRoot.Observed.ObservedDataSetCount, wellIntersections,
                    simulation.AquiferCount, simulation.VolumeCalculationCount);
                // Blank templates may include workflows. Report their count
                // separately from data ownership, without invoking a workflow.
                try { WorkflowCount = Workflows().Count(); }
                catch (Exception) { WorkflowCount = null; }
                var data = new GeoInventory();
                var analysis = AnalysisRoot.Get(p);
                Counts["WAVELET"] = data.Count(p.Wavelets) + data.Count(folders.SelectMany(c => c.Wavelets));
                Counts["OTHER_INPUT"] = data.Count(p.GeneralIntersections) + data.Count(analysis.Functions) +
                    data.Count(analysis.CorrelationData2Ds) + folders.Sum(c => OtherInputs(c, data));
                Counts["OTHER_MODELS"] = OtherModels(p);
                var markers = GeoInventory.Unique(wellRoot.MarkerCollections).ToList();
                Counts["MARKER"] = markers.Sum(c => c.MarkerCount);
                Counts["STRATIGRAPHY_COLLECTIONS"] = markers.Count(c => GeoInventory.HasStratigraphy(
                    c.InterfaceCount, c.AllHorizonCount, c.FaultCount, c.ZoneCount));
                foreach (var markerCollection in markers) TopNames.Add(markerCollection.Name);
                Add("TOPS", markers.Where(c => c.MarkerCount != 0 || GeoInventory.HasStratigraphy(
                    c.InterfaceCount, c.AllHorizonCount, c.FaultCount, c.ZoneCount)), c => c.Name, c => c.Droid, TopsChildren);
                InspectSeismic(SeismicRoot.Get(p), data);
                var geo = GeobodyRoot.Get(p);
                Counts["GEOBODY"] = geo.HasGeobodyCollection ? data.Count(geo.GeobodyCollection.Geobodies) : 0;
            }

            internal bool Owned()
            {
                return Reference.Metric && SameReference && geologyHistory.SameFolders(FaultFolders) &&
                    geologyHistory.Owns(Unnamed, Total, Identities);
            }

            internal GeoScene Resample(string session)
            {
                if (ProjectToken() != session)
                    throw new BridgeException("PROJECT_MISMATCH", "The active project changed during readback.", "project");
                var after = new GeoScene();
                if (ProjectToken() != session)
                    throw new BridgeException("PROJECT_MISMATCH", "The active project changed during inventory.", "project");
                string changed = Dirty != after.Dirty ? "dirty" : Writable != after.Writable ? "writable" :
                    NameBlank != after.NameBlank || Unnamed != after.Unnamed ? "unnamed" :
                    WorkflowCount != after.WorkflowCount ? "workflow_count" :
                    !FaultFolders.Matches(after.FaultFolders) ? "interpretation_folders" : null;
                if (changed != null)
                    throw new BridgeException("GEOLOGY_READ_CHANGED", "Project state changed during readback: " + changed, changed);
                RequireStableRead(Counts, after.Counts, Identities, after.Identities, Reference, after.Reference);
                return after;
            }

            internal string Summary { get { return String.Join(", ", Counts.Select(c => c.Key + "=" + c.Value)); } }

            internal SceneObject Find(GeoItem item)
            {
                var matches = Objects.Where(x => x.Kind == item.Kind &&
                    String.Equals(x.Name, item.Name, StringComparison.OrdinalIgnoreCase)).Take(2).ToArray();
                if (matches.Length > 1) throw Conflict(item.Name);
                return matches.FirstOrDefault();
            }
        }

        private static GeoScene InspectGeology()
        {
            string current = ProjectToken();
            if (String.IsNullOrEmpty(current)) throw new BridgeException("NO_PROJECT", "Open a blank test project.", "project");
            geologyHistory = geologyHistory.ForSession(current);
            RequireGeologyWorkspace(workspace);
            return new GeoScene();
        }

        internal static void RequireGeologyWorkspace(WorkspaceState state)
        {
            if (state == WorkspaceState.Unknown)
                throw new BridgeException("PROJECT_NOT_READY", "The project identity is unavailable.", "project");
            if (state == WorkspaceState.Closed)
                throw new BridgeException("PROJECT_CLOSED", "The project is closed.", "project");
        }

        internal static bool CanReadGeoContent(bool unnamed, bool writable, bool owned)
        {
            return unnamed && writable && owned;
        }

        private static BridgeException ImportBlocker(GeoBatch batch, GeoScene before, bool reread)
        {
            if (!before.Unnamed)
                return new BridgeException("GEOLOGY_TEST_PROJECT_REQUIRED",
                    "The test project must have no name and no saved project file. " + before.Summary, "project");
            if (!before.Writable)
                return new BridgeException("PROJECT_READ_ONLY", "The active project is read-only.", "project");
            if (before.Reference.Status == "unavailable")
                return new BridgeException("GEOLOGY_CRS_UNAVAILABLE", before.Reference.Note, before.Reference.Unavailable);
            if (!before.Reference.Metric)
                return new BridgeException("GEOLOGY_UNITS_MISMATCH",
                    "Expected metres for Ocean XYZ/MD and any specified CRS units. Actual: " + before.Reference.Units +
                    ", CRS XY=" + before.Reference.NativeXY + ", Z=" + before.Reference.NativeZ, "project");
            if (!before.SameReference)
                return new BridgeException("GEOLOGY_REFERENCE_CHANGED",
                    "The project's CRS or units changed since the first import.", "project");
            if (batch.Stage == "Faults" && before.FaultFolders.HasName(batch.Name))
            {
                if (geologyHistory.Imported(batch) && !geologyHistory.SameFaultSource(batch))
                    return new BridgeException("GEOLOGY_FAULTS_PREREQUISITES",
                        "Recheck against the exact original Map file, SHA-256 and export group.", batch.Name);
                return Conflict(batch.Name);
            }
            if (!before.Owned())
                return new BridgeException("GEOLOGY_TEST_PROJECT_REQUIRED",
                    "Only an unnamed, initially empty test project with this session's own additions is allowed. " +
                    before.Summary, "project");
            var initial = geologyHistory.InitialIssue(before.Dirty);
            if (initial != null) return initial;
            if (!geologyHistory.SameGroup(batch))
                return new BridgeException("GEOLOGY_BATCH_MISMATCH",
                    "Use Map, Wells and Grid from one export group or a new blank project.", batch.Name);
            if (geologyHistory.Imported(batch))
                return new BridgeException("NAME_CONFLICT", "This stage was already imported. Verify its receipt.", batch.Name);
            foreach (var item in batch.Items)
                if (before.Find(item) != null || (item.Kind == "TOPS" && before.TopNames.Contains(item.Name)))
                    return Conflict(item.Name);
            if (batch.Stage == "Tops" && !geologyHistory.CanAddTops(batch))
                return new BridgeException("GEOLOGY_TOPS_PREREQUISITES",
                    "Verify Map, Wells and Grid in this session and group. The Wells digest and any Logs observation digest must match.", batch.Name);
            if (batch.Stage == "Logs" && !geologyHistory.CanAddLogs(batch))
                return new BridgeException("GEOLOGY_LOGS_PREREQUISITES",
                    "Verify Map, Wells and Grid in this session and group. The Wells digest and any Tops observation digest must match.", batch.Name);
            if (batch.Stage == "Faults" && !geologyHistory.CanAddFaults(batch))
                return new BridgeException("GEOLOGY_FAULTS_PREREQUISITES",
                    "Verify Map, Wells and Grid in this session and group. The original Map file and SHA-256 must match.", batch.Name);
            if (reread)
            {
                var priorIssue = geologyHistory.PriorIssue(GeoBatch.Read,
                    prior => VerifyGeology(prior, before).Length == prior.Items.Count);
                if (priorIssue != null) return priorIssue;
                if (batch.Stage == "Tops")
                {
                    try { CheckTopsTrajectory(batch.Items[0], TopsWells(before)); }
                    catch (BridgeException e) { return e; }
                }
                if (batch.Stage == "Logs")
                {
                    try { CheckLogSources(batch, before); }
                    catch (BridgeException e) { return e; }
                }
            }
            return null;
        }

        private static void RequireNewBatch(GeoBatch batch, GeoScene before, bool reread)
        {
            var reason = ImportBlocker(batch, before, reread);
            if (reason != null) throw reason;
        }

        private static string DescribeGeology(Inputs args)
        {
            GeoBatch batch = GeoBatch.Read(args);
            GeoScene before = InspectGeology();
            RequireNewBatch(batch, before, false);
            string detail = batch.Summary;
            if (batch.Stage == "Tops")
            {
                var spec = batch.Items[0].Tops;
                detail += "，真实井分层 " + String.Join("、", spec.Horizons) + "，涉及 " +
                    spec.Wells.Distinct(StringComparer.Ordinal).Count() + " 口井，缺失层位不补点。原井轨迹 SHA256 " + spec.WellsSha +
                    "，分层来源 SHA256 " + spec.LogsSha;
            }
            if (batch.Stage == "Logs")
            {
                detail += "，新增测井版本 " + String.Join("、", batch.Items.Select(i =>
                    i.Name + "（" + (i.Log.Curve == "PORO" ? "孔隙度小数" : "原始岩性数字代码，非字典") +
                    "，" + i.Log.Curves.Count + " 井，" + i.Log.Samples + " 点）")) +
                    "，仅写已有测井样本，不补点。原井轨迹 SHA256 " + batch.WellsSha + "，测井来源 SHA256 " + batch.LogsSha;
            }
            if (batch.Stage == "Faults")
                detail += "，新建同名根级解释目录，仅新增原生断层解释 " + batch.Items.Count +
                    " 个、断层棒 " + batch.Items.Sum(i => i.Sticks.Length) + " 根。编号取自导出顺序。" +
                    "沿用本批 Map 坐标，不创建地震体、断层面或断裂网格。原 Map SHA256 " + batch.Digest;
            return String.Format("仅在当前未命名测试工程新增 {0}，{1}，共 {2} 条数据。XYZ 和 MD 使用米，Z 为高程。"
                + "工程坐标系 {5}。{6} 坐标与单位摘要 {7}。显示单位 {8}。不保存工程。"
                + "已有未保存修改 {9}，工作流数 {10}。现有数据 {3}。SHA256 {4}",
                batch.Name, detail, batch.Count, before.Summary, batch.Digest,
                String.IsNullOrWhiteSpace(before.Reference.Name) ? "未指定" : before.Reference.Name,
                before.Reference.Note, before.Reference.Signature, before.Reference.DisplayUnits, before.Dirty,
                before.WorkflowCount.HasValue ? before.WorkflowCount.ToString() : "?");
        }

        private static object GeologyAction(Inputs args, bool write)
        {
            GeoBatch batch = GeoBatch.Read(args);
            GeoScene before = InspectGeology();
            string groupSha = batch.Group.Substring(batch.Group.Length - 64);
            if (!write)
            {
                string session = geologyHistory.Session;
                var found = batch.Items.Select(before.Find).Where(x => x != null).ToArray();
                bool exists = found.Length == batch.Items.Count;
                // In a reopened 2022.2 project even StructuredSurface.SizeIJ
                // can lazily load data and set IsProjectDirty. Never touch
                // geometry outside the current unpersisted test session.
                bool owned = before.Owned();
                bool inventoryOnly = !CanReadGeoContent(before.Unnamed, before.Writable, owned);
                if (!inventoryOnly && exists && batch.Stage == "Faults")
                {
                    // A same-name foreign projection must never cause a geometry
                    // read. For ours, IDs alone cannot detect moved Map vertices.
                    inventoryOnly = !geologyHistory.Check(batch, owned, found.Select(x => x.Identity), false).StageOwned;
                    if (!inventoryOnly) batch.VerifyFaultSource(map => VerifyGeology(map, before).Length);
                }
                var objects = exists && !inventoryOnly ? VerifyGeology(batch, before) : new object[0];
                var evidence = geologyHistory.Check(batch, owned, found.Select(x => x.Identity),
                    !inventoryOnly && exists && objects.Length == batch.Items.Count);
                var blocker = ImportBlocker(batch, before, true);
                // Verify and reload prior stages before the second independent
                // inventory so changes made during either read cannot pass.
                GeoScene final = before.Resample(session);
                var frame = final.Reference;
                return new {
                    batch = batch.Name, sha256 = batch.Digest, summary = batch.Summary,
                    records = batch.Count, ready = blocker == null, unnamed = before.Unnamed, already_imported = exists,
                    group_sha256 = groupSha, wells_sha256 = batch.WellsSha, logs_sha256 = batch.LogsSha,
                    blocked_code = blocker == null ? "" : blocker.Code, blocked_reason = blocker == null ? "" : blocker.Message,
                    blocked_target = blocker == null ? "" : blocker.Target,
                    writable = before.Writable, name_blank = before.NameBlank, project_file_present = ProjectFilePresent,
                    workflow_count = before.WorkflowCount,
                    project_info_available = true, project_closed = false, same_group = evidence.SameGroup,
                    units = frame.Units, crs = frame.Name, crs_status = frame.Status, crs_note = frame.Note,
                    display_units = frame.DisplayUnits, native_xy_unit = frame.NativeXY, native_z_unit = frame.NativeZ,
                    same_reference = final.SameReference, metric_confirmed = frame.Metric,
                    crs_issue = frame.Unavailable, reference_sha256 = frame.Signature,
                    resampled = true, inventory_only = inventoryOnly, dirty = final.Dirty,
                    owned = evidence.Owned, same_digest = evidence.SameDigest,
                    stage_owned = evidence.StageOwned, content_matches = evidence.ContentMatches,
                    verified = evidence.Verified, before = before.Counts, after = final.Counts, objects
                };
            }
            // Verify previous stages after approval, before any transaction.
            RequireNewBatch(batch, before, true);
            if (ProjectToken() != geologyHistory.Session)
                throw new BridgeException("PROJECT_MISMATCH", "The active project changed during verification.", "project");
            Project project = Current();
            string stage = batch.Name;
            bool commitStarted = false;
            try
            {
                using (var tx = DataManager.NewTransaction())
                {
                    tx.Lock(project);
                    Collection shapes = null;
                    BoreholeCollection wells = null;
                    ModelCollection models = null;
                    if (batch.Stage == "Logs")
                        MakeGeoLogs(tx, WellRoot.Get(project), batch, before, ref stage);
                    else if (batch.Stage == "Faults")
                        MakeGeoFaults(tx, SeismicRoot.Get(project), batch, ref stage);
                    else foreach (var item in batch.Items)
                    {
                        stage = item.Kind + " " + item.Name;
                        switch (item.Kind)
                        {
                            case "TOPS":
                                MakeGeoTops(tx, WellRoot.Get(project), item, before);
                                break;
                            case "WELL":
                                if (wells == null)
                                {
                                    var wellRoot = WellRoot.Get(project);
                                    tx.Lock(wellRoot);
                                    var root = wellRoot.GetOrCreateBoreholeCollection();
                                    tx.Lock(root);
                                    wells = root.CreateBoreholeCollection(batch.Name);
                                    tx.Lock(wells);
                                }
                                MakeGeoWell(tx, wells, item);
                                break;
                            case "GRID":
                                if (models == null)
                                {
                                    models = project.CreateModelCollection(batch.Name);
                                    tx.Lock(models);
                                }
                                MakeGeoGrid(tx, models, item);
                                break;
                            default:
                                if (shapes == null)
                                {
                                    shapes = project.CreateCollection(batch.Name);
                                    tx.Lock(shapes);
                                }
                                MakeGeoShape(tx, shapes, item);
                                break;
                        }
                    }
                    stage = batch.Name + " commit";
                    commitStarted = true;
                    tx.Commit();
                }
            }
            catch (Exception e)
            {
                throw GeologyWriteError(stage, commitStarted, e);
            }
            try
            {
                if (ProjectToken() != geologyHistory.Session) throw new InvalidOperationException("The active project changed.");
                GeoScene after = new GeoScene();
                if (!before.FaultFolders.Matches(after.FaultFolders, batch.Stage == "Faults" ? batch.Name : null))
                    throw new InvalidOperationException("Unexpected seismic project or interpretation folder change.");
                if (batch.Stage == "Faults") batch.VerifyFaultSource(map => VerifyGeology(map, after).Length);
                var objects = VerifyGeology(batch, after);
                if (before.Reference.Signature != after.Reference.Signature)
                    throw new InvalidOperationException("The project's units or CRS changed during import.");
                var identities = batch.Items.Select(item => after.Find(item).Identity).ToArray();
                if (objects.Length != batch.Items.Count || ProjectToken() != geologyHistory.Session)
                    throw new InvalidOperationException("Incomplete readback or changed project.");
                geologyHistory.Record(batch, after.Unnamed, after.Total, after.Identities, identities, after.Reference,
                    after.FaultFolders);
                var evidence = geologyHistory.Check(batch, after.Owned(), identities, true);
                if (!evidence.Verified) throw new InvalidOperationException("Cannot confirm import ownership.");
                var frame = after.Reference;
                return new { batch = batch.Name, sha256 = batch.Digest, summary = batch.Summary, records = batch.Count,
                    group_sha256 = groupSha, wells_sha256 = batch.WellsSha, logs_sha256 = batch.LogsSha, inventory_only = false,
                    units = frame.Units, crs = frame.Name, crs_status = frame.Status, crs_note = frame.Note,
                    display_units = frame.DisplayUnits, native_xy_unit = frame.NativeXY, native_z_unit = frame.NativeZ,
                    same_reference = after.SameReference, metric_confirmed = frame.Metric, same_group = evidence.SameGroup,
                    crs_issue = frame.Unavailable, reference_sha256 = frame.Signature, dirty = after.Dirty,
                    workflow_count = after.WorkflowCount,
                    owned = evidence.Owned, same_digest = evidence.SameDigest,
                    stage_owned = evidence.StageOwned, content_matches = evidence.ContentMatches,
                    verified = evidence.Verified, before = before.Counts, after = after.Counts, objects };
            }
            catch (Exception e) { throw Unverified(batch.Name, e.Message); }
        }

        internal static BridgeException GeologyWriteError(string stage, bool commitStarted, Exception error)
        {
            string detail = stage + ": " + error.GetType().Name + " " + error.Message;
            if (commitStarted)
                return new BridgeException("COMMIT_UNVERIFIED",
                    "Commit outcome is unknown. Inspect the active project before retrying. " + detail, stage);
            // Failed transactions can leave objects in some Petrel releases.
            // Even a domain validation error inside a transaction must not
            // allow an unattended retry of the same mutation.
            var known = error as BridgeException;
            return new BridgeException("GEOLOGY_IMPORT_ERROR",
                "Inspect the project for partial changes before retrying. " +
                (known == null ? "" : known.Code + " ") + detail, known == null ? stage : known.Target);
        }

        private static void MakeGeoShape(ITransaction tx, Collection shapes, GeoItem item)
        {
            if (item.Kind == "SURFACE")
            {
                var s = shapes.CreateStructuredSurface(item.Name, new Index2(item.Nx, item.Ny));
                tx.Lock(s);
                s.Domain = Domain.ELEVATION_DEPTH;
                s.Samples = item.Z.Select((v, i) => new StructuredSurfaceSample(i % item.Nx, i / item.Nx, item.X[i], item.Y[i], v));
                return;
            }
            var points = item.Z.Select((z, i) => new Point3(item.X[i], item.Y[i], z));
            if (item.Kind == "LINE")
            {
                var line = shapes.CreatePolylineSet(item.Name);
                tx.Lock(line);
                line.Domain = Domain.ELEVATION_DEPTH;
                line.Polylines = new IPolyline3[] { new Polyline3(points, false) };
                return;
            }
            var set = shapes.CreatePointSet(item.Name);
            tx.Lock(set);
            set.Domain = Domain.ELEVATION_DEPTH;
            set.Points = new Point3Set(points);
        }

        private static ExplicitTrajectoryRecord Station(GeoItem item, int i)
        {
            // The exchange format stores XYZ and MD. It does not contain the original
            // survey angles. Derive a tangent using the adjacent station chord.
            int b = Math.Min(i + 1, item.Md.Length - 1), a = Math.Max(i - 1, 0);
            double dx = item.X[b] - item.X[a], dy = item.Y[b] - item.Y[a], dz = item.Z[b] - item.Z[a];
            double az = Math.Atan2(dx, dy);
            return new ExplicitTrajectoryRecord(item.Md[i],
                Math.Atan2(Math.Sqrt(dx * dx + dy * dy), -dz), az < 0 ? az + 2 * Math.PI : az,
                new Point3(item.X[i], item.Y[i], item.Z[i]));
        }

        internal static IEnumerable<ExplicitTrajectoryRecord> SurveyRecords(GeoItem item)
        {
            for (int i = 0; i < item.Md.Length; i++) yield return Station(item, i);
        }

        internal static bool SameTangent(double inclination, double azimuth, double inc, double az)
        {
            // Compare unit vectors, so north wraps continuously and a vertical
            // station is independent of the stored azimuth convention.
            if (!Inputs.Finite(inclination) || !Inputs.Finite(inc) || !Inputs.Finite(az))
                return false;
            if (!Inputs.Finite(azimuth))
            {
                if (!Double.IsNaN(azimuth) || Math.Abs(Math.Sin(inclination)) > 1e-10) return false;
                azimuth = 0;
            }
            double x = Math.Sin(inclination) * Math.Sin(azimuth) - Math.Sin(inc) * Math.Sin(az);
            double y = Math.Sin(inclination) * Math.Cos(azimuth) - Math.Sin(inc) * Math.Cos(az);
            double z = Math.Cos(inclination) - Math.Cos(inc);
            return x * x + y * y + z * z <= 1e-10;
        }

        internal static void CheckStation(GeoItem item, int n, ExplicitTrajectoryRecord v)
        {
            CheckPoint(item, n, v.Point.X, v.Point.Y, v.Point.Z);
            if (!WithinMillimetre(v.MD, item.Md[n]))
                throw new InvalidOperationException(item.Name + " measured depth mismatch at " + n);
            var expected = Station(item, n);
            if (!SameTangent(v.Inclination, v.Azimuth, expected.Inclination, expected.Azimuth))
                throw new InvalidOperationException(item.Name + " derived trajectory tangent mismatch at " + n);
        }

        // Probe actual, retained MD stations only. No assumed interpolation
        // between stations and no inverse TVD -> MD on upgoing sections.
        internal static int[] WorkingStations(GeoItem item)
        {
            int last = item.Md.Length - 1, steep = 1, turn = 0;
            double maxZ = Double.NegativeInfinity, minDot = Double.PositiveInfinity;
            double px = 0, py = 0, pz = 0;
            for (int i = 1; i <= last; i++)
            {
                double x = item.X[i] - item.X[i - 1], y = item.Y[i] - item.Y[i - 1], z = item.Z[i] - item.Z[i - 1];
                double length = Math.Sqrt(x * x + y * y + z * z);
                if (length == 0) continue;
                x /= length; y /= length; z /= length;
                if (z > maxZ) { maxZ = z; steep = i; }
                double dot = x * px + y * py + z * pz;
                if (i > 1 && dot < minDot) { minDot = dot; turn = i - 1; }
                px = x; py = y; pz = z;
            }
            return new[] { 0, last / 4, last / 2, last * 3 / 4, last, steep - 1, steep, turn }
                .Distinct().OrderBy(i => i).ToArray();
        }

        private static void CheckMapping(GeoItem item, int i, Func<double, Point3> transform, string member)
        {
            Point3 p;
            try { p = transform(item.Md[i]); }
            catch (Exception e)
            {
                throw new BridgeException("GEOLOGY_WORKING_TRAJECTORY",
                    item.Name + " " + member + " unavailable at station " + i + " (" + e.GetType().Name + ").", item.Name);
            }
            if (!WithinMillimetre(p.X, item.X[i]) || !WithinMillimetre(p.Y, item.Y[i]) || !WithinMillimetre(p.Z, item.Z[i]))
                throw new BridgeException("GEOLOGY_WORKING_TRAJECTORY",
                    item.Name + " " + member + " MD to XYZ mismatch at station " + i + ".", item.Name);
        }

        internal static int CheckWorkingStations(GeoItem item, bool associated,
            Func<double, Point3> working, Func<double, Point3> borehole)
        {
            if (!associated)
                throw new BridgeException("GEOLOGY_WORKING_TRAJECTORY",
                    item.Name + " has no working trajectory in its trajectory collection.", item.Name);
            int[] indices = WorkingStations(item);
            foreach (int i in indices)
            {
                CheckMapping(item, i, working, "WorkingTrajectory.Transform");
                CheckMapping(item, i, borehole, "Borehole.Transform3");
            }
            return indices.Length;
        }

        private static void MakeGeoWell(ITransaction tx, BoreholeCollection wells, GeoItem item)
        {
            var w = wells.CreateBorehole(item.Name);
            tx.Lock(w);
            w.WellHead = new Point2(item.X[0], item.Y[0]);
            var kb = new ReferenceLevel("KB", item.Z[0], "Elevation at MD 0");
            w.ReferenceLevels = new[] { kb };
            w.WorkingReferenceLevel = kb;
            var group = w.Trajectory.TrajectoryCollection;
            tx.Lock(group);
            var survey = group.CreateTrajectory<ExplicitTrajectory>("XYZ MD");
            tx.Lock(survey);
            survey.Records = SurveyRecords(item);
            group.DefinitiveSurvey = survey;
        }

        internal static bool WithinMillimetre(double actual, double expected)
        {
            return Inputs.Finite(actual) && Inputs.Finite(expected) && Math.Abs(actual - expected) <= 0.001;
        }

        internal static void CheckPoint(GeoItem item, int i, double x, double y, double z)
        {
            if (i < 0 || i >= item.Z.Length || !WithinMillimetre(x, item.X[i]) || !WithinMillimetre(y, item.Y[i]) ||
                !(Double.IsNaN(z) && Double.IsNaN(item.Z[i])) && !WithinMillimetre(z, item.Z[i]))
                throw new InvalidOperationException(item.Name + " coordinate mismatch at " + i);
        }

        private static object[] VerifyGeology(GeoBatch batch, GeoScene scene)
        {
            var rows = new List<object>();
            foreach (var item in batch.Items)
            {
                var found = scene.Find(item);
                if (found == null || found.Name != item.Name) throw Missing(item.Name);
                int n = 0;
                if (item.Kind == "FAULT")
                {
                    rows.Add(CheckGeoFault((FaultInterpretation)found.Value, item, batch, scene));
                    continue;
                }
                if (item.Kind == "LOG")
                {
                    rows.Add(CheckGeoLog((WellLogVersion)found.Value, item, scene));
                    continue;
                }
                if (item.Kind == "TOPS")
                {
                    rows.Add(CheckGeoTops((MarkerCollection)found.Value, item, scene));
                    continue;
                }
                if (item.Kind == "GRID")
                {
                    rows.Add(CheckGeoGrid((Grid)found.Value, item));
                    continue;
                }
                if (item.Kind == "SURFACE")
                {
                    var s = (StructuredSurface)found.Value;
                    if (s.SizeIJ.I != item.Nx || s.SizeIJ.J != item.Ny || !s.Domain.Equals(Domain.ELEVATION_DEPTH))
                        throw new InvalidOperationException(item.Name + " surface dimensions or domain differ.");
                    var seen = new bool[item.Z.Length];
                    int defined = 0;
                    foreach (var v in s.Samples)
                    {
                        int pos = v.I + v.J * item.Nx;
                        if (v.I < 0 || v.I >= item.Nx || v.J < 0 || v.J >= item.Ny || seen[pos])
                            throw new InvalidOperationException(item.Name + " duplicate or out-of-bounds sample.");
                        seen[pos] = true;
                        CheckPoint(item, pos, v.X, v.Y, v.Value);
                        if (!Double.IsNaN(v.Value)) defined++;
                        n++;
                    }
                    if (defined != item.Z.Length - item.Missing)
                        throw new InvalidOperationException(item.Name + " surface coverage mismatch.");
                    // A sparse enumerator may omit missing nodes.
                    n = item.Z.Length;
                }
                else if (item.Kind == "WELL")
                {
                    var well = (Borehole)found.Value;
                    var trajectory = well.Trajectory;
                    var group = trajectory.TrajectoryCollection;
                    var survey = group.DefinitiveSurvey as ExplicitTrajectory;
                    if (survey == null || !WithinMillimetre(well.WorkingReferenceLevel.Offset, item.Z[0]) ||
                        !WithinMillimetre(well.WellHead.X, item.X[0]) || !WithinMillimetre(well.WellHead.Y, item.Y[0]))
                        throw new InvalidOperationException(item.Name + " wellhead or survey mismatch.");
                    foreach (var v in survey.Records) CheckStation(item, n++, v);
                    if (n != item.Z.Length) throw new InvalidOperationException(item.Name + " station count mismatch: " + n);
                    // WorkingTrajectory is publicly typed as Object. Verify its
                    // association and actual mapping, not wrapper or ID equality
                    // with a potentially different kind of definitive survey.
                    var working = group.WorkingTrajectory;
                    int probes = CheckWorkingStations(item, working != null && group.Contains(working),
                        md => trajectory.Transform(working, md, Domain.MD, Domain.ELEVATION_DEPTH),
                        md => well.Transform3(Domain.MD, md, Domain.ELEVATION_DEPTH));
                    rows.Add(new { id = found.Id, name = found.Name, kind = found.Kind,
                        samples = n, missing = item.Missing, working_verified = true, md_samples = probes });
                    continue;
                }
                else
                {
                    var domain = item.Kind == "LINE" ? ((PolylineSet)found.Value).Domain : ((PointSet)found.Value).Domain;
                    if (!domain.Equals(Domain.ELEVATION_DEPTH))
                        throw new InvalidOperationException(item.Name + " coordinate domain mismatch.");
                    IEnumerable<Point3> points = item.Kind == "LINE"
                        ? (IEnumerable<Point3>)((PolylineSet)found.Value).Polylines.Single()
                        : ((PointSet)found.Value).Points;
                    foreach (var v in points) CheckPoint(item, n++, v.X, v.Y, v.Z);
                }
                if (n != item.Z.Length) throw new InvalidOperationException(item.Name + " sample count mismatch: " + n);
                rows.Add(new { id = found.Id, name = found.Name, kind = found.Kind, samples = n, missing = item.Missing });
            }
            return rows.ToArray();
        }
    }
}
