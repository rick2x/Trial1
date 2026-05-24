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
    <div className="min-h-screen bg-black flex flex-col justify-center items-center px-4 select-none">
      <div className="w-full max-w-md relative">
        {/* Title / Logo Area */}
        <div className="text-center mb-6">
          <h1 className="font-mono text-2xl md:text-3xl font-extrabold tracking-tight text-zinc-100 uppercase">
            [ kilabot_portal ]
          </h1>
          <p className="text-zinc-500 mt-2 text-xs font-mono">
            SYS_ROSTER_DB v1.0.0
          </p>
        </div>

        {/* Glassmorphic Form Card */}
        <div className="glass p-6 md:p-8 rounded-lg relative border border-zinc-800">
          <h2 className="font-mono text-sm font-bold text-zinc-400 mb-6 uppercase tracking-wider text-center border-b border-zinc-900 pb-3">
            -- authentication_required --
          </h2>

          {error && (
            <div className="mb-5 flex items-start gap-2.5 px-3 py-2.5 bg-red-950/20 border border-red-900/40 text-red-400 rounded-md text-xs font-mono animate-pulse">
              <svg className="w-4 h-4 text-red-500 shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4 text-left">
            <div>
              <label className="block text-zinc-500 text-xs font-mono uppercase tracking-wider mb-1.5" htmlFor="username">
                Username
              </label>
              <input
                id="username"
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Enter username"
                className="w-full bg-zinc-950 text-zinc-200 placeholder-zinc-800 text-xs px-3 py-2 rounded-md border border-zinc-800 focus:border-zinc-500 focus:outline-none transition-all duration-150 font-mono"
                required
              />
            </div>

            <div>
              <label className="block text-zinc-500 text-xs font-mono uppercase tracking-wider mb-1.5" htmlFor="password">
                Password
              </label>
              <input
                id="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password"
                className="w-full bg-zinc-950 text-zinc-200 placeholder-zinc-800 text-xs px-3 py-2 rounded-md border border-zinc-800 focus:border-zinc-500 focus:outline-none transition-all duration-150 font-mono"
                required
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full mt-4 flex items-center justify-center gap-2 bg-zinc-100 hover:bg-zinc-200 text-black font-mono font-bold text-xs py-2.5 rounded-md transition-all duration-150 cursor-pointer disabled:opacity-50 disabled:pointer-events-none uppercase"
            >
              {loading ? (
                <>
                  <svg className="animate-spin -ml-1 mr-2 h-4 w-4 text-black" fill="none" viewBox="0 0 24 24">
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
          <div className="mt-5 p-3 bg-zinc-950 border border-zinc-900 rounded-md font-mono text-[11px] text-zinc-400">
            <p className="text-zinc-600 font-bold uppercase tracking-wider mb-2 text-center">SYS_BOOT_ACCOUNTS</p>
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-zinc-500">role: admin</span>
                <span className="text-zinc-300">admin / admin123</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-zinc-500">role: staff</span>
                <span className="text-zinc-300">staff / staff123</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-zinc-500">role: student</span>
                <span className="text-zinc-300">student / student123</span>
              </div>
            </div>
          </div>
        </div>

        {/* Register redirection */}
        <p className="text-center mt-5 text-zinc-500 text-xs font-mono">
          NO_ACCOUNT?{' '}
          <button
            onClick={onSwitchToRegister}
            className="text-zinc-300 hover:text-white font-bold transition-colors duration-150 hover:underline cursor-pointer"
          >
            CREATE_RECORD
          </button>
        </p>
      </div>
    </div>
  )
}
