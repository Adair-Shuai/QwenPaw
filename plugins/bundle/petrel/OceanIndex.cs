// Standalone metadata reader. Never load an Ocean DLL into the Python process
// or call any Petrel method. Compiled in a temporary directory on Windows.
using System;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Text.RegularExpressions;

internal static class OceanIndex
{
    private static string Format(Type t)
    {
        if (t.IsByRef) return Format(t.GetElementType());
        if (t.IsArray) return Format(t.GetElementType()) + "[" + new string(',', t.GetArrayRank()-1) + "]";
        if (!t.IsGenericType) return t.FullName ?? t.Name;
        var args = t.GetGenericArguments();
        int at = 0;
        return Regex.Replace(t.GetGenericTypeDefinition().FullName, @"\x60(\d+)", match => {
            var count = int.Parse(match.Groups[1].Value);
            var part = args.Skip(at).Take(count).Select(Format);
            at += count;
            return "<" + string.Join(", ", part) + ">";
        });
    }

    private static string Params(ParameterInfo[] parameters)
    {
        return string.Join(", ", parameters.Select(a =>
            (a.IsOut ? "out " : a.ParameterType.IsByRef ? "ref " : "") + Format(a.ParameterType) + " " + a.Name));
    }

    private static string Modifier(MethodBase m) { return m != null && m.IsStatic ? "static " : ""; }

    private static string Signature(MemberInfo member)
    {
        var m = member as MethodInfo;
        if (m != null)
        {
            if (m.IsSpecialName && !m.Name.StartsWith("op_", StringComparison.Ordinal)) return null;
            var generic = m.IsGenericMethod ? "<" + string.Join(", ", m.GetGenericArguments().Select(a => a.Name)) + ">" : "";
            return Modifier(m) + Format(m.ReturnType) + " " + m.Name + generic + "(" + Params(m.GetParameters()) + ")";
        }
        var p = member as PropertyInfo;
        if (p != null)
        {
            var indices = p.GetIndexParameters();
            return Modifier(p.GetGetMethod() ?? p.GetSetMethod()) + Format(p.PropertyType) + " " + p.Name +
                (indices.Length == 0 ? "" : "[" + Params(indices) + "]") + " { " +
                (p.GetGetMethod() != null ? "get; " : "") + (p.GetSetMethod() != null ? "set; " : "") + "}";
        }
        var f = member as FieldInfo;
        if (f != null && !f.IsSpecialName) return (f.IsStatic ? "static " : "") + Format(f.FieldType) + " " + f.Name;
        var e = member as EventInfo;
        if (e != null) return Modifier(e.GetAddMethod()) + "event " + Format(e.EventHandlerType) + " " + e.Name;
        var c = member as ConstructorInfo;
        return c == null ? null : c.DeclaringType.Name + "(" + Params(c.GetParameters()) + ")";
    }

    private static void Main(string[] args)
    {
        string root = args[0];
        var paths = Directory.GetFiles(root, "*.dll", SearchOption.AllDirectories)
            .Concat(Directory.GetFiles(Path.GetDirectoryName(root), "*.dll"))
            .GroupBy(s => Path.GetFileNameWithoutExtension(s), StringComparer.OrdinalIgnoreCase)
            .ToDictionary(g => g.Key, g => g.First(), StringComparer.OrdinalIgnoreCase);
        string http = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86),
            @"Reference Assemblies\Microsoft\Framework\.NETFramework\v4.8\System.Net.Http.dll");
        if (File.Exists(http)) paths["System.Net.Http"] = http;
        AppDomain.CurrentDomain.ReflectionOnlyAssemblyResolve += (s, e) => {
            string key = new AssemblyName(e.Name).Name;
            return paths.ContainsKey(key) ? Assembly.ReflectionOnlyLoadFrom(paths[key]) : Assembly.ReflectionOnlyLoad(e.Name);
        };
        var flags = BindingFlags.Static | BindingFlags.Instance | BindingFlags.Public | BindingFlags.DeclaredOnly;
        using (var writer = new StreamWriter(args[1]))
        {
            foreach (var path in Directory.GetFiles(root, "Slb.Ocean*.dll").OrderBy(x => x, StringComparer.Ordinal))
            {
                string name = Path.GetFileNameWithoutExtension(path);
                try
                {
                    var a = Assembly.ReflectionOnlyLoadFrom(path);
                    writer.WriteLine(name + "\t\tAssembly\t" + a.GetName().Version);
                    foreach (Type t in a.GetExportedTypes().OrderBy(x => x.FullName, StringComparer.Ordinal))
                    {
                        string prefix = name + "\t" + t.FullName + "\t";
                        writer.WriteLine(prefix + "Type\t" + (t.IsInterface ? "interface" : t.IsEnum ? "enum" : t.IsValueType ? "struct" : "class"));
                        foreach (var member in t.GetMembers(flags))
                        {
                            try
                            {
                                var sig = Signature(member);
                                if (sig != null) writer.WriteLine(prefix + member.MemberType + "\t" + sig);
                            }
                            catch (Exception ex) { Console.Error.WriteLine(t.FullName + "." + member.Name + " " + ex.Message); }
                        }
                    }
                }
                catch (Exception ex) { Console.Error.WriteLine(name + " " + ex.Message); }
            }
        }
    }
}
