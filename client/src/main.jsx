import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './i18n'
import App from './App.jsx'
import { AuthProvider } from './context/AuthContext.jsx'
import { Provider } from "react-redux"
import { store } from "./store/store"
import GlobalFeedback from "./components/GlobalFeedback.jsx"

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <Provider store={store}>
      <AuthProvider>
        <App />
        <GlobalFeedback />
      </AuthProvider>
    </Provider>
  </StrictMode>,
)
