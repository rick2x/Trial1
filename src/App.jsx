import { useState } from 'react'
import Dashboard from './components/Dashboard'
import LoginPage from './components/LoginPage'
import RegisterPage from './components/RegisterPage'
import { AuthProvider, useAuth } from './context/AuthContext'

function AppContent() {
  const { user, loading } = useAuth()
  const [authView, setAuthView] = useState('login') // 'login' or 'register'

  if (loading) {
    return (
      <div className="min-h-screen bg-black flex flex-col justify-center items-center font-mono">
        <div className="w-8 h-8 rounded-full border border-zinc-800 border-t-zinc-300 animate-spin"></div>
        <p className="text-zinc-500 mt-4 text-xs tracking-widest uppercase animate-pulse">
          INIT :: AEGIS_PORTAL_CORE
        </p>
      </div>
    )
  }

  if (!user) {
    if (authView === 'login') {
      return <LoginPage onSwitchToRegister={() => setAuthView('register')} />
    } else {
      return <RegisterPage onSwitchToLogin={() => setAuthView('login')} />
    }
  }

  return (
    <div className="min-h-screen w-full select-none text-zinc-200 antialiased font-sans bg-black">
      <Dashboard />
    </div>
  )
}

function App() {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  )
}

export default App
