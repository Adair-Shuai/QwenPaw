using System;
using System.Collections.Generic;
using System.Linq;
using System.Text;
using System.Web.Script.Serialization;

namespace UGSci.PetrelBridge
{
    internal static class OpsTests
    {
        private static int assertions;
        private static readonly JavaScriptSerializer Json = new JavaScriptSerializer();

        private static void Check(bool test, string description)
        {
            if (!test) throw new Exception(description);
            assertions++;
        }

        private static Inputs Wire(string args)
        {
            string request = "{\"v\":1,\"op\":\"test\",\"id\":\"" + Guid.NewGuid() + "\",\"args\":" + args + "}";
            return new Inputs(BridgeService.Parse(Encoding.UTF8.GetBytes(request)).Args);
        }

        private static Dictionary<string, object> Snapshot(object data)
        {
            return Json.Deserialize<Dictionary<string, object>>(Json.Serialize(data));
        }

        private static void Invalid(string key, Action callback)
        {
            try { callback(); }
            catch (BridgeException e)
            {
                Check(e.Code == "INVALID_ARGUMENT" && e.Target == key, "Missing field-level error for " + key);
                return;
            }
            throw new Exception("Accepted invalid input for " + key);
        }

        private static void Planes()
        {
            const string fields = "{\"name\":\"Top\",\"nx\":4,\"ny\":3,\"x0\":1,\"y0\":2,\"z0\":-100,\"dx\":12.5,\"dy\":10";
            var plane = new Plane(Wire(fields + ",\"dz_di\":1.5,\"dz_dj\":-2}"));
            Check(plane.Name == "Top" && plane.Nx == 4 && plane.Ny == 3, "Shape and name");
            Check(plane.X(3) == 38.5 && plane.Y(2) == 22, "Coordinate increments");
            Check(plane.Z(3, 2) == -99.5 && plane.Z(0, 0) == -100, "Elevation increments");
            Check(new Plane(Wire(fields + "}")).Z(2, 1) == -100, "Horizontal default");
            Invalid("dx", () => new Plane(Wire(fields.Replace("12.5", "-1") + "}")));
            Invalid("nx", () => new Plane(Wire(fields.Replace(":4,", ":501,") + "}")));
            Invalid("ny", () => new Plane(Wire(fields.Replace(":3,", ":false,") + "}")));
            Invalid("name", () => new Plane(Wire(fields.Replace("Top", "../a") + "}")));
            Invalid("overwrite", () => new Plane(Wire(fields + ",\"overwrite\":true}")));
        }

        private static void Cells()
        {
            var stats = new CellStats();
            stats.Add(CellStats.Transform(Single.NaN, 2, 3));
            var missing = Snapshot(stats.Snapshot(5));
            Check((int)missing["missing"] == 1 && missing["min"] == null &&
                missing["max"] == null && missing["mean"] == null, "Undefined stays undefined");
            stats.Add(CellStats.Transform(3, 2, 3));
            stats.Add(CellStats.Transform(-1, 2, 3));
            var page = Snapshot(stats.Snapshot(5));
            Check((bool)page["partial"] && (int)page["valid"] == 2 && (int)page["visited_cells"] == 3, "Prefix count");
            Check(Convert.ToDouble(page["min"]) == 1 && Convert.ToDouble(page["max"]) == 9 &&
                Convert.ToDouble(page["mean"]) == 5, "Finite cell statistics");
            Check(!(bool)Snapshot(stats.Snapshot(3))["partial"], "Complete sample");
            Invalid("scale", () => CellStats.Transform(Single.MaxValue, 2, 0));
            Invalid("scale", () => Inputs.AsNumber("scale", Double.PositiveInfinity));
            Invalid("scale", () => Wire("{\"scale\":\"0.4\"}").Number("scale"));
        }

        private static void Variables()
        {
            object resolved = new object();
            var args = Wire("{\"bindings\":{\"A\":2,\"text\":\"ok\",\"B\":0.125,\"C\":{\"date\":\"2024-02-29\"},\"D\":{\"id\":\"grid\"}}}");
            var variables = args.Bindings(id => id == "grid" ? resolved : null);
            Check((double)variables["A"] == 2 && (double)variables["B"] == 0.125, "Numeric values are Ocean doubles");
            Check((string)variables["text"] == "ok" && (DateTime)variables["C"] == new DateTime(2024, 2, 29), "Date and text");
            Check(Object.ReferenceEquals(variables["D"], resolved), "Only resolved domain object passed through");
            Invalid("bindings", () => Wire("{\"bindings\":[]}").Bindings(null));
            Invalid("bindings", () => Wire("{\"bindings\":{\"k\":1,\"K\":2}}").Bindings(null));
            Invalid("x", () => Wire("{\"bindings\":{\"x\":false}}").Bindings(null));
            Invalid("x", () => Wire("{\"bindings\":{\"x\":{\"date\":\"2023-02-29\"}}}").Bindings(null));
            Invalid("type", () => Wire("{\"bindings\":{\"x\":{\"id\":\"A\",\"type\":\"bad\"}}}").Bindings(null));
        }

        private static void Pages()
        {
            var data = Enumerable.Range(0, 4);
            var page = Snapshot(Wire("{\"limit\":2,\"offset\":1}").Page(data));
            Check((bool)page["has_more"] && Json.Serialize(page["items"]) == "[1,2]", "Page with additional items");
            var last = Snapshot(Wire("{\"limit\":2,\"offset\":2}").Page(data));
            Check(!(bool)last["has_more"] && Json.Serialize(last["items"]) == "[2,3]", "Final page");
            Invalid("limit", () => Wire("{\"limit\":201}").Page(data));
            Invalid("offset", () => Wire("{\"offset\":-1}").Page(data));
            Invalid("limit", () => Wire("{\"limit\":1.5}").Page(data));
            Invalid("in_3d", () => Wire("{\"in_3d\":1}").Flag("in_3d", false));
        }

        public static int Main()
        {
            Planes();
            Cells();
            Variables();
            Pages();
            Console.WriteLine("Operation inputs and calculations passed: " + assertions + " checks.");
            return 0;
        }
    }
}
