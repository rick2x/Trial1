import { useState, useEffect } from 'react'
import axios from 'axios'

export default function StudentForm({ student, onClose, onSave, showToast }) {
  const [formData, setFormData] = useState({
    first_name: '',
    last_name: '',
    email: '',
    date_of_birth: '',
    enrollment_date: '',
    program_id: '',
    address: '',
    contact_number: '',
    guardian_name: '',
    guardian_contact: ''
  })
  
  const [errors, setErrors] = useState({})
  const [apiError, setApiError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [programs, setPrograms] = useState([])

  // Load programs on mount
  useEffect(() => {
    const fetchPrograms = async () => {
      try {
        const res = await axios.get('/api/programs')
        setPrograms(res.data)
      } catch (err) {
        console.error('Failed to fetch degree programs:', err)
      }
    }
    fetchPrograms()
  }, [])

  // Pre-populate if editing a student
  useEffect(() => {
    if (student) {
      setFormData({
        first_name: student.first_name,
        last_name: student.last_name,
        email: student.email,
        date_of_birth: student.date_of_birth,
        enrollment_date: student.enrollment_date,
        program_id: student.program_id || '',
        address: student.address || '',
        contact_number: student.contact_number || '',
        guardian_name: student.guardian_name || '',
        guardian_contact: student.guardian_contact || ''
      })
    } else {
      // Set default enrollment date to today
      const today = new Date().toISOString().split('T')[0]
      setFormData({
        first_name: '',
        last_name: '',
        email: '',
        date_of_birth: '',
        enrollment_date: today,
        program_id: '',
        address: '',
        contact_number: '',
        guardian_name: '',
        guardian_contact: ''
      })
    }
  }, [student])

  // Validate form fields client-side
  const validateForm = () => {
    const newErrors = {}
    
    if (!formData.first_name.trim()) newErrors.first_name = 'First name is required.'
    if (!formData.last_name.trim()) newErrors.last_name = 'Last name is required.'
    
    if (!formData.email.trim()) {
      newErrors.email = 'Email address is required.'
    } else if (!/\S+@\S+\.\S+/.test(formData.email)) {
      newErrors.email = 'Please enter a valid email address.'
    }
    
    if (!formData.date_of_birth) {
      newErrors.date_of_birth = 'Date of birth is required.'
    } else {
      const todayStr = new Date().toISOString().split('T')[0]
      if (formData.date_of_birth > todayStr) {
        newErrors.date_of_birth = 'Date of birth cannot be in the future.'
      } else {
        const dobYear = new Date(formData.date_of_birth).getFullYear()
        if (dobYear < 1900) {
          newErrors.date_of_birth = 'Please enter a realistic date of birth.'
        }
      }
    }
    
    if (!formData.enrollment_date) {
      newErrors.enrollment_date = 'Enrollment date is required.'
    }

    setErrors(newErrors)
    return Object.keys(newErrors).length === 0
  }

  // Input change handler
  const handleChange = (e) => {
    const { name, value } = e.target
    setFormData(prev => ({ ...prev, [name]: value }))
    // Clean specific field error when typing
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
      if (student) {
        // Edit student
        const res = await axios.put(`/api/students/${student.id}`, formData)
        onSave(`Successfully updated student profile for ${res.data.first_name} ${res.data.last_name}.`)
      } else {
        // Add student
        const res = await axios.post('/api/students', formData)
        onSave(`Successfully registered student profile for ${res.data.first_name} ${res.data.last_name}.`)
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
      <div className="relative glass w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-lg p-5 md:p-6 transform transition-all duration-300 border border-zinc-800 bg-black text-zinc-300 font-mono text-xs">
        
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-zinc-900 pb-3 mb-5">
          <h2 className="text-zinc-100 font-bold uppercase tracking-wider text-sm">
            {student ? '// edit_student_profile' : '// add_student_profile'}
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
          
          {/* Name Row */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block text-zinc-500 text-xs uppercase tracking-wider mb-1.5">First Name</label>
              <input
                type="text"
                name="first_name"
                value={formData.first_name}
                onChange={handleChange}
                placeholder="John"
                className={`w-full bg-zinc-950 text-zinc-200 placeholder-zinc-800 text-xs px-3 py-2 rounded border ${
                  errors.first_name ? 'border-red-900/50 focus:border-red-500' : 'border-zinc-800 focus:border-zinc-500'
                } focus:outline-none transition-all font-mono`}
              />
              {errors.first_name && <p className="text-red-400 text-[10px] mt-1 font-bold">{errors.first_name}</p>}
            </div>
            <div>
              <label className="block text-zinc-500 text-xs uppercase tracking-wider mb-1.5">Last Name</label>
              <input
                type="text"
                name="last_name"
                value={formData.last_name}
                onChange={handleChange}
                placeholder="Doe"
                className={`w-full bg-zinc-950 text-zinc-200 placeholder-zinc-800 text-xs px-3 py-2 rounded border ${
                  errors.last_name ? 'border-red-900/50 focus:border-red-500' : 'border-zinc-800 focus:border-zinc-500'
                } focus:outline-none transition-all font-mono`}
              />
              {errors.last_name && <p className="text-red-400 text-[10px] mt-1 font-bold">{errors.last_name}</p>}
            </div>
          </div>

          {/* Email Address */}
          <div>
            <label className="block text-zinc-500 text-xs uppercase tracking-wider mb-1.5">Email Address</label>
            <input
              type="email"
              name="email"
              value={formData.email}
              onChange={handleChange}
              placeholder="john.doe@university.edu"
              className={`w-full bg-zinc-950 text-zinc-200 placeholder-zinc-800 text-xs px-3 py-2 rounded border ${
                errors.email ? 'border-red-900/50 focus:border-red-500' : 'border-zinc-800 focus:border-zinc-500'
              } focus:outline-none transition-all font-mono`}
            />
            {errors.email && <p className="text-red-400 text-[10px] mt-1 font-bold">{errors.email}</p>}
          </div>

          {/* Degree Program Selector */}
          <div>
            <label className="block text-zinc-500 text-xs uppercase tracking-wider mb-1.5">Degree Program / Major</label>
            <select
              name="program_id"
              value={formData.program_id}
              onChange={(e) => {
                const val = e.target.value
                setFormData(prev => ({ ...prev, program_id: val ? parseInt(val) : '' }))
                setApiError('')
              }}
              className="w-full bg-zinc-950 text-zinc-200 text-xs px-3 py-2 rounded border border-zinc-800 focus:border-zinc-500 focus:outline-none transition-all font-mono cursor-pointer"
            >
              <option value="" className="bg-black text-zinc-600">-- No Major Selected --</option>
              {programs.map((p) => (
                <option key={p.id} value={p.id} className="bg-black text-zinc-300">{p.code} - {p.name}</option>
              ))}
            </select>
          </div>

          {/* Date of Birth & Enrollment Date */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block text-zinc-500 text-xs uppercase tracking-wider mb-1.5">Date of Birth</label>
              <input
                type="date"
                name="date_of_birth"
                value={formData.date_of_birth}
                onChange={handleChange}
                max={new Date().toISOString().split('T')[0]}
                className={`w-full bg-zinc-950 text-zinc-200 text-xs px-3 py-2 rounded border ${
                  errors.date_of_birth ? 'border-red-900/50 focus:border-red-500' : 'border-zinc-800 focus:border-zinc-500'
                } focus:outline-none transition-all font-mono`}
              />
              {errors.date_of_birth && <p className="text-red-400 text-[10px] mt-1 font-bold">{errors.date_of_birth}</p>}
            </div>
            <div>
              <label className="block text-zinc-500 text-xs uppercase tracking-wider mb-1.5">Enrollment Date</label>
              <input
                type="date"
                name="enrollment_date"
                value={formData.enrollment_date}
                onChange={handleChange}
                className={`w-full bg-zinc-950 text-zinc-200 text-xs px-3 py-2 rounded border ${
                  errors.enrollment_date ? 'border-red-900/50 focus:border-red-500' : 'border-zinc-800 focus:border-zinc-500'
                } focus:outline-none transition-all font-mono`}
              />
              {errors.enrollment_date && <p className="text-red-400 text-[10px] mt-1 font-bold">{errors.enrollment_date}</p>}
            </div>
          </div>

          {/* Contact & Guardian Details Divider */}
          <div className="border-t border-zinc-900 pt-3 my-1">
            <h3 className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider mb-2">// contact_guardian_information</h3>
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

          {/* Guardian Name & Guardian Contact */}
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
                student ? 'Update Profile' : 'Register Student'
              )}
            </button>
          </div>

        </form>

      </div>
    </div>
  )
}
