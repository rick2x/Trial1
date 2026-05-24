import { useState } from 'react'
import { useAuth } from '../context/AuthContext'

export default function LoginPage({ onSwitchToRegister }) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const { login } = useAuth()

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!username.trim() || !password) {
      setError('Please fill in all fields.')
      return
    }

    try {
      setError('')
      setLoading(true)
      await login(username, password)
    } catch (err) {
      setError(err)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-slate-950 bg-[radial-gradient(ellipse_80%_80%_at_50%_-20%,rgba(120,119,198,0.25),rgba(255,255,255,0))] flex flex-col justify-center items-center px-4">
      {/* Glow effect backdrops */}
      <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-indigo-500/10 rounded-full blur-[100px] pointer-events-none"></div>
      <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-purple-500/10 rounded-full blur-[100px] pointer-events-none"></div>

      <div className="w-full max-w-md relative z-10">
        {/* Title / Logo Area */}
        <div className="text-center mb-8">
          <h1 className="font-display text-4xl md:text-5xl font-black bg-gradient-to-r from-white via-indigo-200 to-purple-400 bg-clip-text text-transparent tracking-tight text-center w-full block">
            Kilabot Portal
          </h1>
          <p className="text-slate-400 mt-2.5 text-sm font-light">
            Student Enrollment & Roster Management System
          </p>
        </div>

        {/* Glassmorphic Form Card */}
        <div className="glass glow-indigo p-8 md:p-10 rounded-3xl shadow-2xl relative border border-white/5">
          <h2 className="font-display text-2xl font-bold text-white mb-6 text-center">
            Sign In
          </h2>

          {error && (
            <div className="mb-6 flex items-start gap-3 px-4 py-3.5 bg-rose-950/60 border border-rose-500/30 text-rose-300 rounded-xl text-xs font-medium animate-pulse">
              <svg className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label className="block text-slate-400 text-xs font-semibold uppercase tracking-wider mb-2" htmlFor="username">
                Username
              </label>
              <input
                id="username"
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Enter username"
                className="w-full bg-slate-900/60 text-white placeholder-slate-500 text-sm px-4 py-3 rounded-xl border border-white/5 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 transition-all duration-200"
                required
              />
            </div>

            <div>
              <label className="block text-slate-400 text-xs font-semibold uppercase tracking-wider mb-2" htmlFor="password">
                Password
              </label>
              <input
                id="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password"
                className="w-full bg-slate-900/60 text-white placeholder-slate-500 text-sm px-4 py-3 rounded-xl border border-white/5 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 transition-all duration-200"
                required
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full mt-2 flex items-center justify-center gap-2 bg-gradient-to-r from-indigo-500 to-purple-600 hover:from-indigo-600 hover:to-purple-700 text-white font-semibold py-3.5 rounded-xl shadow-lg shadow-indigo-500/20 hover:shadow-indigo-500/30 transition-all duration-200 hover:-translate-y-0.5 disabled:opacity-50 disabled:pointer-events-none"
            >
              {loading ? (
                <>
                  <svg className="animate-spin -ml-1 mr-3 h-5 w-5 text-white animate-pulse" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                  </svg>
                  Authenticating...
                </>
              ) : (
                'Sign In'
              )}
            </button>
          </form>

          {/* Seed account reminder */}
          <div className="mt-6 p-3.5 bg-indigo-950/20 border border-indigo-500/10 rounded-xl">
            <p className="text-[10px] text-slate-500 font-semibold uppercase tracking-wider mb-2 text-center">Demo Accounts</p>
            <div className="space-y-1.5 text-xs">
              <div className="flex items-center justify-between text-indigo-300">
                <span className="flex items-center gap-1.5"><span className="px-1.5 py-0.5 rounded bg-indigo-500/15 text-[10px] font-bold uppercase tracking-wider text-indigo-400">Admin</span></span>
                <span className="font-mono text-white/80">admin / admin123</span>
              </div>
              <div className="flex items-center justify-between text-indigo-300">
                <span className="flex items-center gap-1.5"><span className="px-1.5 py-0.5 rounded bg-purple-500/15 text-[10px] font-bold uppercase tracking-wider text-purple-400">Staff</span></span>
                <span className="font-mono text-white/80">staff / staff123</span>
              </div>
              <div className="flex items-center justify-between text-indigo-300">
                <span className="flex items-center gap-1.5"><span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-[10px] font-bold uppercase tracking-wider text-emerald-400">Student</span></span>
                <span className="font-mono text-white/80">student / student123</span>
              </div>
            </div>
          </div>
        </div>

        {/* Register redirection */}
        <p className="text-center mt-6 text-slate-400 text-sm font-light">
          Don't have an account?{' '}
          <button
            onClick={onSwitchToRegister}
            className="text-indigo-400 hover:text-indigo-300 font-semibold transition-colors duration-150 hover:underline cursor-pointer"
          >
            Create Account
          </button>
        </p>
      </div>
    </div>
  )
}
