using System;
using System.Collections.Generic;
using System.Web.Script.Serialization;
using State = UGSci.PetrelBridge.Operations.CommandState;

namespace UGSci.PetrelBridge
{
    // Exercise the production guard with injected state reads. No Ocean host,
    // command provider, window, or project is needed for these negative tests.
    internal static class CommandChecks
    {
        private const string Unsafe = "Slb.Petrel.ResEng.Commands.SplittingAndGroupingSubjectSettingsDialog";
        private const string Id = "QA.Command";
        private static readonly State Clean = new State("a", false, true);
        private static readonly State Dirty = new State("a", true, true);
        private static readonly State Closed = new State("", false, false);
        private static int checks;

        private static void Check(bool ok, string reason)
        {
            if (!ok) throw new Exception("Command guard: " + reason);
            checks++;
        }

        private static Dictionary<string, object> Args(string id)
        {
            return new Dictionary<string, object> { { "command_id", id } };
        }

        private static BridgeException Reject(Action action, string code, string target)
        {
            try { action(); }
            catch (BridgeException error)
            {
                Check(error.Code == code && error.Target == target, "unexpected " + error.Code);
                Check(!error.Message.Contains("private"), "provider details disclosed");
                return error;
            }
            throw new Exception("Expected " + code);
        }

        private static void Blocked()
        {
            Check(!Operations.IsMutation("commands.check") && Operations.IsMutation("commands.invoke"),
                "command approval routing");
            foreach (bool scoped in new[] { false, true })
            {
                var args = Args(Unsafe);
                if (scoped) args["object_id"] = "unresolvable";
                Reject(() => Operations.Execute("commands.check", args), "COMMAND_UNSAFE_PROBE", Unsafe);
                Reject(() => Operations.Execute("commands.invoke", args), "COMMAND_UNSAFE_PROBE", Unsafe);
                Reject(() => Operations.DescribeTarget("commands.invoke", args), "COMMAND_UNSAFE_PROBE", Unsafe);
            }
            foreach (string id in new[] { Unsafe + "2", Unsafe.ToLowerInvariant() })
            {
                string got = Operations.InspectCommand(new Inputs(Args(id)), false, () => Closed, x => x);
                Check(got == id, "exact ID required");
            }
            Reject(() => Operations.InspectCommand(new Inputs(Args(Unsafe + " ")), false, () => Clean, x => x),
                "INVALID_ARGUMENT", "command_id");
        }

        private static void StateChecks(bool write)
        {
            var args = new Inputs(Args(Id));
            int probes = 0;
            Func<string, bool> enabled = id => { probes++; return true; };
            foreach (State bad in new[] { Dirty, default(State) })
                Reject(() => Operations.InspectCommand(args, write, () => bad, enabled),
                    "COMMAND_STATE_UNVERIFIED", Id);
            Reject(() => Operations.InspectCommand(args, write,
                () => { throw new InvalidOperationException("private"); }, enabled), "COMMAND_STATE_UNVERIFIED", Id);
            if (write)
            {
                Reject(() => Operations.InspectCommand(args, true, () => Closed, enabled), "NO_PROJECT", "project");
                Reject(() => Operations.InspectCommand(args, true, () => new State("a", false, false), enabled),
                    "PROJECT_READ_ONLY", "project");
            }
            Check(probes == 0, "uncertain initial state reached the provider");
            foreach (State after in new[] { Dirty, Closed, new State("b", false, true), new State("a", false, false) })
            {
                int reads = 0;
                Reject(() => Operations.InspectCommand(args, write, () => ++reads == 1 ? Clean : after, enabled),
                    "COMMAND_STATE_CHANGED", Id);
                Check(reads == 2, "state must be read before and after the probe");
            }
            int n = 0;
            Reject(() => Operations.InspectCommand(args, write, () => {
                if (++n == 1) return Clean;
                throw new Exception("private");
            }, enabled), "COMMAND_STATE_UNVERIFIED", Id);
            n = 0;
            Reject(() => Operations.InspectCommand(args, write, () => ++n == 1 ? Clean : default(State), enabled),
                "COMMAND_STATE_UNVERIFIED", Id);
            n = 0;
            Reject(() => Operations.InspectCommand<bool>(args, write, () => ++n == 1 ? Clean : Dirty,
                id => { throw new NullReferenceException("private"); }), "COMMAND_STATE_CHANGED", Id);
            n = 0;
            Reject(() => Operations.InspectCommand<bool>(args, write, () => { n++; return Clean; },
                id => { throw new InvalidOperationException("private"); }), "COMMAND_CONTEXT_UNAVAILABLE", Id);
            Check(n == 2, "provider failures must be followed by another state read");
            Reject(() => Operations.InspectCommand<bool>(args, write, () => Clean,
                id => { throw new BridgeException("COMMAND_NOT_UNIQUE", "refresh", id); }), "COMMAND_NOT_UNIQUE", Id);
            foreach (Exception cause in new Exception[] { new NullReferenceException("private"),
                new NotSupportedException("private"), new InvalidOperationException("private") })
            {
                BridgeException error = Reject(() => Operations.InspectCommand(args, write, () => Clean,
                    id => Operations.CommandEnabled(id, () => { throw cause; })), "COMMAND_CONTEXT_UNAVAILABLE", Id);
                Check(error.Message.Contains("CanExecute") && error.Message.Contains(cause.GetType().Name),
                    "operation stage and reason missing");
            }
            Check(!Operations.InspectCommand(args, write, () => Clean,
                id => Operations.CommandEnabled(id, () => false)), "disabled command became enabled");
            Check(Operations.InspectCommand(args, write, () => Clean, enabled), "valid check blocked");
        }

        private static void BeforeExecution()
        {
            var json = new JavaScriptSerializer();
            foreach (string stage in new[] { "identity", "blocked", "describe", "approved", "last" })
            {
                string id = stage == "blocked" ? Unsafe : Id;
                int approvals = 0, inspected = 0, executed = 0;
                var raw = new { v = 1, id = Guid.NewGuid().ToString("N"), op = "commands.invoke",
                    project = "a", args = Args(id) };
                var request = BridgeService.Parse(BridgeService.Utf8.GetBytes(json.Serialize(raw)));
                Func<string, string> guarded = phase => {
                    bool after = false;
                    return Operations.InspectCommand(new Inputs(request.Args), true,
                        () => after && phase == stage ? Dirty : Clean,
                        target => { inspected++; after = true; return target; });
                };
                var service = new BridgeService(
                    () => { if (stage == "identity") throw new InvalidOperationException("private"); return "a"; },
                    Operations.IsMutation, (op, args) => {
                        guarded("last");
                        executed++;
                        throw new Exception("Unexpected execution");
                    }, () => "isolated", (op, args) => guarded(approvals == 0 ? "describe" : "approved"),
                    (op, detail, live) => { approvals++; });
                var expected = stage == "identity" ? "COMMAND_STATE_UNVERIFIED" :
                    stage == "blocked" ? "COMMAND_UNSAFE_PROBE" : "COMMAND_STATE_CHANGED";
                var err = Reject(() => service.Dispatch(request, () => true), expected, id);
                var reply = json.Deserialize<Dictionary<string, object>>(BridgeService.Utf8.GetString(
                    BridgeService.Error(request, err)));
                var details = (Dictionary<string, object>)reply["error"];
                Check(!(bool)reply["ok"] && (string)reply["id"] == request.Id &&
                    (string)details["target"] == id && (string)details["code"] == expected, "error response");
                Check(executed == 0 && approvals == (stage == "approved" || stage == "last" ? 1 : 0),
                    "unexpected execution or approval");
                Check(inspected == (stage == "last" ? 3 : stage == "approved" ? 2 : stage == "describe" ? 1 : 0),
                    "authorization must recheck command readiness");
            }
        }

        internal static void Run()
        {
            Blocked();
            StateChecks(false);
            StateChecks(true);
            BeforeExecution();
            Console.WriteLine("PASS {0} command checks without an Ocean host or command execution.", checks);
        }
    }
}
