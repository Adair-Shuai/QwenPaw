using System;
using System.Collections.Generic;
using System.Linq;
using System.Security.Cryptography;
using System.Text;
using Slb.Ocean.Core;
using Slb.Ocean.Petrel;
using Slb.Ocean.Petrel.DomainObject;
using Slb.Ocean.Petrel.DomainObject.Well;

namespace UGSci.PetrelBridge
{
    internal static partial class Operations
    {
        // Ordinary well logs have two owners in Ocean's inventory: a version
        // and a borehole. Count each version once, and bind every child to both.
        private sealed partial class GeoScene
        {
            private Dictionary<string, List<WellLog>> logChildren;

            private void InspectLogs(WellRoot root)
            {
                int versions = root.HasLogVersionCollection ? root.AllWellLogVersionCount : 0;
                GeoInventory.CheckObjectCount("LOG", versions);
                Counts["WELL_LOG"] = Objects.Where(o => o.Kind == "WELL").Sum(o =>
                    GeoInventory.CountValue("WELL_LOG", ((Borehole)o.Value).Logs.WellLogCount));
                Add("LOG", versions == 0 ? Enumerable.Empty<WellLogVersion>() : root.AllWellLogVersions,
                    v => v.Name, v => v.Droid, v => LogSignature(v, Curves(v)));
                if (Counts["LOG"] != versions || (Unnamed && Writable && Counts["WELL_LOG"] !=
                    (logChildren == null ? 0 : logChildren.Values.Sum(list => list.Count))))
                    throw new BridgeException("GEOLOGY_INVENTORY_UNAVAILABLE",
                        "Well log counts do not match the version inventory.", "WELL_LOG");
                if (logChildren != null && logChildren.Keys.Except(Objects.Where(o => o.Kind == "LOG")
                    .Select(o => o.Id), StringComparer.Ordinal).Any())
                    throw new BridgeException("GEOLOGY_INVENTORY_UNAVAILABLE",
                        "A child curve has no matching version.", "LOG");
            }

            // Inventory never reads a sample. In a saved or read-only project
            // only the version list and aggregate counts above are inspected.
            internal IEnumerable<WellLog> Curves(WellLogVersion version)
            {
                if (logChildren == null)
                {
                    GeoInventory.CheckObjectCount("WELL_LOG", Counts["WELL_LOG"]);
                    logChildren = new Dictionary<string, List<WellLog>>(StringComparer.Ordinal);
                    int total = 0;
                    foreach (var obj in Objects.Where(o => o.Kind == "WELL"))
                    {
                        var well = (Borehole)obj.Value;
                        int n = 0;
                        foreach (var log in well.Logs.WellLogs)
                        {
                            GeoInventory.CheckObjectCount("WELL_LOG", ++total);
                            n++;
                            if (!log.Borehole.Droid.Equals(well.Droid))
                                throw LogMismatch(obj.Name, "Curve belongs to a different borehole.");
                            Register(GeoIdentity.PermanentId(log.Droid, obj.Name), obj.Name);
                            string key = GeoIdentity.PermanentId(log.WellLogVersion.Droid, obj.Name);
                            List<WellLog> list;
                            if (!logChildren.TryGetValue(key, out list)) logChildren.Add(key, list = new List<WellLog>());
                            list.Add(log);
                        }
                        if (n != well.Logs.WellLogCount) throw LogMismatch(obj.Name, "Well log count changed.");
                    }
                }
                List<WellLog> curves;
                return logChildren.TryGetValue(GeoIdentity.PermanentId(version.Droid, version.Name), out curves)
                    ? (IEnumerable<WellLog>)curves : Enumerable.Empty<WellLog>();
            }
        }

        private static BridgeException LogMismatch(string target, string detail)
        {
            return new BridgeException("GEOLOGY_LOGS_MISMATCH", target + ": " + detail, target);
        }

        private static Template LogTemplate(string curve)
        {
            var template = curve == "PORO" ? PetrelProject.WellKnownTemplates.PetrophysicalGroup.Porosity
                : PetrelProject.WellKnownTemplates.MiscellaneousGroup.General;
            if (Object.ReferenceEquals(template, null) || Object.Equals(template, Template.NullObject))
                throw new BridgeException("GEOLOGY_LOGS_UNAVAILABLE", "Required log template unavailable.", curve);
            return template;
        }

        private static string LogUnit(Template template, bool display)
        {
            var unit = display ? PetrelUnitSystem.GetDisplayUnit(template) : PetrelUnitSystem.GetInvariantUnit(template);
            return unit == null ? "" : unit.Symbol ?? "";
        }

        internal static string LogFingerprint(IEnumerable<string[]> rows)
        {
            // Length-delimited fields prevent delimiter collisions in Ocean
            // names. Child order is not stable between collection enumerations.
            var keys = rows.Select(row => String.Concat(row.Select(s =>
                s.Length.ToString(System.Globalization.CultureInfo.InvariantCulture) + ":" + s)))
                .OrderBy(key => key, StringComparer.Ordinal);
            using (var sha = SHA256.Create())
                return BitConverter.ToString(sha.ComputeHash(Encoding.UTF8.GetBytes(String.Join("\n", keys))))
                    .Replace("-", "").ToLowerInvariant();
        }

        private static string LogSignature(WellLogVersion version, IEnumerable<WellLog> curves)
        {
            var template = version.Template;
            string id = GeoIdentity.PermanentId(version.Droid, version.Name);
            var rows = new List<string[]> { new[] {
                "LOG", id, version.Name, GeoIdentity.PermanentId(version.LogVersionCollection.Droid, version.Name),
                GeoIdentity.PermanentId(template.Droid, template.Name), template.Name,
                LogUnit(template, false), LogUnit(template, true)
            }};
            foreach (var curve in curves)
                rows.Add(new[] { "WELL_LOG", id, GeoIdentity.PermanentId(curve.Droid, curve.Name), curve.Name,
                    GeoIdentity.PermanentId(curve.Borehole.Droid, curve.Borehole.Name), curve.Borehole.Name });
            return LogFingerprint(rows);
        }

        internal static void CheckLogRange(GeoLog.Series curve, double first, double last)
        {
            if (!Inputs.Finite(first) || !Inputs.Finite(last) || first >= last ||
                curve.Md[0] < first || curve.Md[curve.Md.Length - 1] > last)
                throw new BridgeException("GEOLOGY_LOGS_TRAJECTORY",
                    curve.Well + ": log MD outside the verified survey.", curve.Well);
        }

        private static void CheckLogTrajectory(GeoLog log, IDictionary<string, Borehole> wells)
        {
            foreach (var curve in log.Curves)
            {
                Borehole well;
                if (!wells.TryGetValue(curve.Well, out well))
                    throw new BridgeException("GEOLOGY_LOGS_TRAJECTORY", "Well missing from the verified survey.", curve.Well);
                var group = well.Trajectory.TrajectoryCollection;
                var survey = group.DefinitiveSurvey as ExplicitTrajectory;
                if (survey == null || group.WorkingTrajectory == null || !group.Contains(group.WorkingTrajectory))
                    throw new BridgeException("GEOLOGY_LOGS_TRAJECTORY", "Working survey unavailable.", curve.Well);
                double first = Double.NaN, last = Double.NaN;
                int n = 0;
                foreach (var record in survey.Records)
                {
                    if (n++ == 0) first = record.MD;
                    last = record.MD;
                }
                CheckLogRange(curve, first, last);
            }
        }

        private static void CheckLogSources(GeoBatch batch, GeoScene scene)
        {
            try
            {
                var wells = TopsWells(scene);
                foreach (var item in batch.Items)
                {
                    var template = LogTemplate(item.Log.Curve);
                    LogUnit(template, false);
                    LogUnit(template, true);
                    CheckLogTrajectory(item.Log, wells);
                }
            }
            catch (BridgeException) { throw; }
            catch (Exception e)
            {
                throw new BridgeException("GEOLOGY_LOGS_UNAVAILABLE",
                    "Cannot verify log templates or trajectories: " + e.GetType().Name + " " + e.Message, batch.Name);
            }
        }

        internal static IEnumerable<GeoLog.Point> LogSamples(GeoLog.Series curve)
        {
            for (int i = 0; i < curve.Md.Length; i++)
                yield return new GeoLog.Point(curve.Md[i], (float)curve.Values[i]);
        }

        private static void MakeGeoLogs(ITransaction tx, WellRoot root, GeoBatch batch, GeoScene scene, ref string stage)
        {
            var wells = TopsWells(scene);
            stage = "Logs: Lock(WellRoot)";
            tx.Lock(root);
            stage = "Logs: WellRoot.LogVersionCollection";
            var versions = root.LogVersionCollection;
            if (Object.ReferenceEquals(versions, null) || Object.Equals(versions, LogVersionCollection.NullObject))
                throw new BridgeException("GEOLOGY_LOGS_UNAVAILABLE", "Log version collection unavailable.", batch.Name);
            stage = "Logs: Lock(LogVersionCollection)";
            tx.Lock(versions);
            foreach (string name in batch.Items.SelectMany(i => i.Log.Curves).Select(s => s.Well).Distinct(StringComparer.Ordinal))
            {
                stage = "Logs: Lock(Borehole) " + name;
                tx.Lock(wells[name]);
            }
            foreach (var item in batch.Items)
            {
                stage = item.Name + ": WellRoot.AllWellLogVersions";
                if (root.AllWellLogVersions.Any(v => String.Equals(v.Name, item.Name, StringComparison.OrdinalIgnoreCase)))
                    throw Conflict(item.Name);
                stage = item.Name + ": Template";
                var template = LogTemplate(item.Log.Curve);
                stage = item.Name + ": CreateWellLogVersion";
                var version = versions.CreateWellLogVersion(item.Name, template);
                stage = item.Name + ": WellLogVersion.Name";
                if (version.Name != item.Name) throw Conflict(item.Name);
                foreach (var curve in item.Log.Curves)
                {
                    string label = item.Name + " / " + curve.Well;
                    // Materialize before creating the child. Some Ocean APIs
                    // accept IEnumerable but depend on an indexable collection.
                    stage = label + ": WellLogSample[]";
                    var samples = LogSamples(curve).Select(p => new WellLogSample(p.MD, p.Value)).ToArray();
                    stage = label + ": Borehole.Logs";
                    var logs = wells[curve.Well].Logs;
                    stage = label + ": CanCreateWellLog";
                    if (!logs.CanCreateWellLog(version))
                        throw new BridgeException("GEOLOGY_LOGS_UNAVAILABLE",
                            "Cannot create a new " + item.Name + " curve.", curve.Well);
                    stage = label + ": CreateWellLog";
                    var log = logs.CreateWellLog(version);
                    stage = label + ": SetSamples (" + samples.Length + ")";
                    log.SetSamples(curve.Md[0], samples);
                }
            }
        }

        private static GeoLog.Point ReadLogPoint(WellLogSample point, string target, int index)
        {
            try
            {
                return new GeoLog.Point(point.MD, point.Value, point.NativeIndex,
                    Domain.MD.Equals(point.NativeDomain));
            }
            catch (Exception e)
            {
                throw new BridgeException("GEOLOGY_LOGS_UNAVAILABLE",
                    target + ": cannot read WellLogSample MD, Value, NativeIndex or NativeDomain at sample " +
                    (index + 1) + " (" + e.GetType().Name + ").", target);
            }
        }

        internal static void CompareLogSamples(GeoLog.Series curve, bool porosity, IEnumerable<GeoLog.Point> samples,
            ref double maxMd, ref double maxValue)
        {
            int i = 0;
            double prior = -1;
            foreach (var sample in samples)
            {
                double md = sample.MD, value = sample.Value;
                // NativeIndex and MD are two views of the SAME Ocean sample,
                // not a comparison with a separately rounded exchange value.
                if (!sample.NativeMd || !Inputs.Finite(sample.NativeIndex) || sample.NativeIndex != md)
                    throw LogMismatch(curve.Well, "Expected NativeDomain=MD and NativeIndex=MD at sample " + (i + 1));
                if (i >= curve.Md.Length || md < 0 || md <= prior || !WithinMillimetre(md, curve.Md[i]) ||
                    !Inputs.Finite(value) || (porosity ? value <= 0 || value > 1 ||
                    Math.Abs(value - curve.Values[i]) > 1e-6 : value != curve.Values[i]))
                    throw LogMismatch(curve.Well, "Unexpected MD or value at sample " + (i + 1));
                prior = md;
                maxMd = Math.Max(maxMd, Math.Abs(md - curve.Md[i]));
                maxValue = Math.Max(maxValue, Math.Abs(value - curve.Values[i]));
                i++;
            }
            if (i != curve.Md.Length) throw LogMismatch(curve.Well, "Missing log samples.");
        }

        private static object CheckGeoLog(WellLogVersion version, GeoItem item, GeoScene scene)
        {
            var spec = item.Log;
            var wells = TopsWells(scene);
            CheckLogTrajectory(spec, wells);
            var template = version.Template;
            if (!template.Droid.Equals(LogTemplate(spec.Curve).Droid) ||
                !version.LogVersionCollection.Droid.Equals(WellRoot.Get(Current()).LogVersionCollection.Droid))
                throw LogMismatch(item.Name, "Unexpected version collection or template.");
            var logs = scene.Curves(version).ToDictionary(l => l.Borehole.Name, StringComparer.Ordinal);
            if (logs.Count != spec.Curves.Count) throw LogMismatch(item.Name, "Curve count changed.");
            double maxMd = 0, maxValue = 0;
            foreach (var series in spec.Curves)
            {
                WellLog log;
                if (!logs.TryGetValue(series.Well, out log) || log.Name != item.Name ||
                    !log.Borehole.Droid.Equals(wells[series.Well].Droid) ||
                    !log.WellLogVersion.Droid.Equals(version.Droid) || log.SampleCount != series.Md.Length)
                    throw LogMismatch(series.Well, "Unexpected curve identity, version or sample count.");
                string target = item.Name + " / " + series.Well;
                CompareLogSamples(series, spec.Curve == "PORO",
                    log.Samples.Select((p, i) => ReadLogPoint(p, target, i)), ref maxMd, ref maxValue);
            }
            return new {
                kind = "LOG", id = GeoIdentity.PermanentId(version.Droid, item.Name), name = item.Name,
                curve = spec.Curve, samples = spec.Samples, wells = logs.Count, missing = 0,
                native_domain = "MD", native_index_verified = true,
                max_md_error_m = maxMd, max_value_error = maxValue, child_signature = LogSignature(version, logs.Values),
                template = template.Name, invariant_unit = LogUnit(template, false), display_unit = LogUnit(template, true)
            };
        }
    }
}
