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
      <div className="min-h-screen bg-slate-950 flex flex-col justify-center items-center">
        <div className="relative">
          <div className="w-16 h-16 rounded-full border-4 border-indigo-500/20 border-t-indigo-500 animate-spin"></div>
          <div className="absolute inset-0 w-16 h-16 rounded-full border-4 border-purple-500/10 border-b-purple-500 animate-spin animate-reverse"></div>
        </div>
        <p className="text-slate-400 mt-6 font-display text-sm font-semibold tracking-wider uppercase animate-pulse">
          Loading Aegis Portal...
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
    <div className="min-h-screen w-full select-none text-slate-100 antialiased font-sans">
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
