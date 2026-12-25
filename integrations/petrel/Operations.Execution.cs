using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using Slb.Ocean.Core;
using Slb.Ocean.Petrel;
using Slb.Ocean.Petrel.DomainObject.Simulation;
using Slb.Ocean.Petrel.DomainObject.Well;
using Slb.Ocean.Petrel.Results;
using Slb.Ocean.Petrel.Simulation;
using Slb.Ocean.Petrel.Workflow;

namespace UGSci.PetrelBridge
{
    internal static partial class Operations
    {
        private static object VariableInfo(ReferenceVariable variable)
        {
            return new { id = variable.Droid.ToString(), name = variable.Name,
                description = variable.Description, valid = variable.IsGood, kind = variable.Type.ToString() };
        }

        private static object DescribeWorkflow(Inputs a)
        {
            a.Only("workflow_id");
            string id = a.Text("workflow_id");
            var workflow = WorkflowById(id);
            return new { id, name = workflow.Name, valid = workflow.IsGood, description = workflow.Description,
                inputs = workflow.InputReferenceVariables.Select(VariableInfo).ToArray(),
                outputs = workflow.OutputReferenceVariables.Select(VariableInfo).ToArray(),
                value_variables_enumerated = false,
                binding_formats = new[] { "number", "string", "{date: yyyy-MM-dd}", "{id: object Droid}" } };
        }

        private static object RunWorkflow(Inputs a)
        {
            a.Only("workflow_id", "bindings");
            string id = a.Text("workflow_id");
            var workflow = WorkflowById(id);
            if (!workflow.IsGood)
                throw new BridgeException("INVALID_WORKFLOW", "Repair the saved workflow in the Petrel editor.", id);
            var bindings = a.Bindings(ResolveObject);
            var inputs = workflow.InputReferenceVariables.ToArray();
            var runner = new WorkflowRunner(workflow);
            foreach (var field in bindings)
            {
                var matches = inputs.Where(r => String.Equals(r.Name, field.Key, StringComparison.OrdinalIgnoreCase)).ToArray();
                if (matches.Length > 1 || (matches.Length == 1 && !matches[0].IsGood))
                    throw Inputs.Invalid(field.Key, "The named reference input is ambiguous or invalid.");
                object value = field.Value;
                bool scalar = value is double || value is string || value is DateTime;
                if (matches.Length == 1)
                {
                    if (scalar) throw Inputs.Invalid(field.Key, "Reference variables need an object id.");
                    runner.SetInputVariableBinding(matches[0], value);
                }
                else if (value is double) runner.SetInputVariableBinding<double>(field.Key, (double)value);
                else if (value is DateTime) runner.SetInputVariableBinding<DateTime>(field.Key, (DateTime)value);
                else if (value is string) runner.SetInputVariableBinding<string>(field.Key, (string)value);
                else throw Inputs.Invalid(field.Key, "No matching reference input in this workflow.");
            }
            // WorkflowRunner has no public list of declared scalar inputs. Petrel validates
            // names when binding/running. Never claim the workflow's business result blindly.
            try
            {
                runner.Run();
                var outputs = workflow.OutputReferenceVariables.Select(r => {
                    var value = runner.GetValueOfOutputVariable<object>(r) as IIdentifiable;
                    return new { name = r.Name, id = value == null || value.Droid == null ? null : value.Droid.ToString() };
                }).ToArray();
                return new { id, name = workflow.Name, status = "runner_returned", outputs,
                    verified = false, check = "Verify the requested project objects or files before continuing." };
            }
            catch (Exception e)
            {
                throw new BridgeException("WORKFLOW_UNVERIFIED",
                    "Workflow started. Inspect its outputs and message log before retrying. " + e.Message, id);
            }
        }

        // CaseRunner.CanRun and CanExport can both be true on a new unsaved
        // ECLIPSE case with no input functions. A status receipt is not a deck
        // validation. Keep unavailable SDK checks distinct from negative ones.
        private static bool? CaseFlag(Func<bool> read)
        {
            try { return read(); }
            catch (Exception) { return null; }
        }

        private static object InspectEclipse(Case item, out string simulator, out bool? saved, out bool? pathKnown)
        {
            simulator = null;
            saved = pathKnown = null;
            bool? e100 = CaseFlag(() => WellKnownSimulators.ECLIPSE100.IsThisMyCase(item));
            bool? e300 = CaseFlag(() => WellKnownSimulators.ECLIPSE300.IsThisMyCase(item));
            if (!e100.HasValue || !e300.HasValue || e100 == e300) return null;
            simulator = e100.Value ? "ECLIPSE100" : "ECLIPSE300";
            try
            {
                var info = PetrelProject.GetProjectInfo(DataManager.DataSourceManager);
                if (info != null && !info.IsClosed) saved = info.ProjectFile != null;
            }
            catch (Exception) { /* A project we cannot identify stays unknown. */ }
            EclipseFormatSimulator.Arguments args;
            try
            {
                args = e100.Value
                    ? WellKnownSimulators.ECLIPSE100.GetEclipseFormatSimulatorArguments(item)
                    : WellKnownSimulators.ECLIPSE300.GetEclipseFormatSimulatorArguments(item);
            }
            catch (Exception) { return null; }
            if (args == null) return null;
            // Presence only. Do not probe the filesystem, follow network paths,
            // reveal the location, or imply that overwriting the target is safe.
            pathKnown = CaseFlag(() => !String.IsNullOrWhiteSpace(args.CaseInfo.ExportPath));
            return new {
                managed = CaseFlag(() => item.IsManaged),
                restart = CaseFlag(() => args.CaseInfo.IsRestartCase),
                matrix_porosity = CaseFlag(() => args.Grid.Matrix.Porosity != null && args.Grid.Matrix.Porosity.Exists),
                matrix_permeability_i = CaseFlag(() => args.Grid.Matrix.PermeabilityI != null && args.Grid.Matrix.PermeabilityI.Exists),
                matrix_permeability_j = CaseFlag(() => args.Grid.Matrix.PermeabilityJ != null && args.Grid.Matrix.PermeabilityJ.Exists),
                matrix_permeability_k = CaseFlag(() => args.Grid.Matrix.PermeabilityK != null && args.Grid.Matrix.PermeabilityK.Exists),
                black_oil = CaseFlag(() => args.Functions.Matrix.BlackOil != null && args.Functions.Matrix.BlackOil.Regions.Any(r => r.Function != null)),
                compositional_fluid = CaseFlag(() => args.Functions.Matrix.CompositionalFluid != null && args.Functions.Matrix.CompositionalFluid.Regions.Any(r => r.Function != null)),
                initial_condition = CaseFlag(() =>
                    (args.Functions.Matrix.InitialCondition != null && args.Functions.Matrix.InitialCondition.Regions.Any(r => r.Function != null)) ||
                    (args.Functions.Matrix.CompositionalFluidInitialCondition != null && args.Functions.Matrix.CompositionalFluidInitialCondition.Regions.Any(r => r.Function != null))),
                development_strategy = CaseFlag(() => args.Strategies.Strategies != null && args.Strategies.Strategies.Any()),
                show_console = CaseFlag(() => args.Runtime.ShowConsole),
                auto_load_results = CaseFlag(() => args.Runtime.AutoLoadResults),
                continue_on_validation_error = CaseFlag(() => args.Runtime.ExportAndRunEvenIfValidationFails)
            };
        }

        internal static void CheckEclipseAction(string simulator, bool? saved, bool? pathKnown, string id)
        {
            if ((simulator == "ECLIPSE100" || simulator == "ECLIPSE300") && saved == false && pathKnown == false)
                throw new BridgeException("CASE_PROJECT_UNSAVED",
                    "This unsaved ECLIPSE project has no case export path. Save the project in Petrel, check the output location and inspect this case again.", id);
        }

        private static object CaseAction(string op, Inputs a)
        {
            a.Only("case_id");
            string id = a.Text("case_id");
            var item = CaseById(id);
            var runner = SimulationSystem.GetCaseRunner(item);
            if (runner == null)
                throw new BridgeException("NO_CASE_RUNNER", "Check this case's simulation settings and module license.", id);
            string simulator;
            bool? projectSaved, exportPathKnown;
            object checks = InspectEclipse(item, out simulator, out projectSaved, out exportPathKnown);
            string status = "inspected";
            if (op == "cases.run" || op == "cases.export")
            {
                if (runner.IsRunning)
                    throw new BridgeException("CASE_RUNNING", "This case is already running.", id);
                CheckEclipseAction(simulator, projectSaved, exportPathKnown, id);
                if (op == "cases.run" && (!runner.CanRun || !SimulationSystem.IsSimulatorAvailable(item)))
                    throw new BridgeException("CASE_NOT_RUNNABLE", "Verify simulator availability and the case settings.", id);
                if (op == "cases.export" && !runner.CanExport)
                    throw new BridgeException("CASE_NOT_EXPORTABLE", "This case cannot currently be exported.", id);
            }
            try
            {
                if (op == "cases.run") { runner.Run(); status = "run_requested"; }
                if (op == "cases.export") { runner.Export(); status = "export_requested"; }
                return new { id, name = item.Name, status, running = runner.IsRunning, can_run = runner.CanRun,
                    can_export = runner.CanExport, simulator_available = SimulationSystem.IsSimulatorAvailable(item),
                    results_loaded = item.Results.GetHasResultsLoaded(), verified = op == "cases.status",
                    simulator, project_saved = projectSaved, export_path_known = exportPathKnown, eclipse_checks = checks };
            }
            catch (Exception e)
            {
                if (op == "cases.status") throw;
                throw new BridgeException("CASE_UNVERIFIED",
                    "Check simulator queue, results and output files before retrying. " + e.Message, id);
            }
        }

        internal static bool UseProjectSummary(bool well, Func<bool> hasLegacy, Func<bool> overlaps, string id)
        {
            // A nonempty legacy catalogue owns the default selector even on
            // an empty page or a failed metric lookup. WELL: names are new,
            // but Ocean does not reserve this prefix for legacy categories.
            if (!well) return !hasLegacy();
            if (overlaps())
                throw new BridgeException("SERIES_NOT_UNIQUE",
                    "This WELL: selector also matches a legacy series. Check the exact curve in Petrel.", id);
            return true;
        }

        private static object Results(string op, Inputs a)
        {
            var item = CaseById(a.Text("case_id"));
            if (!item.Results.GetHasResultsLoaded())
                throw new BridgeException("RESULTS_NOT_LOADED", "Load the selected case results in Petrel first.", item.Droid.ToString());
            bool well = a.Has("category") && a.Text("category").StartsWith("WELL:", StringComparison.Ordinal);
            if (well && op == "cases.results") return ProjectSummary(op, a, item, true);
            var series = item.Results.SummaryTimeSeries;
            if (UseProjectSummary(well, () => series.Any(), () => {
                string requested = a.Text("metric"), selector = a.Text("category");
                return series.Any(s => s.SummaryResult.Name == requested &&
                    s.SummaryCategories.Any(c => c.Name == selector));
            }, item.Droid.ToString())) return ProjectSummary(op, a, item, well);
            if (op == "cases.results")
            {
                a.Only("case_id", "limit", "offset");
                return a.Page(series.Select(s => new {
                    name = s.Name, metric = s.SummaryResult.Name,
                    categories = s.SummaryCategories.Select(c => c.Name).Take(100).ToArray(),
                    sample_count = s.SampleCount
                }));
            }
            a.Only("case_id", "metric", "category", "limit", "offset");
            string metric = a.Text("metric"), category = a.Text("category");
            var curves = series.Where(s => s.SummaryResult.Name == metric &&
                s.SummaryCategories.Any(c => c.Name == category)).Take(2).ToArray();
            if (curves.Length != 1)
                throw new BridgeException("SERIES_NOT_UNIQUE",
                    "Expected one loaded curve for this exact metric and category. Check cases.results.", item.Droid.ToString());
            int limit = a.Integer("limit", 1, 200, 50);
            int offset = a.Integer("offset", 0, 1000000, 0);
            var curve = curves[0];
            var samples = curve.Samples.Skip(offset).Take(limit).Select(s => new {
                date = s.Date.ToString("o", CultureInfo.InvariantCulture),
                raw = Inputs.Finite(s.Value) ? (double?)s.Value : null
            }).ToArray();
            return new { case_id = item.Droid.ToString(), name = curve.Name, metric, category,
                template = curve.SummaryResult.Template.Name, unit_verified = false,
                items = samples, offset, total = curve.SampleCount, has_more = curve.SampleCount > offset + samples.Length };
        }

        // Managed simulation summaries can have a named well identifier without
        // a corresponding project Borehole. Accept only a single non-folder leaf.
        private static string SummaryWellName(ResultIdentifier id)
        {
            var bore = id as ResultIdentifier<Borehole>;
            if (bore != null && bore.CanGetDomainObject) return bore.DomainObject.Name;
            if (!id.CanGetResultPath) return null;
            var names = id.ResultPath.Elements.Where(e => !e.IsFolder)
                .Select(e => e.Appearance.Text).Take(2).ToArray();
            return names.Length == 1 ? names[0] : null;
        }

        private static object ProjectSummary(string op, Inputs a, Case item, bool well)
        {
            const string fieldCategory = "FIELD";
            const string provider = "project_results";
            const int maxVectors = 4096, maxWells = 4096;
            bool listing = op == "cases.results";
            if (listing && !well) a.Only("case_id", "limit", "offset");
            else if (listing) a.Only("case_id", "category", "limit", "offset");
            else a.Only("case_id", "metric", "category", "limit", "offset");
            int limit = a.Integer("limit", 1, 200, 50), offset = a.Integer("offset", 0, 1000000, 0);
            string id = item.Droid.ToString();
            string metric = listing ? null : a.Text("metric");
            string category = listing && !well ? fieldCategory : a.Text("category");
            string scope = well ? "WELL" : fieldCategory;
            if (well && (category.Length <= 5 || Char.IsWhiteSpace(category[5])))
                throw Inputs.Invalid("category", "Use WELL: followed by the exact simulation well name.");
            if (!well && category != fieldCategory)
                throw new BridgeException("SERIES_NOT_UNIQUE",
                    "Use FIELD or WELL:<exact well name> and the exact Ocean metric ID from cases.results.", id);
            try
            {
                var project = Current();
                var metadata = project.GetResultsMetadata();
                var sourceType = metadata.RegisteredResultSourceTypes.Simulation;
                if (!item.CanGetResultSource(sourceType))
                    throw new BridgeException("SUMMARY_UNAVAILABLE",
                        "The selected case has no accessible simulation summary source. Check results in Petrel.", id);
                var source = item.GetResultSource(sourceType);
                ResultIdentifier target = metadata.RegisteredTopLevelResultIdentifiers.Field;
                if (well)
                {
                    var wells = metadata.GetIdentifiers(source, metadata.RegisteredResultIdentifierTypes.Borehole)
                        .Take(maxWells + 1).ToArray();
                    if (wells.Length > maxWells)
                        throw new BridgeException("SUMMARY_TOO_LARGE", "Too many wells to verify a unique name. Inspect this case in Petrel.", id);
                    string name = category.Substring(5);
                    var matches = wells.Where(w => SummaryWellName(w) == name).Take(2).ToArray();
                    if (matches.Length != 1)
                        throw new BridgeException("SERIES_NOT_UNIQUE", "Expected exactly one simulation well with this name.", id);
                    target = matches[0];
                }
                // Read bounded metadata only. Fetching every curve just to count
                // samples can force a full history read on the Petrel UI thread.
                var vectors = metadata.GetSummaryVectorIds(source, new[] { target }).Take(maxVectors + 1).ToArray();
                if (vectors.Length > maxVectors)
                    throw new BridgeException("SUMMARY_TOO_LARGE", "More than 4096 metrics in this category. Inspect this case in Petrel.", id);
                if (vectors.Length == 0)
                    throw new BridgeException("SUMMARY_UNAVAILABLE",
                        "No summary metrics for this category. Check the case and summary files in Petrel.", id);
                if (listing)
                {
                    var rows = vectors.OrderBy(v => v.Id, StringComparer.Ordinal).Skip(offset).Take(limit).Select(v => new {
                        name = v.Name, metric = v.Id, categories = new[] { category }, sample_count = (int?)null
                    }).ToArray();
                    string[] wellNames = new string[0];
                    bool moreWells = false;
                    if (!well && offset == 0)
                    {
                        // Optional suggestions. Never fetch well histories when listing FIELD.
                        try
                        {
                            var hints = metadata.GetIdentifiers(source, metadata.RegisteredResultIdentifierTypes.Borehole)
                                .Take(65).ToArray();
                            moreWells = hints.Length > 64;
                            wellNames = hints.Take(64).Select(SummaryWellName).Where(n => !String.IsNullOrWhiteSpace(n)
                                && n.Length <= 1019 && n == n.Trim() && !n.Any(Char.IsControl)).Distinct(StringComparer.Ordinal).ToArray();
                        }
                        catch (Exception) { wellNames = null; }
                    }
                    return new { items = rows, offset, has_more = offset + rows.Length < vectors.Length,
                        provider, scope, well_names = wellNames, has_more_wells = moreWells, unit_verified = false };
                }
                var selected = vectors.Where(v => v.Id == metric).Take(2).ToArray();
                if (selected.Length != 1)
                    throw new BridgeException("SERIES_NOT_UNIQUE",
                        "Expected one vector with this exact Ocean metric ID. Check cases.results.", id);
                var curves = project.GetProjectResults().GetTimeSeries(source, new[] { target }, selected).Take(2).ToArray();
                if (curves.Length != 1 || curves[0].SummaryVectorId.Id != metric ||
                    !curves[0].Identifiers.SequenceEqual(new[] { target }))
                    throw new BridgeException("SERIES_NOT_UNIQUE", "No unique result for this category and metric. Check additional identifiers such as components in Petrel.", id);
                var actual = curves[0].Source as ResultSource<Case>;
                if (actual == null || !actual.CanGetDomainObject || actual.DomainObject.Droid.ToString() != id)
                    throw new BridgeException("SERIES_NOT_UNIQUE", "Could not verify the result's original simulation case.", id);
                var times = curves[0].TimeSamples;
                var values = curves[0].ValueSamples;
                if (times.Count != values.Count || times.Count == 0)
                    throw new BridgeException("SUMMARY_UNAVAILABLE", "No aligned dates and values for this vector.", id);
                var samples = Enumerable.Range(offset, Math.Max(0, Math.Min(limit, times.Count - offset))).Select(i => new {
                    date = times[i].ToString("o", CultureInfo.InvariantCulture),
                    raw = Inputs.Finite(values[i]) ? (double?)values[i] : null
                }).ToArray();
                return new { case_id = id, name = selected[0].Name, metric, category, provider, scope,
                    template = (string)null, unit_verified = false, items = samples, offset, total = times.Count,
                    has_more = offset + samples.Length < times.Count };
            }
            catch (BridgeException) { throw; }
            catch (Exception e)
            {
                throw new BridgeException("SUMMARY_UNAVAILABLE",
                    "Cannot read the summary (" + e.GetType().Name +
                    "). Check the case's summary files and Petrel unit catalogue. No load was requested.", id);
            }
        }
    }
}
