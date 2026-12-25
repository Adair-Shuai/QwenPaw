using System;
using System.Collections.Generic;
using Slb.Ocean.Petrel.Workflow;

namespace UGSci.PetrelBridge
{
    // Public Ocean 2022.2 registrations. Resolve only the selected group so an
    // unavailable domain license does not remove unrelated tools from the catalog.
    internal static partial class CatalogSteps
    {
        private static readonly Dictionary<string, Func<RegisteredWorksteps, Workstep>> Routes =
            new Dictionary<string, Func<RegisteredWorksteps, Workstep>>(StringComparer.Ordinal)
        {
            { "ConvertHorizonToSurface", r => r.Operations.GetModelExtractionGroup().ConvertHorizonToSurface },
            { "CreateFractureNetwork", r => r.Processes.GetFractureNetworkModelingGroup().CreateFractureNetwork },
            { "DefineObjectiveFunction", r => r.Processes.GetSimulationGroup().DefineObjectiveFunction },
            { "DefineSimulationCase", r => r.Processes.GetSimulationGroup().DefineSimulationCase },
            { "DefineWellSegmentation", r => r.Processes.GetWellEngineeringGroup().DefineWellSegmentation },
            { "DepthConvert3DGrid", r => r.Processes.GetCornerPointGriddingGroup().DepthConvert3DGrid },
            { "EditPolygons", r => r.Processes.Utility.EditPolygons },
            { "EliminateInside", r => r.Operations.EliminateWhere.EliminateInside },
            { "EliminateOutside", r => r.Operations.EliminateWhere.EliminateOutside },
            { "Expand", r => r.Operations.Surface.Expand },
            { "Extrapolate", r => r.Operations.Surface.Extrapolate },
            { "ExtrapolateWithinBoundary", r => r.Operations.Surface.ExtrapolateWithinBoundary },
            { "FaciesModeling", r => r.Processes.GetPropertyModelingGroup().FaciesModeling },
            { "FaultAnalysis", r => r.Processes.GetPropertyModelingGroup().FaultAnalysis },
            { "GeneralDepthConversion", r => r.Processes.GetGeophysicsGroup().GeneralDepthConversion },
            { "GeometricalModeling", r => r.Processes.GetPropertyModelingGroup().GeometricalModeling },
            { "GetSurfaceArea", r => r.Operations.GetResultOfCalculation.GetSurfaceArea },
            { "HistoryMatchAnalysis", r => r.Processes.GetSimulationGroup().HistoryMatchAnalysis },
            { "Layering", r => r.Processes.GetCornerPointGriddingGroup().Layering },
            { "LoadSimulationResults", r => r.Processes.GetSimulationGroup().LoadSimulationResults },
            { "MakeAquifer", r => r.Processes.GetSimulationGroup().MakeAquifer },
            { "MakeContacts", r => r.Processes.GetCornerPointGriddingGroup().MakeContacts },
            { "MakeDevelopmentStrategy", r => r.Processes.GetSimulationGroup().MakeDevelopmentStrategy },
            { "MakeEditSurface", r => r.Processes.Utility.MakeEditSurface },
            { "MakeFluidModel", r => r.Processes.GetSimulationGroup().MakeFluidModel },
            { "MakeHorizons", r => r.Processes.GetCornerPointGriddingGroup().MakeHorizons },
            { "MakeLocalGrids", r => r.Processes.GetCornerPointGriddingGroup().MakeLocalGrids },
            { "MakeLocalUpdate", r => r.Processes.GetCornerPointGriddingGroup().MakeLocalUpdate },
            { "MakeMultipointFaciesPattern", r => r.Processes.GetPropertyModelingGroup().MakeMultipointFaciesPattern },
            { "MakeRockPhysicsFunctions", r => r.Processes.GetSimulationGroup().MakeRockPhysicsFunctions },
            { "MakeSimpleGrid", r => r.Processes.Utility.MakeSimpleGrid },
            { "MakeVelocityModel", r => r.Processes.GetGeophysicsGroup().MakeVelocityModel },
            { "MakeZones", r => r.Processes.GetCornerPointGriddingGroup().MakeZones },
            { "MapBasedVolumeCalculation", r => r.Processes.Utility.MapBasedVolumeCalculation },
            { "MaximumCurvature", r => r.Operations.GetCurvatureGroup().MaximumCurvature },
            { "MeanCurvature", r => r.Operations.GetCurvatureGroup().MeanCurvature },
            { "MinimumCurvature", r => r.Operations.GetCurvatureGroup().MinimumCurvature },
            { "PetrophysicalModeling", r => r.Processes.GetPropertyModelingGroup().PetrophysicalModeling },
            { "PillarGridding", r => r.Processes.GetCornerPointGriddingGroup().PillarGridding },
            { "RealizeSeismic", r => r.Processes.GetGeophysicsGroup().RealizeSeismic },
            { "RecalculateSavedSearches", r => r.Operations.GetSavedSearchesGroup().RecalculateSavedSearches },
            { "Refine", r => r.Operations.Surface.Refine },
            { "RefreshGroupAttributeSearches", r => r.Operations.GetSavedSearchesGroup().RefreshGroupAttributeSearches },
            { "Resample", r => r.Operations.Surface.Resample },
            { "RunSimulationCase", r => r.Processes.GetSimulationGroup().RunSimulationCase },
            { "ScaleUpFractureNetworkProperties", r => r.Processes.GetFractureNetworkModelingGroup().ScaleUpFractureNetworkProperties },
            { "ScaleUpProperties", r => r.Processes.GetUpscalingGroup().ScaleUpProperties },
            { "ScaleUpStructure", r => r.Processes.GetUpscalingGroup().ScaleUpStructure },
            { "ScaleUpWellLogs", r => r.Processes.GetPropertyModelingGroup().ScaleUpWellLogs },
            { "SeismicInterpretation", r => r.Processes.GetGeophysicsGroup().SeismicInterpretation },
            { "SeparatorModeling", r => r.Processes.GetSimulationGroup().SeparatorModeling },
            { "SurfaceAttributes", r => r.Processes.GetGeophysicsGroup().SurfaceAttributes },
            { "ThermalBoundaryCondition", r => r.Processes.GetSimulationGroup().ThermalBoundaryCondition },
            { "TrendModeling", r => r.Processes.GetPropertyModelingGroup().TrendModeling },
            { "VolumeAndAreaVersusDepth", r => r.Operations.Calculations.VolumeAndAreaVersusDepth },
            { "VolumeAttributes", r => r.Processes.GetGeophysicsGroup().VolumeAttributes },
            { "VolumeBelowSurface", r => r.Operations.GetResultOfCalculation.VolumeBelowSurface },
            { "VolumeCalculation", r => r.Processes.Utility.VolumeCalculation },
            { "WellCompletionDesign", r => r.Processes.GetWellEngineeringGroup().WellCompletionDesign },
            { "WellPathDesign", r => r.Processes.GetWellEngineeringGroup().WellPathDesign },
        };
    }
}
