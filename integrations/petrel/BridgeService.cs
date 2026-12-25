using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Text;
using System.Web.Script.Serialization;

namespace UGSci.PetrelBridge
{
    internal sealed class BridgeException : Exception
    {
        public readonly string Code;
        public readonly string Target;
        public BridgeException(string code, string message, string target) : base(message)
        {
            Code = code;
            Target = target;
        }

        internal static BridgeException CommandStateUnavailable(string id, Exception error)
        {
            return new BridgeException("COMMAND_STATE_UNVERIFIED",
                "无法读取工程身份、未保存标记或可写状态（" + error.GetType().Name +
                "）。请先核对当前工程与上下文，未调用命令。", id);
        }
    }

    // Dispatch is always serialized on the UI thread. All inputs to an Ocean
    // operation must be explicitly handled in Operations, never via reflection.
    internal sealed class BridgeService
    {
        internal const int MaxBytes = 1024 * 1024;
        internal static readonly UTF8Encoding Utf8 = new UTF8Encoding(false, true);
        private readonly Func<string> project;
        private readonly Func<string, bool> isMutation;
        private readonly Func<string, Dictionary<string, object>, object> execute;
        private readonly Func<string> projectName;
        private readonly Func<string, Dictionary<string, object>, string> describeTarget;
        private readonly Action<string, string, Func<bool>> confirm;
        private readonly HashSet<Guid> submitted = new HashSet<Guid>();

        internal BridgeService(
            Func<string> project, Func<string, bool> isMutation,
            Func<string, Dictionary<string, object>, object> execute,
            Func<string> projectName, Func<string, Dictionary<string, object>, string> describeTarget,
            Action<string, string, Func<bool>> confirm)
        {
            this.project = project;
            this.isMutation = isMutation;
            this.execute = execute;
            this.projectName = projectName;
            this.describeTarget = describeTarget;
            this.confirm = confirm;
        }

        private static JavaScriptSerializer Serializer()
        {
            return new JavaScriptSerializer { MaxJsonLength = MaxBytes, RecursionLimit = 32 };
        }

        internal sealed class Request
        {
            internal Guid Key;
            internal string Id, Op, Expected;
            internal Dictionary<string, object> Args;
        }

        internal static Request Parse(byte[] bytes)
        {
            try
            {
                var body = Serializer().DeserializeObject(Utf8.GetString(bytes)) as Dictionary<string, object>;
                object token = null;
                Guid key;
                if (body != null && object.Equals(body["v"], 1)
                    && Guid.TryParse(body["id"] as string, out key) && key != Guid.Empty
                    && body["op"] is string && !String.IsNullOrWhiteSpace((string)body["op"])
                    && ((string)body["op"]).Length <= 100
                    && body["args"] is Dictionary<string, object>
                    && (!body.TryGetValue("project", out token) || token is string))
                {
                    return new Request {
                        Id = (string)body["id"], Key = key, Op = (string)body["op"],
                        Args = (Dictionary<string, object>)body["args"], Expected = token as string
                    };
                }
            }
            catch (Exception error)
            {
                Trace.TraceWarning("UGSci bridge request rejected ({0}).", error.GetType().Name);
            }
            throw new BridgeException("INVALID_REQUEST", "Expected a v1 request with a UUID, operation and argument object.", "request");
        }

        internal static byte[] Error(Request request, Exception error)
        {
            var e = error as BridgeException;
            if (e == null)
            {
                Trace.TraceError("UGSci bridge failure: {0}", error);
                e = new BridgeException("OCEAN_ERROR", error.GetType().Name + ": " + error.Message,
                    request == null ? "bridge" : request.Op);
            }
            return Utf8.GetBytes(Serializer().Serialize(new {
                v = 1, id = request == null ? null : request.Id, ok = false,
                error = new { code = e.Code, message = Limit(e.Message), target = Limit(e.Target) }
            }) + "\n");
        }

        private static string Limit(string text)
        {
            if (String.IsNullOrEmpty(text)) return "";
            if (text.Length > 2048) text = text.Substring(0, 2048);
            return Encoding.UTF8.GetString(Encoding.UTF8.GetBytes(text));
        }

        private string CheckProject(Request r, bool mutation)
        {
            string actual;
            try { actual = project() ?? ""; }
            catch (Exception error)
            {
                object id;
                if ((r.Op == "commands.check" || r.Op == "commands.invoke") &&
                    r.Args.TryGetValue("command_id", out id) && id is string)
                    throw BridgeException.CommandStateUnavailable((string)id, error);
                throw;
            }
            if (mutation && String.IsNullOrEmpty(r.Expected))
                throw new BridgeException("PROJECT_REQUIRED", "Inspect the active project before requesting changes.", r.Op);
            if (!String.IsNullOrEmpty(r.Expected) && !String.Equals(r.Expected, actual, StringComparison.Ordinal))
                throw new BridgeException("PROJECT_MISMATCH", "The requested project is no longer active.", r.Op);
            return actual;
        }

        internal byte[] Dispatch(Request r, Func<bool> connected)
        {
            bool health = r.Op == "bridge.info";
            bool mutation = !health && isMutation(r.Op);
            string token = CheckProject(r, mutation);
            if (mutation)
            {
                if (submitted.Contains(r.Key))
                    throw new BridgeException("DUPLICATE_REQUEST", "Already submitted. Verify the result before retrying.", r.Op);
                string target = describeTarget(r.Op, r.Args);
                string detail = "工程  " + projectName() + "\r\n目标  " + target
                    + "\r\n操作  " + r.Op + "\r\n请求  " + r.Id
                    + "\r\n参数\r\n" + Serializer().Serialize(r.Args);
                if (detail.Length > 32000)
                    throw new BridgeException("APPROVAL_TOO_LARGE", "Reduce parameters to fit the approval dialog.", r.Op);
                confirm(r.Op, detail, connected);
                // Modal dialogs pump UI events. Re-resolve both the project and
                // object after approval, before starting the operation.
                CheckProject(r, true);
                if (!String.Equals(target, describeTarget(r.Op, r.Args), StringComparison.Ordinal))
                    throw new BridgeException("TARGET_CHANGED", "The selected object changed during approval.", r.Op);
                if (!connected()) throw new BridgeException("CLIENT_GONE", "No connected client.", r.Op);
                if (!submitted.Add(r.Key)) throw new BridgeException("DUPLICATE_REQUEST", "Already submitted.", r.Op);
            }
            object result = health
                ? (object)new { pid = Process.GetCurrentProcess().Id, version = typeof(BridgeService).Assembly.GetName().Version.ToString(3), protocol = 1, hostVersion = "2022.2" }
                : execute(r.Op, r.Args);
            // Never imply that a write has been rolled back because its return
            // value cannot be sent. Reusing a mutation ID remains forbidden.
            try
            {
                var payload = Utf8.GetBytes(Serializer().Serialize(new { v = 1, id = r.Id, ok = true, result = result, project = token }) + "\n");
                if (payload.Length <= MaxBytes) return payload;
            }
            catch (InvalidOperationException) { }
            throw new BridgeException("RESPONSE_TOO_LARGE", "Use a smaller result limit. Verify changes before retrying.", r.Op);
        }
    }
}
