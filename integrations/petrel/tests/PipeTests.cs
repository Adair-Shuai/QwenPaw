using System;
using System.Collections.Generic;
using System.IO;
using System.IO.Pipes;
using System.Threading;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows.Forms;

namespace UGSci.PetrelBridge
{
    // Real pipe, UI thread and dispatch with a test project outside Petrel.
    internal static class PipeTests
    {
        private static PipeHost host;
        private static Control ui;
        private static int calls, approvals;
        private static string project = "session-1";
        private static string target = "井 A";
        private static Action onApproval;
        private static Plane created;
        private static readonly string id = Guid.NewGuid().ToString("N");

        private static void Expect(bool condition, string message)
        {
            if (!condition) throw new Exception(message);
        }

        private static Dictionary<string, object> Request(string message, string code = null)
        {
            using (var pipe = new NamedPipeClientStream(".", host.Name, PipeDirection.InOut))
            {
                pipe.Connect(2000);
                var body = BridgeService.Utf8.GetBytes(message + "\n");
                pipe.Write(body, 0, body.Length);
                var line = new StreamReader(pipe, BridgeService.Utf8).ReadLine();
                Expect(!String.IsNullOrEmpty(line), "No response");
                var obj = new JavaScriptSerializer().Deserialize<Dictionary<string, object>>(line);
                Expect(object.Equals(obj["ok"], code == null), line);
                if (code != null)
                    Expect(object.Equals(((Dictionary<string, object>)obj["error"])["code"], code), line);
                return obj;
            }
        }

        private static string Frame(string op, string token)
        {
            return new JavaScriptSerializer().Serialize(new {
                v = 1, id = Guid.NewGuid().ToString("N"), op = op, project = token, args = new { name = "井 A" }
            });
        }

        private static void Run()
        {
            Request("not json", "INVALID_REQUEST");
            Request(new string('a', BridgeService.MaxBytes), "REQUEST_TOO_LARGE");
            var health = Request(Frame("bridge.info", ""));
            Expect((string)health["project"] == project, "health project");
            Expect(Request(Frame("read", ""))["result"].Equals("井 A"), "utf8 response");
            Request(Frame("read", "other"), "PROJECT_MISMATCH");
            Request(Frame("write", ""), "PROJECT_REQUIRED");
            Request(Frame("write", "other"), "PROJECT_MISMATCH");
            Expect(approvals == 0 && calls == 1, "bad precondition reached write");
            onApproval = delegate { throw new BridgeException("APPROVAL_DECLINED", "cancel", "write"); };
            Request(Frame("write", project), "APPROVAL_DECLINED");
            onApproval = delegate { project = "session-2"; };
            Request(Frame("write", project), "PROJECT_MISMATCH");
            onApproval = delegate { target = "井 B"; };
            Request(Frame("write", project), "TARGET_CHANGED");
            Expect(calls == 1, "executed despite refusal or changed target");
            target = "井 A";
            onApproval = delegate { };
            string write = Frame("write", project);
            Request(write);
            Request(write, "DUPLICATE_REQUEST");
            Expect(calls == 2 && approvals == 4, "write count or approval count");
            Request(Frame("large", project), "RESPONSE_TOO_LARGE");
            var stalled = new ManualResetEventSlim();
            ui.BeginInvoke((Action)delegate { stalled.Set(); Thread.Sleep(1000); });
            stalled.Wait();
            Request(Frame("write", project), "UI_TIMEOUT");
            Thread.Sleep(1000);
            Request(Frame("bridge.info", ""));
            Expect(calls == 3 && approvals == 4, "UI timeout executed later");
            Console.WriteLine("PASS named pipe, WinForms UI, framing, UTF-8, limits, approval, project and target checks, replay, timeout");
        }

        [STAThread]
        public static int Main(string[] options)
        {
            var service = new BridgeService(
                () => project, op => op == "write" || op == "surfaces.plane",
                delegate(string op, Dictionary<string, object> args)
                {
                    Expect(!ui.InvokeRequired, "worker touched project");
                    calls++;
                    if (op == "project.info") return new { name = "试验工程 A", open = true };
                    if (op == "wells.logs") throw new BridgeException("NOT_FOUND", "未找到指定井", (string)args["well_id"]);
                    // Isolated in-memory object. Use production parameter validation
                    // and coordinates without requiring an open or writable project.
                    if (op == "surfaces.plane")
                    {
                        Expect(created == null && approvals == 1, "Unexpected duplicate");
                        created = new Plane(new Inputs(args));
                        return new { id, name = created.Name, samples = created.Nx * created.Ny };
                    }
                    if (op == "surfaces.area")
                    {
                        var input = new Inputs(args);
                        input.Only("surface_id", "in_3d");
                        Expect(created != null && input.Text("surface_id") == id, "Wrong upstream surface");
                        Expect(!input.Flag("in_3d", true), "Expected projection");
                        return new { id, area = (created.X(created.Nx - 1) - created.X(0)) *
                            (created.Y(created.Ny - 1) - created.Y(0)) };
                    }
                    return op == "large" ? new string('井', 400000) : args["name"];
                },
                () => "test project", (op, args) => target,
                delegate(string op, string details, Func<bool> connected)
                {
                    Expect(connected() && !ui.InvokeRequired && details.Contains("井 A"), "approval context");
                    approvals++;
                    onApproval();
                });
            using (ui = new Control())
            using (host = new PipeHost(ui, service, 400))
            {
                ui.CreateControl();
                host.Start();
                var task = Task.Run((Action)delegate {
                    try
                    {
                        if (options.Length == 1 && options[0] == "--serve")
                        {
                            onApproval = delegate { };
                            Console.WriteLine("READY");
                            Console.ReadLine();
                        }
                        else Run();
                    }
                    finally { ui.BeginInvoke((Action)Application.ExitThread); }
                });
                Application.Run();
                task.GetAwaiter().GetResult();
            }
            return 0;
        }
    }
}
