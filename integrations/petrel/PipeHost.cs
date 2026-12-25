using System;
using System.Diagnostics;
using System.IO;
using System.IO.Pipes;
using System.Runtime.InteropServices;
using System.Security.AccessControl;
using System.Security.Principal;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Win32.SafeHandles;

namespace UGSci.PetrelBridge
{
    // One in-flight operation per Petrel process. Ocean must never run on
    // a pipe worker. Reads and writes are bounded even if the client stalls.
    internal sealed class PipeHost : IDisposable
    {
        private readonly Control ui;
        private readonly BridgeService service;
        private readonly NamedPipeServerStream pipe;
        private readonly CancellationTokenSource stopping = new CancellationTokenSource();
        private readonly int queueTimeout;
        internal readonly string Name;

        [DllImport("kernel32.dll", SetLastError = true)]
        private static extern bool PeekNamedPipe(SafePipeHandle handle, IntPtr buffer, uint size,
            IntPtr read, IntPtr available, IntPtr left);

        internal PipeHost(Control ui, BridgeService service, int queueTimeout = 15000)
        {
            this.ui = ui;
            this.service = service;
            this.queueTimeout = queueTimeout;
            Name = "UGSci.Petrel.v1." + Process.GetCurrentProcess().Id;
            var acl = new PipeSecurity();
            acl.SetAccessRuleProtection(true, false);
            acl.AddAccessRule(new PipeAccessRule(
                new SecurityIdentifier(WellKnownSidType.NetworkSid, null),
                PipeAccessRights.FullControl, AccessControlType.Deny));
            using (var identity = WindowsIdentity.GetCurrent())
            {
                acl.AddAccessRule(new PipeAccessRule(identity.User,
                    PipeAccessRights.FullControl, AccessControlType.Allow));
            }
            pipe = new NamedPipeServerStream(Name, PipeDirection.InOut, 1,
                PipeTransmissionMode.Byte, PipeOptions.Asynchronous, 65536, 65536, acl);
        }

        internal void Start() { Task.Run((Func<Task>)Listen); }

        private async Task Listen()
        {
            while (!stopping.IsCancellationRequested)
            {
                try
                {
                    await pipe.WaitForConnectionAsync(stopping.Token).ConfigureAwait(false);
                    await Serve().ConfigureAwait(false);
                }
                catch (Exception error)
                {
                    if (stopping.IsCancellationRequested) return;
                    Trace.TraceWarning("UGSci Petrel Bridge connection: {0}", error.Message);
                    Thread.Sleep(50);
                }
                finally
                {
                    if (!stopping.IsCancellationRequested)
                    {
                        try { pipe.Disconnect(); }
                        catch (IOException) { }
                        catch (InvalidOperationException) { }
                    }
                }
            }
        }

        private async Task<byte[]> ReadLine(CancellationToken token)
        {
            using (var message = new MemoryStream())
            {
                byte[] buffer = new byte[8192];
                while (message.Length < BridgeService.MaxBytes)
                {
                    int count = await pipe.ReadAsync(buffer, 0, buffer.Length, token).ConfigureAwait(false);
                    if (count == 0) throw new EndOfStreamException();
                    int newline = Array.IndexOf(buffer, (byte)10, 0, count);
                    message.Write(buffer, 0, newline < 0 ? count : newline);
                    if (message.Length >= BridgeService.MaxBytes) break;
                    if (newline >= 0) return message.ToArray();
                }
                throw new BridgeException("REQUEST_TOO_LARGE", "Maximum frame size is 1 MiB.", "request");
            }
        }

        private async Task Serve()
        {
            BridgeService.Request request = null;
            byte[] reply;
            try
            {
                using (var deadline = CancellationTokenSource.CreateLinkedTokenSource(stopping.Token))
                {
                    deadline.CancelAfter(10000);
                    request = BridgeService.Parse(await ReadLine(deadline.Token).ConfigureAwait(false));
                }
                reply = await OnUi(request).ConfigureAwait(false);
            }
            catch (Exception error)
            {
                if (!Connected()) return;
                reply = BridgeService.Error(request, error);
            }
            using (var deadline = CancellationTokenSource.CreateLinkedTokenSource(stopping.Token))
            {
                deadline.CancelAfter(10000);
                await pipe.WriteAsync(reply, 0, reply.Length, deadline.Token).ConfigureAwait(false);
                // Disconnect() discards unread bytes. Let the one-request
                // client consume its reply and close the handle first.
                await pipe.ReadAsync(new byte[1], 0, 1, deadline.Token).ConfigureAwait(false);
            }
        }

        private bool Connected()
        {
            if (stopping.IsCancellationRequested) return false;
            try
            {
                return pipe.IsConnected && PeekNamedPipe(pipe.SafePipeHandle, IntPtr.Zero, 0,
                    IntPtr.Zero, IntPtr.Zero, IntPtr.Zero);
            }
            catch (InvalidOperationException) { return false; }
        }

        private async Task<byte[]> OnUi(BridgeService.Request request)
        {
            var completion = new TaskCompletionSource<byte[]>(TaskCreationOptions.RunContinuationsAsynchronously);
            int claimed = 0;
            ui.BeginInvoke((Action)delegate {
                if (Interlocked.Exchange(ref claimed, 1) != 0) return;
                try
                {
                    if (!Connected()) completion.TrySetCanceled();
                    else completion.TrySetResult(service.Dispatch(request, Connected));
                }
                catch (Exception error) { completion.TrySetException(error); }
            });
            // A queued request can expire. A running Ocean operation cannot
            // safely be preempted, so keep the server serialized until it ends.
            if (await Task.WhenAny(completion.Task, Task.Delay(queueTimeout, stopping.Token)).ConfigureAwait(false)
                != completion.Task && Interlocked.Exchange(ref claimed, 1) == 0)
                throw new BridgeException("UI_TIMEOUT", "Petrel UI busy. No operation was started.", request.Op);
            return await completion.Task.ConfigureAwait(false);
        }

        public void Dispose()
        {
            stopping.Cancel();
            pipe.Dispose();
        }
    }
}
