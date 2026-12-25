using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;

namespace UGSci.PetrelBridge
{
    // Kept independent of Ocean so the exact wire validation and math can be tested
    // without loading a project. JavaScriptSerializer can emit several numeric types.
    internal sealed class Inputs
    {
        private readonly Dictionary<string, object> values;

        internal Inputs(Dictionary<string, object> args)
        {
            if (args == null) throw Invalid("args", "Expected a JSON object.");
            values = args;
        }

        internal static BridgeException Invalid(string field, string message)
        {
            return new BridgeException("INVALID_ARGUMENT", message, field);
        }

        internal void Only(params string[] names)
        {
            foreach (string key in values.Keys)
                if (!names.Contains(key, StringComparer.Ordinal))
                    throw Invalid(key, "Unexpected parameter.");
        }

        internal bool Has(string key)
        {
            return values.ContainsKey(key);
        }

        internal object Required(string key)
        {
            object value;
            if (!values.TryGetValue(key, out value) || value == null)
                throw Invalid(key, "Required parameter is missing.");
            return value;
        }

        internal string Text(string key, int max = 1024)
        {
            string value = Required(key) as string;
            if (String.IsNullOrWhiteSpace(value) || value.Length > max ||
                value.Any(Char.IsControl) || value != value.Trim())
                throw Invalid(key, "Expected nonblank text without surrounding spaces or control characters.");
            return value;
        }

        internal string NewName()
        {
            string name = Text("name", 128);
            if (name == "." || name == ".." || name.Contains("/") || name.Contains("\\"))
                throw Invalid("name", "Enter a new object name, not a path.");
            return name;
        }

        internal int Integer(string key, int min, int max, int? fallback = null)
        {
            if (fallback.HasValue && !values.ContainsKey(key)) return fallback.Value;
            object v = Required(key);
            if (!(v is int || v is long) || Convert.ToInt64(v) < min || Convert.ToInt64(v) > max)
                throw Invalid(key, String.Format("Expected an integer from {0} to {1}.", min, max));
            return Convert.ToInt32(v);
        }

        internal bool Flag(string key, bool fallback)
        {
            if (!values.ContainsKey(key)) return fallback;
            object v = Required(key);
            if (!(v is bool)) throw Invalid(key, "Expected true or false.");
            return (bool)v;
        }

        internal static bool Finite(double value)
        {
            return !Double.IsInfinity(value) && !Double.IsNaN(value);
        }

        internal static double AsNumber(string key, object value)
        {
            if (value is double || value is int || value is long || value is decimal || value is float)
            {
                double number = Convert.ToDouble(value, CultureInfo.InvariantCulture);
                if (Finite(number)) return number;
            }
            throw Invalid(key, "Expected a finite number.");
        }

        internal double Number(string key, double? fallback = null)
        {
            if (fallback.HasValue && !values.ContainsKey(key)) return fallback.Value;
            return AsNumber(key, Required(key));
        }

        internal object Page<T>(IEnumerable<T> items)
        {
            int limit = Integer("limit", 1, 200, 50);
            int offset = Integer("offset", 0, 1000000, 0);
            T[] page = items.Skip(offset).Take(limit + 1).ToArray();
            return new { items = page.Take(limit).ToArray(), offset, has_more = page.Length > limit };
        }

        internal Dictionary<string, object> Bindings(Func<string, object> resolve)
        {
            var raw = Required("bindings") as Dictionary<string, object>;
            if (raw == null || raw.Count > 64) throw Invalid("bindings", "Expected up to 64 named variables.");
            var result = new Dictionary<string, object>(StringComparer.OrdinalIgnoreCase);
            foreach (var item in raw)
            {
                string key = item.Key;
                if (String.IsNullOrWhiteSpace(key) || key.Length > 128 || key.Any(Char.IsControl) ||
                    key != key.Trim() || result.ContainsKey(key))
                    throw Invalid("bindings", "Invalid or ambiguous variable name.");
                var obj = item.Value as Dictionary<string, object>;
                if (obj != null)
                {
                    var field = new Inputs(obj);
                    if (obj.ContainsKey("id"))
                    {
                        field.Only("id");
                        result.Add(key, resolve(field.Text("id")));
                    }
                    else
                    {
                        field.Only("date");
                        DateTime date;
                        if (!DateTime.TryParseExact(field.Text("date"), "yyyy-MM-dd",
                                CultureInfo.InvariantCulture, DateTimeStyles.None, out date))
                            throw Invalid(key, "Expected a date in yyyy-MM-dd format.");
                        result.Add(key, date);
                    }
                }
                else if (item.Value is string)
                {
                    string text = (string)item.Value;
                    if (text.Length > 2048 || text.Any(Char.IsControl))
                        throw Invalid(key, "String exceeds 2048 characters or includes control characters.");
                    result.Add(key, text);
                }
                else result.Add(key, AsNumber(key, item.Value));
            }
            return result;
        }
    }

    internal sealed class CellStats
    {
        private double min, max, mean;
        private int valid, missing;

        internal static float Transform(float value, double scale, double offset)
        {
            if (Single.IsNaN(value)) return value;
            double changed = value * scale + offset;
            if (!Inputs.Finite(changed) || Math.Abs(changed) > Single.MaxValue)
                throw Inputs.Invalid("scale", "Derived cell is not representable as a finite Ocean float.");
            return (float)changed;
        }

        internal void Add(float value)
        {
            if (!Inputs.Finite(value)) { missing++; return; }
            if (valid == 0) min = max = value;
            min = Math.Min(min, value);
            max = Math.Max(max, value);
            mean += (value - mean) / ++valid;
        }

        internal object Snapshot(long total)
        {
            return new {
                total_cells = total, visited_cells = missing + valid, missing, valid,
                partial = missing + valid < total,
                min = valid > 0 ? (double?)min : null,
                max = valid > 0 ? (double?)max : null,
                mean = valid > 0 ? (double?)mean : null
            };
        }
    }

    internal sealed class Plane
    {
        internal readonly string Name;
        internal readonly int Nx, Ny;
        private readonly double x0, y0, z0, dx, dy, di, dj;
        internal Plane(Inputs a)
        {
            a.Only("name", "nx", "ny", "x0", "y0", "z0", "dx", "dy", "dz_di", "dz_dj");
            Name = a.NewName();
            Nx = a.Integer("nx", 2, 500);
            Ny = a.Integer("ny", 2, 500);
            x0 = a.Number("x0"); y0 = a.Number("y0"); z0 = a.Number("z0");
            dx = a.Number("dx"); dy = a.Number("dy");
            di = a.Number("dz_di", 0); dj = a.Number("dz_dj", 0);
            if (dx <= 0 || X(1) <= x0 || !Inputs.Finite(X(Nx - 1)))
                throw Inputs.Invalid("dx", "X spacing must be positive and yield finite, distinct coordinates.");
            if (dy <= 0 || Y(1) <= y0 || !Inputs.Finite(Y(Ny - 1)))
                throw Inputs.Invalid("dy", "Y spacing must be positive and yield finite, distinct coordinates.");
            if (!Inputs.Finite(Z(Nx - 1, Ny - 1)) || !Inputs.Finite(Z(Nx - 1, 0)) ||
                !Inputs.Finite(Z(0, Ny - 1)))
                throw Inputs.Invalid("z0", "Plane elevations must be finite.");
        }
        internal double X(int i) { return x0 + dx * i; }
        internal double Y(int j) { return y0 + dy * j; }
        internal double Z(int i, int j) { return z0 + di * i + dj * j; }
    }
}
