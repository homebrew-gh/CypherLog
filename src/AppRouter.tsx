import { BrowserRouter, Route, Routes } from "react-router-dom";
import { ScrollToTop } from "./components/ScrollToTop";
import { AndroidNativeBridge } from "./components/AndroidNativeBridge";

import Index from "./pages/Index";
import FAQ from "./pages/FAQ";
import Privacy from "./pages/Privacy";
import Terms from "./pages/Terms";
import License from "./pages/License";
import { AssetDetailPage } from "./pages/AssetDetailPage";
import { VehicleMaintenancePage } from "./pages/VehicleMaintenancePage";
import { ApplianceMaintenancePage } from "./pages/ApplianceMaintenancePage";
import { HomeFeatureMaintenancePage } from "./pages/HomeFeatureMaintenancePage";
import { ProjectPage } from "./pages/ProjectPage";
import { PetDetailPage } from "./pages/PetDetailPage";
import { HouseholdSettingsPage } from "./pages/HouseholdSettingsPage";
import { QuickReferencePage } from "./pages/QuickReferencePage";
import NotFound from "./pages/NotFound";
import { AcceptInvitePage, ResetPasswordPage } from "./components/server/ServerGate";

export function AppRouter() {
  return (
    <BrowserRouter>
      <ScrollToTop />
      <AndroidNativeBridge />
      <Routes>
        <Route path="/" element={<Index />} />
        <Route path="/faq" element={<FAQ />} />
        <Route path="/privacy" element={<Privacy />} />
        <Route path="/terms" element={<Terms />} />
        <Route path="/license" element={<License />} />
        <Route path="/asset/:type/:id" element={<AssetDetailPage />} />
        <Route path="/vehicle/:vehicleId/maintenance" element={<VehicleMaintenancePage />} />
        <Route path="/appliance/:applianceId/maintenance" element={<ApplianceMaintenancePage />} />
        <Route path="/home-feature/:feature/maintenance" element={<HomeFeatureMaintenancePage />} />
        <Route path="/project/:projectId" element={<ProjectPage />} />
        <Route path="/pet/:petId" element={<PetDetailPage />} />
        <Route path="/household" element={<HouseholdSettingsPage />} />
        <Route path="/quick-reference" element={<QuickReferencePage />} />
        <Route path="/invite" element={<AcceptInvitePage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
        <Route path="*" element={<NotFound />} />
      </Routes>
    </BrowserRouter>
  );
}
export default AppRouter;