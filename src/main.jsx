import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { ClerkProvider } from '@clerk/react'
import './index.css'
import App from './App.jsx'

const clerkPublishableKey = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY
const missingClerkKey = (
  <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', fontFamily: 'system-ui', padding: 24 }}>
    <div style={{ maxWidth: 560 }}>
      <h1 style={{ marginBottom: 12 }}>Clerk configuration required</h1>
      <p style={{ color: '#475569', lineHeight: 1.6 }}>
        Set <code>VITE_CLERK_PUBLISHABLE_KEY</code> in <code>.env</code> to your Clerk publishable key for application
        <code> app_3Mf74mvIHIvvV9q1eRX3AG50Idb</code>, then restart the dev server.
      </p>
    </div>
  </div>
)

createRoot(document.getElementById('root')).render(
  <StrictMode>
    {clerkPublishableKey && !clerkPublishableKey.includes('placeholder') ? (
      <ClerkProvider publishableKey={clerkPublishableKey} afterSignOutUrl="/#/login">
        <App />
      </ClerkProvider>
    ) : (
      missingClerkKey
    )}
  </StrictMode>,
)
