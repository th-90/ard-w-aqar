import { IonIcon, IonLabel, IonRouterOutlet, IonSpinner, IonTabBar, IonTabButton, IonTabs } from '@ionic/react'
import { home, list, heart, person } from 'ionicons/icons'
import { lazy, Suspense, type ReactNode } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { useAuth } from './context/AuthContext'
import { useFavourites } from './context/FavouritesContext'

import HomePage from './pages/HomePage'
import ListingsPage from './pages/ListingsPage'
import FavouritesPage from './pages/FavouritesPage'
import AccountPage from './pages/AccountPage'
import LoginPage from './pages/LoginPage'
import SignupPage from './pages/SignupPage'
import ForgotPasswordPage from './pages/ForgotPasswordPage'
import ResetPasswordPage from './pages/ResetPasswordPage'
import VerifyEmailPage from './pages/VerifyEmailPage'

const PropertyDetailsPage = lazy(() => import('./pages/PropertyDetailsPage'))
const PublicProfilePage = lazy(() => import('./pages/PublicProfilePage'))
const HostBookingsPage = lazy(() => import('./pages/HostBookingsPage'))
const AboutPage = lazy(() => import('./pages/AboutPage'))
const ContactPage = lazy(() => import('./pages/ContactPage'))
const NotFoundPage = lazy(() => import('./pages/NotFoundPage'))

function RequireAuth({ children }: { children: ReactNode }) {
  const { isAuthenticated, loading } = useAuth()
  const location = useLocation()
  if (loading) return null
  if (!isAuthenticated)
    return (
      <Navigate
        to={'/login?redirect=' + encodeURIComponent(location.pathname + location.search)}
        replace
      />
    )
  return children
}

function AppTabs() {
  const { favouriteIds } = useFavourites()
  const favouritesCount = Object.values(favouriteIds).reduce(
    (n, ids) => n + ids.length,
    0,
  )

  return (
    <IonTabs>
      <IonRouterOutlet>
        <Routes>
          <Route path="/tabs/home" element={<HomePage />} />
          <Route path="/tabs/listings" element={<ListingsPage />} />
          <Route
            path="/tabs/favourites"
            element={
              <RequireAuth>
                <FavouritesPage />
              </RequireAuth>
            }
          />
          <Route
            path="/tabs/account"
            element={
              <RequireAuth>
                <AccountPage />
              </RequireAuth>
            }
          />
          <Route path="/tabs" element={<Navigate to="/tabs/home" replace />} />
        </Routes>
      </IonRouterOutlet>

      <IonTabBar slot="bottom">
        <IonTabButton tab="home" href="/tabs/home">
          <IonIcon icon={home} />
          <IonLabel>Home</IonLabel>
        </IonTabButton>
        <IonTabButton tab="listings" href="/tabs/listings">
          <IonIcon icon={list} />
          <IonLabel>Listings</IonLabel>
        </IonTabButton>
        <IonTabButton tab="favourites" href="/tabs/favourites">
          {favouritesCount > 0 && (
            <span className="awa-tab-badge">{favouritesCount > 99 ? '99+' : favouritesCount}</span>
          )}
          <IonIcon icon={heart} />
          <IonLabel>Favourites</IonLabel>
        </IonTabButton>
        <IonTabButton tab="account" href="/tabs/account">
          <IonIcon icon={person} />
          <IonLabel>Account</IonLabel>
        </IonTabButton>
      </IonTabBar>
    </IonTabs>
  )
}

export const AppRoutes = () => (
  <Routes>
    <Route path="/tabs/*" element={<AppTabs />} />

    <Route path="/login" element={<LoginPage />} />
    <Route path="/signup" element={<SignupPage />} />
    <Route path="/forgot-password" element={<ForgotPasswordPage />} />
    <Route path="/reset-password" element={<ResetPasswordPage />} />
    <Route path="/verify-email" element={<VerifyEmailPage />} />

    <Route
      path="/host-bookings"
      element={
        <RequireAuth>
          <Suspense
            fallback={
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'center',
                  alignItems: 'center',
                  minHeight: '100vh',
                }}
              >
                <IonSpinner />
              </div>
            }
          >
            <HostBookingsPage />
          </Suspense>
        </RequireAuth>
      }
    />

    <Route
      path="/property/:type/:id"
      element={
        <Suspense
          fallback={
            <div
              style={{
                display: 'flex',
                justifyContent: 'center',
                alignItems: 'center',
                minHeight: '100vh',
              }}
            >
              <IonSpinner />
            </div>
          }
        >
          <PropertyDetailsPage />
        </Suspense>
      }
    />
    <Route
      path="/profile/:id"
      element={
        <Suspense
          fallback={
            <div
              style={{
                display: 'flex',
                justifyContent: 'center',
                alignItems: 'center',
                minHeight: '100vh',
              }}
            >
              <IonSpinner />
            </div>
          }
        >
          <PublicProfilePage />
        </Suspense>
      }
    />

    <Route
      path="/about"
      element={
        <Suspense
          fallback={
            <div
              style={{
                display: 'flex',
                justifyContent: 'center',
                alignItems: 'center',
                minHeight: '100vh',
              }}
            >
              <IonSpinner />
            </div>
          }
        >
          <AboutPage />
        </Suspense>
      }
    />
    <Route
      path="/contact"
      element={
        <Suspense
          fallback={
            <div
              style={{
                display: 'flex',
                justifyContent: 'center',
                alignItems: 'center',
                minHeight: '100vh',
              }}
            >
              <IonSpinner />
            </div>
          }
        >
          <ContactPage />
        </Suspense>
      }
    />

    <Route path="/" element={<Navigate to="/tabs/home" replace />} />
    <Route
      path="*"
      element={
        <Suspense
          fallback={
            <div
              style={{
                display: 'flex',
                justifyContent: 'center',
                alignItems: 'center',
                minHeight: '100vh',
              }}
            >
              <IonSpinner />
            </div>
          }
        >
          <NotFoundPage />
        </Suspense>
      }
    />
  </Routes>
)