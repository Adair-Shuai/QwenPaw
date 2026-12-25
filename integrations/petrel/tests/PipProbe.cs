using System;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Runtime.CompilerServices;
using System.Threading.Tasks;
using System.Windows.Forms;
using Slb.Ocean.Core;
using UGSci.PetrelBridge;

// Use the packaged bridge binary and Ocean's actual public types in a separate
// process. This intentionally does not emulate or start a Petrel project host.
internal static class PipProbe
{
    [STAThread]
    public static int Main(string[] args)
    {
        AppDomain.CurrentDomain.AssemblyResolve += (sender, e) => {
            string name = new AssemblyName(e.Name).Name;
            if (!name.StartsWith("Slb.Ocean.", StringComparison.Ordinal)) return null;
            string path = Path.Combine(args[0], name + ".dll");
            return File.Exists(path) ? Assembly.LoadFrom(path) : null;
        };
        try
        {
            LoadAndPump();
            return 0;
        }
        catch (Exception e)
        {
            Console.Error.WriteLine(e);
            return 1;
        }
    }

    [MethodImpl(MethodImplOptions.NoInlining)]
    private static void LoadAndPump()
    {
        Plugin plugin = new BridgePlugin();
        var version = typeof(BridgePlugin).Assembly.GetName().Version;
        if (plugin.PluginId.ToString() != "://UGSci.PetrelBridge/" + version
            || plugin.AppVersion != "2022.2"
            || plugin.Modules.Single().ResolveType() != typeof(BridgeModule))
            throw new InvalidDataException("Plugin registration differs from the supported package.");
        var dependencies = plugin.GetType().Assembly.GetReferencedAssemblies()
            .Where(a => a.Name.StartsWith("Slb.Ocean.", StringComparison.Ordinal)).ToArray();
        foreach (AssemblyName dep in dependencies)
        {
            var loaded = Assembly.Load(dep);
            if (loaded.FullName != dep.FullName)
                throw new InvalidDataException("Ocean dependency mismatch: " + dep.Name);
        }

        using (IModule module = new BridgeModule())
        using (var pump = new Control())
        {
            pump.CreateControl();
            module.Initialize();
            module.Integrate();
            module.IntegratePresentation();
            try
            {
                var close = Task.Run(() => {
                    Console.WriteLine("READY " + dependencies.Length);
                    Console.ReadLine();
                    pump.BeginInvoke((Action)Application.ExitThread);
                });
                Application.Run();
                close.GetAwaiter().GetResult();
            }
            finally { module.Disintegrate(); }
        }
    }
}
