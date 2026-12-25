using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using Slb.Ocean.Core;
using Slb.Ocean.Geometry;
using Slb.Ocean.Petrel.DomainObject;
using Slb.Ocean.Petrel.DomainObject.Seismic;

namespace UGSci.PetrelBridge
{
    internal static partial class Operations
    {
        // Metadata only. GetPolylines belongs exclusively to verified readback.
        private static string FaultChildren(FaultInterpretation fault)
        {
            var folder = fault.InterpretationCollection;
            return GeoIdentity.PermanentId(folder.Droid, folder.Name) + "\n" + folder.Name + "\n" +
                GeoInventory.ChildCounts(fault.FaultPropertyCount, fault.DictionaryFaultPropertyCount);
        }

        internal static FaultInterpretationPolyline[] FaultPolylines(GeoItem item)
        {
            return item.Sticks.Select(stick => {
                var points = stick.Z.Select((z, i) => new Point3(stick.X[i], stick.Y[i], z)).ToArray();
                return new FaultInterpretationPolyline(new Polyline3(points, false));
            }).ToArray();
        }

        private static void MakeGeoFaults(ITransaction tx, SeismicRoot root, GeoBatch batch, ref string stage)
        {
            stage = batch.Name + ": Lock(SeismicRoot)";
            tx.Lock(root);
            bool hadProject = root.HasSeismicProject;
            stage = batch.Name + ": CreateInterpretationCollection";
            var folder = root.CreateInterpretationCollection(batch.Name);
            tx.Lock(folder);
            if (folder.Name != batch.Name) throw Conflict(batch.Name);
            foreach (var item in batch.Items)
            {
                stage = item.Name + ": FaultInterpretationPolyline[]";
                var lines = FaultPolylines(item);
                stage = item.Name + ": CreateFaultInterpretation";
                var fault = folder.CreateFaultInterpretation(item.Name, Domain.ELEVATION_DEPTH);
                tx.Lock(fault);
                if (fault.Name != item.Name) throw Conflict(item.Name);
                stage = item.Name + ": SetPolylines (" + lines.Length + ")";
                fault.SetPolylines(lines);
            }
            stage = batch.Name + ": HasSeismicProject";
            if (hadProject != root.HasSeismicProject)
                throw FaultMismatch(batch.Name, "Unexpected seismic project change.");
        }

        private static BridgeException FaultMismatch(string target, string message)
        {
            return new BridgeException("GEOLOGY_FAULTS_MISMATCH", target + ": " + message, target);
        }

        internal static double CheckFaultPolylines(GeoItem item, IEnumerable<FaultInterpretationPolyline> lines)
        {
            int index = 0;
            double maximum = 0;
            foreach (var line in lines)
            {
                if (index >= item.Sticks.Length) throw FaultMismatch(item.Name, "Unexpected additional stick.");
                var stick = item.Sticks[index++];
                if (line.Polyline.IsClosed || line.Count != stick.Z.Length)
                    throw FaultMismatch(stick.Name, "Closed stick or changed point count.");
                int i = 0;
                foreach (var sample in line)
                {
                    if (i >= stick.Z.Length || sample.HasContext)
                        throw FaultMismatch(stick.Name, "Unexpected vertex or seismic context.");
                    var p = sample.Point;
                    double dx = p.X - stick.X[i], dy = p.Y - stick.Y[i], dz = p.Z - stick.Z[i];
                    double error = Math.Sqrt(dx * dx + dy * dy + dz * dz);
                    if (!Inputs.Finite(error) || error > 0.001)
                        throw FaultMismatch(stick.Name, "XYZ mismatch at point " + (i + 1) + ", error (m): " +
                            error.ToString("R", CultureInfo.InvariantCulture));
                    maximum = Math.Max(maximum, error);
                    i++;
                }
                if (i != stick.Z.Length) throw FaultMismatch(stick.Name, "Missing vertices.");
            }
            if (index != item.Sticks.Length) throw FaultMismatch(item.Name, "Missing fault sticks.");
            return maximum;
        }

        internal static string FaultFingerprint(GeoItem item, string sourceSha, string folderId, string id)
        {
            // The API has no permanent ID per stick. Bind the measured, ordered
            // geometry to the original Map digest and each actual parent ID.
            var rows = new List<string[]> { new[] { "FAULT", sourceSha, folderId, id, item.Name } };
            for (int i = 0; i < item.Sticks.Length; i++)
                rows.Add(new[] { i.ToString(CultureInfo.InvariantCulture), item.Sticks[i].Name,
                    item.Sticks[i].Z.Length.ToString(CultureInfo.InvariantCulture) });
            return LogFingerprint(rows);
        }

        private static object CheckGeoFault(FaultInterpretation fault, GeoItem item, GeoBatch batch, GeoScene scene)
        {
            try
            {
                var folder = fault.InterpretationCollection;
                string id = GeoIdentity.PermanentId(fault.Droid, item.Name);
                string folderId = GeoIdentity.PermanentId(folder.Droid, folder.Name);
                if (!scene.FaultFolders.UniqueRoot(folderId, batch.Name) || folder.Name != batch.Name ||
                    !folder.Contains(fault) || folder.FaultInterpretationCount != batch.Items.Count ||
                    folder.InterpretationCollectionCount != 0 || folder.CollectionCount != 0 ||
                    !Domain.ELEVATION_DEPTH.Equals(fault.Domain) || fault.PolylineCount != item.Sticks.Length ||
                    fault.FaultPropertyCount != 0 || fault.DictionaryFaultPropertyCount != 0)
                    throw FaultMismatch(item.Name, "Unexpected folder, domain, properties or stick count.");
                double error = CheckFaultPolylines(item, fault.GetPolylines());
                return new {
                    kind = "FAULT", name = item.Name, id, folder_id = folderId, folder_name = folder.Name,
                    sticks = item.Sticks.Length, samples = item.Sticks.Sum(s => s.Z.Length), missing = 0,
                    domain = "ELEVATION_DEPTH", max_xyz_error_m = error, context_free = true,
                    child_signature = FaultFingerprint(item, batch.Digest, folderId, id)
                };
            }
            catch (BridgeException) { throw; }
            catch (Exception e)
            {
                throw new BridgeException("GEOLOGY_FAULTS_UNAVAILABLE",
                    item.Name + ": cannot read interpretation metadata or polylines (" +
                    e.GetType().Name + "). " + e.Message, item.Name);
            }
        }
    }
}
