using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Runtime.CompilerServices;
using System.Web.Script.Serialization;

namespace UGSci.PetrelBridge
{
    // Offline tests for the selectors, case guards and the real wire serializer.
    // No Petrel project, live pipe, simulator or output directory is needed.
    internal static class SummaryTests
    {
        private static int checks;
        private static void Check(bool ok, string message)
        {
            if (!ok) throw new Exception(message);
            ++checks;
        }

        private static bool Unexpected()
        {
            throw new Exception("Queried the wrong catalogue.");
        }

        private static void GuardCases()
        {
            foreach (string simulator in new[] { "ECLIPSE100", "ECLIPSE300", "other", null })
            foreach (bool? saved in new bool?[] { null, false, true })
            foreach (bool? path in new bool?[] { null, false, true })
            {
                bool rejected = false;
                try { Operations.CheckEclipseAction(simulator, saved, path, "case-id"); }
                catch (BridgeException e)
                {
                    Check(e.Code == "CASE_PROJECT_UNSAVED" && e.Target == "case-id", "Wrong case diagnostic.");
                    rejected = true;
                }
                Check(rejected == ((simulator == "ECLIPSE100" || simulator == "ECLIPSE300") &&
                    saved == false && path == false), "Unknown case state must remain unknown.");
            }
            foreach (string op in new[] { "cases.export", "cases.run" })
                Check(Operations.IsMutation(op), "Missing user confirmation for " + op);
            foreach (string op in new[] { "cases.status", "cases.results", "cases.series" })
                Check(!Operations.IsMutation(op), "Read incorrectly marked as a write.");
        }

        // Exercise the real parser, project binding, approval and wire reply.
        // No path in this fixture can invoke an Ocean runner.
        private static void SubmissionDenials()
        {
            var serializer = new JavaScriptSerializer();
            foreach (string op in new[] { "cases.run", "cases.export" })
            foreach (string scenario in new[] { "missing", "mismatch", "declined", "switched", "target", "disconnected" })
            {
                const string token = "qa-private-project";
                string actual = token;
                int descriptions = 0, confirmations = 0, executed = 0;
                var payload = new Dictionary<string, object> {
                    { "v", 1 }, { "id", Guid.NewGuid().ToString("N") }, { "op", op },
                    { "args", new { case_id = "synthetic-8-cells" } }
                };
                if (scenario != "missing")
                    payload["project"] = scenario == "mismatch" ? "other" : token;
                var request = BridgeService.Parse(BridgeService.Utf8.GetBytes(serializer.Serialize(payload)));
                var bridge = new BridgeService(
                    () => actual, Operations.IsMutation,
                    (name, args) => {
                        ++executed;
                        throw new Exception("Denied action reached execution.");
                    },
                    () => "isolated",
                    (name, args) => {
                        ++descriptions;
                        Check(name == op && (string)args["case_id"] == "synthetic-8-cells", "Wrong case.");
                        return scenario == "target" && descriptions > 1 ? "changed" : "initial";
                    },
                    (name, detail, connected) => {
                        ++confirmations;
                        Check(name == op && detail.Contains("synthetic-8-cells") && detail.Contains(request.Id) &&
                            detail.Contains("initial") && detail.Contains("isolated"), "Wrong approval context.");
                        if (scenario == "declined") throw new BridgeException("APPROVAL_DECLINED", "Declined.", op);
                        if (scenario == "switched") actual = "replacement";
                    });
                string expected = scenario == "missing" ? "PROJECT_REQUIRED" :
                    scenario == "declined" ? "APPROVAL_DECLINED" :
                    scenario == "target" ? "TARGET_CHANGED" :
                    scenario == "disconnected" ? "CLIENT_GONE" : "PROJECT_MISMATCH";
                try
                {
                    bridge.Dispatch(request, () => scenario != "disconnected");
                    throw new Exception("Missing submission denial " + scenario);
                }
                catch (BridgeException e)
                {
                    string line = BridgeService.Utf8.GetString(BridgeService.Error(request, e));
                    var reply = serializer.Deserialize<Dictionary<string, object>>(line);
                    var reason = (Dictionary<string, object>)reply["error"];
                    Check(!line.Contains(token) && line.EndsWith("\n", StringComparison.Ordinal) &&
                        (int)reply["v"] == 1 && (string)reply["id"] == request.Id && !(bool)reply["ok"] &&
                        (string)reason["code"] == expected && (string)reason["target"] == op &&
                        !String.IsNullOrWhiteSpace((string)reason["message"]), "Wrong diagnostic for " + scenario);
                }
                int prompts = scenario == "missing" || scenario == "mismatch" ? 0 : 1;
                int inspected = scenario == "target" || scenario == "disconnected" ? 2 : prompts;
                Check(executed == 0 && confirmations == prompts && descriptions == inspected,
                    "Unexpected submission guard order for " + scenario);
            }
        }

        private static void SelectCatalogue()
        {
            Check(!Operations.UseProjectSummary(false, () => true, Unexpected, "case-id"), "Bypassed legacy catalogue.");
            Check(Operations.UseProjectSummary(false, () => false, Unexpected, "case-id"), "Missing FIELD fallback.");
            Check(Operations.UseProjectSummary(true, Unexpected, () => false, "case-id"), "Missing WELL selector.");
            try
            {
                Operations.UseProjectSummary(true, Unexpected, () => true, "case-id");
                throw new Exception("Overlapping WELL: category and metric were silently accepted.");
            }
            catch (BridgeException e)
            {
                Check(e.Code == "SERIES_NOT_UNIQUE" && e.Target == "case-id", "Wrong ambiguity error.");
            }
        }

        private static void FrameLimit()
        {
            // A large Unicode catalogue can fit the serializer's character
            // count and still exceed the pipe's UTF-8 byte budget.
            int count = 200;
            string field = new string('井', 1000);
            var bridge = new BridgeService(() => "session", Operations.IsMutation,
                (op, args) => new { provider = "project_results", scope = "WELL",
                    items = Enumerable.Range(0, count).Select(i => new {
                        name = field, metric = "metric-" + i, categories = new[] { "WELL:" + field },
                        sample_count = (int?)null }).ToArray() },
                () => "", (op, args) => "", delegate { throw new Exception("Unexpected write."); });
            var request = new BridgeService.Request { Id = Guid.NewGuid().ToString(), Expected = "session",
                Op = "cases.results", Args = new Dictionary<string, object>() };
            try
            {
                bridge.Dispatch(request, () => true);
                throw new Exception("Oversized UTF-8 result accepted.");
            }
            catch (BridgeException e)
            {
                string text = BridgeService.Utf8.GetString(BridgeService.Error(request, e));
                var error = new JavaScriptSerializer().Deserialize<Dictionary<string, object>>(text);
                Check(e.Code == "RESPONSE_TOO_LARGE" && e.Target == "cases.results" &&
                    (string)error["id"] == request.Id && !(bool)error["ok"], "Invalid oversized-page diagnostic.");
            }
            count = 50;
            var bytes = bridge.Dispatch(request, () => true);
            Check(bytes.Length < BridgeService.MaxBytes && bytes[bytes.Length - 1] == 10,
                "A smaller page must succeed after a size error.");
        }

        [MethodImpl(MethodImplOptions.NoInlining)]
        private static void Run()
        {
            GuardCases();
            SubmissionDenials();
            SelectCatalogue();
            FrameLimit();
        }

        public static int Main(string[] args)
        {
            AppDomain.CurrentDomain.AssemblyResolve += (sender, e) => {
                string name = new AssemblyName(e.Name).Name;
                if (!name.StartsWith("Slb.Ocean.", StringComparison.Ordinal)) return null;
                string path = Path.Combine(args[0], name + ".dll");
                return File.Exists(path) ? Assembly.LoadFrom(path) : null;
            };
            Run();
            Console.WriteLine("Summary offline checks passed: " + checks);
            return 0;
        }
    }
}
