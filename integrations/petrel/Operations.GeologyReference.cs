using System;
using System.Linq;
using System.Security.Cryptography;
using System.Text;
using Slb.Ocean.Coordinates;
using Slb.Ocean.Petrel;
using Slb.Ocean.Petrel.DomainObject;
using Slb.Ocean.Units;

namespace UGSci.PetrelBridge
{
    // Keep only value snapshots. Neither an Ocean reference nor its full WKT
    // should be exposed in a receipt or retained in session history.
    internal sealed class GeoReference
    {
        internal readonly string Name, Status, Units, DisplayUnits, NativeXY, NativeZ, Signature, Unavailable;
        internal readonly bool Metric;

        internal GeoReference(string name, string status, string wkt, string units, string display,
            string nativeXY, string nativeZ, string unavailable = "")
        {
            Name = name ?? "";
            Units = units;
            DisplayUnits = display;
            NativeXY = nativeXY;
            NativeZ = nativeZ;
            // Only an explicitly unassigned project can omit the horizontal
            // CRS unit. A 2-D CRS need not define a vertical unit.
            bool local = status == "unset" && String.IsNullOrWhiteSpace(Name) &&
                String.IsNullOrWhiteSpace(wkt) && String.IsNullOrEmpty(nativeXY) && String.IsNullOrEmpty(nativeZ);
            if (!local && String.IsNullOrEmpty(unavailable))
            {
                if (status != "assigned") unavailable = "GetCoordinateReferenceSystem";
                else if (String.IsNullOrWhiteSpace(wkt)) unavailable = "WellKnownText";
                else if (String.IsNullOrWhiteSpace(nativeXY) || nativeXY == "?") unavailable = "NativeSurfaceUnit";
                else if (nativeZ == "?") unavailable = "NativeVerticalUnit";
            }
            Unavailable = unavailable;
            Status = String.IsNullOrEmpty(unavailable) ? status : "unavailable";
            Metric = Status != "unavailable" && units == "m/m/m/m" && (local || nativeXY == "m") &&
                (String.IsNullOrEmpty(nativeZ) || nativeZ == "m");
            string description = String.Join("\u001f", Name, Status, wkt, Units, DisplayUnits, NativeXY, NativeZ, Unavailable);
            using (var hash = SHA256.Create())
                Signature = BitConverter.ToString(hash.ComputeHash(Encoding.UTF8.GetBytes(description))).Replace("-", "");
        }

        internal string Note
        {
            get
            {
                if (Status == "unset") return "工程未指定坐标系，按本地坐标处理，不做投影转换。";
                if (Status == "unavailable") return "无法核实工程坐标系 " + Unavailable + "，导入已阻止。";
                return "请核对源数据与工程坐标系一致，不做投影转换。";
            }
        }

        private static string Unit(Func<IUnit> read)
        {
            try
            {
                IUnit unit = read();
                return unit == null ? "" : String.IsNullOrWhiteSpace(unit.Symbol) ? "?" : unit.Symbol;
            }
            catch (Exception) { return "?"; }
        }

        // Petrel 2022.2 returns this exact sentinel for "Continue spatially
        // unaware". A null CRS from a *successful* getter is also required.
        private static bool IsEmptyId(string name)
        {
            return String.Equals(name, Guid.Empty.ToString("D"), StringComparison.Ordinal);
        }

        internal static string ProjectCrsName(Project project)
        {
            try
            {
                string name = project.CoordinateSystemName ?? "";
                return IsEmptyId(name) && project.GetCoordinateReferenceSystem() == null ? "" : name;
            }
            catch (Exception) { return ""; }
        }

        internal static GeoReference Read(Project project)
        {
            var domains = new[] { Domain.X, Domain.Y, Domain.ELEVATION_DEPTH, Domain.MD };
            string units = String.Join("/", domains.Select(d =>
                Unit(() => PetrelUnitSystem.GetInvariantUnit(d.UnitMeasurement))));
            string display = String.Join("/", domains.Select(d =>
                Unit(() => PetrelUnitSystem.GetDisplayUnit(d.UnitMeasurement))));

            return ReadCrs(() => project.CoordinateSystemName, () => project.GetCoordinateReferenceSystem(), units, display);
        }

        internal static GeoReference ReadCrs(Func<string> readName, Func<ICoordinateReferenceSystem> readCrs,
            string units, string display)
        {
            string name = "", wkt = "", xy = "", z = "";
            string member = "CoordinateSystemName";
            try
            {
                name = readName() ?? "";
                member = "GetCoordinateReferenceSystem";
                ICoordinateReferenceSystem crs = readCrs();
                if (crs == null)
                {
                    if (IsEmptyId(name)) name = "";
                    return new GeoReference(name, String.IsNullOrWhiteSpace(name) ? "unset" : "unavailable",
                        wkt, units, display, xy, z);
                }
                if (IsEmptyId(name))
                    return new GeoReference(name, "unavailable", wkt, units, display, xy, z, "CoordinateSystemName");
                xy = Unit(() => crs.NativeSurfaceUnit);
                z = Unit(() => crs.NativeVerticalUnit);
                member = "Name";
                if (String.IsNullOrWhiteSpace(name)) name = crs.Name;
                member = "WellKnownText";
                wkt = crs.WellKnownText;
                return new GeoReference(name, "assigned", wkt, units, display, xy, z);
            }
            catch (Exception)
            {
                // A failed getter does not demonstrate an unassigned CRS.
                return new GeoReference(name, "unavailable", wkt, units, display, xy, z, member);
            }
        }
    }
}
