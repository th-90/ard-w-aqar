import React from 'react'
import ReactDOM from 'react-dom/client'
import { setupIonicReact } from '@ionic/react'
import { addIcons } from 'ionicons'
import { chevronDownCircleOutline } from 'ionicons/icons'
import App from './App'

/* Initialize Ionic with an explicit mode so mode-based component styles
   (e.g. ion-refresher idle hiding) apply correctly. */
setupIonicReact({ mode: 'md' })

/* Register string-referenced icons (IonRefresher pullingIcon, etc.) that
   tree-shaking would otherwise drop. */
addIcons({ chevronDownCircleOutline })

/* Bootstrap CSS — must come BEFORE Ionic so Ionic can override where needed */
import 'bootstrap/dist/css/bootstrap.min.css'

/* Bootstrap JS bundle (optional — for dropdowns, modals, tooltips, etc.) */
import 'bootstrap/dist/js/bootstrap.bundle.min.js'

/* Core CSS required for Ionic components to work properly */
import '@ionic/react/css/core.css'

/* Basic CSS for apps built with Ionic */
import '@ionic/react/css/normalize.css'
import '@ionic/react/css/structure.css'
import '@ionic/react/css/typography.css'

/* Optional CSS utils that can be commented out */
import '@ionic/react/css/padding.css'
import '@ionic/react/css/float-elements.css'
import '@ionic/react/css/text-alignment.css'
import '@ionic/react/css/text-transformation.css'
import '@ionic/react/css/flex-utils.css'
import '@ionic/react/css/display.css'

import './theme/variables.css'
import './theme/components.css'

const hostname = window.location.hostname.toLowerCase().replace(/^\[|\]$/g, '')
const isLocalHost = hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1'
const isNativeScheme = window.location.protocol === 'capacitor:' && hostname === 'localhost'
const isDevelopmentBuild = import.meta.env.MODE === 'development' || import.meta.env.MODE === 'android-debug'

if (import.meta.env.PROD && !isDevelopmentBuild && window.location.protocol !== 'https:' && !isNativeScheme && !isLocalHost) {
  throw new Error('Production app must be served over HTTPS.')
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)