import { useState, useEffect } from 'react'
import axios from 'axios'

export default function EnrollmentModal({ studentId, courses, onClose, onUpdate, showToast }) {
  const [student, setStudent] = useState(null)
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [apiError, setApiError] = useState('')
  
  // Selection states
  const [selectedCourseId, setSelectedCourseId] = useState('')
  const [selectedSemester, setSelectedSemester] = useState('Fall 2026')

  const semesters = ['Fall 2026', 'Spring 2027', 'Summer 2027', 'Fall 2027']

  // Load student profile & current enrollments
  const loadStudentDetails = async () => {
    try {
      setLoading(true)
      const res = await axios.get(`/api/students/${studentId}`)
      setStudent(res.data)
      setApiError('')
    } catch (err) {
      showToast('Failed to load student course enrollments.', 'error')
      onClose()
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (studentId) {
      loadStudentDetails()
    }
  }, [studentId])

  // Handle new enrollment submit
  const handleEnroll = async (e) => {
    e.preventDefault()
    setApiError('')
    
    if (!selectedCourseId) {
      setApiError('Please select a course to enroll.')
      return
    }

    setSubmitting(true)
    try {
      await axios.post('/api/enrollments', {
        student_id: studentId,
        course_id: parseInt(selectedCourseId),
        enrollment_semester: selectedSemester
      })
      
      showToast('Successfully enrolled in course.')
      setSelectedCourseId('')
      loadStudentDetails()
      if (onUpdate) onUpdate()
    } catch (err) {
      const msg = err.response?.data?.message || err.response?.data?.error || 'Failed to complete course enrollment.'
      setApiError(msg)
    } finally {
      setSubmitting(false)
    }
  }

  // Handle disenroll/remove enrollment
  const handleDisenroll = async (enrollmentId, courseCode) => {
    if (window.confirm(`Are you sure you want to cancel the registration for ${courseCode}?`)) {
      try {
        await axios.delete(`/api/enrollments/${enrollmentId}`)
        showToast(`Cancelled registration for ${courseCode}.`)
        loadStudentDetails()
        if (onUpdate) onUpdate()
      } catch (err) {
        showToast('Failed to cancel course registration.', 'error')
      }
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
      <div className="relative glass w-full max-w-2xl rounded-2xl shadow-2xl p-6 md:p-8 transform transition-all duration-300 animate-in fade-in zoom-in-95 duration-200">
        
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-white/5 pb-4 mb-6">
          <div>
            <h2 className="font-display text-2xl font-black bg-gradient-to-r from-white via-slate-100 to-indigo-300 bg-clip-text text-transparent">
              Academic Enrollments
            </h2>
            {student && (
              <p className="text-slate-400 text-xs mt-1.5 font-semibold uppercase tracking-wider">
                Student Profile: <span className="text-indigo-400 font-bold">{student.first_name} {student.last_name}</span>
              </p>
            )}
          </div>
          <button 
            onClick={onClose}
            className="p-1.5 hover:bg-white/5 text-slate-400 hover:text-white rounded-lg transition-colors"
          >
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Loading State */}
        {loading ? (
          <div className="py-16 flex flex-col items-center justify-center text-slate-400">
            <svg className="animate-spin h-8 w-8 text-indigo-500 mb-4" fill="none" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
            </svg>
            <p className="text-sm font-medium">Fetching academic records...</p>
          </div>
        ) : (
          <div className="space-y-8 text-left">
            
            {/* API Error Notification */}
            {apiError && (
              <div className="flex gap-3 bg-rose-500/10 border border-rose-500/30 text-rose-300 px-4 py-3.5 rounded-xl text-sm font-medium">
                <svg className="w-5 h-5 text-rose-400 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                </svg>
                <p>{apiError}</p>
              </div>
            )}

            {/* List of Active Registrations */}
            <div>
              <h3 className="text-slate-300 text-xs font-bold uppercase tracking-wider mb-3.5">Active Registrations</h3>
              {student.enrollments && student.enrollments.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 max-h-56 overflow-y-auto pr-1">
                  {student.enrollments.map((enroll) => (
                    <div key={enroll.id} className="bg-slate-900/40 border border-white/5 p-4 rounded-xl flex items-center justify-between hover:border-indigo-500/25 transition-all">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-bold px-1.5 py-0.5 bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 rounded">
                            {enroll.course.course_code}
                          </span>
                          <span className="text-xs text-slate-400 font-semibold">{enroll.enrollment_semester}</span>
                        </div>
                        <h4 className="font-semibold text-white mt-1 text-sm">{enroll.course.course_name}</h4>
                        <p className="text-slate-500 text-xs mt-0.5">{enroll.course.credits} Credits</p>
                      </div>
                      <button
                        onClick={() => handleDisenroll(enroll.id, enroll.course.course_code)}
                        className="p-2 text-slate-500 hover:text-rose-400 hover:bg-rose-400/10 rounded-lg border border-transparent hover:border-rose-500/10 transition-colors"
                        title="Cancel Registration"
                      >
                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                        </svg>
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="bg-slate-900/35 border border-dashed border-white/5 py-8 rounded-xl flex flex-col items-center justify-center text-slate-500 text-sm">
                  <svg className="w-8 h-8 text-slate-600 mb-2.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.5">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
                  </svg>
                  <p className="font-semibold text-slate-500">No active course registrations</p>
                  <p className="text-xs text-slate-600 mt-0.5">Use the registration panel below to enroll this student.</p>
                </div>
              )}
            </div>

            {/* Course Registry Enrollment Form */}
            <div className="border-t border-white/5 pt-6">
              <h3 className="text-slate-300 text-xs font-bold uppercase tracking-wider mb-4">Course Registration Panel</h3>
              <form onSubmit={handleEnroll} className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end bg-slate-900/20 border border-white/5 p-4 rounded-xl">
                
                {/* Course Selection */}
                <div>
                  <label className="block text-slate-400 text-xs font-semibold uppercase tracking-wider mb-2">Select Course</label>
                  <select
                    value={selectedCourseId}
                    onChange={(e) => {
                      setSelectedCourseId(e.target.value)
                      setApiError('')
                    }}
                    className="w-full bg-slate-950 text-white text-sm px-4 py-2.5 rounded-xl border border-white/5 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500/50 transition-all"
                  >
                    <option value="">-- Choose Course --</option>
                    {courses.map((course) => (
                      <option key={course.id} value={course.id}>
                        {course.course_code} - {course.course_name} ({course.credits}cr)
                      </option>
                    ))}
                  </select>
                </div>

                {/* Semester Selection */}
                <div>
                  <label className="block text-slate-400 text-xs font-semibold uppercase tracking-wider mb-2">Select Semester</label>
                  <select
                    value={selectedSemester}
                    onChange={(e) => {
                      setSelectedSemester(e.target.value)
                      setApiError('')
                    }}
                    className="w-full bg-slate-950 text-white text-sm px-4 py-2.5 rounded-xl border border-white/5 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500/50 transition-all"
                  >
                    {semesters.map((sem) => (
                      <option key={sem} value={sem}>{sem}</option>
                    ))}
                  </select>
                </div>

                {/* Submit Action */}
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full flex items-center justify-center bg-gradient-to-r from-indigo-500 to-purple-600 hover:from-indigo-600 hover:to-purple-700 text-white text-sm font-semibold px-6 py-2.5.5 rounded-xl shadow-lg shadow-indigo-500/20 hover:shadow-indigo-500/30 transition-all disabled:opacity-50 disabled:pointer-events-none h-[42px]"
                >
                  {submitting ? (
                    <>
                      <svg className="animate-spin -ml-1 mr-2 h-4 w-4 text-white" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                      </svg>
                      Enrolling...
                    </>
                  ) : (
                    'Enroll Course'
                  )}
                </button>

              </form>
            </div>

            {/* Actions Bar */}
            <div className="flex justify-end border-t border-white/5 pt-6 mt-8">
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2.5 bg-slate-900 hover:bg-slate-800 border border-white/5 text-slate-300 hover:text-white text-sm font-semibold rounded-xl transition-all"
              >
                Close Records
              </button>
            </div>

          </div>
        )}

      </div>
    </div>
  )
}
