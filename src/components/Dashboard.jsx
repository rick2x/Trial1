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

  // Student detailed profile for GPA dial
  const [studentDetails, setStudentDetails] = useState(null)

  // Server-side pagination states
  const [currentPage, setCurrentPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const [totalCount, setTotalCount] = useState(0)

  const [currentUserPage, setCurrentUserPage] = useState(1)
  const [userTotalPages, setUserTotalPages] = useState(1)
  const [userTotalCount, setUserTotalCount] = useState(0)

  const [perPage] = useState(5) // Items per page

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
      if (user?.role === 'student') {
        const res = await axios.get('/api/students')
        setStudents(res.data)
        return
      }
      const res = await axios.get('/api/students', {
        params: {
          page: currentPage,
          per_page: perPage,
          search: searchTerm
        }
      })
      if (res.data.data !== undefined) {
        setStudents(res.data.data)
        setTotalPages(res.data.pages || 1)
        setTotalCount(res.data.total || 0)
      } else {
        setStudents(res.data)
        setTotalPages(1)
        setTotalCount(res.data.length)
      }
    } catch (err) {
      showToast('Failed to load students roster.', 'error')
    }
  }

  const fetchStudentDetails = async () => {
    if (user?.role === 'student' && user?.student_id) {
      try {
        const res = await axios.get(`/api/students/${user.student_id}`)
        setStudentDetails(res.data)
      } catch (err) {
        console.error('Failed to load GPA progress details:', err)
      }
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
      const res = await axios.get('/api/users', {
        params: {
          page: currentUserPage,
          per_page: perPage,
          search: searchTerm
        }
      })
      if (res.data.data !== undefined) {
        setUsers(res.data.data)
        setUserTotalPages(res.data.pages || 1)
        setUserTotalCount(res.data.total || 0)
      } else {
        setUsers(res.data)
        setUserTotalPages(1)
        setUserTotalCount(res.data.length)
      }
    } catch (err) {
      showToast('Failed to load user credentials.', 'error')
    }
  }

  // Load programs on mount
  useEffect(() => {
    fetchPrograms()
  }, [])

  // Refetch student details on auth session init
  useEffect(() => {
    if (user?.role === 'student' && user?.student_id) {
      fetchStudentDetails()
    }
  }, [user])

  // Reset page numbers when search term changes
  useEffect(() => {
    setCurrentPage(1)
    setCurrentUserPage(1)
  }, [searchTerm])

  // Trigger paginated requests
  useEffect(() => {
    fetchStudents()
  }, [currentPage, searchTerm, user])

  useEffect(() => {
    if (user?.role === 'admin') {
      fetchUsers()
    }
  }, [currentUserPage, searchTerm, user])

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

  // Filter students based on search term (now managed on server-side)
  const filteredStudents = students

  // Filter users based on search term (now managed on server-side)
  const filteredUsers = users

  // Calculate live aggregate stats
  const totalStudents = totalCount || students.length
  const totalProgramsAvailable = programs.length

  return (
    <div className="min-h-screen bg-black px-4 py-8 md:px-12 lg:px-16 text-zinc-300 font-sans select-none">

      {/* Top Utility Nav Bar */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-8 pb-4 border-b border-zinc-900 font-mono text-xs">
        <div className="flex items-center gap-2 border border-emerald-500/20 bg-emerald-950/20 px-2.5 py-1 rounded">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
          <span className="text-emerald-400 text-[10px] font-bold uppercase tracking-wider">active_session</span>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 px-2.5 py-1 rounded bg-zinc-950 border border-zinc-900 text-zinc-400">
            <span className="text-zinc-600 font-bold uppercase">user:</span>
            <span className="text-zinc-200 font-bold">{user?.username}</span>
            <span className="ml-1 px-1.5 py-0.5 bg-zinc-900 border border-zinc-800 text-zinc-400 text-[9px] font-bold uppercase rounded">
              {user?.role}
            </span>
          </div>
          <button
            onClick={() => {
              setEditingUser(user)
              setIsUserFormOpen(true)
            }}
            className="flex items-center gap-1.5 bg-zinc-950 border border-zinc-900 text-zinc-400 hover:text-zinc-200 hover:bg-zinc-900 text-xs font-mono font-medium px-3 py-1.5 rounded transition-all duration-150 cursor-pointer"
          >
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
              <path strokeLinecap="round" strokeLinejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
            </svg>
            Edit Login
          </button>
          <button
            onClick={logout}
            className="flex items-center gap-1.5 bg-zinc-950 border border-zinc-900 text-zinc-400 hover:text-red-400 hover:bg-red-950/20 hover:border-red-900/40 text-xs font-mono font-medium px-3 py-1.5 rounded transition-all duration-150 cursor-pointer"
          >
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
              <path strokeLinecap="round" strokeLinejoin="round" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
            </svg>
            Logout
          </button>
        </div>
      </div>

      {/* Toast Alert Banner */}
      {toast.show && (
        <div className={`fixed top-5 right-5 z-50 flex items-center gap-2.5 px-4 py-3 rounded border shadow-2xl transition-all duration-300 font-mono text-xs ${toast.type === 'success'
            ? 'bg-emerald-950 border-emerald-900 text-emerald-400'
            : 'bg-red-950 border-red-900 text-red-400'
          }`}>
          {toast.type === 'success' ? (
            <svg className="w-4 h-4 text-emerald-400 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          ) : (
            <svg className="w-4 h-4 text-red-400 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
          )}
          <p className="font-semibold">{toast.message}</p>
        </div>
      )}

      {/* Roster Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-8">
        <div>
          <h1 className="font-mono text-3xl md:text-4xl font-extrabold text-zinc-100 tracking-tight uppercase">
            {user?.role === 'student' ? 'Student Portal' : 'Enrollment System'}
          </h1>
          <p className="text-zinc-500 mt-1 text-xs font-mono">
            {user?.role === 'student'
              ? 'SYS_ACADEMIC_RECORD // VIEW_MODE'
              : 'SYS_ADMIN_ROSTER // WRITE_MODE'}
          </p>
        </div>
        {user?.role !== 'student' && (
          activeTab === 'credentials' ? (
            <button
              onClick={() => {
                setEditingUser(null)
                setIsUserFormOpen(true)
              }}
              className="flex items-center justify-center gap-2 bg-zinc-100 hover:bg-zinc-200 text-black font-mono font-bold text-xs px-4 py-2.5 rounded transition-all duration-150 uppercase cursor-pointer"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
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
              className="flex items-center justify-center gap-2 bg-zinc-100 hover:bg-zinc-200 text-black font-mono font-bold text-xs px-4 py-2.5 rounded transition-all duration-150 uppercase cursor-pointer"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
              </svg>
              Add Student Profile
            </button>
          )
        )}
      </div>

      {/* Aggregate KPI Metric Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mb-8 font-mono">
        <div className="glass p-5 rounded-lg flex items-center justify-between border border-zinc-900 shadow-none">
          <div>
            <p className="text-zinc-500 text-[10px] uppercase font-bold tracking-wider">stats::total_enrolled</p>
            <h3 className="text-2xl font-bold text-zinc-100 mt-1">{totalStudents}</h3>
          </div>
          <div className="p-2.5 bg-zinc-950 border border-zinc-900 rounded text-zinc-500">
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" />
            </svg>
          </div>
        </div>

        <div className="glass p-5 rounded-lg flex items-center justify-between border border-zinc-900 shadow-none">
          <div>
            <p className="text-zinc-500 text-[10px] uppercase font-bold tracking-wider">stats::major_programs</p>
            <h3 className="text-2xl font-bold text-zinc-100 mt-1">{totalProgramsAvailable}</h3>
          </div>
          <div className="p-2.5 bg-zinc-950 border border-zinc-900 rounded text-zinc-500">
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
            </svg>
          </div>
        </div>

        <div className="glass p-5 rounded-lg flex items-center justify-between border border-zinc-900 shadow-none md:col-span-2 lg:col-span-1">
          <div>
            <p className="text-zinc-500 text-[10px] uppercase font-bold tracking-wider">stats::system_status</p>
            <h3 className="text-sm font-bold text-emerald-400 mt-2 flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
              SYNC_COMPLETED
            </h3>
          </div>
          <div className="p-2.5 bg-zinc-950 border border-zinc-900 rounded text-zinc-500">
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
            </svg>
          </div>
        </div>
      </div>

      {/* Student Academic Analytics Panel */}
      {user?.role === 'student' && studentDetails && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8 font-mono">
          {/* Profile Card */}
          <div className="glass p-6 rounded-lg border border-zinc-900 flex flex-col justify-between">
            <div>
              <p className="text-zinc-500 text-[10px] uppercase font-bold tracking-wider">// student_identity</p>
              <h2 className="text-xl font-bold text-zinc-100 mt-2">
                {studentDetails.first_name} {studentDetails.last_name}
              </h2>
              <p className="text-zinc-400 text-xs mt-1">{studentDetails.email}</p>
              <div className="mt-4 space-y-1.5 text-xs text-zinc-500">
                <p><span className="text-zinc-600">Major:</span> "{studentDetails.program?.name || 'Undecided'}"</p>
                <p><span className="text-zinc-600">Registered:</span> "{studentDetails.enrollment_date}"</p>
                <p><span className="text-zinc-600">Birthdate:</span> "{studentDetails.date_of_birth}"</p>
              </div>
            </div>
            <div className="pt-4 border-t border-zinc-900/60 mt-4 flex items-center justify-between text-xs text-zinc-400">
              <span>Status:</span>
              <span className="tag-dev bg-emerald-950/20 border-emerald-900/40 text-emerald-400 font-bold uppercase animate-pulse">
                active_enrolled
              </span>
            </div>
          </div>

          {/* GPA Dial Card */}
          <div className="glass p-6 rounded-lg border border-zinc-900 flex items-center justify-between">
            <div className="space-y-4">
              <div>
                <p className="text-zinc-500 text-[10px] uppercase font-bold tracking-wider">// dynamic_gpa_score</p>
                <h3 className="text-4xl font-extrabold text-zinc-100 mt-2 tracking-tight">
                  {studentDetails.cgpa?.toFixed(2) || '0.00'}
                </h3>
                <p className="text-zinc-500 text-[10px] mt-1 uppercase font-bold">cumulative_grade_index</p>
              </div>
              
              {/* Semester Breakdown */}
              <div className="space-y-1">
                {studentDetails.semester_gpas && Object.entries(studentDetails.semester_gpas).map(([sem, val]) => (
                  <div key={sem} className="flex justify-between items-center text-[10px] text-zinc-400 w-44">
                    <span className="text-zinc-500 font-semibold">{sem}:</span>
                    <span className="font-bold text-zinc-200">{val.toFixed(2)}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Circular Progress Gauge */}
            <div className="relative flex justify-center items-center mr-2">
              <svg className="w-28 h-28 transform -rotate-90">
                {/* Background Track */}
                <circle cx="56" cy="56" r="44" stroke="#141414" strokeWidth="8" fill="transparent" />
                {/* Progress Fill */}
                <circle 
                  cx="56" 
                  cy="56" 
                  r="44" 
                  stroke="#10b981" 
                  strokeWidth="8" 
                  fill="transparent" 
                  strokeDasharray="276.32" 
                  strokeDashoffset={276.32 - (276.32 * (studentDetails.cgpa || 0.0)) / 4.0} 
                  strokeLinecap="round" 
                  className="transition-all duration-700 ease-out" 
                />
              </svg>
              <div className="absolute flex flex-col items-center justify-center font-mono">
                <span className="text-[10px] text-zinc-500 font-bold uppercase">cgpa</span>
                <span className="text-sm font-bold text-zinc-200 mt-0.5">{((studentDetails.cgpa || 0.0) / 4.0 * 100).toFixed(0)}%</span>
              </div>
            </div>
          </div>

          {/* Letter Grades Roster Card */}
          <div className="glass p-6 rounded-lg border border-zinc-900 flex flex-col h-full">
            <p className="text-zinc-500 text-[10px] uppercase font-bold tracking-wider mb-3">// academic_gradebook</p>
            <div className="overflow-y-auto grow max-h-[160px] pr-1 space-y-1.5 custom-scrollbar">
              {studentDetails.enrollments?.filter(e => e.status === 'Completed').length > 0 ? (
                studentDetails.enrollments?.filter(e => e.status === 'Completed').map(e => (
                  <div key={e.id} className="p-2 bg-zinc-950 border border-zinc-900 rounded flex justify-between items-center font-mono text-[10px]">
                    <div className="text-left">
                      <p className="text-zinc-300 font-semibold uppercase">{e.course?.course_name}</p>
                      <p className="text-zinc-500 text-[9px] mt-0.5">{e.course?.course_code} // {e.course?.credits} Credits</p>
                    </div>
                    <span className="tag-dev bg-emerald-950/20 border-emerald-900/30 text-emerald-400 font-bold text-xs uppercase px-2 py-0.5">
                      {e.grade || 'A'}
                    </span>
                  </div>
                ))
              ) : (
                <div className="py-8 text-center text-zinc-600 text-xs italic">// no_grades_recorded</div>
              )}
            </div>
          </div>
        </div>
      )}

      <div className="glass rounded-lg overflow-hidden border border-zinc-900 shadow-none">
        <div className="p-5 border-b border-zinc-900 flex flex-col md:flex-row md:items-center justify-between gap-4">
          {user?.role === 'admin' ? (
            <div className="flex gap-1.5 p-1 bg-zinc-950 rounded border border-zinc-900 font-mono">
              <button
                type="button"
                onClick={() => { setActiveTab('students'); setSearchTerm(''); }}
                className={`px-3.5 py-1.5 rounded text-xs font-bold transition-all cursor-pointer ${activeTab === 'students'
                    ? 'bg-zinc-900 text-white border border-zinc-800'
                    : 'text-zinc-500 hover:text-zinc-300'
                  }`}
              >
                ROSTER_DB
              </button>
              <button
                type="button"
                onClick={() => { setActiveTab('credentials'); setSearchTerm(''); }}
                className={`px-3.5 py-1.5 rounded text-xs font-bold transition-all cursor-pointer ${activeTab === 'credentials'
                    ? 'bg-zinc-900 text-white border border-zinc-800'
                    : 'text-zinc-500 hover:text-zinc-300'
                  }`}
              >
                CREDENTIALS_DB
              </button>
            </div>
          ) : (
            <h2 className="font-mono text-xs font-bold text-zinc-400 uppercase tracking-wider">
              {user?.role === 'student' ? ':: academic_profile' : ':: student_roster'}
            </h2>
          )}

          {/* Dynamic Search Box */}
          <div className="relative w-full md:w-80 font-mono text-xs">
            <span className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-zinc-600">
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
                <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
            </span>
            <input
              type="text"
              placeholder={activeTab === 'credentials' ? "query credentials..." : "query index..."}
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full bg-zinc-950 text-zinc-200 placeholder-zinc-700 pl-9 pr-3 py-2 rounded-md border border-zinc-800 focus:border-zinc-500 focus:outline-none transition-all duration-150"
            />
          </div>
        </div>

        {/* Data Table */}
        <div className="overflow-x-auto">
          {activeTab === 'credentials' ? (
            filteredUsers.length > 0 ? (
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-zinc-950 border-b border-zinc-800 text-zinc-500 text-[10px] uppercase font-mono tracking-wider font-bold">
                    <th className="px-5 py-3">Username</th>
                    <th className="px-5 py-3">Role</th>
                    <th className="px-5 py-3">Linked Student</th>
                    <th className="px-5 py-3">Status</th>
                    <th className="px-5 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-900 text-xs font-mono text-zinc-300">
                  {filteredUsers.map((u) => (
                    <tr key={u.id} className="hover:bg-zinc-950/40 transition-colors duration-100">
                      <td className="px-5 py-3 font-semibold text-zinc-200">
                        {u.username}
                      </td>
                      <td className="px-5 py-3">
                        <span className={`tag-dev ${u.role === 'admin'
                            ? 'bg-red-950/20 border-red-900/40 text-red-400'
                            : u.role === 'staff'
                              ? 'bg-purple-950/20 border-purple-900/40 text-purple-400'
                              : 'bg-emerald-950/20 border-emerald-900/40 text-emerald-400'
                          }`}>
                          {u.role}
                        </span>
                      </td>
                      <td className="px-5 py-3 text-zinc-400">
                        {u.student_name ? (
                          <span>{u.student_name}</span>
                        ) : (
                          <span className="text-zinc-600 italic">none</span>
                        )}
                      </td>
                      <td className="px-5 py-3">
                        {u.is_suspended ? (
                          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-red-950/20 border border-red-900/30 text-red-400 text-[10px]">
                            <span className="w-1 h-1 rounded-full bg-red-500"></span>
                            suspended
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-emerald-950/20 border border-emerald-900/30 text-emerald-400 text-[10px]">
                            <span className="w-1 h-1 rounded-full bg-emerald-500"></span>
                            active
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-3 text-right">
                        <div className="flex justify-end items-center gap-2">
                          <button
                            onClick={() => handleToggleSuspendUser(u)}
                            className={`px-2 py-1 rounded text-[10px] border font-bold transition-all cursor-pointer ${u.is_suspended
                                ? 'bg-emerald-950/20 border-emerald-900/30 text-emerald-400 hover:bg-emerald-900 hover:text-black'
                                : 'bg-red-950/20 border-red-900/30 text-red-400 hover:bg-red-900 hover:text-black'
                              }`}
                          >
                            {u.is_suspended ? 'Activate' : 'Suspend'}
                          </button>

                          <button
                            onClick={() => {
                              setEditingUser(u)
                              setIsUserFormOpen(true)
                            }}
                            className="p-1 text-zinc-500 hover:text-zinc-300 transition-colors cursor-pointer"
                            title="Edit Credentials"
                          >
                            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                              <path strokeLinecap="round" strokeLinejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                            </svg>
                          </button>

                          <button
                            onClick={() => handleDeleteUser(u.id, u.username)}
                            className="p-1 text-zinc-500 hover:text-red-400 transition-colors cursor-pointer"
                            title="Delete Credentials"
                          >
                            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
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
              <div className="py-16 flex flex-col items-center justify-center text-zinc-600 font-mono text-xs">
                <svg className="w-8 h-8 text-zinc-700 mb-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.5">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                </svg>
                <p className="font-bold uppercase tracking-wider">NO_MATCHING_CREDENTIALS</p>
              </div>
            )
          ) : (
            filteredStudents.length > 0 ? (
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-zinc-950 border-b border-zinc-800 text-zinc-500 text-[10px] uppercase font-mono tracking-wider font-bold">
                    <th className="px-5 py-3">Student Name</th>
                    <th className="px-5 py-3">Degree Major</th>
                    <th className="px-5 py-3">Email Address</th>
                    <th className="px-5 py-3">Date of Birth</th>
                    <th className="px-5 py-3">Enrollment Date</th>
                    <th className="px-5 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-900 text-xs text-zinc-300">
                  {filteredStudents.map((s) => (
                    <Fragment key={s.id}>
                      <tr className="hover:bg-zinc-950/40 transition-colors duration-100">
                        <td 
                          className="px-5 py-3 font-semibold text-zinc-200 cursor-pointer select-none"
                          onClick={() => setExpandedStudentId(expandedStudentId === s.id ? null : s.id)}
                        >
                          <div className="flex items-center gap-2">
                            <svg 
                              className={`w-3 h-3 text-zinc-600 transition-transform duration-150 ${
                                expandedStudentId === s.id ? 'rotate-90 text-zinc-400' : ''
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
                        <td className="px-5 py-3 font-mono">
                          {s.program ? (
                            <span className="tag-dev bg-purple-950/20 border-purple-900/30 text-purple-400 font-bold uppercase">
                              {s.program.code}
                            </span>
                          ) : (
                            <span className="text-zinc-600 italic">undecided</span>
                          )}
                        </td>
                        <td className="px-5 py-3 font-mono text-zinc-400">
                          {s.email}
                        </td>
                        <td className="px-5 py-3 font-mono text-zinc-400">
                          {s.date_of_birth}
                        </td>
                        <td className="px-5 py-3 font-mono">
                          <span className="tag-dev bg-zinc-950 border border-zinc-800 text-zinc-400">
                            {s.enrollment_date}
                          </span>
                        </td>
                        <td className="px-5 py-3 text-right font-mono">
                          <div className="flex justify-end items-center gap-3">
                            <button
                              onClick={() => {
                                setEnrollmentStudentId(s.id)
                                setIsEnrollModalOpen(true)
                              }}
                              className="flex items-center gap-1 bg-zinc-950 border border-zinc-900 text-zinc-400 hover:text-zinc-200 hover:bg-zinc-900 text-[10px] font-bold px-2 py-1 rounded transition-all cursor-pointer uppercase"
                              title="Manage Enrollments"
                            >
                              <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
                              </svg>
                              Courses
                            </button>
  
                            <button
                              onClick={() => {
                                setEditingStudent(s)
                                setIsFormOpen(true)
                              }}
                              className="p-1 text-zinc-500 hover:text-zinc-300 transition-colors cursor-pointer"
                              title="Edit Profile"
                            >
                              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                              </svg>
                            </button>
  
                            {user?.role === 'admin' && (
                              <button
                                onClick={() => handleDeleteStudent(s.id, `${s.first_name} ${s.last_name}`)}
                                className="p-1 text-zinc-500 hover:text-red-400 transition-colors cursor-pointer"
                                title="Delete Profile"
                              >
                                <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                                  <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                                </svg>
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                      {expandedStudentId === s.id && (
                        <tr className="bg-zinc-950/60 font-mono text-xs">
                          <td colSpan={6} className="px-5 py-4 border-b border-zinc-900">
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-left p-4 bg-black border border-zinc-900 rounded">
                              {/* Contact Information */}
                              <div className="space-y-1.5">
                                <h4 className="text-[10px] text-zinc-500 font-bold uppercase tracking-wider border-b border-zinc-900 pb-1 flex items-center gap-1.5">
                                  <span>// contact_information</span>
                                </h4>
                                <div className="space-y-1 text-xs text-zinc-300">
                                  <p><span className="text-zinc-600">address:</span> "{s.address || 'null'}"</p>
                                  <p><span className="text-zinc-600">contact_num:</span> "{s.contact_number || 'null'}"</p>
                                </div>
                              </div>

                              {/* Guardian Details */}
                              <div className="space-y-1.5">
                                <h4 className="text-[10px] text-zinc-500 font-bold uppercase tracking-wider border-b border-zinc-900 pb-1 flex items-center gap-1.5">
                                  <span>// guardian_details</span>
                                </h4>
                                <div className="space-y-1 text-xs text-zinc-300">
                                  <p><span className="text-zinc-600">guardian_name:</span> "{s.guardian_name || 'null'}"</p>
                                  <p><span className="text-zinc-600">guardian_contact:</span> "{s.guardian_contact || 'null'}"</p>
                                </div>
                              </div>

                              {/* Academic Info */}
                              <div className="space-y-1.5">
                                <h4 className="text-[10px] text-zinc-500 font-bold uppercase tracking-wider border-b border-zinc-900 pb-1 flex items-center gap-1.5">
                                  <span>// academic_info</span>
                                </h4>
                                <div className="space-y-1 text-xs text-zinc-300">
                                  <p><span className="text-zinc-600">registered:</span> "{s.enrollment_date}"</p>
                                  <p><span className="text-zinc-600">birth_date:</span> "{s.date_of_birth}"</p>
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
              <div className="py-16 flex flex-col items-center justify-center text-zinc-600 font-mono text-xs">
                <svg className="w-8 h-8 text-zinc-700 mb-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.5">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                </svg>
                <p className="font-bold uppercase tracking-wider">NO_MATCHING_STUDENT_PROFILES</p>
              </div>
            )
          )}
        </div>

        {/* Server-Side Pagination Footer */}
        {user?.role !== 'student' && (
          <div className="p-4 bg-zinc-950 border-t border-zinc-900 flex flex-col sm:flex-row justify-between items-center gap-4 font-mono text-[10px] text-zinc-500 select-none">
            <div>
              <span>Roster Index: </span>
              <span className="text-zinc-300 font-bold">
                {activeTab === 'credentials' 
                  ? `${Math.min((currentUserPage - 1) * perPage + 1, userTotalCount)} - ${Math.min(currentUserPage * perPage, userTotalCount)} of ${userTotalCount}`
                  : `${Math.min((currentPage - 1) * perPage + 1, totalCount)} - ${Math.min(currentPage * perPage, totalCount)} of ${totalCount}`
                }
              </span>
              <span> Records</span>
            </div>

            <div className="flex items-center gap-2">
              <button
                disabled={activeTab === 'credentials' ? currentUserPage === 1 : currentPage === 1}
                onClick={() => activeTab === 'credentials' ? setCurrentUserPage(p => Math.max(p - 1, 1)) : setCurrentPage(p => Math.max(p - 1, 1))}
                className="px-2.5 py-1 rounded bg-black border border-zinc-900 hover:border-zinc-700 text-zinc-400 hover:text-zinc-200 transition-all disabled:opacity-30 disabled:pointer-events-none cursor-pointer font-bold uppercase tracking-wider animate-none"
              >
                &lt; Prev
              </button>
              
              <div className="flex items-center gap-1">
                {Array.from({ length: activeTab === 'credentials' ? userTotalPages : totalPages }).map((_, i) => (
                  <button
                    key={i}
                    onClick={() => activeTab === 'credentials' ? setCurrentUserPage(i + 1) : setCurrentPage(i + 1)}
                    className={`w-6 h-6 rounded flex items-center justify-center font-bold transition-all cursor-pointer ${
                      (activeTab === 'credentials' ? currentUserPage === i + 1 : currentPage === i + 1)
                        ? 'bg-zinc-100 text-black shadow-sm'
                        : 'bg-black border border-zinc-900 text-zinc-500 hover:text-zinc-300'
                    }`}
                  >
                    {i + 1}
                  </button>
                ))}
              </div>

              <button
                disabled={activeTab === 'credentials' ? currentUserPage === userTotalPages : currentPage === totalPages}
                onClick={() => activeTab === 'credentials' ? setCurrentUserPage(p => Math.min(p + 1, userTotalPages)) : setCurrentPage(p => Math.min(p + 1, totalPages))}
                className="px-2.5 py-1 rounded bg-black border border-zinc-900 hover:border-zinc-700 text-zinc-400 hover:text-zinc-200 transition-all disabled:opacity-30 disabled:pointer-events-none cursor-pointer font-bold uppercase tracking-wider animate-none"
              >
                Next &gt;
              </button>
            </div>
          </div>
        )}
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
