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
    student_id: '',
    date_of_birth: '',
    contact_number: '',
    address: '',
    guardian_name: '',
    guardian_contact: ''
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
        student_id: editUser.student_id || '',
        date_of_birth: editUser.date_of_birth || '',
        contact_number: editUser.contact_number || '',
        address: editUser.address || '',
        guardian_name: editUser.guardian_name || '',
        guardian_contact: editUser.guardian_contact || ''
      })
    } else {
      setFormData({
        username: '',
        password: '',
        role: 'student',
        is_suspended: false,
        student_id: '',
        date_of_birth: '',
        contact_number: '',
        address: '',
        guardian_name: '',
        guardian_contact: ''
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
      const payload = {
        username: formData.username.trim(),
        date_of_birth: formData.date_of_birth || '',
        contact_number: formData.contact_number.trim(),
        address: formData.address.trim(),
        guardian_name: formData.role === 'student' ? formData.guardian_name.trim() : '',
        guardian_contact: formData.role === 'student' ? formData.guardian_contact.trim() : ''
      }
      
      if (isAdmin) {
        payload.role = formData.role
        payload.is_suspended = formData.is_suspended
        payload.student_id = formData.role === 'student' ? (parseInt(formData.student_id) || null) : null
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
        className="absolute inset-0 bg-black/85 backdrop-blur-sm transition-opacity duration-300"
        onClick={onClose}
      />
      
      {/* Modal Dialog */}
      <div className="relative glass w-full max-w-lg rounded-lg p-5 md:p-6 transform transition-all duration-300 border border-zinc-800 bg-black text-zinc-300 font-mono text-xs">
        
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-zinc-900 pb-3 mb-5">
          <h2 className="text-zinc-100 font-bold uppercase tracking-wider text-sm">
            {editUser?.id === currentUser?.id ? '// edit_my_credentials' : editUser ? '// edit_credentials' : '// create_credentials'}
          </h2>
          <button 
            onClick={onClose}
            className="p-1 hover:bg-zinc-900 text-zinc-500 hover:text-zinc-300 rounded transition-colors"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* API Constraint Error Box */}
        {apiError && (
          <div className="mb-5 flex gap-2.5 bg-red-950/20 border border-red-900/40 text-red-400 px-3 py-2.5 rounded text-xs animate-pulse">
            <svg className="w-4 h-4 text-red-400 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
            <p>{apiError}</p>
          </div>
        )}

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="space-y-4 text-left">
          
          {/* Username */}
          <div>
            <label className="block text-zinc-500 text-xs uppercase tracking-wider mb-1.5">Username</label>
            <input
              type="text"
              name="username"
              value={formData.username}
              onChange={handleChange}
              placeholder="alex@aegis.com or faculty.member"
              className={`w-full bg-zinc-950 text-zinc-200 placeholder-zinc-800 text-xs px-3 py-2 rounded border ${
                errors.username ? 'border-red-900/50 focus:border-red-500' : 'border-zinc-800 focus:border-zinc-500'
              } focus:outline-none transition-all font-mono`}
            />
            {errors.username && <p className="text-red-400 text-[10px] mt-1 font-bold">{errors.username}</p>}
          </div>

          {/* Password */}
          <div>
            <label className="block text-zinc-500 text-xs uppercase tracking-wider mb-1.5">
              Password {editUser && <span className="text-zinc-600 lowercase">(leave blank to keep current)</span>}
            </label>
            <input
              type="password"
              name="password"
              value={formData.password}
              onChange={handleChange}
              placeholder={editUser ? "••••••••" : "Choose password (min 6 chars)"}
              className={`w-full bg-zinc-950 text-zinc-200 placeholder-zinc-800 text-xs px-3 py-2 rounded border ${
                errors.password ? 'border-red-900/50 focus:border-red-500' : 'border-zinc-800 focus:border-zinc-500'
              } focus:outline-none transition-all font-mono`}
            />
            {errors.password && <p className="text-red-400 text-[10px] mt-1 font-bold">{errors.password}</p>}
          </div>

          {/* Role */}
          {isAdmin && (
            <div>
              <label className="block text-zinc-500 text-xs uppercase tracking-wider mb-1.5">Role</label>
              <select
                name="role"
                value={formData.role}
                onChange={handleChange}
                className="w-full bg-zinc-950 text-zinc-200 text-xs px-3 py-2 rounded border border-zinc-800 focus:border-zinc-500 focus:outline-none transition-all font-mono cursor-pointer"
              >
                <option value="student" className="bg-black text-zinc-300">student</option>
                <option value="staff" className="bg-black text-zinc-300">staff_faculty</option>
                <option value="admin" className="bg-black text-zinc-300">administrator</option>
              </select>
            </div>
          )}

          {/* Student Profile Link (Conditional) */}
          {isAdmin && formData.role === 'student' && (
            <div>
              <label className="block text-zinc-500 text-xs uppercase tracking-wider mb-1.5">Link Student Profile</label>
              <select
                name="student_id"
                value={formData.student_id}
                onChange={handleChange}
                className={`w-full bg-zinc-950 text-zinc-200 text-xs px-3 py-2 rounded border ${
                  errors.student_id ? 'border-red-900/50 focus:border-red-500' : 'border-zinc-800 focus:border-zinc-500'
                } focus:outline-none transition-all font-mono cursor-pointer`}
              >
                <option value="" className="bg-black text-zinc-600">Select a student profile...</option>
                {students.map(s => (
                  <option key={s.id} value={s.id} className="bg-black text-zinc-300">
                    {s.first_name} {s.last_name} ({s.email})
                  </option>
                ))}
              </select>
              {errors.student_id && <p className="text-red-400 text-[10px] mt-1 font-bold">{errors.student_id}</p>}
            </div>
          )}

          {/* Suspended Switch */}
          {isAdmin && (
            <div className="flex items-start gap-2.5 p-3 bg-zinc-950 border border-zinc-900 rounded">
              <input
                type="checkbox"
                id="is_suspended"
                name="is_suspended"
                checked={formData.is_suspended}
                onChange={handleChange}
                className="mt-0.5 w-3.5 h-3.5 text-zinc-100 border-zinc-800 rounded focus:ring-0 bg-black cursor-pointer"
              />
              <div className="cursor-pointer select-none">
                <label htmlFor="is_suspended" className="block text-[11px] font-bold text-zinc-300 cursor-pointer uppercase">
                  Suspend Account
                </label>
                <p className="text-[10px] text-zinc-600 mt-0.5 leading-normal">
                  Blocked from logging in or calling API endpoints.
                </p>
              </div>
            </div>
          )}

          {/* Profile Details Divider */}
          <div className="border-t border-zinc-900 pt-3 my-1">
            <h3 className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider mb-2">// profile_details</h3>
          </div>

          {/* Birthday */}
          <div>
            <label className="block text-zinc-500 text-xs uppercase tracking-wider mb-1.5">Date of Birth</label>
            <input
              type="date"
              name="date_of_birth"
              value={formData.date_of_birth}
              onChange={handleChange}
              max={new Date().toISOString().split('T')[0]}
              className="w-full bg-zinc-950 text-zinc-200 text-xs px-3 py-2 rounded border border-zinc-800 focus:border-zinc-500 focus:outline-none transition-all font-mono"
            />
          </div>

          {/* Address & Contact Number */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block text-zinc-500 text-xs uppercase tracking-wider mb-1.5">Contact Number</label>
              <input
                type="text"
                name="contact_number"
                value={formData.contact_number}
                onChange={handleChange}
                placeholder="+63 912 345 6789"
                className="w-full bg-zinc-950 text-zinc-200 placeholder-zinc-800 text-xs px-3 py-2 rounded border border-zinc-800 focus:border-zinc-500 focus:outline-none transition-all font-mono"
              />
            </div>
            <div>
              <label className="block text-zinc-500 text-xs uppercase tracking-wider mb-1.5">Complete Address</label>
              <input
                type="text"
                name="address"
                value={formData.address}
                onChange={handleChange}
                placeholder="123 Aegis St, Manila"
                className="w-full bg-zinc-950 text-zinc-200 placeholder-zinc-800 text-xs px-3 py-2 rounded border border-zinc-800 focus:border-zinc-500 focus:outline-none transition-all font-mono"
              />
            </div>
          </div>

          {/* Guardian Info (only if user is student) */}
          {formData.role === 'student' && (
            <>
              {/* Guardian Divider */}
              <div className="border-t border-zinc-900 pt-3 my-1">
                <h3 className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider mb-2">// guardian_details</h3>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block text-zinc-500 text-xs uppercase tracking-wider mb-1.5">Guardian Name</label>
                  <input
                    type="text"
                    name="guardian_name"
                    value={formData.guardian_name}
                    onChange={handleChange}
                    placeholder="Maria Doe"
                    className="w-full bg-zinc-950 text-zinc-200 placeholder-zinc-800 text-xs px-3 py-2 rounded border border-zinc-800 focus:border-zinc-500 focus:outline-none transition-all font-mono"
                  />
                </div>
                <div>
                  <label className="block text-zinc-500 text-xs uppercase tracking-wider mb-1.5">Guardian Contact</label>
                  <input
                    type="text"
                    name="guardian_contact"
                    value={formData.guardian_contact}
                    onChange={handleChange}
                    placeholder="+63 998 765 4321"
                    className="w-full bg-zinc-950 text-zinc-200 placeholder-zinc-800 text-xs px-3 py-2 rounded border border-zinc-800 focus:border-zinc-500 focus:outline-none transition-all font-mono"
                  />
                </div>
              </div>
            </>
          )}

          {/* Actions Bar */}
          <div className="flex justify-end gap-2.5 border-t border-zinc-900 pt-4 mt-6">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-zinc-950 hover:bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-white rounded transition-all cursor-pointer font-bold uppercase text-[10px]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="flex items-center justify-center bg-zinc-100 hover:bg-zinc-200 text-black font-bold text-[10px] px-4 py-2 rounded transition-all cursor-pointer uppercase"
            >
              {isSubmitting ? (
                <>
                  <svg className="animate-spin -ml-1 mr-2 h-3 w-3 text-black" fill="none" viewBox="0 0 24 24">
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
