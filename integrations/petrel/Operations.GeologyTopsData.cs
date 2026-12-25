using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace UGSci.PetrelBridge
{
    // One collection is the unit of ownership. Each row is an observed pick,
    // never an inferred boundary or a well-log sample.
    internal sealed class GeoTops
    {
        internal string WellsSha, LogsSha;
        internal string[] Horizons, Wells;
        internal int[] Offsets;

        internal static int CompareZone(string left, string right)
        {
            string[] a = left.Substring(1).Split('-'), b = right.Substring(1).Split('-');
            int group = String.CompareOrdinal(a[0], b[0]);
            if (group != 0) return group;
            int length = a[1].Length.CompareTo(b[1].Length);
            return length != 0 ? length : String.CompareOrdinal(a[1], b[1]);
        }
    }

    internal sealed partial class GeoBatch
    {
        private sealed partial class Parser
        {
            private void ReadTops(GeoBatch batch, string key, long size)
            {
                if (size > 16 * 1024 * 1024 || !Regex.IsMatch(key, @"^[A-Za-z0-9_-]{1,20}\z"))
                    throw Invalid("Expected a short batch identifier and at most 16 MiB of well tops.");
                var header = Row(6);
                if (header[0] != "TOPS" || Label(header[1]) != key + "_Tops" ||
                    !Regex.IsMatch(header[2], @"^[a-f0-9]{64}\z") || !Regex.IsMatch(header[3], @"^[a-f0-9]{64}\z"))
                    throw Invalid("The top collection must identify the original wells and picks by SHA-256.");
                int layers = Dimension(header[4], 2), count = Dimension(header[5], layers);
                if (layers > 64 || count > 50000) throw Invalid("At most 64 horizons and 50,000 well tops.");
                Reserve(batch, count);
                var spec = new GeoTops {
                    WellsSha = header[2], LogsSha = header[3], Wells = new string[count],
                    Horizons = new string[layers], Offsets = new int[layers + 1]
                };
                var item = new GeoItem {
                    Kind = "TOPS", Name = header[1], Tops = spec, Md = new double[count],
                    X = new double[count], Y = new double[count], Z = new double[count]
                };
                var last = new Dictionary<string, int>(StringComparer.OrdinalIgnoreCase);
                for (int h = 0; h < layers; h++)
                {
                    var heading = Row(3);
                    string zone = Label(heading[1]);
                    if (heading[0] != "HORIZON" || !Regex.IsMatch(zone, @"^d[1-7]-[1-9][0-9]{0,20}\z") ||
                        (h > 0 && GeoTops.CompareZone(spec.Horizons[h - 1], zone) >= 0))
                        throw Invalid("Expected unique, increasing D horizons.");
                    if (h == 0 || zone[1] != spec.Horizons[h - 1][1])
                    {
                        if (!zone.EndsWith("-1", StringComparison.Ordinal) ||
                            (h > 0 && zone[1] != 1 + spec.Horizons[h - 1][1]))
                            throw Invalid("Missing sand group or top pick set.");
                    }
                    spec.Horizons[h] = zone;
                    int n = Dimension(heading[2], 1);
                    if (n > MaxObjects || n > count - spec.Offsets[h]) throw Invalid("Invalid number of picks.");
                    spec.Offsets[h + 1] = spec.Offsets[h] + n;
                    for (int i = spec.Offsets[h]; i < spec.Offsets[h + 1]; i++)
                    {
                        var row = Row(5);
                        string well = spec.Wells[i] = Label(row[0]);
                        if (well.Length <= key.Length + 1 || !well.StartsWith(key + "_", StringComparison.Ordinal))
                            throw Invalid("Well and model batch must match.");
                        item.Md[i] = Number(row[1]);
                        item.X[i] = Number(row[2]);
                        item.Y[i] = Number(row[3]);
                        item.Z[i] = Number(row[4]);
                        int previous;
                        if (item.Md[i] < 0 || (last.TryGetValue(well, out previous) &&
                            (previous >= spec.Offsets[h] || well != spec.Wells[previous] ||
                             item.Md[i] <= item.Md[previous] || item.Z[i] >= item.Z[previous])))
                            throw Invalid("Duplicate, ambiguous or inverted well tops at " + well + " " + zone);
                        last[well] = i;
                        if (last.Count > MaxObjects) throw Invalid("Too many wells in the collection.");
                    }
                }
                if (spec.Offsets[layers] != count || spec.Horizons[0][1] == spec.Horizons[layers - 1][1] ||
                    input.Peek() >= 0) throw Invalid("Expected all picks for at least two sand groups and no trailing data.");
                batch.Items.Add(item);
            }
        }
    }
}
