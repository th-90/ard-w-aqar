import ResourceWorkspace from "../components/ResourceWorkspace";
import "../assets/css/pages/DashboardManagePage.css";

function DashboardManagePage() {
  return (
    <ResourceWorkspace
      resourceType="all"
      badge="Property Management"
      title="Add Property"
      description="Add a new property listing to the platform."
    />
  );
}

export default DashboardManagePage;