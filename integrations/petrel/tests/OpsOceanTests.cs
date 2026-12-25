using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Runtime.CompilerServices;
using System.Web.Script.Serialization;
using Slb.Ocean.Basics;
using Slb.Ocean.Core;
using Slb.Ocean.Petrel.DomainObject.Shapes;

namespace UGSci.PetrelBridge
{
    // This process has no Petrel project. Exercise only the actual Ocean value
    // types and the project-independent route catalog; never start a calculation.
    internal static class OpsOceanTests
    {
        private static void Check(bool ok, string message)
        {
            if (!ok) throw new Exception(message);
        }

        public static int Main(string[] args)
        {
            // Reference the locally installed libraries without redistributing them.
            AppDomain.CurrentDomain.AssemblyResolve += (sender, e) => {
                string name = new AssemblyName(e.Name).Name;
                if (!name.StartsWith("Slb.Ocean.", StringComparison.Ordinal)) return null;
                string path = Path.Combine(args[0], name + ".dll");
                return File.Exists(path) ? Assembly.LoadFrom(path) : null;
            };
            Run();
            return 0;
        }

        [MethodImpl(MethodImplOptions.NoInlining)]
        private static void Run()
        {
            var json = new JavaScriptSerializer();
            object result = Operations.Execute("steps.list", new Dictionary<string, object> { { "limit", 200 } });
            var page = json.DeserializeObject(json.Serialize(result)) as Dictionary<string, object>;
            var items = (object[])page["items"];
            var keys = items.Cast<Dictionary<string, object>>().Select(row => (string)row["id"]).ToArray();
            Check(!(bool)page["has_more"] && keys.Distinct().Count() == keys.Length && keys.Length >= 60,
                "Missing or duplicate native steps.");
            foreach (string key in new[] { "MakeHorizons", "FaciesModeling", "GetSurfaceArea", "RunSimulationCase" })
                Check(keys.Contains(key), "Missing route " + key);
            foreach (string op in new[] { "steps.run", "workflows.run", "surfaces.plane",
                "properties.derive", "cases.run", "cases.export", "commands.invoke" })
                Check(Operations.IsMutation(op), "Missing confirmation requirement for " + op);
            try
            {
                Operations.Execute("arbitrary.method", new Dictionary<string, object>());
                throw new Exception("Unexpected generic method access.");
            }
            catch (BridgeException error)
            {
                Check(error.Code == "UNKNOWN_OPERATION", "Wrong operation failure.");
            }
            var id = new Droid("sample", "value");
            Check(Droid.TryParse(id.ToString()) == id, "Droid serialization.");
            Check(new Index3(1, 2, 3) == new Index3(1, 2, 3), "Index comparison.");
            var sample = new StructuredSurfaceSample(1, 2, 22.75, 33.5, -99.1);
            Check(sample.I == 1 && sample.J == 2 && sample.X == 22.75 &&
                  sample.Y == 33.5 && sample.Value == -99.1, "Surface sample coordinate ordering.");
            CommandChecks.Run();
            Console.WriteLine("Ocean offline checks passed, {0} distinct native routes.", keys.Length);
        }
    }
}
