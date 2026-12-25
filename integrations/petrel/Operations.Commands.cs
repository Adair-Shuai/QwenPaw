using System;
using System.Linq;
using Slb.Ocean.Core;
using Slb.Ocean.Petrel;
using Slb.Ocean.Petrel.Commands;
using Slb.Ocean.Petrel.Contexts;

namespace UGSci.PetrelBridge
{
    internal static partial class Operations
    {
        internal struct CommandState
        {
            // Empty token means no primary project. Null means identity unknown.
            internal readonly string Project;
            internal readonly bool Dirty, Writable;

            internal CommandState(string project, bool dirty, bool writable)
            {
                Project = project;
                Dirty = dirty;
                Writable = writable;
            }
        }

        private static CommandState CurrentCommandState()
        {
            string current = ProjectToken();
            if (current.Length == 0) return new CommandState("", false, false);
            if (!ProjectFilePresent.HasValue) return new CommandState(null, false, false);
            var project = Current();
            return new CommandState(current, PetrelProject.IsProjectDirty(project), project.IsWritable);
        }

        private static CommandState ReadCommandState(string id, Func<CommandState> read)
        {
            CommandState state;
            try { state = read(); }
            catch (Exception error) { throw BridgeException.CommandStateUnavailable(id, error); }
            if (state.Project == null)
                throw new BridgeException("COMMAND_STATE_UNVERIFIED",
                    "无法确认当前工程身份。请先核对工程是否已打开并加载完成，未调用命令。", id);
            return state;
        }

        // Ocean command providers can change the project even during CanExecute.
        // Include context construction and selection access in the same check.
        // Do not include Execute itself: failures after invocation are indeterminate.
        internal static T InspectCommand<T>(Inputs args, bool invoke, Func<CommandState> read,
                                             Func<string, T> inspect)
        {
            args.Only("command_id", "object_id");
            string id = args.Text("command_id");
            if (id == "Slb.Petrel.ResEng.Commands.SplittingAndGroupingSubjectSettingsDialog")
                throw new BridgeException("COMMAND_UNSAFE_PROBE",
                    "已在空白工程复现该命令仅检查状态就会触发未保存标记。已阻止检查和调用，请在 Petrel 中人工核对。", id);

            CommandState before = ReadCommandState(id, read);
            if (before.Dirty)
                throw new BridgeException("COMMAND_STATE_UNVERIFIED",
                    "工程已有未保存修改，无法区分检查产生的新变化。请先在 Petrel 中核对原有修改，未调用命令。", id);
            if (invoke && before.Project.Length == 0)
                throw new BridgeException("NO_PROJECT", "Open the intended primary project in Petrel.", "project");
            if (invoke && !before.Writable)
                throw new BridgeException("PROJECT_READ_ONLY", "The active project is read-only.", "project");

            T value = default(T);
            Exception failure = null;
            try { value = inspect(id); }
            catch (Exception error) { failure = error; }

            // Recheck even when a provider throws. A dirty flag is evidence of
            // a change, not proof of which data changed or that it was undone.
            CommandState after = ReadCommandState(id, read);
            if (before.Project != after.Project || before.Writable != after.Writable || after.Dirty)
            {
                string reason = before.Project != after.Project ? "当前工程已切换" :
                    after.Dirty ? "工程出现未保存修改" : "工程可写状态改变";
                string issue = failure is BridgeException ? ((BridgeException)failure).Code :
                    failure == null ? "" : failure.GetType().Name;
                throw new BridgeException("COMMAND_STATE_CHANGED",
                    "检查命令期间" + reason + (failure == null ? "" : "（" + issue + "）") +
                    "。未调用命令。请在 Petrel 中核对原工程与当前上下文，不要自动重试。", id);
            }
            if (failure is BridgeException) throw (BridgeException)failure;
            if (failure != null) throw CommandContextUnavailable(id, "上下文或选择", failure);
            return value;
        }

        private static BridgeException CommandContextUnavailable(string id, string stage, Exception error)
        {
            return new BridgeException("COMMAND_CONTEXT_UNAVAILABLE",
                "当前上下文无法评估命令（" + stage + "，" + error.GetType().Name +
                "）。请先核对当前工程、所选对象及活动窗口，未调用命令。", id);
        }

        internal static bool CommandEnabled(string id, Func<bool> canExecute)
        {
            try { return canExecute(); }
            catch (Exception error) { throw CommandContextUnavailable(id, "CanExecute", error); }
        }

        private static Command FindCommand(Inputs args, string id, out Context context)
        {
            var matches = PetrelSystem.CommandManager.GetCommands()
                .Where(c => String.Equals(c.Id, id, StringComparison.Ordinal)).Take(2).ToArray();
            if (matches.Length != 1)
                throw new BridgeException("COMMAND_NOT_UNIQUE", "Refresh the command list and select an exact ID.", id);
            context = args.Has("object_id")
                ? PetrelSystem.ContextManager.CreateContext(ResolveObject(args.Text("object_id")))
                : PetrelSystem.ContextManager.CreateContext();
            return matches[0];
        }

        private static string DescribeCommand(Inputs args)
        {
            return InspectCommand(args, true, CurrentCommandState, id => {
                Context context;
                var command = FindCommand(args, id, out context);
                if (!(command is SimpleCommand) || !CommandEnabled(id, () => command.CanExecute(context)))
                    throw new BridgeException("COMMAND_NOT_READY", "Select an enabled SimpleCommand and a matching context.", id);
                var selected = PetrelSystem.SelectionService.Selection
                    .Select(o => o is IIdentifiable ? ((IIdentifiable)o).Droid.ToString() : o.GetType().Name)
                    .Take(51).ToArray();
                if (selected.Length > 50)
                    throw new BridgeException("SELECTION_TOO_LARGE", "Narrow the active selection before invoking this command.", id);
                return "Petrel command " + id + " (may change data, files or open dialogs). Selection: " +
                    String.Join(", ", selected);
            });
        }

        private static object CommandAction(Inputs args, bool invoke)
        {
            Action execute = null;
            var receipt = InspectCommand(args, invoke, CurrentCommandState, id => {
                Context context;
                var command = FindCommand(args, id, out context);
                bool supported = command is SimpleCommand;
                bool can = (!invoke || supported) && CommandEnabled(id, () => command.CanExecute(context));
                if (invoke)
                {
                    if (!can)
                        throw new BridgeException("COMMAND_NOT_READY", "The command or selection is no longer available.", id);
                    execute = () => command.Execute(context);
                }
                return new { command_id = id, enabled = can, supported = supported,
                             invoked = invoke, verified = !invoke };
            });
            if (invoke) execute();
            return receipt;
        }
    }
}
