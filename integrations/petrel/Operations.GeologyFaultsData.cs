using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Text.RegularExpressions;

namespace UGSci.PetrelBridge
{
    // Empty default interpretation folders are not business objects. Remember
    // them by identity instead, so the only permitted change is one new root
    // folder when this session imports its Faults stage.
    internal sealed class GeoFaultFolders
    {
        private readonly string seismicProject;
        private readonly Dictionary<string, string> names = new Dictionary<string, string>(StringComparer.Ordinal);
        private readonly HashSet<string> roots = new HashSet<string>(StringComparer.Ordinal);

        internal GeoFaultFolders(string seismicProjectId)
        {
            seismicProject = seismicProjectId;
        }

        internal void Add(string id, string name, bool direct)
        {
            if (String.IsNullOrEmpty(id) || names.ContainsKey(id))
                throw new BridgeException("GEOLOGY_INVENTORY_UNAVAILABLE", "Invalid interpretation folder ID.", name);
            names.Add(id, name);
            if (direct) roots.Add(id);
        }

        internal bool HasName(string name)
        {
            return names.Values.Contains(name, StringComparer.OrdinalIgnoreCase);
        }

        internal bool UniqueRoot(string id, string name)
        {
            return roots.Contains(id) && names[id] == name &&
                names.Values.Count(n => String.Equals(n, name, StringComparison.OrdinalIgnoreCase)) == 1;
        }

        internal bool Matches(GeoFaultFolders after, string added = null)
        {
            if (after == null || seismicProject != after.seismicProject ||
                after.names.Count != names.Count + (added == null ? 0 : 1)) return false;
            foreach (var pair in names)
            {
                string name;
                if (!after.names.TryGetValue(pair.Key, out name) || name != pair.Value ||
                    roots.Contains(pair.Key) != after.roots.Contains(pair.Key)) return false;
            }
            if (added == null) return true;
            string id = after.names.Keys.Single(k => !names.ContainsKey(k));
            return !HasName(added) && after.UniqueRoot(id, added);
        }
    }

    internal sealed partial class GeoBatch
    {
        internal const int MaxFaults = 512;

        // Retain the parsed source for this call only. The session history
        // stores no geometry, open file or project object.
        private GeoBatch sourceMap;

        internal void VerifyFaultSource(Func<GeoBatch, int> read)
        {
            try
            {
                if (sourceMap == null || sourceMap.Stage != "Map" || sourceMap.Group != Group ||
                    sourceMap.Digest != Digest || !String.Equals(sourceMap.SourceFile, SourceFile, StringComparison.OrdinalIgnoreCase) ||
                    read(sourceMap) != sourceMap.Items.Count)
                    throw new InvalidOperationException("Incomplete Map readback.");
            }
            catch (Exception e)
            {
                throw new BridgeException("GEOLOGY_PRIOR_MISMATCH",
                    "The source Map no longer matches the fault projection. " + e.Message, "Map");
            }
        }

        private static BridgeException InvalidStick(string target, string reason)
        {
            return new BridgeException("GEOLOGY_FAULTS_INVALID", target + ": " + reason, target);
        }

        private static bool SameVertex(GeoItem stick, int i, int j)
        {
            return stick.X[i] == stick.X[j] && stick.Y[i] == stick.Y[j] && stick.Z[i] == stick.Z[j];
        }

        // Project the immutable, hash-checked Map. There is deliberately no
        // additional wire file, arbitrary source path, or coordinate transform.
        internal GeoBatch AsFaults()
        {
            if (Stage != "Map") throw InvalidStick(Name, "Only a Map can supply fault sticks.");
            string key = Group.Substring(0, Group.Length - 65);
            if (!Regex.IsMatch(key, @"\A[A-Za-z0-9_-]{1,20}\z"))
                throw InvalidStick(Name, "Invalid export prefix.");
            var matchName = new Regex(@"\A" + Regex.Escape(key) + @"_fault([1-9][0-9]*)_stick([1-9][0-9]*)\z");
            var result = new GeoBatch {
                Stage = "Faults", Name = key + "_Faults_" + Group.Substring(key.Length + 1, 8),
                Group = Group, Digest = Digest, SourceFile = SourceFile, sourceMap = this
            };
            int last = 0, ordinal = 0;
            var current = new List<GeoItem>();
            foreach (var stick in Items)
            {
                if (stick.Kind != "LINE") continue;
                var match = matchName.Match(stick.Name);
                if (!match.Success) continue;
                int id;
                if (!Int32.TryParse(match.Groups[1].Value, NumberStyles.None, CultureInfo.InvariantCulture, out id) ||
                    id < last || match.Groups[2].Value != (++ordinal).ToString(CultureInfo.InvariantCulture))
                    throw InvalidStick(stick.Name, "Expected ordered fault IDs and contiguous global stick numbers from 1.");
                int count = stick.Z.Length;
                if (count < 2 || SameVertex(stick, 0, count - 1) || stick.Z.All(z => z == stick.Z[0]))
                    throw InvalidStick(stick.Name, "Expected an open 3D fault stick with varying elevation.");
                for (int i = 1; i < count; i++)
                    if (SameVertex(stick, i - 1, i)) throw InvalidStick(stick.Name, "Repeated adjacent vertex.");
                if (id != last)
                {
                    if (current.Count != 0) result.Items.Last().Sticks = current.ToArray();
                    if (result.Items.Count >= MaxFaults) throw InvalidStick(Name, "At most 512 fault interpretations.");
                    current.Clear();
                    result.Items.Add(new GeoItem { Kind = "FAULT", Name = key + "_fault" + match.Groups[1].Value });
                    last = id;
                }
                current.Add(stick);
                result.Count = checked(result.Count + count);
            }
            if (current.Count == 0)
                throw new BridgeException("GEOLOGY_FAULTS_EMPTY",
                    "No archived 3D fault sticks in this Map. Check the constraints or omit Faults.", Name);
            result.Items.Last().Sticks = current.ToArray();
            return result;
        }
    }
}
