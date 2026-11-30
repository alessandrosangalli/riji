import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { isNative } from './platform'
import { startSync } from './sync'
import './index.css'

startSync()

if (isNative) {
  void import('./native').then(({ startNative }) => startNative())
} else {
  // offline support for the web version; the Android app ships its files inside the APK
  void import('virtual:pwa-register').then(({ registerSW }) => registerSW({ immediate: true }))
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
