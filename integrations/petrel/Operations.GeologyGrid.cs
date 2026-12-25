using System;
using System.Collections.Generic;
using System.Linq;
using Slb.Ocean.Basics;
using Slb.Ocean.Core;
using Slb.Ocean.Geometry;
using Slb.Ocean.Petrel;
using Slb.Ocean.Petrel.DomainObject;
using Slb.Ocean.Petrel.DomainObject.PillarGrid;

namespace UGSci.PetrelBridge
{
    internal static partial class Operations
    {
        private static readonly string[] GeoChannels = { "ACTNUM", "PORO", "LITH" };

        // Use physical XY coordinates to map the input to Petrel's own I/J
        // orientation. A reversed axis must not move porosity to another cell.
        internal static int SourceNode(GeoItem s, double x, double y)
        {
            double u = (x - s.X0) / s.Dx, v = (y - s.Y0) / s.Dy;
            if (!Inputs.Finite(u) || !Inputs.Finite(v) ||
                Math.Abs(u - Math.Round(u)) > 1e-4 || Math.Abs(v - Math.Round(v)) > 1e-4 ||
                Math.Round(u) < 0 || Math.Round(u) > s.Nx || Math.Round(v) < 0 || Math.Round(v) > s.Ny)
                throw Inputs.Invalid("grid", "Ocean grid rotated or offset from input coordinates.");
            return (int)Math.Round(u) + (s.Nx + 1) * (int)Math.Round(v);
        }

        internal static int[] SourceCells(GeoItem s, int[] nodes)
        {
            var result = new int[s.Nx * s.Ny];
            int stride = s.Nx + 1;
            for (int j = 0; j < s.Ny; j++)
            for (int i = 0; i < s.Nx; i++)
            {
                int n = i + stride * j;
                int low = Math.Min(Math.Min(nodes[n], nodes[n + 1]),
                    Math.Min(nodes[n + stride], nodes[n + stride + 1]));
                int x = low % stride, y = low / stride;
                if (x >= s.Nx || y >= s.Ny) throw Inputs.Invalid("grid", "Invalid cell map.");
                int mask = 0;
                foreach (int d in new[] { 0, 1, stride, stride + 1 })
                {
                    int offset = nodes[n + d] - low;
                    if (offset == 0) mask |= 1;
                    if (offset == 1) mask |= 2;
                    if (offset == stride) mask |= 4;
                    if (offset == stride + 1) mask |= 8;
                }
                if (mask != 15) throw Inputs.Invalid("grid", "Nonrectangular grid footprint.");
                result[i + s.Nx * j] = x + s.Nx * y;
            }
            return result;
        }

        internal static void CheckGridNode(GeoItem s, int n, int k, Point3 point)
        {
            int i = n % (s.Nx + 1), j = n / (s.Nx + 1);
            double x = s.X0 + i * s.Dx, y = s.Y0 + j * s.Dy;
            double z = s.Z[n + k * s.LayerSize];
            if (!WithinMillimetre(point.X, x) || !WithinMillimetre(point.Y, y) || !WithinMillimetre(point.Z, z))
                throw Inputs.Invalid("grid", String.Format("Grid node ({0},{1},{2}) differs by ({3:G6},{4:G6},{5:G6}) m.",
                    i, j, k, point.X - x, point.Y - y, point.Z - z));
        }

        internal static void CheckPillarTopology(bool faulted, int i, int j)
        {
            if (faulted)
                throw Inputs.Invalid("grid", String.Format("Unexpected split pillar at ({0},{1}).", i, j));
        }

        private static int[] GeoGeometry(Grid grid, GeoItem s, bool write)
        {
            var size = grid.NumCellsIJK;
            if (size.I != s.Nx || size.J != s.Ny || size.K != s.Nz ||
                grid.NumPillarsIJ.I != s.Nx + 1 || grid.NumPillarsIJ.J != s.Ny + 1 ||
                !grid.Domain.Equals(Domain.ELEVATION_DEPTH))
                throw Inputs.Invalid("grid", "Grid size or domain does not match.");
            var nodes = new int[s.LayerSize];
            var visited = new bool[s.LayerSize];
            for (int j = 0; j <= s.Ny; j++)
            for (int i = 0; i <= s.Nx; i++)
            {
                var ij = new Index2(i, j);
                // This protocol represents unsplit vertical pillars. A matching
                // node on one side cannot certify geometry on a split pillar.
                CheckPillarTopology(grid.IsNodeFaulted(ij), i, j);
                var pillar = grid.GetPillarAt(ij);
                Direction side = i < s.Nx ? (j < s.Ny ? Direction.NorthEast : Direction.SouthEast)
                    : (j < s.Ny ? Direction.NorthWest : Direction.SouthWest);
                Point3 corner = pillar.GetPointAtNode(0, side);
                int n = SourceNode(s, corner.X, corner.Y);
                if (visited[n]) throw Inputs.Invalid("grid", "Two pillars have the same grid coordinates.");
                visited[n] = true;
                nodes[i + j * (s.Nx + 1)] = n;
                if (write)
                {
                    var data = new double[s.Nz + 1];
                    for (int k = 0; k <= s.Nz; k++) data[k] = s.Z[n + k * s.LayerSize];
                    pillar.SetNodes(data);
                }
                var z = pillar.GetNodes(side);
                if (z == null || z.Length != s.Nz + 1) throw Inputs.Invalid("grid", "Incorrect layer count.");
                for (int k = 0; k <= s.Nz; k++)
                {
                    if (!Near(z[k], s.Z[n + k * s.LayerSize]))
                        throw Inputs.Invalid("grid", String.Format("Pillar mismatch ({0},{1},{2}).", i, j, k));
                    // A valid top index and a matching Z array do not establish
                    // that the pillar is vertical. Check XY through the base.
                    CheckGridNode(s, n, k, pillar.GetPointAtNode(k, side));
                }
            }
            return SourceCells(s, nodes);
        }

        private static void GeoValues(Property property, float[] values, GeoItem s, int[] cells, bool write)
        {
            using (var index = property.SpecializedAccess.OpenFastPropertyIndexer())
            {
                for (int k = 0; k < s.Nz; k++)
                for (int j = 0; j < s.Ny; j++)
                for (int i = 0; i < s.Nx; i++)
                {
                    float sample = values[cells[i + j * s.Nx] + cells.Length * k];
                    if (write) index[i, j, k] = sample;
                    else if (!index[i, j, k].Equals(sample))
                        throw Inputs.Invalid(property.Name, String.Format("Property mismatch ({0},{1},{2}).", i, j, k));
                }
            }
        }

        private static void MakeGeoGrid(ITransaction tx, ModelCollection target, GeoItem s)
        {
            var box = new Box3(new Point3(s.X0, s.Y0, s.Z.Min()),
                new Point3(s.X0 + s.Nx * s.Dx, s.Y0 + s.Ny * s.Dy, s.Z.Max()));
            var grid = PillarGridRoot.Get(Current()).CreateGrid(target, s.Name,
                Domain.ELEVATION_DEPTH, box, new Index3(s.Nx, s.Ny, s.Nz), new Angle(0.0));
            tx.Lock(grid);
            int[] map = GeoGeometry(grid, s, true);
            var collection = grid.PropertyCollection;
            tx.Lock(collection);
            for (int field = 0; field < GeoChannels.Length; field++)
            {
                // ACTNUM is a numeric mask only. LITH is a numeric code, not
                // an inferred facies legend. PORO is a fraction in [0,1].
                var template = field == 1 ? PetrelProject.WellKnownTemplates.PetrophysicalGroup.Porosity
                    : PetrelProject.WellKnownTemplates.MiscellaneousGroup.General;
                var property = collection.CreateProperty(template);
                tx.Lock(property);
                property.Name = GeoChannels[field];
                GeoValues(property, s.Values[field], s, map, true);
            }
        }

        private static object CheckGeoGrid(Grid grid, GeoItem item)
        {
            int[] map = GeoGeometry(grid, item, false);
            var properties = new List<object>();
            for (int f = 0; f < GeoChannels.Length; f++)
            {
                var property = grid.Properties.Single(p => p.Name == GeoChannels[f]);
                GeoValues(property, item.Values[f], item, map, false);
                properties.Add(new { name = property.Name, id = GeoIdentity.PermanentId(property.Droid, property.Name),
                    missing = item.Values[f].Count(Single.IsNaN), samples = item.CellCount });
            }
            return new { kind = "GRID", id = GeoIdentity.PermanentId(grid.Droid, grid.Name), name = grid.Name, dimensions = Dimensions(grid.NumCellsIJK),
                nodes = item.Z.Length, cells = item.CellCount, active_mask_cells = item.Values[0].Count(x => x == 1),
                mask_is_property = true, properties };
        }
    }
}
