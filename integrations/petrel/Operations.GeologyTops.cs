using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Security.Cryptography;
using System.Text;
using Slb.Ocean.Core;
using Slb.Ocean.Petrel.DomainObject;
using Slb.Ocean.Petrel.DomainObject.Well;
using Horizon = Slb.Ocean.Petrel.DomainObject.Well.Horizon;
using Zone = Slb.Ocean.Petrel.DomainObject.Well.Zone;

namespace UGSci.PetrelBridge
{
    internal static partial class Operations
    {
        // The visible counts include all picks. Ownership counts their parent
        // once and fingerprints the complete set of permanent child IDs.
        private static string TopsChildren(MarkerCollection collection)
        {
            if (collection.MarkerCount > 50000 || collection.AllHorizonCount > 64 ||
                collection.ZoneCount > 64 || collection.InterfaceCount > 256 || collection.FaultCount > 0)
                throw new BridgeException("GEOLOGY_TEST_PROJECT_REQUIRED",
                    "Unexpected well top collection. Use a new test project.", collection.Name);
            var ids = new HashSet<string>(StringComparer.Ordinal);
            Action<string, Droid> add = (kind, id) => {
                if (!ids.Add(kind + ":" + GeoIdentity.PermanentId(id, collection.Name)))
                    throw new BridgeException("GEOLOGY_DUPLICATE_ID", "Duplicate well top ID.", collection.Name);
            };
            foreach (var point in collection.Markers) add("P", point.Droid);
            foreach (var surface in collection.AllHorizons) add("H", surface.Droid);
            foreach (var zone in collection.Zones) add("Z", zone.Droid);
            if (ids.Count != collection.MarkerCount + collection.AllHorizonCount + collection.ZoneCount)
                throw new BridgeException("GEOLOGY_READ_CHANGED", "Inconsistent well top inventory.", collection.Name);
            var markerProps = collection.MarkerPropertyCollection;
            var zoneProps = collection.BoreholeZonePropertyCollection;
            var counts = GeoInventory.ChildCounts(collection.MarkerCount, collection.AllHorizonCount,
                collection.ZoneCount, collection.InterfaceCount, collection.DictionaryWellPointPropertyFilterCollectionCount,
                markerProps.PropertyCount, markerProps.DictionaryPropertyCount, zoneProps.PropertyCount, zoneProps.DictionaryPropertyCount);
            using (var sha = SHA256.Create())
                return counts + "/" + BitConverter.ToString(sha.ComputeHash(Encoding.UTF8.GetBytes(
                    String.Join("\n", ids.OrderBy(s => s, StringComparer.Ordinal))))).Replace("-", "");
        }

        private static Dictionary<string, Borehole> TopsWells(GeoScene scene)
        {
            return scene.Objects.Where(o => o.Kind == "WELL")
                .ToDictionary(o => o.Name, o => (Borehole)o.Value, StringComparer.Ordinal);
        }

        private static BridgeException TopIssue(string target, string zone, string detail)
        {
            return new BridgeException("GEOLOGY_TOPS_TRAJECTORY", target + " " + zone + " " + detail, target);
        }

        // Always use the current project's working trajectory. Do not infer
        // well IDs from file order or extrapolate MD beyond a survey.
        private static double CheckTopsTrajectory(GeoItem item, Dictionary<string, Borehole> wells)
        {
            var tops = item.Tops;
            double maximum = 0;
            var bounds = new Dictionary<string, double[]>(StringComparer.Ordinal);
            for (int h = 0; h < tops.Horizons.Length; h++)
                for (int i = tops.Offsets[h]; i < tops.Offsets[h + 1]; i++)
                {
                    Borehole well;
                    string label = tops.Wells[i], zone = tops.Horizons[h];
                    if (!wells.TryGetValue(label, out well))
                        throw TopIssue(label, zone, "well missing from the verified survey.");
                    try
                    {
                        var trajectory = well.Trajectory;
                        var group = trajectory.TrajectoryCollection;
                        var survey = group.DefinitiveSurvey as ExplicitTrajectory;
                        var working = group.WorkingTrajectory;
                        if (survey == null || working == null || !group.Contains(working))
                            throw TopIssue(label, zone, "definitive or working trajectory unavailable.");
                        double[] range;
                        if (!bounds.TryGetValue(label, out range))
                        {
                            var stations = survey.Records.Select(s => s.MD).ToArray();
                            if (stations.Length < 2) throw TopIssue(label, zone, "insufficient MD stations.");
                            range = new [] { stations[0], stations[stations.Length - 1] };
                            bounds.Add(label, range);
                        }
                        double md = item.Md[i];
                        if (md < range[0] || md > range[1]) throw TopIssue(label, zone, "MD outside the survey.");
                        var a = trajectory.Transform(working, md, Domain.MD, Domain.ELEVATION_DEPTH);
                        var b = well.Transform3(Domain.MD, md, Domain.ELEVATION_DEPTH);
                        foreach (var p in new[] {a, b})
                        {
                            double error = TopsError(item, i, p.X, p.Y, p.Z);
                            if (!Inputs.Finite(error) || error > 0.001)
                                throw TopIssue(label, zone, "MD " + md.ToString("G12", CultureInfo.InvariantCulture) +
                                    " m differs from the exported pick by " + error.ToString("G6", CultureInfo.InvariantCulture) + " m (limit 0.001 m).");
                            maximum = Math.Max(maximum, error);
                        }
                    }
                    catch (BridgeException) { throw; }
                    catch (Exception error) { throw TopIssue(label, zone, "MD to XYZ unavailable (" + error.GetType().Name + ")."); }
                }
            return maximum;
        }

        private static double TopsError(GeoItem item, int i, double x, double y, double z)
        {
            double dx = item.X[i] - x, dy = item.Y[i] - y, dz = item.Z[i] - z;
            return Math.Sqrt(dx * dx + dy * dy + dz * dz);
        }

        private static string TopsZone(string upper, string lower) { return upper + " to " + lower; }

        private static void MakeGeoTops(ITransaction tx, WellRoot root, GeoItem item, GeoScene before)
        {
            var wells = TopsWells(before);
            var spec = item.Tops;
            tx.Lock(root);
            var collection = root.CreateMarkerCollection(item.Name);
            tx.Lock(collection);
            collection.DoNotCalculateZonesWithMissingTopOrBase = true;
            Horizon last = null;
            for (int h = 0; h < spec.Horizons.Length; h++)
            {
                Horizon horizon;
                if (h == 0) horizon = collection.CreateFirstHorizon();
                else
                {
                    Zone interval;
                    collection.CreateZoneAndHorizonBelow(last, out interval, out horizon);
                    tx.Lock(interval);
                    interval.Name = TopsZone(spec.Horizons[h - 1], spec.Horizons[h]);
                }
                tx.Lock(horizon);
                horizon.Name = spec.Horizons[h];
                last = horizon;
                for (int i = spec.Offsets[h]; i < spec.Offsets[h + 1]; i++)
                    collection.CreateMarker(wells[spec.Wells[i]], horizon, item.Md[i]);
            }
        }

        private static object CheckGeoTops(MarkerCollection collection, GeoItem item, GeoScene scene)
        {
            var spec = item.Tops;
            var wells = TopsWells(scene);
            double maxTrajectory = CheckTopsTrajectory(item, wells);
            if (collection.Name != item.Name || collection.MarkerCount != item.Md.Length ||
                collection.AllHorizonCount != spec.Horizons.Length || collection.ZoneCount != spec.Horizons.Length - 1 ||
                collection.FaultCount != 0 || !collection.DoNotCalculateZonesWithMissingTopOrBase)
                throw new InvalidOperationException("Unexpected well top or stratigraphy totals.");
            string id = GeoIdentity.PermanentId(collection.Droid, item.Name);
            string fingerprint = TopsChildren(collection);
            var horizons = collection.AllHorizons.ToDictionary(h => h.Name, StringComparer.Ordinal);
            var zones = collection.Zones.ToDictionary(z => z.Name, StringComparer.Ordinal);
            var rows = new List<object>();
            var perWell = new Dictionary<string, int>(StringComparer.Ordinal);
            var picks = collection.Markers.ToDictionary(
                m => m.Surface.Name + "\n" + m.Borehole.Name, StringComparer.Ordinal);
            double maxPoint = 0, maxMd = 0;
            for (int h = 0; h < spec.Horizons.Length; h++)
            {
                string name = spec.Horizons[h];
                var surface = horizons[name];
                string surfaceId = GeoIdentity.PermanentId(surface.Droid, name);
                if (surface.MarkerCount != spec.Offsets[h + 1] - spec.Offsets[h])
                    throw new InvalidOperationException(name + " marker count changed.");
                if (h > 0)
                {
                    var above = horizons[spec.Horizons[h - 1]];
                    var zone = zones[TopsZone(above.Name, name)];
                    if (!zone.Top.Droid.Equals(above.Droid) || !zone.Base.Droid.Equals(surface.Droid))
                        throw new InvalidOperationException("Zone tops and bases changed: " + zone.Name);
                }
                rows.Add(new { name, id = surfaceId, samples = surface.MarkerCount });
                for (int i = spec.Offsets[h]; i < spec.Offsets[h + 1]; i++)
                {
                    string label = spec.Wells[i];
                    var marker = picks[name + "\n" + label];
                    var xyz = marker.Point;
                    double error = TopsError(item, i, xyz.X, xyz.Y, xyz.Z);
                    if (!Inputs.Finite(error) || error > 0.001 || !WithinMillimetre(marker.MD, item.Md[i]) ||
                        !marker.Surface.Droid.Equals(surface.Droid) || !marker.Borehole.Droid.Equals(wells[label].Droid) ||
                        !marker.MarkerCollection.Droid.Equals(collection.Droid))
                        throw TopIssue(label, name, "marker identity, MD or XYZ differs from the exported observation.");
                    maxPoint = Math.Max(maxPoint, error);
                    maxMd = Math.Max(maxMd, Math.Abs(marker.MD - item.Md[i]));
                    int prior;
                    perWell.TryGetValue(label, out prior);
                    perWell[label] = prior + 1;
                }
            }
            foreach (var pair in perWell)
                if (collection.GetMarkerCount(wells[pair.Key]) != pair.Value)
                    throw TopIssue(pair.Key, "", "marker count changed.");
            return new {
                kind = "TOPS", name = collection.Name, id, samples = item.Md.Length, wells = perWell.Count,
                horizon_count = rows.Count, horizons = rows.ToArray(), zone_count = zones.Count,
                missing_pairs = checked(perWell.Count * rows.Count - item.Md.Length),
                missing_zones_excluded = true, child_signature = fingerprint,
                max_marker_error_m = maxPoint, max_md_error_m = maxMd, max_trajectory_error_m = maxTrajectory
            };
        }
    }
}
