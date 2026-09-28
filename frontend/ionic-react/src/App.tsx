import { IonApp } from '@ionic/react'
import { IonReactRouter } from '@ionic/react-router'
import { AuthProvider } from './context/AuthContext'
import { FavouritesProvider } from './context/FavouritesContext'
import { AppRoutes } from './routes'

const App = () => (
  <IonApp>
    <IonReactRouter
        future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
      >
      <AuthProvider>
        <FavouritesProvider>
          <AppRoutes />
        </FavouritesProvider>
      </AuthProvider>
    </IonReactRouter>
  </IonApp>
)

export default App