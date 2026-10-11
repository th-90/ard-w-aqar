import { useState, useEffect } from "react";
import StatCard from "../components/StatCard";
import { getFavourites } from "../services/propertyFavourite";
import { getDashboard } from "../services/dashboardService";
import { useAuth } from "../contexts/AuthContext";
import "../assets/css/pages/DashboardPage.css";

function DashboardPage() {
  const [favouriteIds, setFavouriteIds] = useState({
    sale: [],
    rent_personal: [],
    rent_business: [],
  });
  const [stats, setStats] = useState({
    total: 0,
    sale: 0,
    rentPersonal: 0,
    rentBusiness: 0,
  });
  const [loading, setLoading] = useState(true);

  const { user: currentUser } = useAuth();

  useEffect(() => {
    async function loadDashboardData() {
      setLoading(true);

      // Fetch favourites
      try {
        const favData = await getFavourites();
        setFavouriteIds(
          favData || { sale: [], rent_personal: [], rent_business: [] }
        );
      } catch (error) {
        console.error("Failed to fetch favourites:", error);
      }

      // Fetch stats (single call)
      try {
        const statsData = await getDashboard();
        setStats({
          total: statsData.total || 0,
          sale: statsData.sale || 0,
          rentPersonal: statsData.rentPersonal || 0,
          rentBusiness: statsData.rentBusiness || 0,
        });
      } catch (error) {
        console.error("Failed to fetch stats:", error);
      }

      setLoading(false);
    }

    loadDashboardData();
  }, []);

  const totalFavourites =
    (favouriteIds.sale?.length || 0) +
    (favouriteIds.rent_personal?.length || 0) +
    (favouriteIds.rent_business?.length || 0);

  if (loading) {
    return (
      <section>
        <div className="text-center py-5">
          <div className="spinner-border text-primary" role="status">
            <span className="visually-hidden">Loading...</span>
          </div>
          <p className="text-secondary mt-3">Loading dashboard...</p>
        </div>
      </section>
    );
  }

  return (
    <section>
      <span className="badge text-bg-primary mb-3">Dashboard Overview</span>
      <h2>Welcome back,</h2>
      <h1>{currentUser.first_name || "User"}</h1>
      <p className="text-secondary">
        Here's an overview of your properties and tasks.
      </p>

      <div className="row g-4 mt-2 dashboard-stats-row">
        {stats.total > 0 && (
          <div className="col-md-4">
            <StatCard
              title="Total Listings"
              value={stats.total}
              description="All your properties"
            />
          </div>
        )}

        {stats.sale > 0 && (
          <div className="col-md-4">
            <StatCard
              title="For Sale"
              value={stats.sale}
              description="Properties listed for sale"
            />
          </div>
        )}

        {stats.rentPersonal > 0 && (
          <div className="col-md-4">
            <StatCard
              title="Personal Rentals"
              value={stats.rentPersonal}
              description="Personal rentals listed"
            />
          </div>
        )}

        {stats.rentBusiness > 0 && (
          <div className="col-md-4">
            <StatCard
              title="Business Rentals"
              value={stats.rentBusiness}
              description="Business rentals listed"
            />
          </div>
        )}

        {totalFavourites > 0 && (
          <div className="col-md-4">
            <StatCard
              title="Watchlist"
              value={totalFavourites}
              description="Favourite Properties"
            />
          </div>
        )}
      </div>

      <hr className="my-5" />
    </section>
  );
}

export default DashboardPage;