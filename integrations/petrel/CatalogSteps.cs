using System;
using System.Collections.Generic;
using System.Linq;
using System.Reflection;
using Slb.Ocean.Petrel;
using Slb.Ocean.Petrel.Workflow;
using Slb.Ocean.Petrel.DomainObject.Shapes;

namespace UGSci.PetrelBridge
{
    // Never resolve a type or method named by the caller. Only the compiled
    // routes in CatalogRoutes.cs can return a Workstep. Each request starts
    // with a fresh, detached argument package and retains no Ocean objects.
    internal static partial class CatalogSteps
    {
        private sealed class Field
        {
            internal string Name;
            internal Type Kind;
            internal bool Output;
            internal Action<object> Set;
            internal Func<object> Read;
            internal string Format
            {
                get
                {
                    if (Kind == typeof(bool)) return "boolean";
                    if (Kind == typeof(int)) return "integer";
                    if (Kind == typeof(double) || Kind == typeof(float)) return "number";
                    if (Kind.IsEnum) return "enum";
                    if (Kind.Namespace != null && Kind.Namespace.StartsWith(
                            "Slb.Ocean.Petrel.DomainObject", StringComparison.Ordinal))
                        return "object_id";
                    return "unsupported";
                }
            }

            internal object Parse(Inputs p)
            {
                object raw = p.Required(Name);
                switch (Format)
                {
                    case "boolean": return p.Flag(Name, false);
                    case "integer":
                        if (Name == "RefinementCoefficient") return p.Integer(Name, 2, 10);
                        if (Name == "NumberOfCells") return p.Integer(Name, 1, 500);
                        return p.Integer(Name, Int32.MinValue, Int32.MaxValue);
                    case "number":
                        double n = p.Number(Name);
                        if (Kind == typeof(double)) return n;
                        if (Math.Abs(n) > Single.MaxValue) throw Inputs.Invalid(Name, "Value outside Single range.");
                        return (float)n;
                    case "enum":
                        string v = p.Text(Name);
                        if (Enum.IsDefined(Kind, v)) return Enum.Parse(Kind, v);
                        throw Inputs.Invalid(Name, "Choose a listed enum value.");
                    case "object_id":
                        var reference = raw as Dictionary<string, object>;
                        if (reference == null) throw Inputs.Invalid(Name, "Expected an object with id.");
                        var r = new Inputs(reference);
                        r.Only("id");
                        var obj = Operations.ResolveObject(r.Text("id"));
                        if (Kind.IsInstanceOfType(obj)) return obj;
                        throw Inputs.Invalid(Name, "Expected " + Kind.FullName);
                    default: throw Inputs.Invalid(Name, "Use a saved Petrel workflow for this parameter type.");
                }
            }
        }

        private static IEnumerable<Field> Fields(object package)
        {
            // Use the SDK's public package contracts, never private wrapper
            // properties on a concrete Petrel implementation.
            var t = package.GetType();
            if (t.IsPublic && t.Namespace == typeof(Workstep).Namespace &&
                t.Name.EndsWith("Arguments", StringComparison.Ordinal) &&
                t.Assembly.GetName().Name.StartsWith("Slb.Ocean.Petrel", StringComparison.Ordinal))
            {
                foreach (var p in t.GetProperties(BindingFlags.Instance | BindingFlags.Public))
                {
                    if (p.GetIndexParameters().Length != 0 || p.GetGetMethod() == null ||
                        p.Name == "DescribedArguments") continue;
                    yield return new Field {
                        Name = p.Name, Kind = p.PropertyType, Output = p.GetSetMethod() == null,
                        Set = x => p.SetValue(package, x, null), Read = () => p.GetValue(package, null)
                    };
                }
                yield break;
            }
            var source = package as IDescribedArgumentsSource;
            if (source == null) yield break;
            foreach (var a in source.DescribedArguments)
            {
                yield return new Field {
                    Name = a.Description.Name, Kind = a.ArgType, Output = a.ArgRole == ArgumentRole.Out,
                    Set = x => a.Value = x, Read = () => a.Value
                };
            }
        }

        private static object Snapshot(object value)
        {
            if (value == null) return null;
            var surface = value as Surface;
            if (surface != null && surface != Surface.NullObject)
                return new { id = surface.Droid.ToString(), name = surface.Name };
            var property = value as SurfaceProperty;
            if (property != null && property != SurfaceProperty.NullObject)
                return new { name = property.Description.Name, samples = property.SampleCount };
            if (value is bool || value is int) return value;
            if (value is double || value is float)
                return Inputs.Finite(Convert.ToDouble(value)) ? value : null;
            if (value.GetType().IsEnum) return value.ToString();
            return new { type = value.GetType().Name, inspect_in_petrel = true };
        }

        internal static string Describe(Dictionary<string, object> args)
        {
            var p = new Inputs(args);
            var name = p.Text("step");
            if (!Routes.ContainsKey(name)) throw Inputs.Invalid("step", "Unknown registered step.");
            var fields = p.Required("parameters") as Dictionary<string, object>;
            if (fields == null) throw Inputs.Invalid("parameters", "Expected a JSON object.");
            // Do not prompt for a write that cannot be bound. Validation is
            // repeated inside Dispatch when the user approves.
            Dispatch("steps.validate", args);
            var targets = new List<string> { name };
            foreach (var item in fields)
            {
                var r = item.Value as Dictionary<string, object>;
                if (r == null) continue;
                string id = new Inputs(r).Text("id");
                object value = Operations.ResolveObject(id);
                var surface = value as Surface;
                targets.Add(item.Key + " = " + (surface == null ? value.GetType().Name : surface.Name) + " (" + id + ")");
            }
            return String.Join(", ", targets);
        }

        internal static object Dispatch(string op, Dictionary<string, object> args)
        {
            var p = new Inputs(args);
            if (op == "steps.list")
            {
                p.Only("limit", "offset");
                return p.Page(Routes.Keys.OrderBy(n => n, StringComparer.Ordinal)
                    .Select(n => new { id = n, name = n, requires_description = true }));
            }
            if (op == "steps.describe") p.Only("step");
            else if (op == "steps.validate" || op == "steps.run") p.Only("step", "parameters");
            else throw Inputs.Invalid("op", "Unknown step operation.");
            string key = p.Text("step");
            Func<RegisteredWorksteps, Workstep> route;
            if (!Routes.TryGetValue(key, out route)) throw Inputs.Invalid("step", "Unknown registered step.");
            bool empty = key == "RecalculateSavedSearches" || key == "RefreshGroupAttributeSearches";
            Workstep step;
            string uniqueId = null;
            object package;
            Field[] fields;
            string stage = "registration";
            try
            {
                step = route(PetrelSystem.WorkflowEditor.RegisteredWorksteps);
                if (step == null) throw new BridgeException("STEP_UNAVAILABLE", "Not registered in this session.", key);
                stage = "UniqueId";
                uniqueId = step.UniqueId;
                stage = "CreateArgumentPackage";
                package = empty ? null : step.CreateArgumentPackage(Slb.Ocean.Core.DataManager.DataSourceManager);
                stage = "argument fields";
                fields = package == null ? new Field[0] : Fields(package).ToArray();
            }
            catch (NotSupportedException ex)
            {
                // A registered process can be available in the native editor
                // without exposing a programmable argument package in Ocean.
                string reason = key + " · Ocean 不支持 " + stage +
                    "。请在 Petrel 工作流中配置该步骤，查询并核对已保存的流程后再提交。";
                if (op != "steps.describe")
                    throw new BridgeException("STEP_REQUIRES_WORKFLOW", reason, key);
                return new {
                    step = key, unique_id = uniqueId, can_bind = false, fields = new object[0],
                    next = "workflows.describe", reason, stage, cause = ex.GetType().Name
                };
            }
            var inputs = fields.Where(f => !f.Output).ToArray();
            bool supported = empty || (inputs.Length > 0 && inputs.Length <= 128 &&
                inputs.All(f => !String.IsNullOrWhiteSpace(f.Name) && f.Format != "unsupported") &&
                inputs.Select(f => f.Name).Distinct(StringComparer.OrdinalIgnoreCase).Count() == inputs.Length);
            if (op == "steps.describe")
                return new {
                    step = key, unique_id = uniqueId, can_bind = supported,
                    reason = supported ? null : "需要原生参数或交互输入，请在 Petrel 工作流中配置。",
                    fields = fields.Select(f => new { name = f.Name, output = f.Output, type = f.Kind.FullName,
                        format = f.Format, choices = f.Kind.IsEnum ? Enum.GetNames(f.Kind) : null }),
                    next = supported ? "steps.validate" : "workflows.describe"
                };
            if (!supported)
                throw new BridgeException("STEP_REQUIRES_WORKFLOW", "This package needs native Petrel inputs. Use a saved workflow.", key);
            var values = p.Required("parameters") as Dictionary<string, object>;
            if (values == null) throw Inputs.Invalid("parameters", "Expected a JSON object.");
            var bound = new Inputs(values);
            bound.Only(inputs.Select(f => f.Name).ToArray());
            foreach (var input in inputs) input.Set(input.Parse(bound));
            if (key == "VolumeAndAreaVersusDepth")
            {
                var inc = bound.Number("IncZ");
                double delta = bound.Number("MaxZ") - bound.Number("MinZ");
                if (inc <= 0 || delta < 0 || delta / inc > 100000)
                    throw Inputs.Invalid("IncZ", "Expected positive step and at most 100000 intervals.");
            }
            if (!empty)
            {
                // No interactive variable editor exists in a direct invocation.
                // Reject steps whose own validation needs such a context.
                var check = step.ValidateArgumentPackage(package, null);
                if (check == null || !check.IsValid)
                    throw new BridgeException("STEP_INVALID", check == null ? "Validation unavailable." : check.Message,
                        check == null || String.IsNullOrEmpty(check.ParameterName) ? key : check.ParameterName);
            }
            if (op == "steps.validate") return new { step = key, valid = true, executed = false };
            if (!PetrelProject.PrimaryProject.IsWritable)
                throw new BridgeException("PROJECT_READ_ONLY", "Use a writable project copy.", key);
            if (key == "RecalculateSavedSearches") ((RecalculateSavedSearchesWorkstep)step).InvokeSimple();
            else if (key == "RefreshGroupAttributeSearches") ((RefreshGroupAttributeSearchesWorkstep)step).InvokeSimple();
            else step.InvokeSimple(package);
            var outputs = fields.Where(f => f.Output).ToDictionary(f => f.Name, f => Snapshot(f.Read()));
            return new { step = key, invoked = true, outputs, requires_result_check = true };
        }
    }
}
