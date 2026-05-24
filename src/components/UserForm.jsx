import { useState, useEffect } from 'react'
import axios from 'axios'
import { useAuth } from '../context/AuthContext'

export default function UserForm({ editUser, onClose, onSave, showToast, students = [] }) {
  const { user: currentUser, setUser } = useAuth()
  const isAdmin = currentUser?.role === 'admin'

  const [formData, setFormData] = useState({
    username: '',
    password: '',
    role: 'student',
    is_suspended: false,
    student_id: ''
  })
  
  const [errors, setErrors] = useState({})
  const [apiError, setApiError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  // Pre-populate if editing a user
  useEffect(() => {
    if (editUser) {
      setFormData({
        username: editUser.username,
        password: '', // optional on edit
        role: editUser.role,
        is_suspended: editUser.is_suspended || false,
        student_id: editUser.student_id || ''
      })
    } else {
      setFormData({
        username: '',
        password: '',
        role: 'student',
        is_suspended: false,
        student_id: ''
      })
    }
  }, [editUser])

  // Validate form fields client-side
  const validateForm = () => {
    const newErrors = {}
    
    if (!formData.username.trim()) {
      newErrors.username = 'Username is required.'
    }
    
    if (!editUser && !formData.password) {
      newErrors.password = 'Password is required.'
    } else if (formData.password && formData.password.length < 6) {
      newErrors.password = 'Password must be at least 6 characters.'
    }
    
    if (isAdmin && formData.role === 'student' && !formData.student_id) {
      newErrors.student_id = 'A student profile must be linked for Student accounts.'
    }

    setErrors(newErrors)
    return Object.keys(newErrors).length === 0
  }

  // Input change handler
  const handleChange = (e) => {
    const { name, value, type, checked } = e.target
    const val = type === 'checkbox' ? checked : value
    setFormData(prev => ({ ...prev, [name]: val }))
    if (errors[name]) {
      setErrors(prev => ({ ...prev, [name]: '' }))
    }
    setApiError('')
  }

  // Form submit handler
  const handleSubmit = async (e) => {
    e.preventDefault()
    setApiError('')
    
    if (!validateForm()) return
    
    setIsSubmitting(true)
    try {
      const payload = isAdmin ? {
        username: formData.username.trim(),
        role: formData.role,
        is_suspended: formData.is_suspended,
        student_id: formData.role === 'student' ? (parseInt(formData.student_id) || null) : null
      } : {
        username: formData.username.trim()
      }
      
      if (formData.password) {
        payload.password = formData.password
      }

      if (editUser) {
        // Edit User
        const res = await axios.put(`/api/users/${editUser.id}`, payload)
        if (currentUser && currentUser.id === editUser.id && setUser) {
          setUser(res.data)
        }
        onSave(`Successfully updated credentials for ${res.data.username}.`)
      } else {
        // Add User
        const res = await axios.post('/api/users', payload)
        onSave(`Successfully created credentials for ${res.data.username}.`)
      }
    } catch (err) {
      const msg = err.response?.data?.message || err.response?.data?.error || 'A network error occurred. Please try again.'
      setApiError(msg)
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div 
        className="absolute inset-0 bg-slate-950/60 backdrop-blur-md transition-opacity duration-300"
        onClick={onClose}
      />
      
      {/* Modal Dialog */}
      <div className="relative glass w-full max-w-lg rounded-2xl shadow-2xl p-6 md:p-8 transform transition-all duration-300 animate-in fade-in zoom-in-95 duration-200">
        
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-white/5 pb-4 mb-6">
          <h2 className="font-display text-2xl font-black bg-gradient-to-r from-white via-slate-100 to-indigo-300 bg-clip-text text-transparent">
            {editUser?.id === currentUser?.id ? 'Edit My Login Credentials' : editUser ? 'Edit User Credentials' : 'Create User Credentials'}
          </h2>
          <button 
            onClick={onClose}
            className="p-1.5 hover:bg-white/5 text-slate-400 hover:text-white rounded-lg transition-colors"
          >
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* API Constraint Error Box */}
        {apiError && (
          <div className="mb-6 flex gap-3 bg-rose-500/10 border border-rose-500/30 text-rose-300 px-4 py-3.5 rounded-xl text-sm font-medium">
            <svg className="w-5 h-5 text-rose-400 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
            <p>{apiError}</p>
          </div>
        )}

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="space-y-5 text-left">
          
          {/* Username */}
          <div>
            <label className="block text-slate-400 text-xs font-semibold uppercase tracking-wider mb-2">Username</label>
            <input
              type="text"
              name="username"
              value={formData.username}
              onChange={handleChange}
              placeholder="e.g. alex@aegis.com or faculty.member"
              className={`w-full bg-slate-900/60 text-white placeholder-slate-600 text-sm px-4 py-3 rounded-xl border ${
                errors.username ? 'border-rose-500/50 focus:border-rose-500' : 'border-white/5 focus:border-indigo-500'
              } focus:outline-none focus:ring-1 focus:ring-indigo-500/50 transition-all`}
            />
            {errors.username && <p className="text-rose-400 text-xs mt-1.5 font-medium">{errors.username}</p>}
          </div>

          {/* Password */}
          <div>
            <label className="block text-slate-400 text-xs font-semibold uppercase tracking-wider mb-2">
              Password {editUser && <span className="text-slate-500 lowercase">(leave blank to keep current)</span>}
            </label>
            <input
              type="password"
              name="password"
              value={formData.password}
              onChange={handleChange}
              placeholder={editUser ? "••••••••" : "Choose password (min 6 chars)"}
              className={`w-full bg-slate-900/60 text-white placeholder-slate-600 text-sm px-4 py-3 rounded-xl border ${
                errors.password ? 'border-rose-500/50 focus:border-rose-500' : 'border-white/5 focus:border-indigo-500'
              } focus:outline-none focus:ring-1 focus:ring-indigo-500/50 transition-all`}
            />
            {errors.password && <p className="text-rose-400 text-xs mt-1.5 font-medium">{errors.password}</p>}
          </div>

          {/* Role */}
          {isAdmin && (
            <div>
              <label className="block text-slate-400 text-xs font-semibold uppercase tracking-wider mb-2">Role</label>
              <select
                name="role"
                value={formData.role}
                onChange={handleChange}
                className="w-full bg-slate-900/60 text-white text-sm px-4 py-3 rounded-xl border border-white/5 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500/50 transition-all"
              >
                <option value="student" className="bg-slate-900 text-white">Student</option>
                <option value="staff" className="bg-slate-900 text-white">Staff / Faculty</option>
                <option value="admin" className="bg-slate-900 text-white">Administrator</option>
              </select>
            </div>
          )}

          {/* Student Profile Link (Conditional) */}
          {isAdmin && formData.role === 'student' && (
            <div>
              <label className="block text-slate-400 text-xs font-semibold uppercase tracking-wider mb-2">Link Student Profile</label>
              <select
                name="student_id"
                value={formData.student_id}
                onChange={handleChange}
                className={`w-full bg-slate-900/60 text-white text-sm px-4 py-3 rounded-xl border ${
                  errors.student_id ? 'border-rose-500/50 focus:border-rose-500' : 'border-white/5 focus:border-indigo-500'
                } focus:outline-none focus:ring-1 focus:ring-indigo-500/50 transition-all`}
              >
                <option value="" className="bg-slate-900 text-slate-500">Select a student profile...</option>
                {students.map(s => (
                  <option key={s.id} value={s.id} className="bg-slate-900 text-white">
                    {s.first_name} {s.last_name} ({s.email})
                  </option>
                ))}
              </select>
              {errors.student_id && <p className="text-rose-400 text-xs mt-1.5 font-medium">{errors.student_id}</p>}
            </div>
          )}

          {/* Suspended Switch (Edit mode / option) */}
          {isAdmin && (
            <div className="flex items-center gap-3 p-3 bg-white/5 border border-white/5 rounded-xl">
              <input
                type="checkbox"
                id="is_suspended"
                name="is_suspended"
                checked={formData.is_suspended}
                onChange={handleChange}
                className="w-4.5 h-4.5 text-indigo-600 border-white/10 rounded focus:ring-indigo-500/50 bg-slate-900 cursor-pointer"
              />
              <div className="cursor-pointer select-none">
                <label htmlFor="is_suspended" className="block text-sm font-semibold text-slate-200 cursor-pointer">
                  Suspend Account
                </label>
                <p className="text-xs text-slate-400 mt-0.5">
                  Suspended accounts are blocked from logging in or calling API endpoints.
                </p>
              </div>
            </div>
          )}

          {/* Actions Bar */}
          <div className="flex justify-end gap-3 border-t border-white/5 pt-6 mt-8">
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2.5 bg-slate-900 hover:bg-slate-800 border border-white/5 text-slate-300 hover:text-white text-sm font-semibold rounded-xl transition-all"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="flex items-center justify-center bg-gradient-to-r from-indigo-500 to-purple-600 hover:from-indigo-600 hover:to-purple-700 text-white text-sm font-semibold px-6 py-2.5 rounded-xl shadow-lg shadow-indigo-500/20 hover:shadow-indigo-500/30 transition-all disabled:opacity-50 disabled:pointer-events-none"
            >
              {isSubmitting ? (
                <>
                  <svg className="animate-spin -ml-1 mr-2 h-4 w-4 text-white" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                  </svg>
                  Saving...
                </>
              ) : (
                editUser ? 'Update Credentials' : 'Create Credentials'
              )}
            </button>
          </div>

        </form>

      </div>
    </div>
  )
}
