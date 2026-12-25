using System;
using System.Collections.Generic;
using System.Linq;
using Slb.Ocean.Basics;
using Slb.Ocean.Core;
using Slb.Ocean.Petrel;
using Slb.Ocean.Petrel.DomainObject;
using Slb.Ocean.Petrel.DomainObject.PillarGrid;
using Slb.Ocean.Petrel.DomainObject.Shapes;
using Slb.Ocean.Petrel.Workflow;

namespace UGSci.PetrelBridge
{
    internal static partial class Operations
    {
        private static int[] Dimensions(Index3 size)
        {
            return new[] { size.I, size.J, size.K };
        }

        private static object DescribeGrid(Inputs a)
        {
            a.Only("grid_id", "limit", "offset");
            Grid g = Match(Grids(), a.Text("grid_id"), item => item.Droid);
            int limit = a.Integer("limit", 1, 200, 50);
            int offset = a.Integer("offset", 0, 1000000, 0);
            var props = g.Properties.Skip(offset).Take(limit + 1).ToArray();
            var horizons = g.Horizons.Skip(offset).Take(limit + 1).ToArray();
            return new {
                id = g.Droid.ToString(), name = g.Name, dimensions = Dimensions(g.NumCellsIJK),
                properties = props.Take(limit).Select(p => new { id = p.Droid.ToString(), name = p.Name,
                    valid = p.IsValid, template = p.Template.Name }).ToArray(),
                horizons = horizons.Take(limit).Select(h => new { id = HorizonId(h), name = h.Name, k = h.K }).ToArray(),
                dictionary_property_count = g.DictionaryPropertyCount, offset,
                has_more = props.Length > limit || horizons.Length > limit
            };
        }

        private static long CellCount(Property p)
        {
            Index3 size = p.NumCellsIJK;
            if (!p.IsValid || !size.IsAllPositive())
                throw new BridgeException("INVALID_PROPERTY", "Select a valid nonempty grid property.", p.Droid.ToString());
            return checked((long)size.I * size.J * size.K);
        }

        private static object Stats(Inputs a)
        {
            a.Only("property_id", "max_cells");
            var source = PropertyById(a.Text("property_id"));
            int limit = a.Integer("max_cells", 1, 1000000, 10000);
            long total = CellCount(source);
            var stats = new CellStats();
            Index3 size = source.NumCellsIJK;
            using (var read = source.SpecializedAccess.OpenFastPropertyIndexer())
            {
                // Explicit prefix, I varies fastest. Never report a capped scan as whole-grid statistics.
                for (int n = 0; n < Math.Min(total, limit); n++)
                    stats.Add(read[n % size.I, n / size.I % size.J, n / size.I / size.J]);
            }
            return new { id = source.Droid.ToString(), name = source.Name, template = source.Template.Name,
                order = "I-fastest prefix", unit = "Ocean native", stats = stats.Snapshot(total) };
        }

        private static BridgeException Conflict(string name)
        {
            return new BridgeException("NAME_CONFLICT", "The name already exists. Choose a new object name.", name);
        }

        private static BridgeException Unverified(string id, string reason)
        {
            return new BridgeException("COMMIT_UNVERIFIED",
                "The transaction committed but read-back failed. Inspect the target before retrying. " + reason, id);
        }

        private static object Derive(Inputs a)
        {
            a.Only("property_id", "name", "scale", "offset");
            string name = a.NewName();
            double scale = a.Number("scale"), shift = a.Number("offset");
            Property source = PropertyById(a.Text("property_id"));
            long total = CellCount(source);
            if (total > 5000000)
                throw new BridgeException("GRID_TOO_LARGE", "Derivation supports up to 5,000,000 cells per operation.", source.Droid.ToString());
            string id;
            Index3 size = source.NumCellsIJK;
            var folder = source.PropertyCollection;
            using (ITransaction tx = DataManager.NewTransaction())
            {
                tx.Lock(folder);
                if (source.Grid.Properties.Any(p => String.Equals(p.Name, name, StringComparison.OrdinalIgnoreCase)) ||
                    source.Grid.DictionaryProperties.Any(p => String.Equals(p.Name, name, StringComparison.OrdinalIgnoreCase)))
                    throw Conflict(name);
                var dest = folder.CreateProperty(source.Template);
                tx.Lock(dest);
                dest.Name = name;
                if (source.MatrixFractureType != dest.MatrixFractureType)
                    dest.MatrixFractureType = source.MatrixFractureType;
                using (var read = source.SpecializedAccess.OpenFastPropertyIndexer())
                using (var write = dest.SpecializedAccess.OpenFastPropertyIndexer())
                {
                    for (int k = 0; k < size.K; k++)
                    for (int j = 0; j < size.J; j++)
                    for (int i = 0; i < size.I; i++)
                        write[i, j, k] = CellStats.Transform(read[i, j, k], scale, shift);
                }
                id = dest.Droid.ToString();
                tx.Commit();
            }
            try
            {
                Property created = PropertyById(id);
                if (created.Name != name || !created.IsValid || created.NumCellsIJK != size)
                    throw Unverified(id, "Property name, validity or dimensions differ.");
                var actual = new CellStats();
                using (var read = source.SpecializedAccess.OpenFastPropertyIndexer())
                using (var check = created.SpecializedAccess.OpenFastPropertyIndexer())
                {
                    for (int k = 0; k < size.K; k++)
                    for (int j = 0; j < size.J; j++)
                    for (int i = 0; i < size.I; i++)
                    {
                        float value = check[i, j, k];
                        if (!value.Equals(CellStats.Transform(read[i, j, k], scale, shift)))
                            throw Unverified(id, String.Format("Cell ({0},{1},{2}) differs.", i, j, k));
                        actual.Add(value);
                    }
                }
                return new { id, name, source_id = source.Droid.ToString(), verified = true,
                    unit = "Ocean native", stats = actual.Snapshot(total) };
            }
            catch (Exception e)
            {
                if (e is BridgeException && ((BridgeException)e).Code == "COMMIT_UNVERIFIED") throw;
                throw Unverified(id, e.Message);
            }
        }

        private static IEnumerable<StructuredSurfaceSample> Samples(Plane p)
        {
            for (int j = 0; j < p.Ny; j++)
            for (int i = 0; i < p.Nx; i++)
                yield return new StructuredSurfaceSample(i, j, p.X(i), p.Y(j), p.Z(i, j));
        }

        private static bool Near(double actual, double expected)
        {
            return Inputs.Finite(actual) && Math.Abs(actual - expected) <= 1e-7 * Math.Max(1, Math.Abs(expected));
        }

        private static object CreatePlane(Plane plane)
        {
            Project project = Current();
            string id;
            using (ITransaction tx = DataManager.NewTransaction())
            {
                tx.Lock(project);
                if (Surfaces().Any(s => String.Equals(s.Name, plane.Name, StringComparison.OrdinalIgnoreCase)))
                    throw Conflict(plane.Name);
                var surface = project.CreateStructuredSurface(plane.Name, new Index2(plane.Nx, plane.Ny));
                tx.Lock(surface);
                surface.Domain = Domain.ELEVATION_DEPTH;
                surface.Samples = Samples(plane);
                id = surface.Droid.ToString();
                tx.Commit();
            }
            try
            {
                var saved = Match(project.StructuredSurfaces, id, s => s.Droid);
                if (saved.Name != plane.Name || saved.SizeIJ.I != plane.Nx || saved.SizeIJ.J != plane.Ny ||
                    saved.SampleCount != plane.Nx * plane.Ny || !saved.Domain.Equals(Domain.ELEVATION_DEPTH))
                    throw Unverified(id, "Surface dimensions, domain, name or sample count differ.");
                foreach (var s in saved.Samples)
                    if (!Near(s.X, plane.X(s.I)) || !Near(s.Y, plane.Y(s.J)) || !Near(s.Value, plane.Z(s.I, s.J)))
                        throw Unverified(id, String.Format("Surface node ({0},{1}) differs.", s.I, s.J));
                return new { id, name = saved.Name, nx = plane.Nx, ny = plane.Ny, verified = true,
                    domain = saved.Domain.Name, sample_count = saved.SampleCount, unit = "Ocean native" };
            }
            catch (Exception e)
            {
                if (e is BridgeException && ((BridgeException)e).Code == "COMMIT_UNVERIFIED") throw;
                throw Unverified(id, e.Message);
            }
        }

        private static object SurfaceArea(Inputs a)
        {
            a.Only("surface_id", "in_3d");
            string id = a.Text("surface_id");
            var surface = Match(Surfaces(), id, s => s.Droid);
            var arguments = new GetSurfaceAreaArguments { Surface = surface, In3D = a.Flag("in_3d", true) };
            var step = PetrelSystem.WorkflowEditor.RegisteredWorksteps.Operations.GetResultOfCalculation.GetSurfaceArea;
            if (step == null)
                throw new BridgeException("STEP_UNAVAILABLE", "GetSurfaceArea is not registered in this Petrel session.", id);
            step.InvokeSimple(arguments);
            if (!Inputs.Finite(arguments.Result))
                throw new BridgeException("NO_RESULT", "The surface workstep returned no finite area.", id);
            return new { id, name = surface.Name, in_3d = arguments.In3D, area = arguments.Result, unit = "Ocean native" };
        }
    }
}
