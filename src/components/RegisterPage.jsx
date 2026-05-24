import { useState } from 'react'
import { useAuth } from '../context/AuthContext'

export default function RegisterPage({ onSwitchToLogin }) {
  const [role, setRole] = useState('student')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')

  // Student specific states
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [dateOfBirth, setDateOfBirth] = useState('')

  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const { register } = useAuth()

  const handleSubmit = async (e) => {
    e.preventDefault()

    // Client-side validations
    if (!username.trim() || !password || !confirmPassword) {
      setError('Please fill in all fields.')
      return
    }

    if (role === 'student' && (!firstName.trim() || !lastName.trim() || !dateOfBirth)) {
      setError('Please fill in all student profile fields.')
      return
    }

    if (password.length < 6) {
      setError('Password must be at least 6 characters.')
      return
    }

    if (password !== confirmPassword) {
      setError('Passwords do not match.')
      return
    }

    try {
      setError('')
      setLoading(true)

      const extraData = role === 'student' ? {
        first_name: firstName,
        last_name: lastName,
        email: username,
        date_of_birth: dateOfBirth,
        role: 'student'
      } : {
        role: 'staff'
      }

      await register(username, password, extraData)
    } catch (err) {
      setError(err)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-black flex flex-col justify-center items-center px-4 select-none">
      <div className="w-full max-w-md relative my-8">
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
            -- create_new_record --
          </h2>

          {error && (
            <div className="mb-5 flex items-start gap-2.5 px-3 py-2.5 bg-red-950/20 border border-red-900/40 text-red-400 rounded-md text-xs font-mono animate-pulse">
              <svg className="w-4 h-4 text-red-500 shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4 text-left font-mono">
            {/* Account Type Segmented Picker */}
            <div className="mb-4">
              <label className="block text-zinc-500 text-xs uppercase tracking-wider mb-1.5">
                Account Type
              </label>
              <div className="grid grid-cols-2 gap-2 p-1 bg-zinc-950 rounded-md border border-zinc-800">
                <button
                  type="button"
                  onClick={() => setRole('student')}
                  className={`py-1.5 rounded text-[10px] font-bold tracking-wider transition-all cursor-pointer ${role === 'student'
                      ? 'bg-zinc-100 text-black shadow-sm'
                      : 'text-zinc-500 hover:text-zinc-300'
                    }`}
                >
                  STUDENT
                </button>
                <button
                  type="button"
                  onClick={() => setRole('staff')}
                  className={`py-1.5 rounded text-[10px] font-bold tracking-wider transition-all cursor-pointer ${role === 'staff'
                      ? 'bg-zinc-100 text-black shadow-sm'
                      : 'text-zinc-500 hover:text-zinc-300'
                    }`}
                >
                  STAFF_FACULTY
                </button>
              </div>
            </div>

            <div>
              <label className="block text-zinc-500 text-xs uppercase tracking-wider mb-1.5" htmlFor="username">
                {role === 'student' ? 'Student Email (Login)' : 'Username'}
              </label>
              <input
                id="username"
                type={role === 'student' ? 'email' : 'text'}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder={role === 'student' ? 'Enter student email' : 'Choose username'}
                className="w-full bg-zinc-950 text-zinc-200 placeholder-zinc-800 text-xs px-3 py-2 rounded-md border border-zinc-800 focus:border-zinc-500 focus:outline-none transition-all duration-150"
                required
              />
            </div>

            {/* Dynamic Student Profile Fields */}
            {role === 'student' && (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-zinc-500 text-xs uppercase tracking-wider mb-1.5" htmlFor="firstName">
                      First Name
                    </label>
                    <input
                      id="firstName"
                      type="text"
                      value={firstName}
                      onChange={(e) => setFirstName(e.target.value)}
                      placeholder="First name"
                      className="w-full bg-zinc-950 text-zinc-200 placeholder-zinc-800 text-xs px-3 py-2 rounded-md border border-zinc-800 focus:border-zinc-500 focus:outline-none transition-all duration-150"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-zinc-500 text-xs uppercase tracking-wider mb-1.5" htmlFor="lastName">
                      Last Name
                    </label>
                    <input
                      id="lastName"
                      type="text"
                      value={lastName}
                      onChange={(e) => setLastName(e.target.value)}
                      placeholder="Last name"
                      className="w-full bg-zinc-950 text-zinc-200 placeholder-zinc-800 text-xs px-3 py-2 rounded-md border border-zinc-800 focus:border-zinc-500 focus:outline-none transition-all duration-150"
                      required
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-zinc-500 text-xs uppercase tracking-wider mb-1.5" htmlFor="dateOfBirth">
                    Date of Birth
                  </label>
                  <input
                    id="dateOfBirth"
                    type="date"
                    value={dateOfBirth}
                    onChange={(e) => setDateOfBirth(e.target.value)}
                    className="w-full bg-zinc-950 text-zinc-200 text-xs px-3 py-2 rounded-md border border-zinc-800 focus:border-zinc-500 focus:outline-none transition-all duration-150"
                    required
                  />
                </div>
              </>
            )}

            <div>
              <label className="block text-zinc-500 text-xs uppercase tracking-wider mb-1.5" htmlFor="password">
                Password
              </label>
              <input
                id="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Choose password (min 6 chars)"
                className="w-full bg-zinc-950 text-zinc-200 placeholder-zinc-800 text-xs px-3 py-2 rounded-md border border-zinc-800 focus:border-zinc-500 focus:outline-none transition-all duration-150"
                required
              />
            </div>

            <div>
              <label className="block text-zinc-500 text-xs uppercase tracking-wider mb-1.5" htmlFor="confirmPassword">
                Confirm Password
              </label>
              <input
                id="confirmPassword"
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Confirm password"
                className="w-full bg-zinc-950 text-zinc-200 placeholder-zinc-800 text-xs px-3 py-2 rounded-md border border-zinc-800 focus:border-zinc-500 focus:outline-none transition-all duration-150"
                required
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full mt-4 flex items-center justify-center gap-2 bg-zinc-100 hover:bg-zinc-200 text-black font-bold text-xs py-2.5 rounded-md transition-all duration-150 cursor-pointer disabled:opacity-50 disabled:pointer-events-none uppercase"
            >
              {loading ? (
                <>
                  <svg className="animate-spin -ml-1 mr-2 h-4 w-4 text-black" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                  </svg>
                  Creating Account...
                </>
              ) : (
                'Create Account'
              )}
            </button>
          </form>
        </div>

        {/* Login redirection */}
        <p className="text-center mt-5 text-zinc-500 text-xs font-mono">
          ALREADY_REGISTERED?{' '}
          <button
            onClick={onSwitchToLogin}
            className="text-zinc-300 hover:text-white font-bold transition-colors duration-150 hover:underline cursor-pointer"
          >
            SIGN_IN
          </button>
        </p>
      </div>
    </div>
  )
}
