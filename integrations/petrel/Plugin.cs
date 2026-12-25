using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Reflection;
using System.Windows.Forms;
using Slb.Ocean.Core;
using Slb.Ocean.Petrel;

[assembly: AssemblyTitle("UGSci Petrel Bridge")]
[assembly: AssemblyCompany("UGSci")]
[assembly: AssemblyVersion("1.5.1.0")]

namespace UGSci.PetrelBridge
{
    // Ocean's PluginPackager reads this metadata in a separate process.
    // Do not touch PetrelProject, the UI or the pipe until IntegratePresentation.
    public sealed class BridgePlugin : Plugin
    {
        public override PluginIdentifier PluginId
        {
            get { return new PluginIdentifier("UGSci.PetrelBridge", GetType().Assembly.GetName().Version); }
        }
        public override string Name { get { return "UGSci Petrel Bridge"; } }
        public override string Description { get { return "Connect the standalone QwenPaw Petrel workbench to the active project."; } }
        public override string ImageResourceName { get { return null; } }
        public override Uri PluginUri { get { return new Uri("https://github.com/Adair-Shuai/QwenPaw"); } }
        public override ModuleTrust Trust { get { return ModuleTrust.DefaultTrust; } }
        public override string Author { get { return "UGSci"; } }
        public override string Contact { get { return "https://github.com/Adair-Shuai/QwenPaw/issues"; } }
        public override string AppVersion { get { return "2022.2"; } }
        public override IEnumerable<ModuleReference> Modules
        {
            get { yield return new ModuleReference(typeof(BridgeModule)); }
        }
        public override IEnumerable<PluginIdentifier> Dependencies { get { yield break; } }
    }

    public sealed class BridgeModule : IModule
    {
        private Control dispatcher;
        private PipeHost host;

        public void Initialize() { }
        public void Integrate() { }

        public void IntegratePresentation()
        {
            if (host != null) return;
            try
            {
                // Create an invisible WinForms window here, on the application's UI thread.
                dispatcher = new Control();
                dispatcher.CreateControl();
                if (dispatcher.Handle == IntPtr.Zero)
                    throw new InvalidOperationException("No Petrel UI handle.");
                var service = new BridgeService(
                    Operations.ProjectToken, Operations.IsMutation, Operations.Execute,
                    delegate {
                        string name = PetrelProject.PrimaryProject.Name;
                        return String.IsNullOrWhiteSpace(name) ? "未命名工程" : name;
                    },
                    Operations.DescribeTarget, Approval.Confirm);
                host = new PipeHost(dispatcher, service);
                host.Start();
            }
            catch (Exception error)
            {
                Dispose();
                Trace.TraceError("UGSci Petrel Bridge start failed: {0}", error);
                MessageBox.Show("UGSci Petrel Bridge failed to start.\n" + error.Message,
                    "UGSci Petrel Bridge", MessageBoxButtons.OK, MessageBoxIcon.Error);
            }
        }

        public void Disintegrate() { Dispose(); }

        public void Dispose()
        {
            if (host != null) host.Dispose();
            host = null;
            if (dispatcher != null) dispatcher.Dispose();
            dispatcher = null;
        }
    }
}
