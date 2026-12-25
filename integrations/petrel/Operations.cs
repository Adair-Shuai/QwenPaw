using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Text;
using Slb.Ocean.Core;
using Slb.Ocean.Petrel;
using Slb.Ocean.Petrel.DomainObject;
using Slb.Ocean.Petrel.DomainObject.PillarGrid;
using Slb.Ocean.Petrel.DomainObject.Seismic;
using Slb.Ocean.Petrel.DomainObject.Shapes;
using Slb.Ocean.Petrel.DomainObject.Simulation;
using Slb.Ocean.Petrel.DomainObject.Well;
using Slb.Ocean.Petrel.Workflow;
using Horizon = Slb.Ocean.Petrel.DomainObject.PillarGrid.Horizon;
using Surface = Slb.Ocean.Petrel.DomainObject.Shapes.Surface;

namespace UGSci.PetrelBridge
{
    // Called only on the Petrel UI thread. Never retain domain objects between requests.
    internal static partial class Operations
    {
        private static WeakReference session;
        private static string location;
        private static string token = "";
        internal enum WorkspaceState { Unknown, Closed, Saved, Unsaved }
        private static WorkspaceState workspace;

        internal static bool UnnamedWorkspace(WorkspaceState state, string name)
        {
            return state == WorkspaceState.Unsaved && String.IsNullOrWhiteSpace(name);
        }

        private static bool? ProjectFilePresent
        {
            get
            {
                if (workspace == WorkspaceState.Unknown || workspace == WorkspaceState.Closed) return null;
                return workspace == WorkspaceState.Saved;
            }
        }

        internal static string ProjectToken()
        {
            if (!PetrelProject.IsPrimaryProjectOpen)
            {
                session = null;
                location = null;
                workspace = WorkspaceState.Unknown;
                return token = "";
            }
            // ProjectService is restricted to silent/test hosts in 2022.2.
            // DataManager exposes the current interactive workspace on the UI thread.
            var manager = DataManager.DataSourceManager;
            if (manager == null) throw new BridgeException("PROJECT_NOT_READY", "Wait for the primary project to load.", "project");
            WorkspaceState state;
            string current = null;
            try
            {
                var info = PetrelProject.GetProjectInfo(manager);
                if (info == null) state = WorkspaceState.Unknown;
                else if (info.IsClosed) state = WorkspaceState.Closed;
                else
                {
                    var file = info.ProjectFile;
                    state = file == null ? WorkspaceState.Unsaved : WorkspaceState.Saved;
                    if (file != null) current = file.FullName;
                }
            }
            catch (Exception e)
            {
                // File-related exception messages may contain private paths.
                throw new BridgeException("PROJECT_NOT_READY",
                    "Cannot identify the active project (" + e.GetType().Name + ").", "project");
            }
            if (session == null || !Object.ReferenceEquals(manager, session.Target) || location != current || workspace != state)
            {
                location = current;
                workspace = state;
                session = new WeakReference(manager);
                token = Guid.NewGuid().ToString("N");
            }
            return token;
        }

        internal static bool IsMutation(string op)
        {
            return op == "workflows.run" || op == "properties.derive" || op == "surfaces.plane" ||
                   op == "cases.run" || op == "cases.export" || op == "steps.run" || op == "commands.invoke" ||
                   op == "geology.import";
        }

        private static Project Current()
        {
            if (!PetrelProject.IsPrimaryProjectOpen)
                throw new BridgeException("NO_PROJECT", "Open the intended primary project in Petrel.", "project");
            return PetrelProject.PrimaryProject;
        }

        internal static string DescribeTarget(string op, Dictionary<string, object> args)
        {
            var a = new Inputs(args);
            if (op == "geology.import") RequireGeologyWorkspace(workspace);
            // The command guard checks writability on both sides of the probe.
            if (op == "commands.invoke") return DescribeCommand(a);
            if (!Current().IsWritable)
                throw new BridgeException("PROJECT_READ_ONLY", "The active project is read-only.", "project");
            switch (op)
            {
                case "workflows.run":
                    return "Run saved workflow (may modify data, run programs or write files): " +
                        WorkflowById(a.Text("workflow_id")).Name;
                case "properties.derive":
                    Property source = PropertyById(a.Text("property_id"));
                    return "Create property in " + source.Grid.Name + " from " + source.Name + " -> " + a.NewName();
                case "surfaces.plane":
                    return "Create depth-elevation surface (raw Ocean XYZ): " + new Plane(a).Name;
                case "cases.run":
                case "cases.export":
                    return (op == "cases.run" ? "Submit simulation for " : "Export simulator files for ") +
                        CaseById(a.Text("case_id")).Name + " (configured output files may be overwritten)";
                case "steps.run": return CatalogSteps.Describe(args);
                case "geology.import": return DescribeGeology(a);
                default: throw Unknown(op);
            }
        }

        private static BridgeException Unknown(string op)
        {
            return new BridgeException("UNKNOWN_OPERATION", "Unsupported Petrel operation.", op);
        }

        internal static object Execute(string op, Dictionary<string, object> args)
        {
            var a = new Inputs(args);
            if (op == "project.info")
            {
                a.Only();
                if (!PetrelProject.IsPrimaryProjectOpen) return new { open = false };
                if (workspace == WorkspaceState.Closed || workspace == WorkspaceState.Unknown)
                    return new {
                        open = workspace != WorkspaceState.Closed, writable = false, unnamed = false,
                        project_info_available = workspace != WorkspaceState.Unknown,
                        project_closed = workspace == WorkspaceState.Closed ? (bool?)true : null,
                        project_file_present = ProjectFilePresent, name_blank = (bool?)null,
                        status = workspace == WorkspaceState.Closed ? "PROJECT_CLOSED" : "PROJECT_NOT_READY"
                    };
                var p = Current();
                bool unnamed = UnnamedWorkspace(workspace, p.Name);
                return new { open = true, name = unnamed ? "未命名工程" : p.Name, unnamed,
                    name_blank = String.IsNullOrWhiteSpace(p.Name), project_info_available = true,
                    project_closed = false, project_file_present = ProjectFilePresent,
                    writable = p.IsWritable, crs = GeoReference.ProjectCrsName(p),
                    dirty = PetrelProject.IsProjectDirty(p) };
            }
            if (op == "commands.list")
            {
                a.Only("limit", "offset");
                return a.Page(PetrelSystem.CommandManager.GetCommands().Select(c => new { id = c.Id, name = c.Id }));
            }
            if (op == "geology.import") RequireGeologyWorkspace(workspace);
            if (op == "commands.check" || op == "commands.invoke")
                return CommandAction(a, op == "commands.invoke");
            if (IsMutation(op) && !Current().IsWritable)
                throw new BridgeException("PROJECT_READ_ONLY", "The active project is read-only.", "project");
            if (op.EndsWith(".list", StringComparison.Ordinal) && op != "steps.list") a.Only("limit", "offset");
            switch (op)
            {
                case "geology.check":
                case "geology.import":
                    return GeologyAction(a, op == "geology.import");
                case "wells.list":
                    return a.Page(Wells().Select(w => new { id = w.Droid.ToString(), name = w.Name, uwi = w.UWI }));
                case "wells.logs":
                    a.Only("well_id", "limit", "offset");
                    var well = Match(Wells(), a.Text("well_id"), w => w.Droid);
                    return a.Page(well.Logs.WellLogs.Select(l => new { id = l.Droid.ToString(), name = l.Name,
                        sample_count = l.SampleCount, template = l.WellLogVersion.Template.Name }));
                case "grids.list":
                    return a.Page(Grids().Select(g => new { id = g.Droid.ToString(), name = g.Name,
                        dimensions = Dimensions(g.NumCellsIJK), property_count = g.PropertyCount }));
                case "grids.describe": return DescribeGrid(a);
                case "properties.stats": return Stats(a);
                case "properties.derive": return Derive(a);
                case "surfaces.list":
                    return a.Page(Surfaces().Select(s => new { id = s.Droid.ToString(), name = s.Name, domain = s.Domain.Name }));
                case "surfaces.plane": return CreatePlane(new Plane(a));
                case "surfaces.area": return SurfaceArea(a);
                case "polylines.list":
                    return a.Page(Polylines().Select(l => new { id = l.Droid.ToString(), name = l.Name }));
                case "seismic.list":
                    return a.Page(Cubes().Select(c => new { id = c.Droid.ToString(), name = c.Name,
                        dimensions = Dimensions(c.NumSamplesIJK) }));
                case "workflows.list":
                    return a.Page(Workflows().Select(w => new { id = w.Droid.ToString(), name = w.Name, valid = w.IsGood }));
                case "workflows.describe": return DescribeWorkflow(a);
                case "workflows.run": return RunWorkflow(a);
                case "steps.list":
                case "steps.describe":
                case "steps.validate":
                case "steps.run": return CatalogSteps.Dispatch(op, args);
                case "cases.list":
                    return a.Page(Cases().Select(c => new { id = c.Droid.ToString(), name = c.Name }));
                case "cases.export":
                case "cases.run":
                case "cases.status": return CaseAction(op, a);
                case "cases.results":
                case "cases.series": return Results(op, a);
                default: throw Unknown(op);
            }
        }

        private static T Match<T>(IEnumerable<T> active, string id, Func<T, Droid> idOf) where T : class
        {
            T item = active.FirstOrDefault(x => idOf(x).ToString() == id);
            if (item == null) throw Missing(id);
            return item;
        }

        private static BridgeException Missing(string id)
        {
            return new BridgeException("OBJECT_NOT_FOUND",
                "The object does not exist in the active project or its type is unsupported. Refresh the listing.", id);
        }

        private static IEnumerable<T> Tree<T>(IEnumerable<T> roots, Func<T, IEnumerable<T>> children, int depth = 0)
        {
            foreach (var node in roots)
            {
                if (depth > 128)
                    throw new BridgeException("TREE_TOO_DEEP", "Nested collections exceed the supported depth.", typeof(T).Name);
                yield return node;
                foreach (var child in Tree(children(node), children, depth + 1)) yield return child;
            }
        }

        private static IEnumerable<Borehole> Wells()
        {
            var root = WellRoot.Get(Current());
            if (!root.HasBoreholeCollection) return Enumerable.Empty<Borehole>();
            return Tree(new[] { root.BoreholeCollection }, c => c.BoreholeCollections).SelectMany(c => c);
        }

        private static IEnumerable<Workflow> Workflows()
        {
            Current();
            var root = PetrelProject.Workflows;
            return root.Workflows.Concat(Tree(root.WorkflowCollections, c => c.WorkflowCollections).SelectMany(c => c));
        }

        private static IEnumerable<Surface> Surfaces()
        {
            Project p = Current();
            return p.RegularHeightFieldSurfaces.Cast<Surface>().Concat(p.StructuredSurfaces)
                .Concat(Tree(p.Collections, f => f.Collections).SelectMany(f => f.Surfaces));
        }

        private static IEnumerable<PolylineSet> Polylines()
        {
            var p = Current();
            return p.PolylineSets.Concat(Tree(p.Collections, c => c.Collections).SelectMany(c => c.PolylineSets));
        }

        private static IEnumerable<SeismicCube> Cubes()
        {
            var root = SeismicRoot.Get(Current());
            if (!root.HasSeismicProject) return Enumerable.Empty<SeismicCube>();
            var folders = Tree(root.SeismicProject.SeismicCollections, c => c.SeismicCollections);
            return Tree(folders.SelectMany(c => c.SeismicCubes), cube => cube.SeismicCubes);
        }

        private static IEnumerable<Grid> Grids() { return PillarGridRoot.Get(Current()).Grids; }
        private static IEnumerable<Case> Cases() { return SimulationRoot.Get(Current()).Cases; }
        private static Case CaseById(string id) { return Match(Cases(), id, c => c.Droid); }
        private static Workflow WorkflowById(string id) { return Match(Workflows(), id, w => w.Droid); }
        private static Property PropertyById(string id)
        {
            return Match(Grids().SelectMany(g => g.Properties), id, p => p.Droid);
        }

        // Ocean's PillarGrid.Horizon has no Droid. Include grid, index and name so a rename
        // or a layer insertion invalidates the old reference rather than targeting a neighbour.
        private static string HorizonId(Horizon h)
        {
            string key = h.Grid.Droid + "\n" + h.K.ToString(CultureInfo.InvariantCulture) + "\n" + h.Name;
            return "horizon:" + Convert.ToBase64String(Encoding.UTF8.GetBytes(key));
        }

        internal static object ResolveObject(string id)
        {
            Current();
            if (id.StartsWith("horizon:", StringComparison.Ordinal))
            {
                var matches = Grids().SelectMany(g => g.Horizons).Where(h => HorizonId(h) == id).Take(2).ToArray();
                if (matches.Length == 1) return matches[0];
                throw Missing(id);
            }
            // Resolve only to identify the type. Never return a reference-project object.
            Droid droid = Droid.TryParse(id);
            if (droid == null || droid.IsEmpty || droid.ToString() != id) throw Missing(id);
            object candidate = DataManager.Resolve(droid);
            if (candidate is Borehole) return Match(Wells(), id, w => w.Droid);
            if (candidate is Property) return PropertyById(id);
            if (candidate is Grid) return Match(Grids(), id, g => g.Droid);
            if (candidate is Surface) return Match(Surfaces(), id, s => s.Droid);
            if (candidate is PolylineSet) return Match(Polylines(), id, l => l.Droid);
            if (candidate is SeismicCube) return Match(Cubes(), id, c => c.Droid);
            if (candidate is Case) return CaseById(id);
            if (candidate is WellLog)
            {
                var owner = Match(Wells(), ((WellLog)candidate).Borehole.Droid.ToString(), w => w.Droid);
                return Match(owner.Logs.WellLogs, id, l => l.Droid);
            }
            throw Missing(id);
        }
    }
}
