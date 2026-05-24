import { useState, useEffect, Fragment } from 'react'
import axios from 'axios'
import StudentForm from './StudentForm'
import EnrollmentModal from './EnrollmentModal'
import UserForm from './UserForm'
import { useAuth } from '../context/AuthContext'

export default function Dashboard() {
  const { user, logout } = useAuth()
  const [students, setStudents] = useState([])
  const [programs, setPrograms] = useState([])
  const [searchTerm, setSearchTerm] = useState('')
  const [activeTab, setActiveTab] = useState('students')
  const [users, setUsers] = useState([])

  // Modal states
  const [isFormOpen, setIsFormOpen] = useState(false)
  const [editingStudent, setEditingStudent] = useState(null)

  const [isEnrollModalOpen, setIsEnrollModalOpen] = useState(false)
  const [enrollmentStudentId, setEnrollmentStudentId] = useState(null)

  const [isUserFormOpen, setIsUserFormOpen] = useState(false)
  const [editingUser, setEditingUser] = useState(null)
  const [expandedStudentId, setExpandedStudentId] = useState(null)

  // Toast notification state
  const [toast, setToast] = useState({ show: false, message: '', type: 'success' })

  // Load roster, courses, and user credentials
  const fetchStudents = async () => {
    try {
      const res = await axios.get('/api/students')
      setStudents(res.data)
    } catch (err) {
      showToast('Failed to load students roster.', 'error')
    }
  }

  const fetchPrograms = async () => {
    try {
      const res = await axios.get('/api/programs')
      setPrograms(res.data)
    } catch (err) {
      console.error(err)
    }
  }

  const fetchUsers = async () => {
    try {
      const res = await axios.get('/api/users')
      setUsers(res.data)
    } catch (err) {
      showToast('Failed to load user credentials.', 'error')
    }
  }

  useEffect(() => {
    fetchStudents()
    fetchPrograms()
    if (user?.role === 'admin') {
      fetchUsers()
    }
  }, [user])

  const showToast = (message, type = 'success') => {
    setToast({ show: true, message, type })
    setTimeout(() => {
      setToast(prev => ({ ...prev, show: false }))
    }, 4000)
  }

  // Delete student handler
  const handleDeleteStudent = async (id, name) => {
    if (window.confirm(`Are you sure you want to delete ${name}? This will remove all associated course enrollments.`)) {
      try {
        await axios.delete(`/api/students/${id}`)
        showToast(`Successfully deleted ${name}.`)
        fetchStudents()
      } catch (err) {
        showToast(err.response?.data?.message || 'Error occurred while deleting student.', 'error')
      }
    }
  }

  // Suspend/Activate user account handler
  const handleToggleSuspendUser = async (u) => {
    try {
      const updatedStatus = !u.is_suspended
      const payload = {
        username: u.username,
        role: u.role,
        is_suspended: updatedStatus,
        student_id: u.student_id
      }
      await axios.put(`/api/users/${u.id}`, payload)
      showToast(`Successfully ${updatedStatus ? 'suspended' : 'activated'} account '${u.username}'.`)
      fetchUsers()
    } catch (err) {
      showToast(err.response?.data?.message || 'Error occurred while updating user status.', 'error')
    }
  }

  // Delete user credentials handler
  const handleDeleteUser = async (id, username) => {
    if (window.confirm(`Are you sure you want to delete user account '${username}'?`)) {
      try {
        await axios.delete(`/api/users/${id}`)
        showToast(`Successfully deleted user account '${username}'.`)
        fetchUsers()
      } catch (err) {
        showToast(err.response?.data?.message || 'Error occurred while deleting user account.', 'error')
      }
    }
  }

  // Filter students based on search term
  const filteredStudents = students.filter(s => {
    const fullName = `${s.first_name} ${s.last_name}`.toLowerCase()
    return fullName.includes(searchTerm.toLowerCase()) || s.email.toLowerCase().includes(searchTerm.toLowerCase())
  })

  // Filter users based on search term
  const filteredUsers = users.filter(u => {
    const usernameMatch = u.username.toLowerCase().includes(searchTerm.toLowerCase())
    const roleMatch = u.role.toLowerCase().includes(searchTerm.toLowerCase())
    const studentMatch = u.student_name ? u.student_name.toLowerCase().includes(searchTerm.toLowerCase()) : false
    return usernameMatch || roleMatch || studentMatch
  })

  // Calculate live aggregate stats
  const totalStudents = students.length
  const totalProgramsAvailable = programs.length

  return (
    <div className="min-h-screen bg-slate-950 bg-[radial-gradient(ellipse_80%_80%_at_50%_-20%,rgba(120,119,198,0.2),rgba(255,255,255,0))] px-6 py-10 md:px-16 lg:px-24">

      {/* Top Utility Nav Bar */}
      <div className="flex justify-between items-center gap-4 mb-8 pb-4 border-b border-white/5">
        <div className="flex items-center gap-2 border border-emerald-500/20 bg-emerald-500/5 px-3 py-1 rounded-full">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
          <span className="text-emerald-400 text-xs font-semibold">Active Session</span>
        </div>
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2.5 px-3 py-1.5 rounded-full bg-white/5 border border-white/5">
            <div className="w-6 h-6 rounded-full bg-gradient-to-tr from-indigo-500 to-purple-500 flex items-center justify-center text-white text-xs font-bold uppercase">
              {user?.username?.charAt(0) || 'U'}
            </div>
            <span className="text-slate-300 text-xs font-medium tracking-wide">
              Logged in as <span className="text-white font-semibold">{user?.username}</span>{' '}
              <span className="ml-1.5 px-2 py-0.5 rounded-md bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 text-[10px] font-extrabold uppercase tracking-wider">
                {user?.role}
              </span>
            </span>
          </div>
          <button
            onClick={() => {
              setEditingUser(user)
              setIsUserFormOpen(true)
            }}
            className="flex items-center gap-2 bg-slate-900 border border-white/5 text-slate-400 hover:text-amber-400 hover:bg-amber-500/10 hover:border-amber-500/20 text-xs font-semibold px-4 py-2 rounded-xl transition-all duration-200 cursor-pointer"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
              <path strokeLinecap="round" strokeLinejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
            </svg>
            Edit Login
          </button>
          <button
            onClick={logout}
            className="flex items-center gap-2 bg-slate-900 border border-white/5 text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 hover:border-rose-500/20 text-xs font-semibold px-4 py-2 rounded-xl transition-all duration-200 cursor-pointer"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
              <path strokeLinecap="round" strokeLinejoin="round" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
            </svg>
            Logout
          </button>
        </div>
      </div>

      {/* Toast Alert Banner */}
      {toast.show && (
        <div className={`fixed top-5 right-5 z-50 flex items-center gap-3 px-5 py-4 rounded-xl border shadow-2xl transition-all duration-300 transform translate-y-0 scale-100 ${toast.type === 'success'
            ? 'bg-emerald-950/90 border-emerald-500/30 text-emerald-300'
            : 'bg-rose-950/90 border-rose-500/30 text-rose-300'
          }`}>
          {toast.type === 'success' ? (
            <svg className="w-5 h-5 text-emerald-400 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          ) : (
            <svg className="w-5 h-5 text-rose-400 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
          )}
          <p className="font-medium text-sm">{toast.message}</p>
        </div>
      )}

      {/* Roster Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-12">
        <div>
          <h1 className="font-display text-4xl md:text-5xl font-black bg-gradient-to-r from-white via-indigo-200 to-purple-400 bg-clip-text text-transparent tracking-tight">
            {user?.role === 'student' ? 'Kilabot Student Portal' : 'Kilabot Enrollment Portal'}
          </h1>
          <p className="text-slate-400 mt-2 text-sm md:text-base font-light">
            {user?.role === 'student'
              ? 'View and manage your academic profile and course registrations.'
              : 'Manage academic profiles, course registries, and semester enrollments.'}
          </p>
        </div>
        {user?.role !== 'student' && (
          activeTab === 'credentials' ? (
            <button
              onClick={() => {
                setEditingUser(null)
                setIsUserFormOpen(true)
              }}
              className="flex items-center justify-center gap-2 bg-gradient-to-r from-indigo-500 to-purple-600 hover:from-indigo-600 hover:to-purple-700 text-white font-semibold px-5 py-3 rounded-xl shadow-lg shadow-indigo-500/20 hover:shadow-indigo-500/30 transition-all duration-200 hover:-translate-y-0.5"
            >
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
              </svg>
              Create User Account
            </button>
          ) : (
            <button
              onClick={() => {
                setEditingStudent(null)
                setIsFormOpen(true)
              }}
              className="flex items-center justify-center gap-2 bg-gradient-to-r from-indigo-500 to-purple-600 hover:from-indigo-600 hover:to-purple-700 text-white font-semibold px-5 py-3 rounded-xl shadow-lg shadow-indigo-500/20 hover:shadow-indigo-500/30 transition-all duration-200 hover:-translate-y-0.5"
            >
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
              </svg>
              Add Student Profile
            </button>
          )
        )}
      </div>

      {/* Aggregate KPI Metric Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mb-10">
        <div className="glass glow-indigo p-6 rounded-2xl flex items-center justify-between">
          <div>
            <p className="text-slate-400 text-xs font-semibold uppercase tracking-wider">Total Enrolled Students</p>
            <h3 className="font-display text-3xl font-extrabold text-white mt-1">{totalStudents}</h3>
          </div>
          <div className="p-4 bg-indigo-500/10 border border-indigo-500/20 rounded-xl text-indigo-400">
            <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" />
            </svg>
          </div>
        </div>

        <div className="glass glow-purple p-6 rounded-2xl flex items-center justify-between">
          <div>
            <p className="text-slate-400 text-xs font-semibold uppercase tracking-wider">Degree Programs</p>
            <h3 className="font-display text-3xl font-extrabold text-white mt-1">{totalProgramsAvailable}</h3>
          </div>
          <div className="p-4 bg-purple-500/10 border border-purple-500/20 rounded-xl text-purple-400">
            <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
            </svg>
          </div>
        </div>

        <div className="glass p-6 rounded-2xl flex items-center justify-between md:col-span-2 lg:col-span-1">
          <div>
            <p className="text-slate-400 text-xs font-semibold uppercase tracking-wider">System Status</p>
            <h3 className="font-display text-lg font-bold text-emerald-400 mt-2 flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse"></span>
              API Synchronized
            </h3>
          </div>
          <div className="p-4 bg-emerald-500/10 border border-emerald-500/20 rounded-xl text-emerald-400">
            <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
            </svg>
          </div>
        </div>
      </div>

      <div className="glass rounded-2xl overflow-hidden shadow-2xl">
        <div className="p-6 border-b border-white/5 flex flex-col md:flex-row md:items-center justify-between gap-4">
          {user?.role === 'admin' ? (
            <div className="flex gap-2 p-1 bg-slate-900/80 rounded-xl border border-white/5">
              <button
                type="button"
                onClick={() => { setActiveTab('students'); setSearchTerm(''); }}
                className={`px-4 py-2 rounded-lg text-xs font-semibold tracking-wide transition-all ${activeTab === 'students'
                    ? 'bg-gradient-to-r from-indigo-500 to-purple-600 text-white shadow-md'
                    : 'text-slate-400 hover:text-white'
                  }`}
              >
                Student Roster
              </button>
              <button
                type="button"
                onClick={() => { setActiveTab('credentials'); setSearchTerm(''); }}
                className={`px-4 py-2 rounded-lg text-xs font-semibold tracking-wide transition-all ${activeTab === 'credentials'
                    ? 'bg-gradient-to-r from-indigo-500 to-purple-600 text-white shadow-md'
                    : 'text-slate-400 hover:text-white'
                  }`}
              >
                User Credentials
              </button>
            </div>
          ) : (
            <h2 className="font-display text-xl font-bold text-white">
              {user?.role === 'student' ? 'My Academic Profile' : 'Student Roster'}
            </h2>
          )}

          {/* Dynamic Search Box */}
          <div className="relative w-full md:w-80">
            <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-500">
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
                <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
            </span>
            <input
              type="text"
              placeholder={activeTab === 'credentials' ? "Search credentials..." : "Search by name or email..."}
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full bg-slate-900/60 text-white placeholder-slate-500 text-sm pl-10 pr-4 py-2.5 rounded-xl border border-white/5 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 transition-all duration-200"
            />
          </div>
        </div>

        {/* Data Table */}
        {/* Data Table */}
        <div className="overflow-x-auto">
          {activeTab === 'credentials' ? (
            filteredUsers.length > 0 ? (
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-900/35 border-b border-white/5 text-slate-400 text-xs uppercase font-semibold tracking-wider">
                    <th className="px-6 py-4">Username</th>
                    <th className="px-6 py-4">Role</th>
                    <th className="px-6 py-4">Linked Student</th>
                    <th className="px-6 py-4">Status</th>
                    <th className="px-6 py-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5 text-sm text-slate-300">
                  {filteredUsers.map((u) => (
                    <tr key={u.id} className="hover:bg-white/[0.02] transition-colors duration-150">
                      <td className="px-6 py-4.5 font-semibold text-white">
                        {u.username}
                      </td>
                      <td className="px-6 py-4.5">
                        <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wider border ${u.role === 'admin'
                            ? 'bg-rose-500/10 border-rose-500/20 text-rose-400'
                            : u.role === 'staff'
                              ? 'bg-purple-500/10 border-purple-500/20 text-purple-400'
                              : 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400'
                          }`}>
                          {u.role}
                        </span>
                      </td>
                      <td className="px-6 py-4.5 text-slate-300">
                        {u.student_name ? (
                          <span className="font-medium text-slate-300">{u.student_name}</span>
                        ) : (
                          <span className="text-slate-500 italic text-xs font-light">None</span>
                        )}
                      </td>
                      <td className="px-6 py-4.5">
                        {u.is_suspended ? (
                          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs font-semibold">
                            <span className="w-1.5 h-1.5 rounded-full bg-rose-500"></span>
                            Suspended
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs font-semibold">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                            Active
                          </span>
                        )}
                      </td>
                      <td className="px-6 py-4.5 text-right">
                        <div className="flex justify-end items-center gap-2">
                          {/* Suspend/Activate Quick Button */}
                          <button
                            onClick={() => handleToggleSuspendUser(u)}
                            className={`flex items-center gap-1 bg-slate-900 border border-white/5 text-xs font-semibold px-2.5 py-1.5 rounded-lg transition-all ${u.is_suspended
                                ? 'text-emerald-400 hover:bg-emerald-500/10 hover:border-emerald-500/20'
                                : 'text-rose-400 hover:bg-rose-500/10 hover:border-rose-500/20'
                              }`}
                            title={u.is_suspended ? 'Activate Account' : 'Suspend Account'}
                          >
                            {u.is_suspended ? 'Activate' : 'Suspend'}
                          </button>

                          {/* Edit User Button */}
                          <button
                            onClick={() => {
                              setEditingUser(u)
                              setIsUserFormOpen(true)
                            }}
                            className="p-1.5 text-slate-400 hover:text-amber-400 hover:bg-amber-400/10 rounded-lg transition-colors border border-transparent hover:border-amber-400/20"
                            title="Edit Credentials"
                          >
                            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                              <path strokeLinecap="round" strokeLinejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                            </svg>
                          </button>

                          {/* Delete User Button */}
                          <button
                            onClick={() => handleDeleteUser(u.id, u.username)}
                            className="p-1.5 text-slate-400 hover:text-rose-400 hover:bg-rose-400/10 rounded-lg transition-colors border border-transparent hover:border-rose-400/20"
                            title="Delete Credentials"
                          >
                            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                              <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                            </svg>
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <div className="py-20 flex flex-col items-center justify-center text-slate-500">
                <svg className="w-12 h-12 text-slate-600 mb-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.5">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                </svg>
                <p className="font-semibold text-base">No user credentials matching search filter</p>
                <p className="text-sm text-slate-600 mt-1">Try refining your filter or create new user credentials</p>
              </div>
            )
          ) : (
            filteredStudents.length > 0 ? (
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-900/35 border-b border-white/5 text-slate-400 text-xs uppercase font-semibold tracking-wider">
                    <th className="px-6 py-4">Student Name</th>
                    <th className="px-6 py-4">Degree Major</th>
                    <th className="px-6 py-4">Email Address</th>
                    <th className="px-6 py-4">Date of Birth</th>
                    <th className="px-6 py-4">Enrollment Date</th>
                    <th className="px-6 py-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5 text-sm text-slate-300">
                  {filteredStudents.map((s) => (
                    <Fragment key={s.id}>
                      <tr className="hover:bg-white/[0.02] transition-colors duration-150 border-b border-white/5">
                        <td 
                          className="px-6 py-4.5 font-semibold text-white cursor-pointer select-none"
                          onClick={() => setExpandedStudentId(expandedStudentId === s.id ? null : s.id)}
                        >
                          <div className="flex items-center gap-2.5">
                            <svg 
                              className={`w-3 h-3 text-slate-500 transition-transform duration-200 ${
                                expandedStudentId === s.id ? 'rotate-90 text-indigo-400' : ''
                              }`} 
                              fill="none" 
                              viewBox="0 0 24 24" 
                              stroke="currentColor" 
                              strokeWidth="3.5"
                            >
                              <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
                            </svg>
                            <span>{s.first_name} {s.last_name}</span>
                          </div>
                        </td>
                        <td className="px-6 py-4.5">
                          {s.program ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded bg-purple-500/10 border border-purple-500/25 text-purple-400 text-[10px] font-extrabold tracking-wider uppercase">
                              {s.program.code}
                            </span>
                          ) : (
                            <span className="text-slate-500 italic text-xs font-light">Undecided</span>
                          )}
                        </td>
                        <td className="px-6 py-4.5 font-mono text-slate-400 text-xs">
                          {s.email}
                        </td>
                        <td className="px-6 py-4.5">
                          {s.date_of_birth}
                        </td>
                        <td className="px-6 py-4.5">
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 text-xs font-semibold rounded-full">
                            {s.enrollment_date}
                          </span>
                        </td>
                        <td className="px-6 py-4.5 text-right">
                          <div className="flex justify-end items-center gap-2">
                            {/* Manage Courses Button */}
                            <button
                              onClick={() => {
                                setEnrollmentStudentId(s.id)
                                setIsEnrollModalOpen(true)
                              }}
                              className="flex items-center gap-1.5 bg-slate-900 border border-white/5 text-slate-300 hover:text-white hover:bg-slate-800 text-xs font-medium px-3 py-1.5 rounded-lg transition-all cursor-pointer"
                              title="Manage Enrollments"
                            >
                              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
                              </svg>
                              Courses
                            </button>
  
                            {/* Edit Button */}
                            <button
                              onClick={() => {
                                setEditingStudent(s)
                                setIsFormOpen(true)
                              }}
                              className="p-1.5 text-slate-400 hover:text-amber-400 hover:bg-amber-400/10 rounded-lg transition-colors border border-transparent hover:border-amber-400/20 cursor-pointer"
                              title="Edit Profile"
                            >
                              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                              </svg>
                            </button>
  
                            {/* Delete Button */}
                            {user?.role === 'admin' && (
                              <button
                                onClick={() => handleDeleteStudent(s.id, `${s.first_name} ${s.last_name}`)}
                                className="p-1.5 text-slate-400 hover:text-rose-400 hover:bg-rose-400/10 rounded-lg transition-colors border border-transparent hover:border-rose-400/20 cursor-pointer"
                                title="Delete Profile"
                              >
                                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                                  <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                                </svg>
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                      {expandedStudentId === s.id && (
                        <tr className="bg-slate-950/45">
                          <td colSpan={6} className="px-8 py-5 border-b border-white/5">
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-left animate-in slide-in-from-top-1 duration-200">
                              {/* Contact Information */}
                              <div className="space-y-2.5">
                                <h4 className="text-[10px] text-indigo-400 font-extrabold uppercase tracking-wider flex items-center gap-1.5">
                                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M3 5a2 2 0 012-2h3.28a1 1 0 01.94.725l.548 2.2a1 1 0 01-.321.988l-1.305.98a10.582 10.582 0 004.872 4.872l.98-1.305a1 1 0 01.988-.321l2.2.548a1 1 0 01.725.94V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
                                  </svg>
                                  Contact Information
                                </h4>
                                <div className="space-y-1.5 text-xs">
                                  <p className="text-slate-300">
                                    <span className="text-slate-500 font-semibold">Address:</span> <span className="font-medium text-slate-200">{s.address || <span className="italic text-slate-600">Not Provided</span>}</span>
                                  </p>
                                  <p className="text-slate-300">
                                    <span className="text-slate-500 font-semibold">Contact Number:</span> <span className="font-mono text-slate-200">{s.contact_number || <span className="italic text-slate-600 font-sans">Not Provided</span>}</span>
                                  </p>
                                </div>
                              </div>

                              {/* Guardian Details */}
                              <div className="space-y-2.5">
                                <h4 className="text-[10px] text-purple-400 font-extrabold uppercase tracking-wider flex items-center gap-1.5">
                                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" />
                                  </svg>
                                  Guardian Details
                                </h4>
                                <div className="space-y-1.5 text-xs">
                                  <p className="text-slate-300">
                                    <span className="text-slate-500 font-semibold">Guardian Name:</span> <span className="font-medium text-slate-200">{s.guardian_name || <span className="italic text-slate-600">Not Provided</span>}</span>
                                  </p>
                                  <p className="text-slate-300">
                                    <span className="text-slate-500 font-semibold">Guardian Contact:</span> <span className="font-mono text-slate-200">{s.guardian_contact || <span className="italic text-slate-600 font-sans">Not Provided</span>}</span>
                                  </p>
                                </div>
                              </div>

                              {/* Student Summary */}
                              <div className="space-y-2.5">
                                <h4 className="text-[10px] text-emerald-400 font-extrabold uppercase tracking-wider flex items-center gap-1.5">
                                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                                  </svg>
                                  Academic Info
                                </h4>
                                <div className="space-y-1.5 text-xs">
                                  <p className="text-slate-300">
                                    <span className="text-slate-500 font-semibold">Registered:</span> <span className="text-slate-200">{s.enrollment_date}</span>
                                  </p>
                                  <p className="text-slate-300">
                                    <span className="text-slate-500 font-semibold">Date of Birth:</span> <span className="text-slate-200">{s.date_of_birth}</span>
                                  </p>
                                </div>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            ) : (
              <div className="py-20 flex flex-col items-center justify-center text-slate-500">
                <svg className="w-12 h-12 text-slate-600 mb-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.5">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                </svg>
                <p className="font-semibold text-base">No students matching search filter</p>
                <p className="text-sm text-slate-600 mt-1">Try refining your filter or add a new student profile</p>
              </div>
            )
          )}
        </div>
      </div>

      {/* Floating Student Add/Edit Modal */}
      {isFormOpen && (
        <StudentForm
          student={editingStudent}
          onClose={() => setIsFormOpen(false)}
          onSave={(message) => {
            setIsFormOpen(false)
            fetchStudents()
            showToast(message)
          }}
          showToast={showToast}
        />
      )}

      {/* Course Enrollment Management Modal */}
      {isEnrollModalOpen && (
        <EnrollmentModal
          studentId={enrollmentStudentId}
          onClose={() => {
            setIsEnrollModalOpen(false)
            setEnrollmentStudentId(null)
          }}
          onUpdate={() => {
            fetchStudents()
          }}
          showToast={showToast}
        />
      )}

      {/* User Credentials Add/Edit Modal */}
      {isUserFormOpen && (
        <UserForm
          editUser={editingUser}
          students={students}
          onClose={() => setIsUserFormOpen(false)}
          onSave={(message) => {
            setIsUserFormOpen(false)
            if (user?.role === 'admin') {
              fetchUsers()
            }
            showToast(message)
          }}
          showToast={showToast}
        />
      )}
    </div>
  )
}
