using System;
using System.Collections.Generic;
using System.IO;
using System.Text.RegularExpressions;

namespace UGSci.PetrelBridge
{
    // A version owns one sampled curve per participating well. Keep the
    // source doubles for error reporting, even though Ocean stores Singles.
    internal sealed class GeoLog
    {
        // The public WellLogSample constructor consults Domain.MD in the
        // running engine. Keep numeric conversion and validation independent.
        internal struct Point
        {
            internal readonly double MD, NativeIndex;
            internal readonly float Value;
            internal readonly bool NativeMd;
            internal Point(double md, float value) : this(md, value, md, true) { }
            internal Point(double md, float value, double nativeIndex, bool nativeMd)
            {
                MD = md;
                Value = value;
                NativeIndex = nativeIndex;
                NativeMd = nativeMd;
            }
        }

        internal sealed class Series
        {
            internal string Well;
            internal double[] Md, Values;
        }

        internal string Curve;
        internal int Samples;
        internal readonly List<Series> Curves = new List<Series>();
    }

    internal sealed partial class GeoBatch
    {
        // StreamReader.ReadLine accepts lone CR and an unterminated final
        // record. The new Logs contract requires LF, including the last row.
        private static void CheckLogLines(Stream input)
        {
            input.Position = 0;
            byte[] block = new byte[65536];
            int size;
            byte last = 0;
            while ((size = input.Read(block, 0, block.Length)) > 0)
            {
                if (Array.IndexOf(block, (byte)'\r', 0, size) >= 0)
                    throw new BridgeException("GEOLOGY_INVALID_DATA", "Expected LF records for Logs.", "file");
                last = block[size - 1];
            }
            if (last != '\n')
                throw new BridgeException("GEOLOGY_INVALID_DATA", "Missing final LF for Logs.", "file");
        }

        private sealed partial class Parser
        {
            private static readonly Regex DecimalLogNumber = new Regex(
                @"\A[+-]?(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)(?:[eE][+-]?[0-9]{1,3})?\z");

            private double LogNumber(string text)
            {
                if (text.Length > 32 || !DecimalLogNumber.IsMatch(text))
                    throw Invalid("Expected a decimal log value or MD.");
                double value = Number(text);
                if (value == 0)
                    foreach (char digit in text)
                    {
                        if (digit == 'e' || digit == 'E') break;
                        if (digit >= '1' && digit <= '9') throw Invalid("Value underflow.");
                    }
                return value;
            }

            private void ReadLogs(GeoBatch batch, string key, long size)
            {
                if (size > 64L * 1024 * 1024 || !Regex.IsMatch(key, @"\A[A-Za-z0-9_-]{1,20}\z"))
                    throw Invalid("Expected a short batch identifier and at most 64 MiB of logs.");
                var heading = Row(6);
                if (heading[0] != "LOGS" || !Regex.IsMatch(heading[1], @"\A[a-f0-9]{64}\z") ||
                    !Regex.IsMatch(heading[2], @"\A[a-f0-9]{64}\z"))
                    throw Invalid("Expected original wells and observation SHA-256 digests.");
                batch.WellsSha = heading[1];
                batch.LogsSha = heading[2];
                int versions = Dimension(heading[3], 1), curves = Dimension(heading[4], versions);
                int samples = Dimension(heading[5], curves);
                if (versions > 2 || curves > MaxObjects || samples > 1000000)
                    throw Invalid("Expected at most two versions, 2048 curves and 1,000,000 samples.");
                Reserve(batch, samples);
                var labels = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
                for (int v = 0; v < versions; v++)
                {
                    var header = Row(5);
                    bool poro = header[1] == "PORO";
                    if (header[0] != "CURVE" || (poro ? v != 0 : header[1] != "LITH" || v != versions - 1) ||
                        Label(header[2]) != key + (poro ? "_PROS" : "_LITH_CODE"))
                        throw Invalid("Expected PORO then LITH, or one version, with the correct batch name.");
                    int wells = Dimension(header[3], 1), remaining = Dimension(header[4], wells);
                    if (wells > curves || remaining > samples) throw Invalid("Log version totals exceed the batch.");
                    curves -= wells;
                    samples -= remaining;
                    var log = new GeoLog { Curve = header[1], Samples = remaining };
                    var used = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
                    for (int w = 0; w < wells; w++)
                    {
                        var well = Row(3);
                        string label = Label(well[1]), original;
                        if (well[0] != "WELL" || label.Length <= key.Length + 1 ||
                            !label.StartsWith(key + "_", StringComparison.Ordinal) || !used.Add(label) ||
                            (labels.TryGetValue(label, out original) && label != original))
                            throw Invalid("Duplicate or ambiguous log well: " + label);
                        labels[label] = label;
                        int n = Dimension(well[2], 1);
                        if (n > remaining) throw Invalid("Curve exceeds the declared sample count.");
                        remaining -= n;
                        var series = new GeoLog.Series { Well = label, Md = new double[n], Values = new double[n] };
                        for (int i = 0; i < n; i++)
                        {
                            var row = Row(2);
                            double md = series.Md[i] = LogNumber(row[0]);
                            double x = series.Values[i] = LogNumber(row[1]);
                            if (md < 0 || (i > 0 && md <= series.Md[i - 1]))
                                throw Invalid(label + " log MD must be nonnegative and strictly increasing.");
                            if (poro ? (float)x <= 0 || x > 1 : x < 0 || x > 999 || x != Math.Truncate(x))
                                throw Invalid(label + " requires PORO in (0,1] or integer LITH in [0,999].");
                        }
                        log.Curves.Add(series);
                    }
                    if (remaining != 0) throw Invalid("Incorrect sample count for " + header[2]);
                    batch.Items.Add(new GeoItem { Kind = "LOG", Name = header[2], Log = log });
                }
                if (curves != 0 || samples != 0 || input.Peek() >= 0)
                    throw Invalid("Unexpected totals or trailing records after well logs.");
            }
        }
    }
}
