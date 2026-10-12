import { useState, useEffect } from "react"
import { Routes, Route, useLocation, useNavigate } from "react-router-dom"

import MainLayout from "./layouts/MainLayout"
import DashboardLayout from "./layouts/DashboardLayout"
import ProtectedRoute from "./routes/ProtectedRoute"
import RequireHost from "./routes/RequireHost"

import HomePage from "./pages/HomePage"
import AboutUsPage from "./pages/AboutUsPage"
import SalePage from "./pages/SalePage"
import ContactUsPage from "./pages/ContactUsPage"
import ComingSoonPage from "./pages/ComingSoonPage"
import RentPersonalPage from "./pages/RentPersonalPage"
import RentBusinessPage from "./pages/RentBusinessPage"
import SignUpPage from "./pages/SignUpPage"
import LoginPage from "./pages/LoginPage"
import ForgotPasswordPage from "./pages/ForgotPasswordPage"
import ResetPasswordPage from "./pages/ResetPasswordPage"
import VerifyEmailPage from "./pages/VerifyEmailPage"
import SocialAuthCallbackPage from "./pages/SocialAuthCallbackPage"
import SetPasswordPage from "./pages/SetPasswordPage"
import DashboardPage from "./pages/DashboardPage"
import ManagePropertiesPage from "./pages/DashboardManagePage"
import PropertiesPage from "./pages/DashboardSalePage"
import DashboardRentPersonalPage from "./pages/DashboardRentPersonalPage"
import DashboardRentBusinessPage from "./pages/DashboardRentBusinessPage"
import DashboardFavouritesPage from "./pages/DashboardFavouritesPage"
import DashboardAdminPage from "./pages/DashboardAdminPage"
import NotFoundPage from "./pages/NotFoundPage"
import PublicProfilePage from "./pages/PublicProfilePage"
import ProfileSettingsPage from "./pages/ProfileSettingsPage"
import DashboardBookingsPage from "./pages/DashboardBookingsPage"
import DashboardHostBookingsPage from "./pages/DashboardHostBookingsPage"
import DashboardMessagesPage from "./pages/DashboardMessagesPage"
import ConversationPage from "./pages/ConversationPage"

import { getFavourites } from "./services/propertyFavourite"
import { logout } from "./services/authService"
import { getToken } from "./api/axiosClient"
import { useAuth } from "./contexts/AuthContext"

function ScrollToTop() {
  const { pathname, hash, key } = useLocation()

  useEffect(() => {
    if (hash) {
      return
    }

    window.scrollTo(0, 0)
  }, [pathname, hash, key])

  return null
}

function App() {
  const [isAuthenticated, setIsAuthenticated] = useState(getToken() !== null)
  const [favouriteIds, setFavouriteIds] = useState({ sale: [], rent_personal: [], rent_business: [] })
  const [loading, setLoading] = useState(true)
  const navigate = useNavigate()
  const { refreshUser, clearUser } = useAuth()

  const fetchFavourites = async () => {
    try {
      const data = await getFavourites()
      setFavouriteIds(data || { sale: [], rent_personal: [], rent_business: [] })
    } catch (error) {
      console.error("Failed to fetch favourites:", error)
    }
  }

  useEffect(() => {
    const loadData = async () => {
      if (getToken() !== null) {
        await fetchFavourites()
      }
      setLoading(false)
    }
    loadData()
  }, [])

  function handleLogin() {
    setIsAuthenticated(true)
    // login()/exchangeSocialCode() wrote the user to localStorage; pull it
    // into the auth context so consumers see the new user immediately.
    refreshUser()
    fetchFavourites()
  }

  function handleLogout() {
    // 1. Fire the backend revocation request FIRST (don't await)
    //    We capture the promise so we can attach logging without blocking.
    const revokePromise = logout()

    // 2. Immediately clear local state for instant UX
    setIsAuthenticated(false)
    clearUser()
    setFavouriteIds({ sale: [], rent_personal: [], rent_business: [] })

    // 3. Navigate to /login, replacing the current history entry
    //    so the user cannot hit Back to return to authenticated pages.
    navigate("/login", { replace: true })

    // 4. Log if revocation fails — don't disrupt the user
    revokePromise.catch((err) => {
      console.warn(
        "[Logout] Token revocation failed — token may still be valid server-side:",
        err
      )
    })
  }

  function handleToggleFavourite(type, propertyId, isFavourite) {
    setFavouriteIds(prev => {
      const currentIds = prev[type] || [];

      if (isFavourite) {
        if (currentIds.includes(propertyId)) return prev;
        return { ...prev, [type]: [...currentIds, propertyId] };
      } else {
        return { ...prev, [type]: currentIds.filter(id => id !== propertyId) };
      }
    });
  }

  if (loading) return <div className="text-center mt-5">Loading...</div>

  return (
    <>
      <ScrollToTop />
      <Routes>
        <Route element={<MainLayout isAuthenticated={isAuthenticated} onLogout={handleLogout} />}>
          <Route path="/" element={<HomePage isAuthenticated={isAuthenticated} favouriteIds={favouriteIds} onToggleFavourite={handleToggleFavourite} />} />
          <Route path="/about" element={<AboutUsPage />} />
          <Route path="/listings" element={<SalePage isAuthenticated={isAuthenticated} favouriteIds={favouriteIds} onToggleFavourite={handleToggleFavourite} />} />
          <Route path="/contact" element={<ContactUsPage />} />
          <Route path="/users/:id" element={<PublicProfilePage isAuthenticated={isAuthenticated} favouriteIds={favouriteIds} onToggleFavourite={handleToggleFavourite} />} />
          <Route path="/coming-soon" element={<ComingSoonPage />} />
          <Route path="/rent-personal" element={<RentPersonalPage isAuthenticated={isAuthenticated} favouriteIds={favouriteIds} onToggleFavourite={handleToggleFavourite} />} />
          <Route path="/rent-business" element={<RentBusinessPage isAuthenticated={isAuthenticated} favouriteIds={favouriteIds} onToggleFavourite={handleToggleFavourite} />} />
          <Route path="/signup" element={<SignUpPage />} />
          <Route path="/login" element={<LoginPage onLogin={handleLogin} />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />
          <Route path="/verify-email" element={<VerifyEmailPage />} />
          {/* The provider's return trip. Public by necessity: the person has no
              session yet, that is the entire point. The code it redeems is
              single-use and short-lived. */}
          <Route path="/auth/social/callback" element={<SocialAuthCallbackPage onLogin={handleLogin} />} />
          <Route path="/set-password" element={<ProtectedRoute isAuthenticated={isAuthenticated}><SetPasswordPage /></ProtectedRoute>} />
        </Route>

        <Route
          path="/dashboard"
          element={
            <ProtectedRoute isAuthenticated={isAuthenticated}>
              <DashboardLayout onLogout={handleLogout} />
            </ProtectedRoute>
          }
        >
          <Route index element={<DashboardPage />} />

          <Route
            path="add-property"
            element={
              <RequireHost>
                <ManagePropertiesPage />
              </RequireHost>
            }
          />
          <Route
            path="sale"
            element={
              <RequireHost>
                <PropertiesPage />
              </RequireHost>
            }
          />
          <Route
            path="rent-personal"
            element={
              <RequireHost>
                <DashboardRentPersonalPage />
              </RequireHost>
            }
          />
          <Route
            path="rent-business"
            element={
              <RequireHost>
                <DashboardRentBusinessPage />
              </RequireHost>
            }
          />

          <Route
            path="favourites"
            element={<DashboardFavouritesPage isAuthenticated={isAuthenticated} favouriteIds={favouriteIds} onToggleFavourite={handleToggleFavourite} />}
          />

          <Route path="bookings" element={<DashboardBookingsPage />} />

          <Route path="messages" element={<DashboardMessagesPage />} />
          <Route path="messages/:id" element={<ConversationPage />} />

          <Route
            path="host-bookings"
            element={
              <RequireHost>
                <DashboardHostBookingsPage />
              </RequireHost>
            }
          />

          <Route
            path="admin"
            element={<DashboardAdminPage />}
          />

          <Route
            path="profile"
            element={<ProfileSettingsPage />}
          />
        </Route>

        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </>
  )
}

export default App