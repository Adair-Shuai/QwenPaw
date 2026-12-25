using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Runtime.CompilerServices;
using System.Security.Cryptography;
using System.Text;
using Slb.Ocean.Core;
using Slb.Ocean.Geometry;
using Slb.Ocean.Petrel.DomainObject.Shapes;
using Slb.Ocean.Petrel.DomainObject.Seismic;

namespace UGSci.PetrelBridge
{
    // Reads caller-selected TSVs in this offline test only. No Petrel
    // processes, project initialization or model writes are needed.
    internal static class GeologyTests
    {
        private static int count;
        private static readonly string Header = "UGSciPetrel\t1\t示例-01_Map_aaaaaaaa\t" + new string('a', 64) + "\n";
        private static readonly GeoReference LocalMetres = new GeoReference("", "unset", "", "m/m/m/m", "m/m/m/m", "", "");

        private static void Check(bool ok, string message)
        {
            if (!ok) throw new Exception(message);
            count++;
        }

        private static void Reject(Action action, string code = "GEOLOGY_INVALID_DATA")
        {
            try { action(); }
            catch (BridgeException e) { Check(e.Code == code, e.Code); return; }
            throw new Exception("Unexpected success, expected " + code);
        }

        private static GeoBatch Parse(Stream input, string overrideDigest = null)
        {
            using (var sha = SHA256.Create())
            {
                string digest = BitConverter.ToString(sha.ComputeHash(input)).Replace("-", "");
                return GeoBatch.VerifyAndParse(input, overrideDigest ?? digest, "model-" + digest + ".tsv");
            }
        }

        private static GeoBatch Parse(string text, string stage = "Map", string header = null)
        {
            using (var input = new MemoryStream(Encoding.UTF8.GetBytes(
                (header ?? Header).Replace("_Map_", "_" + stage + "_") + text))) return Parse(input);
        }

        private static GeoIdentity[] Identities(GeoBatch batch, string suffix = "")
        {
            return batch.Items.Select((x, i) => new GeoIdentity(x.Kind, x.Name,
                new Droid("test", batch.Stage + i + suffix))).ToArray();
        }

        public static int Main(string[] args)
        {
            AppDomain.CurrentDomain.AssemblyResolve += (sender, e) => {
                string name = new AssemblyName(e.Name).Name;
                if (!name.StartsWith("Slb.Ocean.", StringComparison.Ordinal)) return null;
                string path = Path.Combine(args[0], name + ".dll");
                return File.Exists(path) ? Assembly.LoadFrom(path) : null;
            };
            try
            {
                Verify();
                bool faultsOnly = args.Length > 1 && args[1] == "--faults";
                foreach (var path in args.Skip(faultsOnly ? 2 : 1))
                using (var file = File.OpenRead(path))
                {
                    var batch = Parse(file);
                    if (faultsOnly) batch = batch.AsFaults();
                    ExerciseOceanValues(batch);
                    Console.WriteLine("{0}: {1} ({2} rows), sha256={3}",
                        Path.GetFileName(path), batch.Summary, batch.Count, batch.Digest);
                }
                Console.WriteLine("Geology offline checks passed: " + count);
                return 0;
            }
            catch (Exception e) { Console.Error.WriteLine(e); return 1; }
        }

        [MethodImpl(MethodImplOptions.NoInlining)]
        private static void Verify()
        {
            const string surface = "SURFACE\t顶面\t2\t2\n1\t2\t-100\n2\t2\t-101\n1\t3\t-102\n2\t3\tNA\n";
            const string well = "WELL\tA-1\t3\n1\t2\t100\t0\n1\t2\t90\t10\n2\t4\t80\t20.5\n";
            const string line = "LINE\tF1\t2\n1\t2\t-100\n2\t4\t-98\n";
            const string points = "POINTS\tTop\t1\n1\t2\t-20\n";
            const string grid = "GRID\tG\t2\t1\t1\t10\t20\t5\t5\n-1\n-2\n-3\n-4\n-5\n-6\n" +
                "-10\n-11\n-12\n-13\n-14\n-15\n1\t0.21\t2\n0\tNA\tNA\n";
            VerifyTops(well, line, grid);
            VerifyLogs(well, line, grid);
            VerifyFaults(well, grid);
            Check(Operations.IsMutation("geology.import") && !Operations.IsMutation("geology.check"), "Mutation gate");
            var batch = Parse(surface + line + points);
            var wells = Parse(well, "Wells");
            var gridBatch = Parse(grid, "Grid");
            Check(batch.Count + wells.Count + gridBatch.Count == 24 && batch.Items.Count == 3, "Object count");
            Check(batch.Items[0].Missing == 1 && Double.IsNaN(batch.Items[0].Z[3]), "Masked elevation");
            ExerciseOceanValues(batch);
            ExerciseOceanValues(wells);
            var g = gridBatch.Items[0];
            VerifyWorkspaceAndReference(wells, gridBatch);
            VerifyResampling(batch);
            VerifyWorkingStations();
            VerifyInventory(gridBatch);
            VerifyIndependentData(gridBatch);
            VerifyChildCounts(batch, wells, gridBatch);
            VerifyGeometryTolerance(g);
            Check(g.CellCount == 2 && g.LayerSize == 6 && g.Values[1][0] == 0.21f && Single.IsNaN(g.Values[2][1]),
                "Property order and missing data");
            Check(Operations.SourceNode(g, 15, 25) == 4, "XY -> source node");
            Check(Operations.SourceCells(g, new[] { 3,4,5,0,1,2 }).SequenceEqual(new[] { 0,1 }), "J reversal");
            Check(Operations.SourceCells(g, new[] { 2,1,0,5,4,3 }).SequenceEqual(new[] { 1,0 }), "I reversal");
            Reject(() => Operations.SourceNode(g, 16, 25), "INVALID_ARGUMENT");
            Reject(() => Operations.SourceCells(g, new[] { 0,1,2,3,4,0 }), "INVALID_ARGUMENT");
            foreach (string name in new[] { @"..\file.tsv", "x/escape.tsv", "bad.tsv:stream", "NUL.tsv",
                "abc..tsv", "COM1.tsv", "project.pet", @"C:\temp\input.tsv" })
                Reject(() => GeoBatch.FileName(name), "INVALID_ARGUMENT");
            Check(GeoBatch.FileName("ocean_wells.tsv") == "ocean_wells.tsv", "Filename");
            using (var input = new MemoryStream(Encoding.UTF8.GetBytes(Header + surface)))
                Reject(() => Parse(input, new string('0', 64)), "GEOLOGY_HASH_MISMATCH");
            Reject(() => Parse("EXEC\tbad\t1\n1\t2\t3\n"));
            Reject(() => Parse(points + points));
            Reject(() => Parse(surface.Replace("-100", "NaN")));
            Reject(() => Parse(surface.Replace("2\t2\n", "200000\t400000\n")));
            Reject(() => Parse(line.Replace("2\t4\t-98\n", "")));
            Reject(() => Parse(well.Replace("100\t0", "100\t1"), "Wells"));
            Reject(() => Parse(well.Replace("20.5", "9.5"), "Wells"));
            Reject(() => Parse(grid.Replace("-12", "5"), "Grid"));
            Reject(() => Parse(grid.Replace("0.21", "21"), "Grid"));
            Reject(() => Parse(grid.Replace("0\tNA", "3\tNA"), "Grid"));
            Reject(() => Parse(grid + grid.Replace("\tG\t", "\tG2\t"), "Grid"));
            Reject(() => Parse(surface + well));
            Reject(() => Parse(well, "Map"));
            Reject(() => Parse(grid, "Wells"));
            Reject(() => Parse(surface, "Map", Header.Replace("_aaaaaaaa", "_aaaaaaab")));
            Reject(() => Parse(surface, "Map", Header.Replace(new string('a', 64), "")));
            VerifyReceiptOwnership(well, batch);
            VerifyPriorStages(surface + line + points, well);
            var foreign = Parse(points, "Map", Header.Replace(new string('a', 64), new string('a', 63) + "b"));
            var stages = new[] { batch, gridBatch, wells };
            foreach (var first in stages)
            foreach (var second in stages.Where(x => x != first))
            {
                var history = new GeoImportHistory();
                var ids = new GeoIdentity[0];
                Check(!history.Owns(false, 0, ids) && history.Owns(true, 0, ids), "Blank project only");
                Check(!history.Owns(true, 1, ids), "Untracked foreign data");
                foreach (var next in new[] { first, second, stages.Single(x => x != first && x != second) })
                {
                    Check(history.SameGroup(next) && !history.Imported(next), "Independent import order");
                    var additions = Identities(next);
                    var all = ids.Concat(additions).ToArray();
                    bool failed = false;
                    try { history.Record(next, true, all.Length + 1, all, additions, LocalMetres); }
                    catch (InvalidOperationException) { failed = true; }
                    Check(failed && history.Owns(true, ids.Length, ids), "Failed readback does not confer ownership");
                    history.Record(next, true, all.Length, all, additions, LocalMetres);
                    ids = all;
                    Check(history.Owns(true, ids.Length, ids) && history.Imported(next), "Record once");
                    foreach (var prior in stages.Where(history.Imported))
                        Check(history.Check(prior, history.Owns(true, ids.Length, ids),
                            Identities(prior), true).Verified, "Earlier receipts survive later stages");
                    Check(!history.Owns(true, ids.Length, ids.Skip(1).Concat(Identities(next, "-foreign").Take(1))),
                        "Foreign substitution");
                    Check(!history.SameGroup(foreign), "Full digest must match, not just the prefix");
                }
            }
        }

        private sealed class InventoryItem : IIdentifiable
        {
            public Droid Droid { get; private set; }
            internal InventoryItem(Droid id) { Droid = id; }
        }

        private static void VerifyIndependentData(GeoBatch grid)
        {
            var empty = new GeoImportHistory("empty-project");
            var appended = new GeoImportHistory("after-grid");
            var ids = Identities(grid);
            appended.Record(grid, true, ids.Length, ids, ids, LocalMetres);
            var counts = new Dictionary<string, int>();
            Operations.GeoInventory.IndependentData(counts, 0, 0, 0, 0);
            Check(empty.Owns(true, counts.Values.Sum(), new GeoIdentity[0]),
                "Empty root containers do not make a blank project nonempty");
            Check(appended.Owns(true, ids.Length + counts.Values.Sum(), ids),
                "An imported grid still permits the next stage");
            var keys = new[] { "OBSERVED_DATA_SET", "WELL_INTERSECTION", "AQUIFER", "VOLUME_CALCULATION" };
            for (int i = 0; i < keys.Length; i++)
            {
                var inputs = new int[4];
                inputs[i] = 1;
                Operations.GeoInventory.IndependentData(counts, inputs[0], inputs[1], inputs[2], inputs[3]);
                Check(counts[keys[i]] == 1 && counts.Values.Sum() == 1, keys[i] + " inventory");
                Check(!empty.Owns(true, counts.Values.Sum(), new GeoIdentity[0]),
                    keys[i] + " prevents initial import even without a visible well or case");
                Check(!appended.Owns(true, ids.Length + counts.Values.Sum(), ids),
                    keys[i] + " prevents appending after a successful import");
            }
            Reject(() => Operations.GeoInventory.IndependentData(counts, 0, -1, 0, 0),
                "GEOLOGY_INVENTORY_UNAVAILABLE");
            Operations.GeoInventory.CheckObjectCount("WELL", GeoBatch.MaxObjects);
            Reject(() => Operations.GeoInventory.CheckObjectCount("WELL", GeoBatch.MaxObjects + 1),
                "GEOLOGY_TEST_PROJECT_REQUIRED");
        }

        private static void VerifyChildCounts(params GeoBatch[] groups)
        {
            var history = new GeoImportHistory("child-counts");
            var scene = new List<GeoIdentity>();
            foreach (var batch in groups)
            {
                // Post-commit defaults are part of the initial snapshot.
                // A regular and a dictionary property are different even
                // when their combined count and the parent Droid agree.
                var initial = batch.Items.Select((item, i) => new GeoIdentity(item.Kind, item.Name,
                    new Droid("child-test", batch.Stage + i), Operations.GeoInventory.ChildCounts(1, 0))).ToArray();
                int first = scene.Count;
                scene.AddRange(initial);
                history.Record(batch, true, scene.Count, scene, initial, LocalMetres);
                Check(history.Check(batch, history.Owns(true, scene.Count, scene), initial, true).Verified,
                    "Post-commit defaults accepted for " + batch.Stage);
                for (int i = 0; i < initial.Length; i++)
                {
                    var item = batch.Items[i];
                    foreach (var change in new[] { new[] { 2, 0 }, new[] { 1, 1 }, new[] { 0, 1 }, new[] { 0, 0 } })
                    {
                        var edited = new GeoIdentity(item.Kind, item.Name, new Droid("child-test", batch.Stage + i),
                            Operations.GeoInventory.ChildCounts(change));
                        var current = scene.ToArray();
                        current[first + i] = edited;
                        Check(!history.Owns(true, current.Length, current),
                            "Changed children block further imports for " + item.Kind);
                        Check(!history.Check(batch, true, current.Skip(first), true).StageOwned,
                            "Same parent and coordinates cannot mask changed children for " + item.Kind);
                    }
                }
            }
            Check(history.Owns(true, scene.Count, scene.AsEnumerable().Reverse()),
                "All three groups still owned after a fresh inventory traversal");
            Reject(() => Operations.GeoInventory.ChildCounts(0, -1), "GEOLOGY_INVENTORY_UNAVAILABLE");
        }

        private static void VerifyInventory(GeoBatch gridBatch)
        {
            var root = new InventoryItem(new Droid("survey", "A"));
            var alias = new InventoryItem(new Droid("survey", "A"));
            var nested = new InventoryItem(new Droid("survey", "B"));
            var folders = Operations.GeoInventory.Unique(new[] { root, alias, nested });
            Check(folders.SequenceEqual(new[] { root, nested }) && folders.Count() == 2,
                "Overlapping root and survey folders are enumerated once per traversal");
            var data = new Operations.GeoInventory();
            Check(data.Count(new[] { root, alias }) == 1 && data.Count(new[] { alias, nested }) == 1,
                "Distinct objects across overlapping data views");
            var empty = new InventoryItem(Droid.Empty);
            var missing = new InventoryItem(null);
            var unidentified = new[] { empty, empty, missing, missing };
            Check(data.Count(unidentified) == 4 &&
                Operations.GeoInventory.Unique(unidentified).Count() == 4,
                "Missing IDs cannot hide objects or folders");
            Check(!Operations.GeoInventory.HasStratigraphy(0, 0, 0, 0),
                "An empty Well Tops folder is not data");
            Check(Operations.GeoInventory.HasStratigraphy(1, 0, 0, 0) &&
                Operations.GeoInventory.HasStratigraphy(0, 1, 0, 0) &&
                Operations.GeoInventory.HasStratigraphy(0, 0, 1, 0) &&
                Operations.GeoInventory.HasStratigraphy(0, 0, 0, 1),
                "Interfaces, horizons, faults or zones block even without picks");
            var ids = Identities(gridBatch);
            var history = new GeoImportHistory();
            history.Record(gridBatch, true, ids.Length, ids, ids, LocalMetres);
            var models = new Operations.GeoInventory();
            var grids = new HashSet<string>(ids.Select(x => x.Id), StringComparer.Ordinal);
            var grid = new Droid(ids[0].Id);
            Check(!models.IncludeModel(true, grid, grids) && history.Owns(true, ids.Length, ids),
                "Model view of the registered pillar grid does not prevent another stage");
            Check(models.IncludeModel(false, grid, grids), "Non-pillar model never receives a grid exemption");
            Check(models.IncludeModel(true, nested.Droid, grids) && !models.IncludeModel(true, nested.Droid, grids),
                "Unregistered grid remains visible exactly once");
            Check(models.IncludeModel(true, Droid.Empty, grids) && models.IncludeModel(false, null, grids),
                "An unidentified model cannot match an imported grid");
            var other = new Operations.GeoInventory().Count(new[] { root, alias });
            Check(!history.Owns(true, ids.Length + other, ids),
                "Additional survey data revokes eligibility to append");
        }

        private static void VerifyWorkspaceAndReference(GeoBatch wells, GeoBatch grid)
        {
            Check(Operations.UnnamedWorkspace(Operations.WorkspaceState.Unsaved, "  "), "Unsaved blank name");
            Check(!Operations.UnnamedWorkspace(Operations.WorkspaceState.Unsaved, "named"), "Named project");
            foreach (var state in new[] { Operations.WorkspaceState.Unknown, Operations.WorkspaceState.Closed,
                Operations.WorkspaceState.Saved })
                Check(!Operations.UnnamedWorkspace(state, ""), "An empty name alone cannot authorize " + state);
            Reject(() => Operations.RequireGeologyWorkspace(Operations.WorkspaceState.Unknown), "PROJECT_NOT_READY");
            Reject(() => Operations.RequireGeologyWorkspace(Operations.WorkspaceState.Closed), "PROJECT_CLOSED");
            Operations.RequireGeologyWorkspace(Operations.WorkspaceState.Unsaved);

            const string m = "m/m/m/m";
            var projected = new GeoReference("Example", "assigned", "WKT-A", m, m, "m", "");
            var other = new GeoReference("Example", "assigned", "WKT-B", m, m, "m", "");
            var display = new GeoReference("Example", "assigned", "WKT-A", m, "m/m/ft/ft", "m", "");
            var feet = new GeoReference("Example", "assigned", "WKT-A", m, m, "ft", "m");
            Check(LocalMetres.Metric && !String.IsNullOrEmpty(LocalMetres.Note), "Local project requires explicit warning");
            Check(projected.Metric && display.Metric, "Invariant and display units are distinct");
            Check(!feet.Metric && !new GeoReference("Example", "assigned", "", m, m, "m", "ft").Metric,
                "Native CRS units must not conflict with metres");
            Check(!new GeoReference("", "unset", "", "m/m/?/m", m, "", "").Metric, "Unknown elevation unit");
            Check(!new GeoReference("", "unset", "", "m/m/m/ft", m, "", "").Metric, "Non-metric MD");
            Check(GeoReference.ReadCrs(() => "", () => null, m, m).Signature == LocalMetres.Signature,
                "Known empty project with no assigned CRS remains eligible");
            string emptyId = Guid.Empty.ToString("D");
            var emptyProject = GeoReference.ReadCrs(() => emptyId, () => null, m, m);
            Check(emptyProject.Status == "unset" && emptyProject.Name == "" && emptyProject.Metric &&
                emptyProject.Unavailable == "" && emptyProject.Signature == LocalMetres.Signature,
                "Petrel 2022.2 spatially unaware project returns Guid.Empty and a null CRS");
            Check(!GeoReference.ReadCrs(() => emptyId, () => null, "m/m/ft/ft", m).Metric,
                "Guid.Empty does not override invariant unit checks");
            var noName = GeoReference.ReadCrs(() => { throw new InvalidOperationException(); }, () => null, m, m);
            var noCrs = GeoReference.ReadCrs(() => "", () => { throw new InvalidOperationException(); }, m, m);
            Check(noName.Unavailable == "CoordinateSystemName" &&
                noCrs.Unavailable == "GetCoordinateReferenceSystem", "Different failed CRS getters are distinguishable");
            foreach (var unavailable in new[] { noName, noCrs, GeoReference.ReadCrs(() => "assigned", () => null, m, m),
                GeoReference.ReadCrs(() => emptyId, () => { throw new InvalidOperationException(); }, m, m),
                GeoReference.ReadCrs(() => Guid.NewGuid().ToString("D"), () => null, m, m),
                GeoReference.ReadCrs(() => "{" + emptyId + "}", () => null, m, m),
                new GeoReference("assigned", "assigned", "", m, m, "m", "m"),
                new GeoReference("assigned", "assigned", "WKT", m, m, "", ""),
                new GeoReference("assigned", "assigned", "WKT", m, m, "?", ""),
                new GeoReference("assigned", "assigned", "WKT", m, m, "m", "?") })
                Check(!unavailable.Metric && unavailable.Status == "unavailable" &&
                    unavailable.Unavailable.Length > 0 && unavailable.Note.Contains(unavailable.Unavailable),
                    "Unreadable CRS is not a local metric project");
            var history = new GeoImportHistory("workspace");
            var ids = Identities(wells);
            var more = Identities(grid);
            var all = ids.Concat(more).ToArray();
            Check(history.InitialIssue(false) == null && history.InitialIssue(true).Code == "GEOLOGY_INITIAL_DIRTY",
                "An initial unsaved edit blocks the first import");
            history.Record(wells, true, 1, ids, ids, projected);
            Check(history.InitialIssue(true) == null && history.ForSession("different").InitialIssue(true) != null,
                "Only recorded imports in this session allow subsequent dirty appends");
            Check(history.SameReference(new GeoReference("Example", "assigned", "WKT-A", m, m, "m", "")),
                "Equivalent metadata across separate snapshots");
            foreach (var changed in new[] { other, display, feet, LocalMetres })
            {
                Check(!history.SameReference(changed), "Changed CRS definition, units or spatial status");
                bool blocked = false;
                try { history.Record(grid, true, 2, all, more, changed); }
                catch (InvalidOperationException) { blocked = true; }
                Check(blocked && !history.Imported(grid), "Cannot record a different reference");
            }
            history.Record(grid, true, 2, all, more, projected);
            Check(history.Imported(grid) && history.SameReference(projected), "Append with original reference");
            Check(history.ForSession("another").SameReference(LocalMetres), "Independent workspace");
        }

        private static void VerifyResampling(GeoBatch batch)
        {
            var first = new Dictionary<string, int> { { "SURFACE", 1 }, { "LINE", 1 }, { "POINTS", 1 }, { "WELL", 0 } };
            var second = first.Reverse().ToDictionary(x => x.Key, x => x.Value);
            var ids = Identities(batch);
            var reread = Identities(batch).Reverse().ToArray();
            Operations.RequireStableRead(first, second, ids, reread, LocalMetres, LocalMetres);
            Check(first.Count == second.Count, "Independent inventories can return objects in a different order");
            var changed = new GeoReference("Other", "assigned", "WKT", "m/m/m/m", "m/m/m/m", "m", "");
            Reject(() => Operations.RequireStableRead(first, second, ids, reread, LocalMetres, changed),
                "GEOLOGY_REFERENCE_CHANGED");
            Reject(() => Operations.RequireStableRead(first, second, ids, Identities(batch, "-new"), LocalMetres, LocalMetres),
                "GEOLOGY_READ_CHANGED");
            var item = batch.Items[0];
            var children = new GeoIdentity(item.Kind, item.Name, new Droid(ids[0].Id), "1/0");
            Reject(() => Operations.RequireStableRead(first, second, ids, ids.Skip(1).Concat(new[] { children }),
                LocalMetres, LocalMetres), "GEOLOGY_READ_CHANGED");
            second["WELL"] = 1;
            second["SURFACE"] = 0;
            Reject(() => Operations.RequireStableRead(first, second, ids, reread, LocalMetres, LocalMetres),
                "GEOLOGY_READ_CHANGED");
            second = new Dictionary<string, int>(first) { { "CASE", 0 } };
            Reject(() => Operations.RequireStableRead(first, second, ids, reread, LocalMetres, LocalMetres),
                "GEOLOGY_READ_CHANGED");
            second.Remove("CASE");
            second.Remove("WELL");
            Reject(() => Operations.RequireStableRead(first, second, ids, reread, LocalMetres, LocalMetres),
                "GEOLOGY_READ_CHANGED");
        }

        private static void VerifyWorkingStations()
        {
            var well = Parse("WELL\tshort\t2\n0\t0\t0\t0\n0\t0\t-1\t1\n", "Wells").Items[0];
            Func<double, Point3> down = md => new Point3(0, 0, -md);
            Check(Operations.CheckWorkingStations(well, true, down, down) == 2, "Both endpoints of a two-station well");
            Reject(() => Operations.CheckWorkingStations(well, false, down, down), "GEOLOGY_WORKING_TRAJECTORY");
            Reject(() => Operations.CheckWorkingStations(well, true, md => new Point3(0.002, 0, -md), down),
                "GEOLOGY_WORKING_TRAJECTORY");
            Reject(() => Operations.CheckWorkingStations(well, true, down, md => new Point3(0, 0, Double.NaN)),
                "GEOLOGY_WORKING_TRAJECTORY");
            Reject(() => Operations.CheckWorkingStations(well, true, down, md => { throw new InvalidOperationException(); }),
                "GEOLOGY_WORKING_TRAJECTORY");
            var stations = Enumerable.Range(0, 17).Select(i => String.Join("\t", i, 0, i == 6 ? -4 : -i, i * 4));
            var high = Parse("WELL\thigh\t17\n" + String.Join("\n", stations) + "\n", "Wells").Items[0];
            var selected = Operations.WorkingStations(high);
            Check(selected.Contains(5) && selected.Contains(6) && selected.Length <= 8,
                "Highest inclination segment adds both MD stations outside uniform quartiles");
            Reject(() => Operations.CheckWorkingStations(high, true, md => new Point3(md / 4, 0, -md / 4),
                md => new Point3(md / 4, 0, md == 24 ? -4 : -md / 4)), "GEOLOGY_WORKING_TRAJECTORY");
        }

        private static void VerifyGeometryTolerance(GeoItem grid)
        {
            Check(Operations.WithinMillimetre(4940000.0009, 4940000), "Sub-millimetre horizontal roundoff");
            Check(!Operations.WithinMillimetre(4940000.0011, 4940000), "Independent wellhead shift");
            Check(!Operations.WithinMillimetre(21574000.02, 21574000), "Prefixed X cannot increase tolerance");
            Check(!Operations.WithinMillimetre(Double.NaN, 0) && !Operations.WithinMillimetre(0, Double.NaN),
                "Unknown coordinates");
            Operations.CheckGridNode(grid, 0, 0, new Point3(10, 20, -1));
            Operations.CheckPillarTopology(false, 0, 0);
            Reject(() => Operations.CheckPillarTopology(true, 1, 1), "INVALID_ARGUMENT");
            Check(Operations.SameTangent(1.2, 2 * Math.PI, 1.2, 0), "North wrapping");
            Check(Operations.SameTangent(0, Double.NaN, 0, 0.4), "Undefined vertical azimuth");
            Check(!Operations.SameTangent(1.2, Double.NaN, 1.2, 0.4), "Undefined oblique azimuth");
            Check(!Operations.SameTangent(1.6, 1, 1.6, 1.1), "Changed azimuth");
            Check(!Operations.SameTangent(1.6, 1, 1.7, 1), "Changed inclination");
            Check(!Operations.SameTangent(Double.NaN, 1, 1.7, 1), "Missing inclination");
            Operations.CheckGridNode(grid, 0, 1, new Point3(10.0009, 20, -10));
            Reject(() => Operations.CheckGridNode(grid, 0, 1, new Point3(10.0011, 20, -10)), "INVALID_ARGUMENT");
            Reject(() => Operations.CheckGridNode(grid, 0, 1, new Point3(10, 19.998, -10)), "INVALID_ARGUMENT");
            Reject(() => Operations.CheckGridNode(grid, 0, 1, new Point3(10, 20, -10.01)), "INVALID_ARGUMENT");
            Reject(() => Operations.CheckGridNode(grid, 0, 1, new Point3(10, Double.NaN, -10)), "INVALID_ARGUMENT");
        }

        private static void VerifyPriorStages(string shapes, string stations)
        {
            Check(Droid.Empty.IsEmpty && !String.IsNullOrWhiteSpace(Droid.Empty.ToString()),
                "A nonempty Droid string does not guarantee a persistent ID");
            Reject(() => new GeoIdentity("SURFACE", "top", Droid.Empty), "GEOLOGY_ID_UNAVAILABLE");
            Reject(() => new GeoIdentity("WELL", "A", null), "GEOLOGY_ID_UNAVAILABLE");
            Reject(() => GeoIdentity.PermanentId(Droid.Empty, "PORO"), "GEOLOGY_ID_UNAVAILABLE");
            var map = Parse(shapes);
            var wells = Parse(stations, "Wells");
            var history = new GeoImportHistory("verified-project");
            var invalid = map.Items.Select(x => new GeoIdentity(x.Kind, x.Name, new Droid("test", "duplicate"))).ToArray();
            bool blocked = false;
            try { history.Record(map, true, invalid.Length, invalid, invalid, LocalMetres); }
            catch (InvalidOperationException) { blocked = true; }
            Check(blocked && !history.Imported(map), "Different names cannot hide duplicate raw Ocean IDs");
            var ids = Identities(map);
            history.Record(map, true, ids.Length, ids, ids, LocalMetres);
            var bytes = Encoding.UTF8.GetBytes(Header + shapes);
            int reads = 0;
            Func<string, string, GeoBatch> load = (file, digest) => {
                reads++;
                Check(file == map.SourceFile && digest == map.Digest, "Reload by original basename and SHA-256");
                using (var input = new MemoryStream(bytes)) return GeoBatch.VerifyAndParse(input, digest, file);
            };
            var live = map.Items[0];
            Func<GeoBatch, bool> check = prior => {
                var expected = prior.Items[0];
                for (int i = 0; i < expected.Z.Length; i++)
                    Operations.CheckPoint(expected, i, live.X[i], live.Y[i], live.Z[i]);
                return true;
            };
            Check(history.PriorIssue(load, check) == null && reads == 1, "Matching prior contents");
            live.Z[0] += 12;
            var issue = history.PriorIssue(load, check);
            Check(issue != null && issue.Code == "GEOLOGY_PRIOR_MISMATCH" && issue.Target == "Map" &&
                history.Owns(true, ids.Length, ids), "Droid unchanged but a surface node was edited in place");
            live.Z[0] -= 12;
            bytes[bytes.Length - 2] ^= 1;
            issue = history.PriorIssue(load, check);
            Check(issue != null && issue.Code == "GEOLOGY_PRIOR_SOURCE" && issue.Message.Contains("GEOLOGY_HASH_MISMATCH"),
                "A changed prior input is rejected before comparing objects");
            bytes[bytes.Length - 2] ^= 1;
            issue = history.PriorIssue((file, digest) => { throw new FileNotFoundException("private-path"); }, check);
            Check(issue != null && issue.Code == "GEOLOGY_PRIOR_SOURCE" && !issue.Message.Contains("private-path"),
                "A missing staged input blocks append without disclosing the directory");
            Check(history.PriorIssue(load, check) == null, "Restaging the original input resolves the prior issue");
            var more = Identities(wells);
            var all = ids.Concat(more).ToArray();
            history.Record(wells, true, all.Length, all, more, LocalMetres);
            int verified = 0;
            issue = history.PriorIssue((file, digest) => file == wells.SourceFile ? Parse(stations, "Wells") : load(file, digest),
                prior => { verified++; return prior.Stage == "Wells" || check(prior); });
            Check(issue == null && verified == 2, "Both prior stages are checked before the third import");
            issue = history.PriorIssue((file, digest) => wells, prior => true);
            Check(issue != null && issue.Code == "GEOLOGY_PRIOR_SOURCE", "A different stage cannot replace a prior file");
            var switched = history.ForSession("different");
            Check(switched.PriorIssue((file, digest) => { throw new Exception(); }, check) == null,
                "No stale inputs survive a project switch");
        }

        private static void VerifyTops(string well, string line, string grid)
        {
            string header = Header.Replace("示例-01", "CL");
            var map = Parse(line, "Map", header);
            var wells = Parse(well.Replace("A-1", "CL_A-1"), "Wells", header);
            var model = Parse(grid, "Grid", header);
            var logs = new string('d', 64);
            string input = "TOPS\tCL_Tops\t" + wells.Digest + "\t" + logs + "\t3\t3\n" +
                "HORIZON\td3-1\t1\nCL_A-1\t1\t1\t2\t99\n" +
                "HORIZON\td3-2\t1\nCL_A-1\t3\t1\t2\t97\n" +
                "HORIZON\td4-1\t1\nCL_A-1\t6\t1\t2\t94\n";
            Func<string, GeoBatch> read = value => Parse(value, "Tops", header);
            var batch = read(input);
            var item = batch.Items.Single();
            Check(batch.Stage == "Tops" && batch.Count == 3 && item.Name == "CL_Tops" &&
                item.Tops.WellsSha == wells.Digest && item.Tops.LogsSha == logs &&
                item.Tops.Horizons.SequenceEqual(new[] {"d3-1", "d3-2", "d4-1"}) &&
                item.Tops.Offsets.SequenceEqual(new[] {0,1,2,3}) && item.Md[1] == 3 && item.Z[2] == 94,
                "Picks bind the survey, log archive, ordered D horizons and actual MD/XYZ");
            Check(GeoTops.CompareZone("d3-10", "d3-2") > 0, "Numeric subhorizon ordering");
            foreach (var bad in new [] {
                input.Replace("CL_Tops", "other_Tops"), input.Replace(wells.Digest, "sha"),
                input.Replace(logs, "LOG"), input.Replace("\t3\t3\n", "\t65\t50001\n"),
                input.Replace("\t3\t3\n", "\t3\t2\n"), input.Replace("d4-1", "d5-1"),
                input.Replace("d4-1", "d3-3"), input.Replace("d3-1", "d3-2"),
                input.Replace("d3-2", "d3-02"), input.Replace("d4-1", "d4-2"),
                input.Replace("d4-1", "d4-1/extra"), input.Replace("CL_A-1", "A-1"),
                input.Replace("CL_A-1\t3", "CL_a-1\t3"), input.Replace("CL_A-1\t3", "CL_A-1\t1"),
                input.Replace("CL_A-1\t1", "CL_A-1\t-1"), input.Replace("\t97\n", "\t99\n"),
                input.Replace("\t97\n", "\tNaN\n"), input.Replace("\t97\n", "\tInfinity\n"),
                input.Replace("\t3\t3\n", "\t3\t4\n").Replace("d3-1\t1\n", "d3-1\t2\nCL_A-1\t0\t1\t2\t100\n"),
                input + "\n", input + line
            }) Reject(() => read(bad));
            var history = new GeoImportHistory().ForSession("test-1");
            var ids = new List<GeoIdentity>();
            foreach (var prior in new[] {wells, model, map})
            {
                Check(!history.CanAddTops(batch), "All three receipts required");
                var added = Identities(prior);
                ids.AddRange(added);
                history.Record(prior, true, ids.Count, ids, added, LocalMetres);
            }
            Check(history.CanAddTops(batch) && !history.CanAddTops(read(input.Replace(wells.Digest, new string('e', 64)))) &&
                !history.CanAddTops(Parse(input, "Tops", header.Replace("aaaaaaaa", "bbbbbbbb"))) &&
                !history.ForSession("test-2").CanAddTops(batch), "Session, group and exact surveyed file required");
            var topIds = Identities(batch);
            ids.AddRange(topIds);
            history.Record(batch, true, ids.Count, ids, topIds, LocalMetres);
            Check(history.Check(batch, history.Owns(true, ids.Count, ids), topIds, true).Verified &&
                !history.Check(batch, true, Identities(batch, "changed"), true).Verified, "Top collection ownership");
            var altered = new GeoIdentity("TOPS", item.Name, new Droid("test", "Tops0"), "different markers");
            ids[ids.Count - 1] = altered;
            Check(!history.Owns(true, ids.Count, ids), "Child or marker ID changes revoke ownership");
        }

        private static void VerifyLogs(string well, string line, string grid)
        {
            string header = Header.Replace("示例-01", "CL");
            var map = Parse(line, "Map", header);
            var wells = Parse(well.Replace("A-1", "CL_A-1"), "Wells", header);
            var model = Parse(grid, "Grid", header);
            string sha = new string('e', 64), other = new string('b', 64);
            string topText = "TOPS\tCL_Tops\t" + wells.Digest + "\t" + sha + "\t2\t2\n" +
                "HORIZON\td3-1\t1\nCL_A-1\t1\t1\t2\t99\nHORIZON\td4-1\t1\nCL_A-1\t6\t1\t2\t94\n";
            var tops = Parse(topText, "Tops", header);
            string prefix = "LOGS\t" + wells.Digest + "\t" + sha + "\t";
            string poro = "CURVE\tPORO\tCL_PROS\t1\t2\nWELL\tCL_A-1\t2\n0\t1.5e-1\n20.5\t1\n";
            string lith = "CURVE\tLITH\tCL_LITH_CODE\t1\t1\nWELL\tCL_A-1\t1\n10\t0\n";
            string text = prefix + "2\t2\t3\n" + poro + lith;
            Func<string, GeoBatch> read = value => Parse(value, "Logs", header);
            var logs = read(text);
            Check(logs.Digest.Length == 64 && logs.WellsSha == wells.Digest && logs.LogsSha == sha &&
                logs.Stage == "Logs" && logs.Count == 3 && logs.Summary == "LOG=2" &&
                logs.Items[0].Log.Curve == "PORO" && logs.Items[1].Log.Curve == "LITH", "Log version receipts");
            Check(read(prefix + "1\t1\t2\n" + poro).Summary == "LOG=1" &&
                read(prefix + "1\t1\t1\n" + lith).Count == 1 &&
                read(text.Replace("\t0\n", "\t999\n")).Items[1].Log.Curves[0].Values[0] == 999,
                "Single version, one-point curve and LITH upper bound");
            var series = logs.Items[0].Log.Curves.Single();
            Check(series.Md[0] == 0 && series.Values[0] == 0.15 && series.Values[1] == 1 &&
                logs.Items[1].Log.Curves[0].Values[0] == 0, "Decimal fraction, upper bound and real zero code");
            foreach (string invalid in new [] {
                text.Replace("LOGS", "LOG"), text.Replace(sha, sha.ToUpperInvariant()),
                text.Replace(wells.Digest, "x"), text.Replace("2\t2\t3\n", "3\t2\t3\n"),
                text.Replace("2\t2\t3\n", "2\t2049\t3000\n"), text.Replace("2\t2\t3\n", "2\t2\t1000001\n"),
                text.Replace("2\t2\t3\n", "2\t2\t4\n"), text.Replace("2\t2\t3\n", "2\t3\t3\n"),
                text.Replace("CL_PROS", "CL_PORO"), text.Replace("CL_LITH_CODE", "A_LITH_CODE"),
                text.Replace("LITH\t", "LITHO\t"), text.Replace("PORO\t", "PERM\t"),
                text.Replace(poro + lith, lith + poro), prefix + "2\t2\t4\n" + poro + poro,
                prefix + "2\t2\t2\n" + lith + lith,
                prefix + "1\t2\t2\nCURVE\tPORO\tCL_PROS\t2\t2\nWELL\tCL_A-1\t1\n10\t1\nWELL\tCL_a-1\t1\n1\t1\n",
                text.Replace("CL_A-1", "Q_A-1"), text.Replace("CL_A-1\t1", "CL_a-1\t1"),
                text.Replace("CL_A-1\t2", "CL_A-1\t0"), text.Replace("CL_A-1\t2", "CL_A-1\t3"),
                text.Replace("0\t1.5", "-1\t1.5"), text.Replace("20.5", "0"), text.Replace("20.5", "NaN"),
                text.Replace("1.5e-1", "1.00001"), text.Replace("1.5e-1", "0"), text.Replace("1.5e-1", "1e-90"),
                text.Replace("1.5e-1", "-0.001"), text.Replace("1.5e-1", "NaN"), text.Replace("1.5e-1", "1,5"),
                text.Replace("\t0\n", "\t0.5\n"), text.Replace("\t0\n", "\t-1\n"),
                text.Replace("\t0\n", "\t1000\n"), text.Replace("\t0\n", "\t1e-500\n"),
                text.TrimEnd(), text.Replace("\n", "\r\n"), text + "\n", text + lith
            }) Reject(() => read(invalid));
            Reject(() => Parse(text, "Logs", "\uFEFF" + header));
            Operations.CheckLogRange(series, 0, 20.5);
            Reject(() => Operations.CheckLogRange(series, 0, 20.49), "GEOLOGY_LOGS_TRAJECTORY");
            Reject(() => Operations.CheckLogRange(series, 0.01, 20.5), "GEOLOGY_LOGS_TRAJECTORY");
            Reject(() => Operations.CheckLogRange(series, Double.NaN, 20.5), "GEOLOGY_LOGS_TRAJECTORY");
            ExerciseOceanValues(logs);
            VerifyLogSamples(series, logs.Items[1].Log.Curves.Single());
            VerifyLogHistory(map, wells, model, logs, tops, read(text.Replace(sha, other)),
                Parse(topText.Replace(sha, other), "Tops", header), read(text.Replace(wells.Digest, other)),
                Parse(text, "Logs", header.Replace("aaaaaaaa", "bbbbbbbb")));
            foreach (string member in new[] { "CanCreateWellLog", "CreateWellLog", "SetSamples (2)" })
            {
                string stage = "CL_PROS / CL_A-1: " + member;
                var error = Operations.GeologyWriteError(stage, false, new NotImplementedException());
                Check(error.Code == "GEOLOGY_IMPORT_ERROR" && error.Target == stage &&
                    error.Message.Contains(stage) && error.Message.Contains("NotImplementedException"),
                    "A possibly partial write identifies the exact curve and API call");
            }
        }

        private static void VerifyLogSamples(GeoLog.Series poro, GeoLog.Series lith)
        {
            double md = 0, value = 0;
            Action<IEnumerable<GeoLog.Point>> compare = rows =>
                Operations.CompareLogSamples(poro, true, rows, ref md, ref value);
            var points = Operations.LogSamples(poro).ToArray();
            compare(new[] { new GeoLog.Point(0.0005, 0.15f), points[1] });
            Check(md == 0.0005 && value > 0 && value < 1e-6, "Measured MD and float conversion residuals");
            foreach (var rows in new[] {
                points.Take(1), points.Concat(points), points.Reverse(),
                new[] { points[0], new GeoLog.Point(20.5, 1, 20.5, false) },
                new[] { points[0], new GeoLog.Point(20.5, 1, Double.NaN, true) },
                new[] { points[0], new GeoLog.Point(20.5, 1, 20.5000000001, true) },
                new[] { new GeoLog.Point(0.002, 0.15f), points[1] },
                new[] { new GeoLog.Point(0, 0.151f), points[1] },
                new[] { new GeoLog.Point(0, Single.NaN), points[1] },
                new[] { new GeoLog.Point(0, 0f), points[1] }
            }) Reject(() => compare(rows), "GEOLOGY_LOGS_MISMATCH");
            Reject(() => Operations.CompareLogSamples(lith, false, new[] { new GeoLog.Point(10, 0.0000001f) },
                ref md, ref value), "GEOLOGY_LOGS_MISMATCH");
            var keys = new[] { new[] { "LOG", "version", "porosity", "fraction", "%" },
                new[] { "WELL_LOG", "curve1", "well1", "A" }, new[] { "WELL_LOG", "curve2", "well2", "B" } };
            var digest = Operations.LogFingerprint(keys);
            Check(digest.Length == 64 && digest == Operations.LogFingerprint(keys.Reverse()) &&
                digest != Operations.LogFingerprint(keys.Take(2)), "Order-independent complete log identity");
            foreach (var row in keys)
                for (int field = 0; field < row.Length; field++)
                {
                    var prior = row[field];
                    row[field] += "x";
                    Check(digest != Operations.LogFingerprint(keys), "Each log identity and unit contributes to the digest");
                    row[field] = prior;
                }
        }

        private static void VerifyLogHistory(GeoBatch map, GeoBatch wells, GeoBatch model, GeoBatch logs, GeoBatch tops,
            GeoBatch otherLogs, GeoBatch otherTops, GeoBatch wrongWells, GeoBatch wrongGroup)
        {
            foreach (bool logsFirst in new[] {true, false})
            {
                var history = new GeoImportHistory().ForSession("logs");
                var ids = new List<GeoIdentity>();
                Action<GeoBatch> record = part => {
                    var added = Identities(part);
                    ids.AddRange(added);
                    history.Record(part, true, ids.Count, ids, added, LocalMetres);
                };
                foreach (var stage in new[] {wells, map, model})
                {
                    Check(!history.CanAddLogs(logs), "Wait for all mandatory stages");
                    record(stage);
                }
                Check(history.CanAddLogs(logs) && !history.CanAddLogs(wrongWells) && !history.CanAddLogs(wrongGroup) &&
                    !history.ForSession("other").CanAddLogs(logs), "Match project, group, wells digest");
                record(logsFirst ? logs : tops);
                Check(logsFirst ? history.CanAddTops(tops) && !history.CanAddTops(otherTops) :
                    history.CanAddLogs(logs) && !history.CanAddLogs(otherLogs), "Tops and Logs must share original observations");
                record(logsFirst ? tops : logs);
                Check(!history.CanAddLogs(logs) && history.Owns(true, ids.Count, ids) &&
                    history.Check(wells, true, Identities(wells), true).Verified &&
                    history.Check(logs, true, Identities(logs), true).Verified &&
                    !history.Check(otherLogs, true, Identities(logs), true).Verified, "No replacement or stale digest");
                var edited = ids.Where(id => id.Id != Identities(logs)[0].Id).ToList();
                edited.Add(new GeoIdentity("LOG", logs.Items[0].Name, new Droid(Identities(logs)[0].Id), "changed"));
                Check(!history.Owns(true, ids.Count, edited), "A replaced child revokes ownership");
            }
        }

        private static void VerifyFaults(string well, string grid)
        {
            string header = Header.Replace("示例-01", "CL");
            string a = "LINE\tCL_fault1_stick1\t3\n1\t2\t-7\n2\t2\t-4\n2\t2\t-1\n";
            string b = "LINE\tCL_fault1_stick2\t2\n3\t4\t-8\n3\t4\t-6\n";
            string c = "LINE\tCL_fault17_stick3\t2\n5\t6\t-9\n7\t8\t-5\n";
            string ignored = "LINE\tCL_boundary\t2\n0\t0\t0\n1\t1\t0\n" +
                "LINE\tCL_trace1\t2\n0\t0\t0\n1\t1\t1\nPOINTS\tCL_fault9_stick4\t1\n2\t3\t4\n" +
                "LINE\tXX_fault2_stick5\t2\n5\t6\t7\n8\t9\t10\n";
            Func<string, GeoBatch> parse = text => Parse(text, "Map", header);
            var map = parse(ignored + a + b + c);
            var faults = map.AsFaults();
            Check(faults.SourceFile == map.SourceFile && faults.Digest == map.Digest && faults.Group == map.Group &&
                faults.Name == "CL_Faults_aaaaaaaa" && faults.Stage == "Faults" && map.Stage == "Map" &&
                map.Items.Count == 7 && faults.Summary == "FAULT=2" && faults.Count == 7,
                "One immutable file and two distinct stages");
            Check(faults.Items[0].Name == "CL_fault1" && faults.Items[1].Name == "CL_fault17" &&
                faults.Items[0].Sticks.Length == 2 && faults.Items[1].Sticks.Single().Name == "CL_fault17_stick3" &&
                faults.Items[0].Sticks[0].Z[0] == -7 && faults.Items[0].Sticks[0].X[0] == 1,
                "Only exact Map LINE sticks, in order, with no renumbering or transformation");
            Reject(() => parse(ignored).AsFaults(), "GEOLOGY_FAULTS_EMPTY");
            Reject(() => faults.AsFaults(), "GEOLOGY_FAULTS_INVALID");
            Reject(() => Parse(well, "Wells", header).AsFaults(), "GEOLOGY_FAULTS_INVALID");
            foreach (object stage in new object[] { null, false, "faults", "Map", "Faults ", "Grid" })
                Reject(() => GeoBatch.Read(new Inputs(new Dictionary<string, object> { { "stage", stage } })),
                    "INVALID_ARGUMENT");
            foreach (string invalid in new[] {
                a + c, b + a, a + b + c.Replace("stick3", "stick2"), a.Replace("fault1", "fault9") + b,
                a.Replace("fault1", "fault2147483648"),
                a.Replace("2\t2\t-4", "1\t2\t-7"), a.Replace("2\t2\t-1", "1\t2\t-7"),
                a.Replace("-4", "-7").Replace("-1", "-7")
            }) Reject(() => parse(invalid).AsFaults(), "GEOLOGY_FAULTS_INVALID");
            var many = Enumerable.Range(1, GeoBatch.MaxFaults + 1)
                .Select(n => "LINE\tCL_fault" + n + "_stick" + n + "\t2\n1\t2\t-6\n2\t3\t-4\n").ToArray();
            Check(parse(String.Concat(many.Take(GeoBatch.MaxFaults))).AsFaults().Items.Count == GeoBatch.MaxFaults,
                "Bounded interpretation count");
            Reject(() => parse(String.Concat(many)).AsFaults(), "GEOLOGY_FAULTS_INVALID");
            ExerciseOceanValues(faults);
            var expected = faults.Items[0];
            var lines = Operations.FaultPolylines(expected);
            Reject(() => Operations.CheckFaultPolylines(expected, lines.Reverse()), "GEOLOGY_FAULTS_MISMATCH");
            Reject(() => Operations.CheckFaultPolylines(expected, lines.Take(1)), "GEOLOGY_FAULTS_MISMATCH");
            Reject(() => Operations.CheckFaultPolylines(expected, lines.Concat(lines)), "GEOLOGY_FAULTS_MISMATCH");
            Func<double, FaultInterpretationPolyline[]> shifted = d => new[] {
                new FaultInterpretationPolyline(new Polyline3(new[] {
                    new Point3(1 + d, 2 + d, -7), new Point3(2, 2, -4), new Point3(2, 2, -1) }, false)), lines[1] };
            Check(Math.Abs(Operations.CheckFaultPolylines(expected, shifted(0.0005)) - Math.Sqrt(2) * 0.0005) < 1e-10,
                "Actual Euclidean offset in metres");
            Reject(() => Operations.CheckFaultPolylines(expected, shifted(0.0008)), "GEOLOGY_FAULTS_MISMATCH");
            var signature = Operations.FaultFingerprint(expected, map.Digest, "folder", "fault");
            Check(signature.Length == 64 && signature == signature.ToLowerInvariant() &&
                signature != Operations.FaultFingerprint(expected, map.Digest, "other", "fault") &&
                signature != Operations.FaultFingerprint(expected, map.Digest, "folder", "other") &&
                signature != Operations.FaultFingerprint(expected, "another digest", "folder", "fault"),
                "Signature includes folder, native object and original Map");
            int reads = 0;
            faults.VerifyFaultSource(source => {
                Check(Object.ReferenceEquals(source, map), "Use the same verified input, not another file read");
                reads++;
                return source.Items.Count;
            });
            Check(reads == 1, "Recheck the original Map alongside the new interpretation");
            Reject(() => faults.VerifyFaultSource(source => source.Items.Count - 1), "GEOLOGY_PRIOR_MISMATCH");
            Reject(() => faults.VerifyFaultSource(source => {
                var line = source.Items.Single(x => x.Name == "CL_fault1_stick1");
                Operations.CheckPoint(line, 0, line.X[0] + 1, line.Y[0], line.Z[0]);
                return source.Items.Count;
            }), "GEOLOGY_PRIOR_MISMATCH");
            var alias = parse(ignored + a + b + c);
            alias.SourceFile = "another-copy.tsv";
            VerifyFaultLedger(map, Parse(well, "Wells", header), Parse(grid, "Grid", header), faults,
                parse(a + b + c).AsFaults(), alias.AsFaults());
        }

        private static void VerifyFaultLedger(GeoBatch map, GeoBatch wells, GeoBatch grid, GeoBatch faults, GeoBatch other,
            GeoBatch alias)
        {
            var initial = new GeoFaultFolders(null);
            initial.Add("base", "Default", true);
            var after = new GeoFaultFolders(null);
            after.Add("base", "Default", true);
            after.Add("new", faults.Name, true);
            Check(initial.Matches(initial) && !initial.Matches(after) && initial.Matches(after, faults.Name) &&
                after.UniqueRoot("new", faults.Name) && after.HasName(faults.Name.ToUpperInvariant()),
                "Allow exactly one new root folder, no reuse even when empty");
            foreach (var change in new[] { "seismic", "rename", "nested", "extra", "replaced", "same-name" })
            {
                var altered = new GeoFaultFolders(change == "seismic" ? "project" : null);
                altered.Add(change == "replaced" ? "other" : "base", change == "rename" ? "edited" : "Default", true);
                altered.Add("new", faults.Name, change != "nested");
                if (change == "extra" || change == "same-name")
                    altered.Add("foreign", change == "same-name" ? faults.Name : "Other", true);
                Check(!initial.Matches(altered, faults.Name) && !after.Matches(altered),
                    "Detect foreign interpretation inventory change " + change);
            }
            var history = new GeoImportHistory("first");
            var ids = new List<GeoIdentity>();
            foreach (var prior in new[] {map, grid, wells})
            {
                Check(!history.CanAddFaults(faults), "Wait for the mandatory three stages");
                var added = Identities(prior);
                ids.AddRange(added);
                history.Record(prior, true, ids.Count, ids, added, LocalMetres, initial);
            }
            Check(history.CanAddFaults(faults) && !history.CanAddFaults(other) && !history.CanAddFaults(map) &&
                !history.ForSession("second").CanAddFaults(faults) && !history.SameFolders(after),
                "Map digest, session, stage and folder ownership");
            Check(alias.Digest == map.Digest && !history.CanAddFaults(alias), "Same bytes at a different basename");
            Check(!history.Check(faults, true, Identities(map), true).Verified, "Map receipt cannot verify Faults");
            var newIds = Identities(faults);
            ids.AddRange(newIds);
            history.Record(faults, true, ids.Count, ids, newIds, LocalMetres, after);
            Check(!history.Check(alias, true, newIds, true).StageOwned,
                "A different Map file cannot re-use the original fault receipt");
            Check(!history.CanAddFaults(faults) && history.Check(map, true, Identities(map), true).Verified &&
                history.Check(faults, true, newIds, true).Verified && history.SameFolders(after) &&
                !history.SameFolders(initial) && !history.Check(faults, true, Identities(map), true).Verified,
                "Independent immutable receipts sharing one physical file");
            var inputs = new[] {map, wells, grid}.ToDictionary(b => b.SourceFile);
            var stages = new HashSet<string>();
            Check(history.PriorIssue((file, digest) => inputs[file], prior => stages.Add(prior.Stage)) == null &&
                stages.SetEquals(new[] {"Map", "Wells", "Grid", "Faults"}), "Reproject only the Faults receipt on reload");
            var mismatch = history.PriorIssue((file, digest) => inputs[file], prior => prior.Stage != "Faults");
            Check(mismatch.Code == "GEOLOGY_PRIOR_MISMATCH" && mismatch.Target == "Faults",
                "A changed fault blocks subsequent optional writes");
        }

        private static void VerifyReceiptOwnership(string well, GeoBatch map)
        {
            var wells = Parse(well, "Wells");
            // Same names, exact same well stations, and even the same short group prefix.
            var other = Parse(well, "Wells", Header.Replace(new string('a', 64), new string('a', 63) + "b"));
            var reformatted = Parse(well.Replace("20.5", "20.500"), "Wells");
            Check(wells.Group != other.Group && wells.Digest != other.Digest &&
                wells.Items.Single().Md.SequenceEqual(other.Items.Single().Md), "Distinct groups with identical wells");
            Check(wells.Group == reformatted.Group && wells.Digest != reformatted.Digest &&
                wells.Items.Single().Md.SequenceEqual(reformatted.Items.Single().Md), "Equivalent data, different bytes");
            var ids = Identities(wells);
            var history = new GeoImportHistory().ForSession("project-A");
            var unrecorded = history.Check(wells, history.Owns(true, 1, ids), ids, true);
            Check(unrecorded.ContentMatches && !unrecorded.Verified && !unrecorded.StageOwned &&
                !unrecorded.Owned && !unrecorded.SameDigest, "Unknown commit cannot be inferred from matching data");
            Check(Operations.GeologyWriteError("Wells", true, new IOException()).Code == "COMMIT_UNVERIFIED",
                "Commit or dispose exception blocks automatic retry");
            Check(Operations.GeologyWriteError("Wells", false, new IOException()).Code == "GEOLOGY_IMPORT_ERROR",
                "Pre-commit exception");
            var partial = Operations.GeologyWriteError("Wells", false,
                new BridgeException("INVALID_VALUE", "Partial write", "CL_CS1"));
            Check(partial.Code == "GEOLOGY_IMPORT_ERROR" && partial.Target == "CL_CS1" &&
                partial.Message.Contains("INVALID_VALUE"), "Keep the target but block repeating a possible partial write");
            Check(Operations.CanReadGeoContent(true, true, true) &&
                !Operations.CanReadGeoContent(false, true, true) &&
                !Operations.CanReadGeoContent(true, false, true) &&
                !Operations.CanReadGeoContent(true, true, false), "Saved, read-only and foreign object checks are inventory only");
            history.Record(wells, true, 1, ids, ids, LocalMetres);
            bool owned = history.Owns(true, 1, ids);
            var exact = history.ForSession("project-A").Check(wells, owned, ids, true);
            Check(exact.Verified && exact.Owned && exact.SameGroup && exact.SameDigest &&
                exact.StageOwned && exact.ContentMatches, "Verified requires a complete receipt");
            var foreign = history.Check(other, owned, ids, true);
            Check(!foreign.Verified && foreign.ContentMatches && !foreign.SameGroup && !foreign.SameDigest &&
                !foreign.StageOwned, "Identical wells from a different batch");
            var different = history.Check(reformatted, owned, ids, true);
            Check(!different.Verified && different.SameGroup && !different.SameDigest && !different.StageOwned,
                "Same batch, wrong stage digest");
            Check(!history.Check(wells, owned, ids, false).Verified, "Same identities, changed contents");
            var replacement = Identities(wells, "-new");
            var replaced = history.Check(wells, owned, replacement, true);
            Check(!replaced.Verified && replaced.SameDigest && !replaced.StageOwned,
                "Same name and data with a different Droid");
            Check(!history.Check(wells, history.Owns(false, 1, ids), ids, true).Verified, "Project no longer unnamed");
            Check(!history.Check(wells, history.Owns(true, 2, ids), ids, true).Verified, "Untracked object");
            var mapIds = Identities(map);
            var incomplete = history.Check(map, owned, mapIds, true);
            Check(!incomplete.Verified && incomplete.SameGroup && !incomplete.SameDigest,
                "A receipt for another stage is insufficient");
            var switched = history.ForSession("project-B");
            Check(!switched.Check(wells, true, ids, true).Verified && !switched.Imported(wells), "Project switch");
            Check(!switched.ForSession("project-A").Check(wells, true, ids, true).Verified,
                "Returning to an old project cannot revive discarded receipts");
        }

        private static void ExerciseOceanValues(GeoBatch batch)
        {
            foreach (var item in batch.Items)
            {
                if (item.Kind == "WELL")
                {
                    var records = Operations.SurveyRecords(item).ToArray();
                    for (int n = 0; n < records.Length; n++) Operations.CheckStation(item, n, records[n]);
                    Check(records.Length > 0, "Derived tangents and station readback");
                    Check(records.Length == item.Md.Length && records[0].MD == 0 &&
                        records.Last().MD == item.Md.Last() && records.Last().Point.Z == item.Z.Last(), "Trajectory samples");
                    Check(records.Select((r, i) => Operations.WithinMillimetre(r.MD, item.Md[i]) &&
                        Operations.WithinMillimetre(r.Point.X, item.X[i]) && Operations.WithinMillimetre(r.Point.Y, item.Y[i]) &&
                        Operations.WithinMillimetre(r.Point.Z, item.Z[i])).All(x => x), "Every explicit XYZ/MD station");
                    var probes = Operations.WorkingStations(item);
                    Check(probes[0] == 0 && probes.Last() == records.Length - 1 &&
                        probes.Length <= 8 && probes.Distinct().Count() == probes.Length,
                        "Bounded MD stations include the wellhead and bottom");
                    // Value-level check only. The live trajectory transforms
                    // remain a separate gate in the actual Ocean host.
                    Func<double, Point3> point = md => records[Array.BinarySearch(item.Md, md)].Point;
                    Check(Operations.CheckWorkingStations(item, true, point, point) == probes.Length,
                        "Selected MD stations read back the original coordinates");
                }
                else if (item.Kind == "GRID")
                {
                    int countNodes = 0;
                    for (int n = 0; n < item.LayerSize; n++)
                    for (int k = 0; k <= item.Nz; k++)
                    {
                        double x = item.X0 + n % (item.Nx + 1) * item.Dx;
                        double y = item.Y0 + n / (item.Nx + 1) * item.Dy;
                        double z = item.Z[n + k * item.LayerSize];
                        Operations.CheckGridNode(item, n, k, new Point3(x, y, (float)z));
                        countNodes++;
                    }
                    Check(countNodes == item.Z.Length, "All pillar points including the base");
                }
                else if (item.Kind == "SURFACE")
                {
                    var sample = new StructuredSurfaceSample(0, 0, item.X[0], item.Y[0], item.Z[0]);
                    Check(sample.X == item.X[0] && sample.Y == item.Y[0] && sample.Value.Equals(item.Z[0]), "Surface point");
                }
                else if (item.Kind == "FAULT")
                {
                    var lines = Operations.FaultPolylines(item);
                    Check(Operations.CheckFaultPolylines(item, lines) == 0 && lines.Length == item.Sticks.Length,
                        "Exact, ordered and context-free Ocean fault polylines");
                }
                else if (item.Kind == "LOG")
                {
                    int total = 0;
                    double md = 0, value = 0;
                    foreach (var row in item.Log.Curves)
                    {
                        Operations.CompareLogSamples(row, item.Log.Curve == "PORO", Operations.LogSamples(row), ref md, ref value);
                        total += row.Md.Length;
                    }
                    Check(total == item.Log.Samples && md == 0 && value <= (item.Log.Curve == "PORO" ? 1e-6 : 0),
                        "Whole-version Double MD and Single value conversion");
                }
                else if (item.Kind == "TOPS")
                {
                    Check(item.Tops.Offsets.Last() == batch.Count && item.Md.Length == batch.Count,
                        "Well top observation totals");
                    for (int i = 0; i < item.Md.Length; i++)
                    {
                        var point = new Point3(item.X[i], item.Y[i], item.Z[i]);
                        Operations.CheckPoint(item, i, point.X, point.Y, point.Z);
                        Check(item.Md[i] >= 0, "Well top MD");
                    }
                }
                else if (item.Kind == "LINE" || item.Kind == "POINTS")
                {
                    var points = item.Z.Select((value, i) => new Point3(item.X[i], item.Y[i], value));
                    IPoint3Set saved = item.Kind == "LINE" ? (IPoint3Set)new Polyline3(points, false) : new Point3Set(points);
                    Check(saved.Count() == item.Z.Length, "Polyline / point set");
                }
            }
        }
    }
}
