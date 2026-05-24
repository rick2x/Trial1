import { BrowserRouter, Routes, Route, Navigate, useNavigate } from 'react-router-dom'
import Dashboard from './components/Dashboard'
import LoginPage from './components/LoginPage'
import RegisterPage from './components/RegisterPage'
import { AuthProvider, useAuth } from './context/AuthContext'

function AuthRoute({ children }) {
  const { user, loading } = useAuth()
  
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
    return children
  }
  
  return <Navigate to="/dashboard" replace />
}

function ProtectedRoute({ children }) {
  const { user, loading } = useAuth()
  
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
    return <Navigate to="/login" replace />
  }
  
  return children
}

function AppRoutes() {
  const { user } = useAuth()
  const navigate = useNavigate()
  
  return (
    <Routes>
      <Route path="/login" element={
        <AuthRoute>
          <LoginPage onSwitchToRegister={() => navigate('/register')} />
        </AuthRoute>
      } />
      <Route path="/register" element={
        <AuthRoute>
          <RegisterPage onSwitchToLogin={() => navigate('/login')} />
        </AuthRoute>
      } />
      <Route path="/dashboard" element={
        <ProtectedRoute>
          <Dashboard />
        </ProtectedRoute>
      } />
      <Route path="*" element={<Navigate to={user ? "/dashboard" : "/login"} replace />} />
    </Routes>
  )
}

function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </AuthProvider>
  )
}

export default App
