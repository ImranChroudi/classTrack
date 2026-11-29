import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App'
import { ToastProvider } from './components/ui'
import './index.css'

const clerkKey = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY ?? ''
const demoAuth = import.meta.env.VITE_DEMO_AUTH === 'true' || !clerkKey

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <ToastProvider>
        <App demoAuth={demoAuth} clerkKey={clerkKey} />
      </ToastProvider>
    </BrowserRouter>
  </StrictMode>,
)
