import { useState, useEffect, lazy, Suspense } from "react"
import { Routes, Route, useLocation, useNavigate } from "react-router-dom"

import MainLayout from "./layouts/MainLayout"
import DashboardLayout from "./layouts/DashboardLayout"
import ProtectedRoute from "./routes/ProtectedRoute"
import RequireHost from "./routes/RequireHost"

// Route-level code-splitting: each page is its own chunk, so the landing
// bundle no longer carries Leaflet, the datepicker, or the dashboard/admin
// pages. Layouts and route guards stay static — they are the shell.
const HomePage = lazy(() => import("./pages/HomePage"))
const AboutUsPage = lazy(() => import("./pages/AboutUsPage"))
const SalePage = lazy(() => import("./pages/SalePage"))
const ContactUsPage = lazy(() => import("./pages/ContactUsPage"))
const ComingSoonPage = lazy(() => import("./pages/ComingSoonPage"))
const RentPersonalPage = lazy(() => import("./pages/RentPersonalPage"))
const RentBusinessPage = lazy(() => import("./pages/RentBusinessPage"))
const SignUpPage = lazy(() => import("./pages/SignUpPage"))
const LoginPage = lazy(() => import("./pages/LoginPage"))
const ForgotPasswordPage = lazy(() => import("./pages/ForgotPasswordPage"))
const ResetPasswordPage = lazy(() => import("./pages/ResetPasswordPage"))
const VerifyEmailPage = lazy(() => import("./pages/VerifyEmailPage"))
const SocialAuthCallbackPage = lazy(() => import("./pages/SocialAuthCallbackPage"))
const SetPasswordPage = lazy(() => import("./pages/SetPasswordPage"))
const DashboardPage = lazy(() => import("./pages/DashboardPage"))
const ManagePropertiesPage = lazy(() => import("./pages/DashboardManagePage"))
const PropertiesPage = lazy(() => import("./pages/DashboardSalePage"))
const DashboardRentPersonalPage = lazy(() => import("./pages/DashboardRentPersonalPage"))
const DashboardRentBusinessPage = lazy(() => import("./pages/DashboardRentBusinessPage"))
const DashboardFavouritesPage = lazy(() => import("./pages/DashboardFavouritesPage"))
const DashboardAdminPage = lazy(() => import("./pages/DashboardAdminPage"))
const NotFoundPage = lazy(() => import("./pages/NotFoundPage"))
const PublicProfilePage = lazy(() => import("./pages/PublicProfilePage"))
const ProfileSettingsPage = lazy(() => import("./pages/ProfileSettingsPage"))
const DashboardBookingsPage = lazy(() => import("./pages/DashboardBookingsPage"))
const DashboardHostBookingsPage = lazy(() => import("./pages/DashboardHostBookingsPage"))
const DashboardMessagesPage = lazy(() => import("./pages/DashboardMessagesPage"))
const ConversationPage = lazy(() => import("./pages/ConversationPage"))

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
      <Suspense fallback={<div className="text-center mt-5">Loading...</div>}>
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
      </Suspense>
    </>
  )
}

export default App