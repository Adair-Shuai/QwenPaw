using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using Slb.Ocean.Core;

namespace UGSci.PetrelBridge
{
    // A data-only exchange format. Coordinates are Ocean-native, with elevation
    // positive upward. I is the fastest varying axis, K increases downwards.
    internal sealed class GeoItem
    {
        internal string Kind, Name;
        internal GeoTops Tops;
        internal GeoLog Log;
        internal GeoItem[] Sticks;
        internal int Nx, Ny, Nz;
        internal double[] X, Y, Z, Md;
        internal double X0, Y0, Dx, Dy;
        internal float[][] Values;
        internal int Missing;
        internal int LayerSize { get { return (Nx + 1) * (Ny + 1); } }
        internal int CellCount { get { return Nx * Ny * Nz; } }
    }

    // Construct only from an existing scene, never from uncommitted objects.
    // Ocean's Droid.Empty has a nonempty string representation.
    internal sealed class GeoIdentity
    {
        internal readonly string Id, Key;

        internal static string PermanentId(Droid id, string target)
        {
            if (Object.ReferenceEquals(id, null) || id.IsEmpty)
                throw new BridgeException("GEOLOGY_ID_UNAVAILABLE", "Missing permanent Ocean object ID.", target);
            return id.ToString();
        }

        internal GeoIdentity(string kind, string name, Droid id, string children = "")
        {
            Id = PermanentId(id, name);
            Key = kind + "\n" + name + "\n" + Id + "\n" + children;
        }
    }

    // Bound to one unpersisted project token. A stage can be admitted once,
    // in any order, and only after the post-commit readback has succeeded.
    internal sealed class GeoImportHistory
    {
        private sealed class Receipt
        {
            internal string File, Digest, LogsSha;
            internal HashSet<string> Ids;
        }

        internal sealed class Evidence
        {
            internal bool Owned, SameGroup, SameDigest, StageOwned, ContentMatches;
            internal bool Verified
            {
                get { return Owned && SameGroup && SameDigest && StageOwned && ContentMatches; }
            }
        }

        internal readonly string Session;
        private string group;
        private string reference;
        private GeoFaultFolders folders;
        private readonly Dictionary<string, Receipt> stages = new Dictionary<string, Receipt>();
        private HashSet<string> ids = new HashSet<string>();

        internal GeoImportHistory(string session = null) { Session = session; }

        internal BridgeException InitialIssue(bool dirty)
        {
            // A committed stage normally makes the unsaved project dirty.
            // A failed or unverified submission has no receipt and cannot opt out.
            return dirty && stages.Count == 0 ? new BridgeException("GEOLOGY_INITIAL_DIRTY",
                "A new test project must have no unsaved changes before the first import.", "project") : null;
        }

        internal GeoImportHistory ForSession(string session)
        {
            if (String.IsNullOrEmpty(session)) throw new ArgumentException("Missing project token.");
            return Session == session ? this : new GeoImportHistory(session);
        }

        internal bool Owns(bool unnamed, int total, IEnumerable<GeoIdentity> current)
        {
            return unnamed && total == ids.Count && ids.SetEquals(current.Select(x => x.Key));
        }

        internal bool SameGroup(GeoBatch batch) { return group == null || group == batch.Group; }
        internal bool Imported(GeoBatch batch) { return stages.ContainsKey(batch.Stage); }

        internal bool CanAddTops(GeoBatch batch)
        {
            return batch.Stage == "Tops" && batch.Items.Count == 1 && batch.Items[0].Tops != null &&
                CanAddObservations(batch, "Logs");
        }

        internal bool CanAddLogs(GeoBatch batch)
        {
            return batch.Stage == "Logs" && batch.Items.Count >= 1 && batch.Items.Count <= 2 &&
                batch.Items.All(i => i.Log != null) && CanAddObservations(batch, "Tops");
        }

        internal bool SameFaultSource(GeoBatch batch)
        {
            Receipt map;
            return batch.Stage == "Faults" && SameGroup(batch) && stages.TryGetValue("Map", out map) &&
                map.Digest == batch.Digest && String.Equals(map.File, batch.SourceFile, StringComparison.OrdinalIgnoreCase);
        }

        internal bool CanAddFaults(GeoBatch batch)
        {
            return SameFaultSource(batch) && !Imported(batch) && stages.ContainsKey("Wells") &&
                stages.ContainsKey("Grid") && batch.Items.Count > 0 && batch.Items.All(i => i.Kind == "FAULT");
        }

        internal bool SameFolders(GeoFaultFolders current)
        {
            return folders == null || folders.Matches(current);
        }

        private bool CanAddObservations(GeoBatch batch, string companion)
        {
            Receipt wells, other;
            return SameGroup(batch) && !Imported(batch) && stages.ContainsKey("Map") &&
                stages.ContainsKey("Grid") && stages.TryGetValue("Wells", out wells) &&
                wells.Digest == batch.WellsSha && !String.IsNullOrEmpty(batch.LogsSha) &&
                (!stages.TryGetValue(companion, out other) || other.LogsSha == batch.LogsSha);
        }
        internal bool SameReference(GeoReference frame)
        {
            return frame != null && (reference == null || reference == frame.Signature);
        }

        // Several exports can contain exactly the same well names and stations.
        // Readback alone cannot prove that this session imported the requested file.
        internal Evidence Check(GeoBatch batch, bool owned, IEnumerable<GeoIdentity> found, bool contentMatches)
        {
            Receipt receipt;
            bool sameGroup = SameGroup(batch);
            bool recorded = stages.TryGetValue(batch.Stage, out receipt);
            bool sameDigest = sameGroup && recorded && receipt.Digest == batch.Digest;
            return new Evidence {
                Owned = owned, SameGroup = sameGroup, SameDigest = sameDigest,
                StageOwned = sameDigest && (batch.Stage != "Faults" || SameFaultSource(batch)) &&
                    receipt.Ids.SetEquals(found.Select(x => x.Key)), ContentMatches = contentMatches
            };
        }

        // Only the existing staged basename and digest survive a call. Read at
        // most five earlier stages sequentially. Faults and Map share one
        // physical input but have independent object sets and receipts.
        internal BridgeException PriorIssue(Func<string, string, GeoBatch> reload, Func<GeoBatch, bool> verify)
        {
            foreach (var pair in stages)
            {
                var receipt = pair.Value;
                GeoBatch prior;
                try
                {
                    prior = reload(receipt.File, receipt.Digest);
                    if (pair.Key == "Faults") prior = prior.AsFaults();
                    if (prior.Digest != receipt.Digest || prior.Stage != pair.Key || !SameGroup(prior))
                        throw new InvalidDataException();
                }
                catch (Exception e)
                {
                    var cause = e as BridgeException;
                    return new BridgeException("GEOLOGY_PRIOR_SOURCE",
                        "The earlier " + pair.Key + " input cannot be verified (" +
                        (cause == null ? e.GetType().Name : cause.Code) +
                        "). Run geology.check on that stage from the original batch to restore a missing input.", pair.Key);
                }
                try
                {
                    if (verify(prior)) continue;
                }
                catch (Exception e)
                {
                    return new BridgeException("GEOLOGY_PRIOR_MISMATCH",
                        "Recheck the earlier " + pair.Key + " objects. " + e.Message, pair.Key);
                }
                return new BridgeException("GEOLOGY_PRIOR_MISMATCH",
                    "The earlier " + pair.Key + " objects no longer match the verified import.", pair.Key);
            }
            return null;
        }

        internal void Record(GeoBatch batch, bool unnamed, int total, IEnumerable<GeoIdentity> current,
            IEnumerable<GeoIdentity> added, GeoReference frame, GeoFaultFolders currentFolders = null)
        {
            var snapshot = current.ToArray();
            var stageIds = new HashSet<string>(added.Select(x => x.Key));
            var next = new HashSet<string>(ids);
            next.UnionWith(stageIds);
            if (!SameReference(frame) || !frame.Metric || !unnamed || !SameGroup(batch) || Imported(batch) ||
                (batch.Stage == "Logs" && !CanAddLogs(batch)) || (batch.Stage == "Tops" && !CanAddTops(batch)) ||
                (batch.Stage == "Faults" ? !CanAddFaults(batch) || folders == null ||
                    !folders.Matches(currentFolders, batch.Name) : !SameFolders(currentFolders)) ||
                stageIds.Count != batch.Items.Count ||
                next.Count != ids.Count + batch.Items.Count ||
                total != next.Count || snapshot.Length != total || snapshot.Select(x => x.Id).Distinct().Count() != total ||
                !next.SetEquals(snapshot.Select(x => x.Key)))
                throw new InvalidOperationException("Unexpected object or project change after import.");
            stages.Add(batch.Stage, new Receipt { File = GeoBatch.FileName(batch.SourceFile),
                Digest = batch.Digest, LogsSha = batch.LogsSha, Ids = stageIds });
            ids = next;
            folders = currentFolders;
            group = batch.Group;
            reference = frame.Signature;
        }
    }

    internal sealed partial class GeoBatch
    {
        internal const int MaxRecords = 3000000;
        internal const int MaxObjects = 2048;
        internal string Name, Digest, Group, Stage, SourceFile, WellsSha, LogsSha;
        internal int Count;
        internal readonly List<GeoItem> Items = new List<GeoItem>();
        internal string Summary
        {
            get { return String.Join(", ", Items.GroupBy(x => x.Kind).Select(g => g.Key + "=" + g.Count())); }
        }

        private static readonly Regex NamePattern = new Regex(@"^[\p{L}\p{M}\p{N}_. -]{1,100}\z");

        internal static string FileName(string file)
        {
            if (String.IsNullOrEmpty(file) || !NamePattern.IsMatch(file) || !file.EndsWith(".tsv", StringComparison.OrdinalIgnoreCase) ||
                file[0] == '.' || file != file.Trim() || file.Contains("..") ||
                Regex.IsMatch(file, @"^(con|prn|aux|nul|com[0-9]|lpt[0-9]) *\.", RegexOptions.IgnoreCase))
                throw Inputs.Invalid("file", "Use one local TSV file name without a directory.");
            return file;
        }

        internal static GeoBatch Read(Inputs args)
        {
            args.Only("file", "sha256", "stage");
            bool faults = args.Has("stage");
            if (faults && args.Text("stage") != "Faults")
                throw Inputs.Invalid("stage", "Only the explicit Faults projection of a Map is supported.");
            var original = Read(args.Text("file", 100), args.Text("sha256", 64));
            return faults ? original.AsFaults() : original;
        }

        internal static GeoBatch Read(string file, string sha)
        {
            FileName(file);
            if (!Regex.IsMatch(sha, @"^[0-9a-fA-F]{64}\z"))
                throw Inputs.Invalid("sha256", "Expected 64 hex characters.");
            string path = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
            if (String.IsNullOrEmpty(path) || !Path.IsPathRooted(path) || path.StartsWith(@"\\", StringComparison.Ordinal))
                throw Inputs.Invalid("file", "The local application data folder is not accessible.");
            try
            {
                foreach (string part in new[] { "UGSci", "PetrelBridge", "Imports", file })
                {
                    path = Path.Combine(path, part);
                    if ((File.GetAttributes(path) & FileAttributes.ReparsePoint) != 0)
                        throw Inputs.Invalid("file", "Linked files and folders are not allowed.");
                }
                using (var input = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.Read))
                    return VerifyAndParse(input, sha, file);
            }
            catch (DecoderFallbackException) { throw Inputs.Invalid("file", "Expected UTF-8 text."); }
            catch (UnauthorizedAccessException) { throw new BridgeException("GEOLOGY_FILE_ACCESS", "Cannot read staged input.", file); }
            catch (IOException e) { throw new BridgeException("GEOLOGY_FILE_ACCESS", "Staged input unavailable (" + e.GetType().Name + ").", file); }
        }

        internal static GeoBatch VerifyAndParse(Stream input, string sha, string file)
        {
            if (input.Length == 0 || input.Length > 96L * 1024 * 1024)
                throw Inputs.Invalid("file", "Expected a non-empty file up to 96 MiB.");
            input.Position = 0;
            string actual;
            using (var hash = SHA256.Create())
                actual = BitConverter.ToString(hash.ComputeHash(input)).Replace("-", "").ToLowerInvariant();
            if (!String.Equals(actual, sha, StringComparison.OrdinalIgnoreCase))
                throw new BridgeException("GEOLOGY_HASH_MISMATCH", "Re-export the original batch and check SHA-256.", "sha256");
            input.Position = 0;
            using (var reader = new StreamReader(input, new UTF8Encoding(false, true), false, 65536, true))
            {
                var batch = new GeoBatch { Digest = actual, SourceFile = FileName(file) };
                new Parser(reader).Parse(batch, input.Length);
                if (batch.Stage == "Logs") CheckLogLines(input);
                return batch;
            }
        }

        private sealed partial class Parser
        {
            private readonly TextReader input;
            private int line;
            internal Parser(TextReader input) { this.input = input; }
            private BridgeException Invalid(string reason)
            {
                return new BridgeException("GEOLOGY_INVALID_DATA", "Line " + line + ": " + reason, "file");
            }

            private string[] Row(int size)
            {
                line++;
                string text = input.ReadLine();
                if (text == null || text.Length > 1024) throw Invalid("Missing or oversized record.");
                var cols = text.Split('\t');
                if (size != 0 && cols.Length != size) throw Invalid("Expected " + size + " fields.");
                return cols;
            }

            private string Label(string name)
            {
                if (!NamePattern.IsMatch(name) || name.Trim() != name || name == "." || name == "..")
                    throw Invalid("Invalid object or batch name.");
                return name;
            }

            private int Dimension(string text, int minimum)
            {
                int value;
                if (!Int32.TryParse(text, NumberStyles.None, CultureInfo.InvariantCulture, out value)
                    || value < minimum || value > MaxRecords) throw Invalid("Invalid object dimension.");
                return value;
            }

            private double Number(string text)
            {
                double value;
                if (!Double.TryParse(text, NumberStyles.Float, CultureInfo.InvariantCulture, out value)
                    || !Inputs.Finite(value) || Math.Abs(value) > 100000000)
                    throw Invalid("Expected a finite coordinate or numeric value.");
                return value;
            }

            private int Reserve(GeoBatch batch, long size)
            {
                if (size < 1 || size > MaxRecords - batch.Count) throw Invalid("Batch exceeds the record limit.");
                batch.Count += (int)size;
                return (int)size;
            }

            internal void Parse(GeoBatch batch, long size)
            {
                var head = Row(4);
                if (head[0].TrimStart('\uFEFF') != "UGSciPetrel" || head[1] != "1")
                    throw Invalid("Expected UGSciPetrel version 1.");
                batch.Name = Label(head[2]);
                var parts = Regex.Match(batch.Name, @"^(.+)_(Map|Wells|Grid|Tops|Logs)_([0-9a-f]{8})\z");
                if (!parts.Success || !Regex.IsMatch(head[3], @"^[0-9a-f]{64}\z") ||
                    !head[3].StartsWith(parts.Groups[3].Value, StringComparison.Ordinal))
                    throw Invalid("Expected the export group SHA-256 and matching stage label.");
                batch.Stage = parts.Groups[2].Value;
                batch.Group = parts.Groups[1].Value + "_" + head[3];
                if (batch.Stage == "Tops")
                {
                    ReadTops(batch, parts.Groups[1].Value, size);
                    batch.WellsSha = batch.Items[0].Tops.WellsSha;
                    batch.LogsSha = batch.Items[0].Tops.LogsSha;
                    return;
                }
                if (batch.Stage == "Logs")
                {
                    if (head[0] != "UGSciPetrel") throw Invalid("Expected UTF-8 without a BOM.");
                    ReadLogs(batch, parts.Groups[1].Value, size);
                    return;
                }
                var names = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
                while (input.Peek() >= 0)
                {
                    var h = Row(0);
                    int width = h[0] == "SURFACE" ? 4 : h[0] == "GRID" ? 9 : 3;
                    if (h.Length != width) throw Invalid("Invalid object header.");
                    var item = new GeoItem { Kind = h[0], Name = Label(h[1]) };
                    string expected = item.Kind == "GRID" ? "Grid" : item.Kind == "WELL" ? "Wells" : "Map";
                    if (batch.Stage != expected || (expected == "Grid" && batch.Items.Count > 0))
                        throw Invalid("Expected one consistent Map, Wells or single Grid stage.");
                    if (batch.Items.Count >= MaxObjects || !names.Add(item.Name))
                        throw Invalid("Too many objects or duplicate name: " + item.Name);
                    switch (item.Kind)
                    {
                        case "GRID": ReadGrid(batch, item, h); break;
                        case "SURFACE":
                        case "LINE":
                        case "POINTS":
                        case "WELL": ReadGeometry(batch, item, h); break;
                        default: throw Invalid("Unknown geometry type.");
                    }
                    batch.Items.Add(item);
                }
                if (batch.Items.Count == 0) throw Invalid("No geometry was supplied.");
            }

            private void ReadGeometry(GeoBatch batch, GeoItem item, string[] h)
            {
                bool well = item.Kind == "WELL", surface = item.Kind == "SURFACE";
                item.Nx = Dimension(h[2], item.Kind == "POINTS" ? 1 : 2);
                item.Ny = surface ? Dimension(h[3], 2) : 1;
                int n = Reserve(batch, (long)item.Nx * item.Ny);
                item.X = new double[n];
                item.Y = new double[n];
                item.Z = new double[n];
                if (well) item.Md = new double[n];
                for (int i = 0; i < n; i++)
                {
                    var r = Row(well ? 4 : 3);
                    item.X[i] = Number(r[0]);
                    item.Y[i] = Number(r[1]);
                    if (surface && r[2] == "NA") { item.Z[i] = Double.NaN; item.Missing++; }
                    else item.Z[i] = Number(r[2]);
                    if (well)
                    {
                        item.Md[i] = Number(r[3]);
                        if ((i == 0 && item.Md[i] != 0) || (i > 0 && item.Md[i] <= item.Md[i - 1]))
                            throw Invalid("Measured depth must start at the wellhead (0) and increase.");
                    }
                }
                if (surface && n - item.Missing < 3) throw Invalid("Insufficient defined surface nodes.");
            }

            private void ReadGrid(GeoBatch batch, GeoItem item, string[] h)
            {
                item.Nx = Dimension(h[2], 1);
                item.Ny = Dimension(h[3], 1);
                item.Nz = Dimension(h[4], 1);
                item.X0 = Number(h[5]); item.Y0 = Number(h[6]);
                item.Dx = Number(h[7]); item.Dy = Number(h[8]);
                if (item.Dx <= 0 || item.Dy <= 0 || item.Nx > 10000 || item.Ny > 10000 || item.Nz > 10000)
                    throw Invalid("Invalid grid dimensions or spacing.");
                int nodes = Reserve(batch, (long)item.LayerSize * (item.Nz + 1));
                int cells = Reserve(batch, (long)item.Nx * item.Ny * item.Nz);
                item.Z = new double[nodes];
                for (int i = 0; i < nodes; i++)
                {
                    item.Z[i] = Number(Row(1)[0]);
                    if (i >= item.LayerSize && item.Z[i] > item.Z[i - item.LayerSize])
                        throw Invalid("Grid layers cross. Elevations must decrease from top to base.");
                }
                if (item.Z.Min() == item.Z.Max()) throw Invalid("Grid has no thickness.");
                item.Values = new[] { new float[cells], new float[cells], new float[cells] };
                for (int i = 0; i < cells; i++)
                {
                    var r = Row(3);
                    double active = Number(r[0]);
                    double porosity = r[1] == "NA" ? Double.NaN : Number(r[1]);
                    double lithology = r[2] == "NA" ? Double.NaN : Number(r[2]);
                    if ((active != 0 && active != 1) || porosity < 0 || porosity > 1 ||
                        (!Double.IsNaN(lithology) && (lithology != Math.Truncate(lithology) || Math.Abs(lithology) > 16777216)))
                        throw Invalid("Invalid ACTNUM, PORO fraction or LITH integer code.");
                    item.Values[0][i] = (float)active;
                    item.Values[1][i] = (float)porosity;
                    item.Values[2][i] = (float)lithology;
                }
            }
        }
    }
}
