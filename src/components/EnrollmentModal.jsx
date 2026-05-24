import { useState, useEffect } from 'react'
import axios from 'axios'
import { useAuth } from '../context/AuthContext'

export default function EnrollmentModal({ studentId, onClose, onUpdate, showToast }) {
  const { user } = useAuth()
  const [student, setStudent] = useState(null)
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [apiError, setApiError] = useState('')
  const [programs, setPrograms] = useState([])
  const [curriculum, setCurriculum] = useState(null)
  const [selectedYearTab, setSelectedYearTab] = useState('Year 1')
  
  // Selection states
  const [selectedSemester, setSelectedSemester] = useState('Fall 2026')
  const semesters = ['Fall 2026', 'Spring 2027', 'Summer 2027', 'Fall 2027']

  // Load programs, student profile & curriculum
  const loadStudentDetails = async () => {
    try {
      setLoading(true)
      const studentRes = await axios.get(`/api/students/${studentId}`)
      const studentData = studentRes.data
      setStudent(studentData)
      
      if (studentData.program_id) {
        const currRes = await axios.get(`/api/programs/${studentData.program_id}/curriculum`)
        setCurriculum(currRes.data.curriculum)
      } else {
        const progRes = await axios.get('/api/programs')
        setPrograms(progRes.data)
      }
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

  // Handle select degree program major
  const handleSelectProgram = async (programId, programName) => {
    setSubmitting(true)
    setApiError('')
    try {
      await axios.put(`/api/students/${studentId}`, {
        first_name: student.first_name,
        last_name: student.last_name,
        email: student.email,
        date_of_birth: student.date_of_birth,
        enrollment_date: student.enrollment_date,
        program_id: programId
      })
      showToast(`Degree Program initialized to ${programName}.`)
      loadStudentDetails()
      if (onUpdate) onUpdate()
    } catch (err) {
      setApiError(err.response?.data?.message || 'Failed to select degree program.')
    } finally {
      setSubmitting(false)
    }
  }

  // Handle enrolling in a subject
  const handleEnroll = async (courseId, courseCode) => {
    setSubmitting(true)
    setApiError('')
    try {
      await axios.post('/api/enrollments', {
        student_id: studentId,
        course_id: courseId,
        enrollment_semester: selectedSemester
      })
      
      showToast(`Enrolled in ${courseCode} successfully for ${selectedSemester}.`)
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
      setSubmitting(true)
      setApiError('')
      try {
        await axios.delete(`/api/enrollments/${enrollmentId}`)
        showToast(`Cancelled registration for ${courseCode}.`)
        loadStudentDetails()
        if (onUpdate) onUpdate()
      } catch (err) {
        showToast('Failed to cancel course registration.', 'error')
      } finally {
        setSubmitting(false)
      }
    }
  }

  // Grade simulation helper: sets course enrollment status
  const handleGradeStatus = async (enrollmentId, newStatus) => {
    setSubmitting(true)
    setApiError('')
    try {
      await axios.put(`/api/enrollments/${enrollmentId}`, {
        status: newStatus
      })
      showToast(`Course enrollment status updated to: ${newStatus}`)
      loadStudentDetails()
      if (onUpdate) onUpdate()
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to update enrollment status.', 'error')
    } finally {
      setSubmitting(false)
    }
  }

  // Evaluate course status based on student's academic history
  const getCourseStatus = (course) => {
    if (!student || !student.enrollments) return { status: 'Eligible' }
    
    // Sort / filter for completed or active enrollments
    const completedEnroll = student.enrollments.find(e => e.course_id === course.id && e.status === 'Completed')
    if (completedEnroll) {
      return { 
        status: 'Completed', 
        enrollmentId: completedEnroll.id, 
        semester: completedEnroll.enrollment_semester 
      }
    }
    
    const enrolledEnroll = student.enrollments.find(e => e.course_id === course.id && e.status === 'Enrolled')
    if (enrolledEnroll) {
      return { 
        status: 'Enrolled', 
        enrollmentId: enrolledEnroll.id, 
        semester: enrolledEnroll.enrollment_semester 
      }
    }
    
    const failedEnroll = student.enrollments.find(e => e.course_id === course.id && e.status === 'Failed')
    
    // Evaluate prerequisites
    if (course.prerequisites && course.prerequisites.length > 0) {
      const missing = []
      const completedCodes = student.enrollments
        .filter(e => e.status === 'Completed')
        .map(e => e.course.course_code)
        
      course.prerequisites.forEach(prereqCode => {
        if (!completedCodes.includes(prereqCode)) {
          missing.push(prereqCode)
        }
      })
      
      if (missing.length > 0) {
        return { 
          status: 'Locked', 
          missingPrereqs: missing,
          previousFailedEnrollmentId: failedEnroll?.id
        }
      }
    }
    
    if (failedEnroll) {
      return { 
        status: 'Eligible', 
        isRetake: true, 
        previousFailedEnrollmentId: failedEnroll.id 
      }
    }
    
    return { status: 'Eligible' }
  }

  const isAdminOrStaff = user?.role === 'admin' || user?.role === 'staff'

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div 
        className="absolute inset-0 bg-slate-950/70 backdrop-blur-md transition-opacity duration-300"
        onClick={onClose}
      />
      
      {/* Modal Dialog */}
      <div className="relative glass w-full max-w-4xl max-h-[90vh] rounded-2xl shadow-2xl p-6 md:p-8 transform transition-all duration-300 animate-in fade-in zoom-in-95 duration-200 flex flex-col overflow-hidden">
        
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-white/5 pb-4 shrink-0">
          <div>
            <h2 className="font-display text-2xl font-black bg-gradient-to-r from-white via-slate-100 to-indigo-300 bg-clip-text text-transparent">
              Curriculum & Enrollments
            </h2>
            {student && (
              <p className="text-slate-400 text-xs mt-1 font-semibold uppercase tracking-wider">
                Student Profile: <span className="text-indigo-400 font-bold">{student.first_name} {student.last_name}</span>
                {student.program && (
                  <span className="ml-2 px-2 py-0.5 rounded-md bg-purple-500/10 border border-purple-500/20 text-purple-400 text-[10px] font-extrabold uppercase tracking-wider">
                    {student.program.code}
                  </span>
                )}
              </p>
            )}
          </div>
          <button 
            onClick={onClose}
            className="p-1.5 hover:bg-white/5 text-slate-400 hover:text-white rounded-lg transition-colors cursor-pointer"
          >
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* API Error Notification */}
        {apiError && (
          <div className="mt-4 flex gap-3 bg-rose-500/10 border border-rose-500/30 text-rose-300 px-4 py-3.5 rounded-xl text-sm font-medium shrink-0 animate-bounce">
            <svg className="w-5 h-5 text-rose-400 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
            <p>{apiError}</p>
          </div>
        )}

        {/* Loading State */}
        {loading ? (
          <div className="py-24 flex flex-col items-center justify-center text-slate-400 grow">
            <svg className="animate-spin h-8 w-8 text-indigo-500 mb-4" fill="none" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
            </svg>
            <p className="text-sm font-medium">Fetching academic records...</p>
          </div>
        ) : (
          <div className="grow overflow-y-auto mt-6 pr-1 space-y-6">
            
            {/* STATE A: STUDENT HAS NO MAJOR LINKED (Undecided Selection Card Interface) */}
            {!student.program_id ? (
              <div className="text-center space-y-6 py-4">
                <div className="max-w-md mx-auto">
                  <h3 className="font-display text-xl font-bold text-white">Select Academic Degree Path</h3>
                  <p className="text-slate-400 text-sm mt-2 font-light">
                    To enroll in subjects, please select and initialize your Bachelor of Science program. This sets up your categorized semester curriculum and prerequisite matrix.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 max-w-2xl mx-auto pt-4">
                  {programs.map((prog) => {
                    const isCS = prog.code === 'BSCS'
                    return (
                      <div 
                        key={prog.id}
                        className={`glass relative group border border-white/5 p-6 rounded-2xl flex flex-col text-left hover:scale-[1.02] hover:border-${isCS ? 'indigo' : 'emerald'}-500/30 transition-all duration-300`}
                      >
                        {/* Glowing Background Overlay */}
                        <div className={`absolute -inset-px rounded-2xl bg-gradient-to-tr ${isCS ? 'from-indigo-600/10 to-purple-600/10' : 'from-cyan-600/10 to-emerald-600/10'} opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none`}></div>
                        
                        <span className={`inline-flex items-center w-fit px-2.5 py-1 rounded-md bg-${isCS ? 'indigo' : 'emerald'}-500/10 border border-${isCS ? 'indigo' : 'emerald'}-500/20 text-${isCS ? 'indigo' : 'emerald'}-400 text-xs font-bold uppercase tracking-wider mb-4`}>
                          {prog.code}
                        </span>
                        <h4 className="font-display text-lg font-bold text-white mb-2">{prog.name}</h4>
                        <p className="text-slate-400 text-xs font-light mb-6 grow">
                          {isCS 
                            ? 'Specialized study focusing on algorithms, theoretical computation, hardware-software abstraction, system design, and AI models.' 
                            : 'Focuses on building robust database engines, mobile apps, secure systems networking, web administration, and capstone solution deployments.'}
                        </p>
                        
                        <div className="space-y-2 mb-6">
                          <p className="text-[10px] text-slate-500 font-bold uppercase tracking-wider">Sample Subjects</p>
                          <div className="flex flex-wrap gap-1.5">
                            {(isCS 
                              ? ['Discrete Math', 'Algorithms', 'AI Models', 'Soft Eng'] 
                              : ['Database Mgmt', 'NetSec Basics', 'Web Systems', 'Sys Integration']
                            ).map(sub => (
                              <span key={sub} className="text-[10px] bg-white/5 border border-white/5 text-slate-300 px-2 py-0.5 rounded-full">
                                {sub}
                              </span>
                            ))}
                          </div>
                        </div>

                        <button
                          disabled={submitting}
                          onClick={() => handleSelectProgram(prog.id, prog.name)}
                          className={`w-full flex items-center justify-center bg-gradient-to-r ${isCS ? 'from-indigo-500 to-purple-600 hover:from-indigo-600 hover:to-purple-700 shadow-indigo-500/20' : 'from-cyan-500 to-emerald-600 hover:from-cyan-600 hover:to-emerald-700 shadow-emerald-500/20'} text-white text-xs font-semibold py-2.5 rounded-xl shadow-lg transition-all cursor-pointer`}
                        >
                          Confirm Major Path
                        </button>
                      </div>
                    )
                  })}
                </div>
              </div>
            ) : (
              
              /* STATE B: STUDENT HAS LINKED PROGRAM (Categorized Curriculum Dashboard) */
              <div className="space-y-6">
                
                {/* Dashboard Controls: Year Selectors & Semester Selection */}
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-4 bg-slate-900/40 border border-white/5 rounded-2xl">
                  
                  {/* Glowing Pill Tab Bar */}
                  <div className="flex p-1 bg-slate-950 rounded-xl border border-white/5 w-fit">
                    {['Year 1', 'Year 2', 'Year 3', 'Year 4'].map((year) => (
                      <button
                        key={year}
                        onClick={() => setSelectedYearTab(year)}
                        className={`px-4 py-2 rounded-lg text-xs font-semibold tracking-wide transition-all cursor-pointer ${
                          selectedYearTab === year
                            ? 'bg-gradient-to-r from-indigo-500 to-purple-600 text-white shadow-md'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        {year}
                      </button>
                    ))}
                  </div>

                  {/* Enrollment Semester Selector for new registrations */}
                  <div className="flex items-center gap-3">
                    <label className="text-slate-400 text-xs font-semibold uppercase tracking-wider whitespace-nowrap">Enrollment Term:</label>
                    <select
                      value={selectedSemester}
                      onChange={(e) => setSelectedSemester(e.target.value)}
                      className="bg-slate-950 text-white text-xs px-3.5 py-2 rounded-xl border border-white/5 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500/50 transition-all cursor-pointer"
                    >
                      {semesters.map((sem) => (
                        <option key={sem} value={sem}>{sem}</option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Grid showing Curriculum for the Active Year (Semester 1 vs Semester 2) */}
                {curriculum && curriculum[selectedYearTab] && (
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
                    
                    {['Semester 1', 'Semester 2'].map((semKey) => {
                      const semCourses = curriculum[selectedYearTab][semKey] || []
                      return (
                        <div key={semKey} className="glass border border-white/5 rounded-2xl p-5 space-y-4">
                          
                          <div className="flex items-center justify-between border-b border-white/5 pb-3">
                            <h3 className="font-display text-sm font-extrabold text-white uppercase tracking-wider flex items-center gap-2">
                              <span className="w-2 h-2 rounded-full bg-indigo-500"></span>
                              {selectedYearTab} - {semKey}
                            </h3>
                            <span className="text-[10px] text-slate-500 font-bold bg-white/5 px-2.5 py-0.5 rounded-full uppercase">
                              {semCourses.length} Subjects
                            </span>
                          </div>

                          <div className="space-y-3.5 max-h-[480px] overflow-y-auto pr-1">
                            {semCourses.map((course) => {
                              const detail = getCourseStatus(course)
                              
                              return (
                                <div 
                                  key={course.id}
                                  className={`relative border p-4 rounded-xl flex flex-col md:flex-row md:items-center justify-between gap-4 transition-all duration-200 ${
                                    detail.status === 'Completed'
                                      ? 'bg-emerald-500/[0.02] border-emerald-500/10 hover:border-emerald-500/20'
                                      : detail.status === 'Enrolled'
                                        ? 'bg-indigo-500/[0.02] border-indigo-500/15 hover:border-indigo-500/30'
                                        : detail.status === 'Failed'
                                          ? 'bg-rose-500/[0.02] border-rose-500/10 hover:border-rose-500/20'
                                          : detail.isRetake
                                            ? 'bg-amber-500/[0.01] border-amber-500/10 hover:border-amber-500/25'
                                            : detail.status === 'Locked'
                                              ? 'bg-white/[0.01] border-white/5 opacity-60'
                                              : 'bg-slate-900/40 border-white/5 hover:border-indigo-500/20'
                                  }`}
                                >
                                  {/* Subject details */}
                                  <div className="space-y-1.5 text-left max-w-md">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <span className={`font-mono text-[10px] font-bold px-1.5 py-0.5 rounded border ${
                                        detail.status === 'Completed'
                                          ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                                          : detail.status === 'Enrolled'
                                            ? 'bg-indigo-500/10 text-indigo-400 border-indigo-500/20'
                                            : detail.status === 'Failed'
                                              ? 'bg-rose-500/10 text-rose-400 border-rose-500/20'
                                              : 'bg-white/5 text-slate-400 border-white/5'
                                      }`}>
                                        {course.course_code}
                                      </span>
                                      
                                      {/* Major vs Minor Subject Badge */}
                                      <span className={`inline-flex items-center px-2 py-0.5 rounded text-[9px] font-extrabold uppercase tracking-wider border ${
                                        course.is_minor
                                          ? 'bg-amber-500/10 border-amber-500/20 text-amber-400'
                                          : 'bg-indigo-500/10 border-indigo-500/20 text-indigo-400'
                                      }`}>
                                        {course.is_minor ? 'Minor' : 'Major'}
                                      </span>

                                      <span className="text-[10px] text-slate-500 font-medium">{course.credits} Credits</span>
                                      
                                      {/* Render Status Badge */}
                                      {detail.status === 'Completed' && (
                                        <span className="inline-flex items-center gap-1 text-[9px] px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-400 font-bold border border-emerald-500/20 uppercase tracking-wider">
                                          <svg className="w-2.5 h-2.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="3">
                                            <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                                          </svg>
                                          Completed
                                        </span>
                                      )}
                                      
                                      {detail.status === 'Enrolled' && (
                                        <span className="inline-flex items-center gap-1 text-[9px] px-2 py-0.5 rounded bg-indigo-500/15 text-indigo-400 font-bold border border-indigo-500/20 uppercase tracking-wider">
                                          <span className="w-1 h-1 bg-indigo-400 rounded-full animate-ping"></span>
                                          Enrolled
                                        </span>
                                      )}

                                      {detail.status === 'Failed' && (
                                        <span className="inline-flex items-center gap-1 text-[9px] px-2 py-0.5 rounded bg-rose-500/15 text-rose-400 font-bold border border-rose-500/20 uppercase tracking-wider">
                                          Failed
                                        </span>
                                      )}

                                      {detail.isRetake && (
                                        <span className="inline-flex items-center gap-1 text-[9px] px-2 py-0.5 rounded bg-amber-500/15 text-amber-400 font-bold border border-amber-500/20 uppercase tracking-wider">
                                          Retake Eligible
                                        </span>
                                      )}

                                      {detail.status === 'Locked' && (
                                        <span className="inline-flex items-center gap-1 text-[9px] px-2 py-0.5 rounded bg-amber-500/10 text-amber-500/70 font-semibold border border-amber-500/10 uppercase tracking-wider">
                                          <svg className="w-2.5 h-2.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
                                            <path strokeLinecap="round" strokeLinejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                                          </svg>
                                          Locked
                                        </span>
                                      )}
                                    </div>
                                    
                                    <h4 className="font-semibold text-white text-sm">{course.course_name}</h4>
                                    
                                    {/* Prerequisites text */}
                                    {course.prerequisites && course.prerequisites.length > 0 && (
                                      <p className="text-[10px] text-slate-500 font-light flex items-center gap-1">
                                        <span className="font-semibold text-slate-400">Requires:</span>
                                        {course.prerequisites.map((pCode, idx) => (
                                          <span 
                                            key={pCode} 
                                            className={`font-mono ${
                                              student.enrollments && student.enrollments.some(e => e.course.course_code === pCode && e.status === 'Completed')
                                                ? 'text-emerald-400'
                                                : 'text-amber-500/70'
                                            }`}
                                          >
                                            {pCode}{idx < course.prerequisites.length - 1 ? ',' : ''}
                                          </span>
                                        ))}
                                      </p>
                                    )}

                                    {/* Semester Enrolled notation */}
                                    {detail.status === 'Enrolled' && detail.semester && (
                                      <p className="text-[10px] text-slate-500 font-light">
                                        Active for semester: <span className="text-slate-300 font-medium">{detail.semester}</span>
                                      </p>
                                    )}
                                  </div>

                                  {/* Actions Bar per course card */}
                                  <div className="flex items-center gap-2 md:self-center shrink-0">
                                    
                                    {/* Simulated Grading Control: ADMIN/STAFF ONLY */}
                                    {isAdminOrStaff && (detail.status === 'Enrolled' || detail.status === 'Failed' || detail.status === 'Completed' || detail.isRetake) && (
                                      <div className="flex items-center gap-1 bg-slate-900 border border-white/5 px-2 py-1 rounded-lg">
                                        <label className="text-[9px] text-slate-500 font-bold uppercase tracking-wider mr-1">Grade:</label>
                                        <select
                                          value={detail.isRetake ? 'Failed' : detail.status}
                                          disabled={submitting}
                                          onChange={(e) => handleGradeStatus(detail.enrollmentId || detail.previousFailedEnrollmentId, e.target.value)}
                                          className="bg-transparent text-white text-[11px] font-semibold border-none focus:outline-none focus:ring-0 cursor-pointer"
                                        >
                                          <option className="bg-slate-950 text-slate-300" value="Enrolled">Enrolled</option>
                                          <option className="bg-slate-950 text-emerald-400" value="Completed">Completed</option>
                                          <option className="bg-slate-950 text-rose-400" value="Failed">Failed</option>
                                        </select>
                                      </div>
                                    )}

                                    {/* Action: Enroll in eligible course */}
                                    {detail.status === 'Eligible' && (
                                      <button
                                        onClick={() => handleEnroll(course.id, course.course_code)}
                                        disabled={submitting}
                                        className="bg-gradient-to-r from-indigo-500 to-purple-600 hover:from-indigo-600 hover:to-purple-700 text-white text-[11px] font-extrabold px-4.5 py-2.5 rounded-lg shadow shadow-indigo-500/10 hover:shadow-indigo-500/25 transition-all cursor-pointer whitespace-nowrap uppercase tracking-wider"
                                      >
                                        {detail.isRetake ? 'Retake Subject' : 'Enroll Now'}
                                      </button>
                                    )}

                                    {/* Action: Disenroll/Cancel Registration */}
                                    {detail.status === 'Enrolled' && (
                                      <button
                                        onClick={() => handleDisenroll(detail.enrollmentId, course.course_code)}
                                        disabled={submitting}
                                        className="p-2 text-slate-500 hover:text-rose-400 hover:bg-rose-400/10 rounded-lg border border-transparent hover:border-rose-500/10 transition-colors cursor-pointer"
                                        title="Cancel Registration"
                                      >
                                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                                          <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                                        </svg>
                                      </button>
                                    )}

                                    {/* Locked icon for missing prerequisites */}
                                    {detail.status === 'Locked' && (
                                      <div 
                                        className="p-2 text-slate-600 border border-dashed border-white/5 rounded-lg bg-white/[0.01]" 
                                        title={`Locked: Requires completing ${detail.missingPrereqs.join(', ')}`}
                                      >
                                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                                          <path strokeLinecap="round" strokeLinejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                                        </svg>
                                      </div>
                                    )}
                                  </div>
                                </div>
                              )
                            })}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Footer actions bar */}
        <div className="flex justify-end border-t border-white/5 pt-6 mt-6 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 bg-slate-900 hover:bg-slate-800 border border-white/5 text-slate-300 hover:text-white text-sm font-semibold rounded-xl transition-all cursor-pointer"
          >
            Close Portal
          </button>
        </div>

      </div>
    </div>
  )
}
