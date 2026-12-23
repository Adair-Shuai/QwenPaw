using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.IO.Compression;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;

internal static partial class PortableSetup
{
    private static T WithExtractedBundle<T>(Action<string> report, Func<string, T> consume)
    {
        string parent = Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles);
        string root = Path.Combine(parent, ".ugsci-bundle-" + Guid.NewGuid().ToString("N"));
        if (Directory.Exists(root) || File.Exists(root)) throw new IOException("Setup staging path is occupied.");
        Directory.CreateDirectory(root);
        try
        {
            using (var archive = ZipFile.OpenRead(typeof(PortableSetup).Assembly.Location))
            using (Stream pin = typeof(PortableSetup).Assembly.GetManifestResourceStream("UGSci.ManifestDigest"))
            {
                ExtractBundle(archive, root, pin, report);
            }
            return consume(root);
        }
        finally
        {
            try { Directory.Delete(ToExtendedPath(root), true); }
            catch (IOException e) { WriteFailureLog("cleanup", e); }
            catch (UnauthorizedAccessException e) { WriteFailureLog("cleanup", e); }
        }
    }

    private static void ExtractBundle(ZipArchive archive, string root, Stream pin, Action<string> report)
    {
        var manifest = archive.GetEntry("checksums.sha256");
        if (pin == null || manifest == null) throw new InvalidDataException("Package manifest is missing.");
        using (var expected = new StreamReader(pin))
        using (Stream input = manifest.Open())
        using (var hash = SHA256.Create())
        {
            string actual = BitConverter.ToString(hash.ComputeHash(input)).Replace("-", "");
            if (!string.Equals(actual, expected.ReadToEnd().Trim(), StringComparison.OrdinalIgnoreCase))
                throw new InvalidDataException("Package manifest does not match Setup.");
        }
        // Check the entire namespace before writing. The verified installer checks
        // each payload digest before allowing process shutdown or transaction changes.
        var names = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        var device = new Regex(@"^(CON|PRN|AUX|NUL|COM[1-9¹²³]|LPT[1-9¹²³])($|\.)", RegexOptions.IgnoreCase);
        long total = 0;
        foreach (var entry in archive.Entries)
        {
            string name = SafeRelativePath(entry.FullName);
            foreach (string part in name.Split(Path.DirectorySeparatorChar))
                if (part.EndsWith(".") || part.EndsWith(" ") || device.IsMatch(part) ||
                    part.IndexOfAny(Path.GetInvalidFileNameChars()) >= 0)
                    throw new InvalidDataException("Unsupported Windows filename: " + entry.FullName);
            if (!names.Add(name) || ((entry.ExternalAttributes >> 16) & 0xF000) == 0xA000 ||
                (entry.ExternalAttributes & (int)FileAttributes.ReparsePoint) != 0)
                throw new InvalidDataException("Duplicate or linked package entry: " + entry.FullName);
            total = checked(total + entry.Length);
        }
        if (new DriveInfo(Path.GetPathRoot(root)).AvailableFreeSpace < total)
            throw new IOException("Insufficient space to extract the installation package.");
        byte[] buffer = new byte[131072];
        var directories = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        long done = 0;
        var clock = Stopwatch.StartNew();
        foreach (var entry in archive.Entries)
        {
            string output = ToExtendedPath(root + "\\" + entry.FullName.Replace('/', '\\'));
            string directory = output.Substring(0, output.LastIndexOf('\\'));
            if (directories.Add(directory)) Directory.CreateDirectory(directory);
            using (Stream input = entry.Open())
            using (var file = new FileStream(output, FileMode.CreateNew, FileAccess.Write, FileShare.None))
            {
                long remaining = entry.Length;
                int count;
                while ((count = input.Read(buffer, 0, buffer.Length)) > 0)
                {
                    if (count > remaining) throw new InvalidDataException("Invalid ZIP entry length.");
                    file.Write(buffer, 0, count);
                    remaining -= count;
                    done += count;
                    if (report != null && (clock.ElapsedMilliseconds >= 150 || done == total))
                    {
                        report("[UGSCI-EXTRACT] " + done + "|" + total);
                        clock.Restart();
                    }
                }
                if (remaining != 0) throw new EndOfStreamException(entry.FullName);
            }
        }
    }
}
