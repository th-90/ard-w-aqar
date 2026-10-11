import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from "react-router-dom"

import "bootstrap/dist/css/bootstrap.min.css"
import "bootstrap/dist/js/bootstrap.bundle.min.js"
import "./assets/css/index.css"

import App from './App.jsx'
import { AuthProvider } from './contexts/AuthContext.jsx'

const hostname = window.location.hostname.toLowerCase().replace(/^\[|\]$/g, '')
const isLocalHost = hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1'
const isDevelopmentBuild = import.meta.env.MODE === 'development' || import.meta.env.MODE === 'android-debug'

if (import.meta.env.PROD && !isDevelopmentBuild && window.location.protocol !== 'https:' && !isLocalHost) {
  throw new Error('Production web app must be served over HTTPS.')
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <App />
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>
)