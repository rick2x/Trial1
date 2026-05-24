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
  const [viewMode, setViewMode] = useState('list')
  
  // Selection states
  const [selectedSemester, setSelectedSemester] = useState('Fall 2026')
  const semesters = ['Fall 2026', 'Spring 2027', 'Summer 2027', 'Fall 2027']
  const [reenrollOpenId, setReenrollOpenId] = useState(null)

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
  const handleEnroll = async (courseId, courseCode, customSemester = null) => {
    const targetSemester = customSemester || selectedSemester
    setSubmitting(true)
    setApiError('')
    try {
      await axios.post('/api/enrollments', {
        student_id: studentId,
        course_id: courseId,
        enrollment_semester: targetSemester
      })
      
      showToast(`Enrolled in ${courseCode} successfully for ${targetSemester}.`)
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

  // Evaluate course status based on student's academic history and currently selected semester
  const getCourseStatus = (course) => {
    if (!student || !student.enrollments) return { status: 'Eligible' }
    
    // 1. Check if student has already completed this course (any semester)
    const completedEnroll = student.enrollments.find(e => e.course_id === course.id && e.status === 'Completed')
    if (completedEnroll) {
      return { 
        status: 'Completed', 
        enrollmentId: completedEnroll.id, 
        semester: completedEnroll.enrollment_semester 
      }
    }
    
    // 2. Check if student is actively enrolled in this course (any semester)
    const enrolledEnroll = student.enrollments.find(e => e.course_id === course.id && e.status === 'Enrolled')
    if (enrolledEnroll) {
      return { 
        status: 'Enrolled', 
        enrollmentId: enrolledEnroll.id, 
        semester: enrolledEnroll.enrollment_semester 
      }
    }
    
    // 3. Check if there is an enrollment in the currently selected semester (e.g. Failed)
    const semesterEnroll = student.enrollments.find(
      e => e.course_id === course.id && e.enrollment_semester === selectedSemester
    )
    if (semesterEnroll) {
      return {
        status: semesterEnroll.status, // will be 'Failed'
        enrollmentId: semesterEnroll.id,
        semester: semesterEnroll.enrollment_semester
      }
    }
    
    const failedEnroll = student.enrollments.find(e => e.course_id === course.id && e.status === 'Failed')
    
    // 4. Evaluate prerequisites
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
    
    // 5. If they failed it in a different semester, they are eligible to retake it in the selected semester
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

  // Flowchart Canvas Layout Constants
  const cardWidth = 220
  const cardHeight = 115
  const horizGap = 100
  const vertGap = 20
  const paddingLeft = 40
  const paddingTop = 50

  const columnsList = [
    { year: 'Year 1', semester: 'Semester 1' },
    { year: 'Year 1', semester: 'Semester 2' },
    { year: 'Year 2', semester: 'Semester 1' },
    { year: 'Year 2', semester: 'Semester 2' },
    { year: 'Year 3', semester: 'Semester 1' },
    { year: 'Year 3', semester: 'Semester 2' },
    { year: 'Year 4', semester: 'Semester 1' },
    { year: 'Year 4', semester: 'Semester 2' },
  ]

  // Flatten curriculum and assign coordinates
  const courseMap = {}
  if (curriculum) {
    columnsList.forEach((col, colIdx) => {
      const semCourses = curriculum[col.year]?.[col.semester] || []
      semCourses.forEach((course, rowIdx) => {
        const x = colIdx * (cardWidth + horizGap) + paddingLeft
        const y = rowIdx * (cardHeight + vertGap) + paddingTop
        const detail = getCourseStatus(course)
        courseMap[course.course_code] = {
          x,
          y,
          course,
          detail,
          colIdx,
          rowIdx
        }
      })
    })
  }

  // Pre-calculate connections
  const connections = []
  if (curriculum) {
    Object.values(courseMap).forEach((node) => {
      const { course, x: endX, y: nodeY, detail } = node
      const endY = nodeY + cardHeight / 2
      
      if (course.prerequisites && course.prerequisites.length > 0) {
        course.prerequisites.forEach((prereqCode) => {
          const parentNode = courseMap[prereqCode]
          if (parentNode) {
            const startX = parentNode.x + cardWidth
            const startY = parentNode.y + cardHeight / 2
            
            let color = '#27272a' // Gray default
            let strokeDash = 'none'
            
            const parentStatus = parentNode.detail.status
            const childStatus = detail.status
            
            if (parentStatus === 'Completed') {
              color = '#10b981' // Emerald
            } else if (parentStatus === 'Enrolled') {
              color = '#3b82f6' // Blue
              strokeDash = '4 4' // Dashed for active prerequisites
            } else if (childStatus === 'Locked') {
              color = '#ef4444' // Red/Amber active prerequisite locks
            }
            
            connections.push({
              id: `${prereqCode}-${course.course_code}`,
              startX,
              startY,
              endX,
              endY,
              color,
              strokeDash,
              prereqCode,
              courseCode: course.course_code
            })
          }
        })
      }
    })
  }

  const maxCourses = curriculum
    ? Math.max(...columnsList.map(col => (curriculum[col.year]?.[col.semester] || []).length), 1)
    : 1
  const canvasHeight = maxCourses * (cardHeight + vertGap) + paddingTop + 40

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div 
        className="absolute inset-0 bg-black/80 backdrop-blur-sm transition-opacity duration-300"
        onClick={onClose}
      />
      
      {/* Modal Dialog */}
      <div className="relative glass w-full max-w-4xl max-h-[90vh] rounded-lg p-5 md:p-6 transform transition-all duration-300 flex flex-col overflow-hidden border border-zinc-800 bg-black text-zinc-300 font-mono text-xs">
        
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-zinc-900 pb-3 shrink-0">
          <div>
            <h2 className="text-zinc-100 text-sm font-bold uppercase tracking-wider">
              // academic_record_management
            </h2>
            {student && (
              <p className="text-zinc-500 text-[10px] mt-1 font-bold uppercase tracking-wider">
                student: <span className="text-zinc-300">{student.first_name} {student.last_name}</span>
                {student.program && (
                  <span className="ml-2 tag-dev bg-purple-950/20 border border-purple-900/40 text-purple-400 uppercase">
                    {student.program.code}
                  </span>
                )}
              </p>
            )}
          </div>
          <button 
            onClick={onClose}
            className="p-1 hover:bg-zinc-900 text-zinc-500 hover:text-zinc-300 rounded transition-colors cursor-pointer"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* API Error Notification */}
        {apiError && (
          <div className="mt-4 flex gap-2.5 bg-red-950/20 border border-red-900/40 text-red-400 px-3 py-2.5 rounded text-xs shrink-0 animate-pulse">
            <svg className="w-4 h-4 text-red-500 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
            <p>{apiError}</p>
          </div>
        )}

        {/* Loading State */}
        {loading ? (
          <div className="py-20 flex flex-col items-center justify-center text-zinc-500 grow font-mono text-xs">
            <div className="w-6 h-6 rounded-full border border-zinc-800 border-t-zinc-300 animate-spin mb-3"></div>
            <p className="tracking-widest uppercase">FETCHING_ACADEMIC_RECORDS...</p>
          </div>
        ) : (
          <div className="grow overflow-y-auto mt-4 pr-1 space-y-5">
            
            {/* STATE A: STUDENT HAS NO MAJOR LINKED */}
            {!student.program_id ? (
              <div className="text-center space-y-5 py-4 font-mono text-xs">
                <div className="max-w-md mx-auto">
                  <h3 className="text-zinc-200 font-bold uppercase tracking-wider">// select_major_degree_path</h3>
                  <p className="text-zinc-500 mt-2">
                    To enroll in subjects, please select and initialize your Bachelor of Science program. This sets up your categorized semester curriculum and prerequisite matrix.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 max-w-2xl mx-auto pt-2">
                  {programs.map((prog) => {
                    const isCS = prog.code === 'BSCS'
                    return (
                      <div 
                        key={prog.id}
                        className="glass border border-zinc-800 p-5 rounded-lg flex flex-col text-left hover:border-zinc-500 transition-all duration-150 bg-zinc-950 text-xs"
                      >
                        <span className={`inline-flex items-center w-fit px-2 py-0.5 rounded text-[10px] font-bold border mb-3 ${
                          isCS 
                            ? 'bg-blue-950/20 border-blue-900/30 text-blue-400' 
                            : 'bg-emerald-950/20 border-emerald-900/30 text-emerald-400'
                        }`}>
                          {prog.code}
                        </span>
                        <h4 className="font-bold text-zinc-200 mb-1.5 uppercase">{prog.name}</h4>
                        <p className="text-zinc-500 text-[11px] mb-4 grow">
                          {isCS 
                            ? 'Specialized study focusing on algorithms, theoretical computation, hardware-software abstraction, system design, and AI models.' 
                            : 'Focuses on building robust database engines, mobile apps, secure systems networking, web administration, and capstone solution deployments.'}
                        </p>
                        
                        <div className="space-y-1.5 mb-5">
                          <p className="text-[9px] text-zinc-600 font-bold uppercase tracking-wider">// sample_modules</p>
                          <div className="flex flex-wrap gap-1">
                            {(isCS 
                              ? ['Discrete Math', 'Algorithms', 'AI Models', 'Soft Eng'] 
                              : ['Database Mgmt', 'NetSec Basics', 'Web Systems', 'Sys Integration']
                            ).map(sub => (
                              <span key={sub} className="text-[9px] bg-black border border-zinc-900 text-zinc-400 px-1.5 py-0.2 rounded">
                                {sub}
                              </span>
                            ))}
                          </div>
                        </div>

                        <button
                          disabled={submitting}
                          onClick={() => handleSelectProgram(prog.id, prog.name)}
                          className="w-full flex items-center justify-center bg-zinc-100 hover:bg-zinc-200 text-black text-[10px] font-bold py-2 rounded transition-all cursor-pointer uppercase font-mono"
                        >
                          CONFIRM_DEGREE_PATH
                        </button>
                      </div>
                    )
                  })}
                </div>
              </div>
            ) : (
              
              /* STATE B: STUDENT HAS LINKED PROGRAM */
              <div className="space-y-5">
                
                {/* View Mode & Term Selection Selector Bar */}
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 p-3 bg-zinc-950 border border-zinc-900 rounded font-mono text-xs">
                  <div className="flex items-center gap-3">
                    <span className="text-zinc-500 font-bold uppercase tracking-wider text-[10px]">view_mode:</span>
                    <div className="flex p-0.5 bg-black rounded border border-zinc-900 font-mono text-xs">
                      <button
                        type="button"
                        onClick={() => setViewMode('list')}
                        className={`px-3 py-1 rounded transition-all cursor-pointer font-bold ${
                          viewMode === 'list'
                            ? 'bg-zinc-900 text-white border border-zinc-800'
                            : 'text-zinc-500 hover:text-zinc-300'
                        }`}
                      >
                        LIST_VIEW
                      </button>
                      <button
                        type="button"
                        onClick={() => setViewMode('flowchart')}
                        className={`px-3 py-1 rounded transition-all cursor-pointer font-bold ${
                          viewMode === 'flowchart'
                            ? 'bg-zinc-900 text-white border border-zinc-800'
                            : 'text-zinc-500 hover:text-zinc-300'
                        }`}
                      >
                        PREREQ_FLOWCHART
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="text-zinc-500 font-bold uppercase tracking-wider text-[10px]">term_selection:</span>
                    <select
                      value={selectedSemester}
                      onChange={(e) => setSelectedSemester(e.target.value)}
                      className="bg-black text-zinc-300 text-xs px-2.5 py-1 rounded border border-zinc-800 focus:border-zinc-500 focus:outline-none transition-all cursor-pointer font-mono"
                    >
                      {semesters.map((sem) => (
                        <option key={sem} value={sem}>{sem}</option>
                      ))}
                    </select>
                  </div>
                </div>

                {viewMode === 'list' ? (
                  <div className="space-y-5">
                    {/* Tab Selectors */}
                    <div className="flex p-1 bg-black rounded border border-zinc-900 w-fit font-mono text-xs">
                      {['Year 1', 'Year 2', 'Year 3', 'Year 4'].map((year) => (
                        <button
                          key={year}
                          onClick={() => setSelectedYearTab(year)}
                          className={`px-3 py-1.5 rounded transition-all cursor-pointer font-bold ${
                            selectedYearTab === year
                              ? 'bg-zinc-900 text-white border border-zinc-800'
                              : 'text-zinc-500 hover:text-zinc-300'
                          }`}
                        >
                          {year.toUpperCase()}
                        </button>
                      ))}
                    </div>

                    {/* Grid showing Curriculum for the Active Year */}
                    {curriculum && curriculum[selectedYearTab] && (
                      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
                        {['Semester 1', 'Semester 2'].map((semKey) => {
                          const semCourses = curriculum[selectedYearTab][semKey] || []
                          return (
                            <div key={semKey} className="glass border border-zinc-900 rounded p-4 space-y-3.5 bg-black">
                              <div className="flex items-center justify-between border-b border-zinc-900 pb-2">
                                <h3 className="font-mono text-xs font-bold text-zinc-300 uppercase tracking-wider flex items-center gap-1.5">
                                  <span className="w-1.5 h-1.5 rounded-full bg-blue-500"></span>
                                  {selectedYearTab} - {semKey}
                                </h3>
                                <span className="text-[9px] text-zinc-500 font-bold bg-zinc-950 border border-zinc-900 px-2 py-0.5 rounded uppercase">
                                  {semCourses.length} Modules
                                </span>
                              </div>

                              <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
                                {semCourses.map((course) => {
                                  const detail = getCourseStatus(course)
                                  return (
                                    <div 
                                      key={course.id}
                                      className={`relative border p-4 rounded-lg flex flex-col justify-between gap-3.5 transition-all font-mono text-xs text-left ${
                                        detail.status === 'Completed'
                                          ? 'bg-zinc-950 border-emerald-900/40'
                                          : detail.status === 'Enrolled'
                                            ? 'bg-zinc-950 border-blue-900/40'
                                            : detail.status === 'Failed'
                                              ? 'bg-zinc-950 border-red-900/40'
                                              : detail.isRetake
                                                ? 'bg-zinc-950 border-amber-900/40'
                                                : detail.status === 'Locked'
                                                  ? 'bg-zinc-950/30 border-zinc-900/60 opacity-50'
                                                  : 'bg-zinc-950 border-zinc-900 hover:border-zinc-700'
                                      }`}
                                    >
                                      {/* Header Row */}
                                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-900 pb-2">
                                        <div className="flex flex-wrap items-center gap-1.5">
                                          <span className={`font-mono text-[9px] font-bold px-1.5 py-0.2 rounded border ${
                                            detail.status === 'Completed'
                                              ? 'bg-emerald-950/20 text-emerald-400 border-emerald-900/30'
                                              : detail.status === 'Enrolled'
                                                ? 'bg-blue-950/20 text-blue-400 border-blue-900/30'
                                                : detail.status === 'Failed'
                                                  ? 'bg-red-950/20 text-red-400 border-red-900/30'
                                                  : 'bg-black text-zinc-500 border-zinc-900'
                                          }`}>
                                            {course.course_code}
                                          </span>
                                          
                                          <span className="tag-dev bg-zinc-900 border border-zinc-800 text-zinc-400 font-bold uppercase text-[9px]">
                                            {course.is_minor ? 'Minor' : 'Major'}
                                          </span>

                                          <span className="text-[10px] text-zinc-500 font-semibold">{course.credits} Cr</span>
                                        </div>

                                        <div>
                                          {detail.status === 'Completed' && (
                                            <span className="inline-flex items-center gap-1 text-[9px] px-1.5 py-0.2 rounded bg-emerald-950/20 text-emerald-400 font-bold border border-emerald-900/30 uppercase tracking-wider">
                                              Completed
                                            </span>
                                          )}
                                          
                                          {detail.status === 'Enrolled' && (
                                            <span className="inline-flex items-center gap-1 text-[9px] px-1.5 py-0.2 rounded bg-blue-950/20 text-blue-400 font-bold border border-blue-900/30 uppercase tracking-wider animate-pulse">
                                              Enrolled
                                            </span>
                                          )}

                                          {detail.status === 'Failed' && (
                                            <span className="inline-flex items-center gap-1 text-[9px] px-1.5 py-0.2 rounded bg-red-950/20 text-red-400 font-bold border border-red-900/30 uppercase tracking-wider">
                                              Failed
                                            </span>
                                          )}

                                          {detail.isRetake && (
                                            <span className="inline-flex items-center gap-1 text-[9px] px-1.5 py-0.2 rounded bg-amber-950/20 text-amber-400 font-bold border border-amber-900/30 uppercase tracking-wider animate-pulse">
                                              Retake Eligible
                                            </span>
                                          )}

                                          {detail.status === 'Locked' && (
                                            <span className="inline-flex items-center gap-1 text-[9px] px-1.5 py-0.2 rounded bg-zinc-950 border border-zinc-900 text-zinc-600 font-bold uppercase tracking-wider">
                                              Locked
                                            </span>
                                          )}
                                        </div>
                                      </div>

                                      {/* Body Section */}
                                      <div className="space-y-1.5 grow flex flex-col justify-center">
                                        <h4 className="font-bold text-zinc-200 text-xs uppercase leading-snug tracking-wide text-left">
                                          {course.course_name}
                                        </h4>
                                        
                                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-zinc-500 text-left">
                                          {course.prerequisites && course.prerequisites.length > 0 && (
                                            <span className="flex items-center gap-1.5">
                                              <span className="font-bold text-zinc-600 uppercase tracking-wider">Requires:</span>
                                              <span className="flex flex-wrap items-center gap-1 font-mono">
                                                {course.prerequisites.map((pCode) => (
                                                  <span 
                                                    key={pCode} 
                                                    className={`px-1 rounded bg-black border border-zinc-900 text-[9px] font-bold ${
                                                      student.enrollments && student.enrollments.some(e => e.course.course_code === pCode && e.status === 'Completed')
                                                        ? 'text-emerald-400 border-emerald-950 bg-emerald-950/10'
                                                        : 'text-amber-500/70 border-amber-950 bg-amber-950/10'
                                                    }`}
                                                  >
                                                    {pCode}
                                                  </span>
                                                ))}
                                              </span>
                                            </span>
                                          )}

                                          {detail.status === 'Enrolled' && detail.semester && (
                                            <span className="flex items-center gap-1">
                                              <span className="font-bold text-zinc-600 uppercase tracking-wider">Term:</span>
                                              <span className="text-blue-300 font-bold bg-blue-950/20 px-1 py-0.2 rounded border border-blue-900/30">{detail.semester}</span>
                                            </span>
                                          )}
                                        </div>
                                      </div>

                                      {/* Footer Action Row */}
                                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-900 pt-2.5 mt-auto">
                                        {/* Simulated Grading Control */}
                                        {isAdminOrStaff && (detail.status === 'Enrolled' || detail.status === 'Failed' || detail.status === 'Completed' || detail.isRetake) ? (
                                          <div className="flex items-center gap-1.5 bg-black border border-zinc-900 px-2 py-0.5 rounded text-zinc-400 hover:border-zinc-800 transition-colors font-mono text-[10px]">
                                            <span className="text-zinc-600 font-bold uppercase tracking-wider">Grade:</span>
                                            <select
                                              value={detail.isRetake ? 'Failed' : detail.status}
                                              disabled={submitting}
                                              onChange={(e) => handleGradeStatus(detail.enrollmentId || detail.previousFailedEnrollmentId, e.target.value)}
                                              className="bg-transparent text-zinc-200 font-bold focus:outline-none cursor-pointer border-none py-0.5 pl-0 pr-5 select-none focus:ring-0 text-[10px]"
                                            >
                                              <option className="bg-black text-zinc-300" value="Enrolled">Enrolled</option>
                                              <option className="bg-black text-emerald-400" value="Completed">Completed</option>
                                              <option className="bg-black text-red-400" value="Failed">Failed</option>
                                            </select>
                                          </div>
                                        ) : (
                                          <div />
                                        )}

                                        {/* Main Actions */}
                                        <div className="flex items-center gap-1.5 ml-auto">
                                          {detail.status === 'Eligible' && (
                                            <button
                                              onClick={() => handleEnroll(course.id, course.course_code)}
                                              disabled={submitting}
                                              className="bg-zinc-100 hover:bg-zinc-200 text-black text-[10px] font-bold px-3 py-1.5 rounded transition-all cursor-pointer whitespace-nowrap uppercase tracking-wider font-mono border-none"
                                            >
                                              {detail.isRetake ? 'Retake Subject' : 'Enroll Now'}
                                            </button>
                                          )}

                                          {detail.status === 'Failed' && (
                                            <div className="flex flex-wrap items-center gap-1.5 justify-end">
                                              {reenrollOpenId === course.id ? (
                                                <div className="flex flex-wrap items-center gap-1 bg-zinc-950 border border-zinc-900 p-1 rounded font-mono text-[9px] uppercase tracking-wider text-zinc-400">
                                                  <span className="text-zinc-600 font-bold px-1.5">Term:</span>
                                                  {semesters
                                                    .filter(sem => !student.enrollments.some(e => e.course_id === course.id && e.enrollment_semester === sem))
                                                    .map((sem) => (
                                                      <button
                                                        key={sem}
                                                        type="button"
                                                        onClick={() => {
                                                          handleEnroll(course.id, course.course_code, sem)
                                                          setReenrollOpenId(null)
                                                        }}
                                                        className="bg-black hover:bg-zinc-900 hover:text-white border border-zinc-800 text-zinc-300 text-[9px] font-bold px-2 py-1 rounded transition-colors cursor-pointer"
                                                      >
                                                        {sem}
                                                      </button>
                                                    ))
                                                  }
                                                  <button
                                                    type="button"
                                                    onClick={() => setReenrollOpenId(null)}
                                                    className="text-zinc-500 hover:text-zinc-300 font-bold px-1 text-[9px] border-none bg-transparent cursor-pointer ml-1"
                                                    title="Cancel"
                                                  >
                                                    [X]
                                                  </button>
                                                </div>
                                              ) : (
                                                <button
                                                  type="button"
                                                  onClick={() => setReenrollOpenId(course.id)}
                                                  disabled={submitting}
                                                  className="bg-red-950/40 hover:bg-red-900/40 text-red-400 border border-red-900/50 text-[10px] font-bold px-3 py-1.5 rounded transition-all cursor-pointer whitespace-nowrap uppercase tracking-wider font-mono flex items-center gap-1"
                                                >
                                                  <span>Re-enroll</span>
                                                  <svg className="w-3 h-3 ml-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
                                                    <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                                                  </svg>
                                                </button>
                                              )}
                                            </div>
                                          )}

                                          {detail.status === 'Enrolled' && (
                                            <button
                                              onClick={() => handleDisenroll(detail.enrollmentId, course.course_code)}
                                              disabled={submitting}
                                              className="p-1.5 text-zinc-500 hover:text-red-400 hover:bg-red-950/20 rounded border border-zinc-900 hover:border-red-900/30 transition-all cursor-pointer"
                                              title="Cancel Registration"
                                            >
                                              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
                                                <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142.022.312a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                                              </svg>
                                            </button>
                                          )}

                                          {detail.status === 'Locked' && (
                                            <div 
                                              className="p-1.5 text-zinc-600 border border-zinc-900 rounded bg-zinc-950" 
                                              title={`Locked: Requires completing ${detail.missingPrereqs.join(', ')}`}
                                            >
                                              <svg className="w-3.5 h-3.5 text-amber-500/50 animate-pulse" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
                                                <path strokeLinecap="round" strokeLinejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                                              </svg>
                                            </div>
                                          )}
                                        </div>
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
                ) : (
                  /* FLOWCHART VIEW MODE */
                  <div className="relative border border-zinc-900 rounded bg-zinc-950/20 p-3 overflow-hidden flex flex-col">
                    {/* Flowchart instructions bar */}
                    <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center text-[10px] text-zinc-500 font-mono pb-2.5 border-b border-zinc-900/60 mb-3 gap-2">
                      <span className="flex items-center gap-1.5 flex-wrap">
                        <span className="w-2 h-2 rounded-full bg-emerald-500 shadow-[0_0_8px_#10b981]"></span> Passed
                        <span className="w-2 h-2 rounded-full bg-blue-500 ml-2 shadow-[0_0_8px_#3b82f6]"></span> Enrolled
                        <span className="w-2 h-2 rounded-full bg-red-500 ml-2 shadow-[0_0_8px_#ef4444]"></span> Prereq Lock
                        <span className="w-2 h-2 rounded-full bg-zinc-700 ml-2"></span> Locked
                      </span>
                      <span>* Drag / Scroll horizontally to navigate full curriculum map</span>
                    </div>
                    
                    <div className="overflow-auto custom-scrollbar grow max-h-[500px]" style={{ position: 'relative' }}>
                      <div 
                        style={{
                          position: 'relative',
                          width: 8 * (cardWidth + horizGap) + paddingLeft * 2,
                          height: canvasHeight,
                          backgroundColor: '#000000',
                        }}
                        className="rounded border border-zinc-900/40"
                      >
                        {/* Draw Column Headers */}
                        {columnsList.map((col, idx) => {
                          const x = idx * (cardWidth + horizGap) + paddingLeft
                          return (
                            <div
                              key={idx}
                              style={{
                                position: 'absolute',
                                left: x,
                                top: 15,
                                width: cardWidth,
                                textAlign: 'center',
                              }}
                              className="text-[9px] text-zinc-500 font-bold uppercase tracking-wider border-b border-zinc-900/60 pb-1"
                            >
                              {col.year} - {col.semester === 'Semester 1' ? 'Sem 1' : 'Sem 2'}
                            </div>
                          )
                        })}

                        {/* Draw SVG Prerequisite Connections */}
                        <svg 
                          className="absolute inset-0 pointer-events-none" 
                          width={8 * (cardWidth + horizGap) + paddingLeft * 2} 
                          height={canvasHeight}
                          style={{ minWidth: '100%', minHeight: '100%' }}
                        >
                          <defs>
                            <marker id="arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                              <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="#27272a" />
                            </marker>
                            <marker id="arrow-completed" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                              <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="#10b981" />
                            </marker>
                            <marker id="arrow-enrolled" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                              <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="#3b82f6" />
                            </marker>
                            <marker id="arrow-locked" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                              <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="#ef4444" />
                            </marker>
                          </defs>

                          {connections.map((conn) => {
                            const controlOffset = horizGap / 2
                            const pathD = `M ${conn.startX} ${conn.startY} C ${conn.startX + controlOffset} ${conn.startY}, ${conn.endX - controlOffset} ${conn.endY}, ${conn.endX} ${conn.endY}`
                            
                            let markerId = 'arrow'
                            if (conn.color === '#10b981') markerId = 'arrow-completed'
                            else if (conn.color === '#3b82f6') markerId = 'arrow-enrolled'
                            else if (conn.color === '#ef4444') markerId = 'arrow-locked'

                            return (
                              <path
                                key={conn.id}
                                d={pathD}
                                fill="none"
                                stroke={conn.color}
                                strokeWidth="1.5"
                                strokeDasharray={conn.strokeDash}
                                markerEnd={`url(#${markerId})`}
                                className="transition-all duration-300"
                              />
                            )
                          })}
                        </svg>

                        {/* Draw Nodes */}
                        {Object.values(courseMap).map((node) => {
                          const { x, y, course, detail } = node
                          return (
                            <div
                              key={course.id}
                              id={`node-${course.course_code}`}
                              style={{
                                position: 'absolute',
                                left: x,
                                top: y,
                                width: cardWidth,
                                height: cardHeight,
                              }}
                              className={`border rounded-lg p-2.5 flex flex-col justify-between transition-all duration-150 text-left font-mono text-[10px] ${
                                detail.status === 'Completed'
                                  ? 'bg-zinc-950 border-emerald-500/40 text-zinc-300 shadow-[0_0_8px_rgba(16,185,129,0.05)]'
                                  : detail.status === 'Enrolled'
                                    ? 'bg-zinc-950 border-blue-500/40 text-zinc-300 shadow-[0_0_8px_rgba(59,130,246,0.05)]'
                                    : detail.status === 'Failed'
                                      ? 'bg-zinc-950 border-red-500/40 text-zinc-300 shadow-[0_0_8px_rgba(239,68,68,0.05)]'
                                      : detail.isRetake
                                        ? 'bg-zinc-950 border-amber-500/40 text-zinc-300 shadow-[0_0_8px_rgba(245,158,11,0.05)]'
                                        : detail.status === 'Locked'
                                          ? 'bg-zinc-950/20 border-zinc-900 text-zinc-600 opacity-60'
                                          : 'bg-zinc-950 border-zinc-800 hover:border-zinc-500 text-zinc-400'
                              }`}
                            >
                              {/* Header Row */}
                              <div className="flex items-center justify-between gap-1 border-b border-zinc-900 pb-1.5 shrink-0">
                                <div className="flex items-center gap-1">
                                  <span className={`font-mono text-[8px] font-bold px-1 py-0.2 rounded border ${
                                    detail.status === 'Completed'
                                      ? 'bg-emerald-950/20 text-emerald-400 border-emerald-900/30'
                                      : detail.status === 'Enrolled'
                                        ? 'bg-blue-950/20 text-blue-400 border-blue-900/30'
                                        : detail.status === 'Failed'
                                          ? 'bg-red-950/20 text-red-400 border-red-900/30'
                                          : 'bg-black text-zinc-500 border-zinc-900'
                                  }`}>
                                    {course.course_code}
                                  </span>
                                  <span className="text-[8px] text-zinc-500 font-bold bg-zinc-900 border border-zinc-850 px-1 py-0.2 rounded">
                                    {course.credits}Cr
                                  </span>
                                </div>
                                <div className="text-[8px] font-bold uppercase tracking-wider">
                                  {detail.status === 'Completed' && <span className="text-emerald-400">Passed</span>}
                                  {detail.status === 'Enrolled' && <span className="text-blue-400 animate-pulse">Active</span>}
                                  {detail.status === 'Failed' && <span className="text-red-400">Failed</span>}
                                  {detail.isRetake && <span className="text-amber-400 animate-pulse">Retake</span>}
                                  {detail.status === 'Locked' && <span className="text-zinc-600">Locked</span>}
                                  {detail.status === 'Eligible' && !detail.isRetake && <span className="text-zinc-500">Open</span>}
                                </div>
                              </div>

                              {/* Course Name */}
                              <div className="grow flex flex-col justify-center py-1">
                                <h4 className="font-bold text-zinc-200 text-[10px] leading-tight line-clamp-2 uppercase">
                                  {course.course_name}
                                </h4>
                              </div>

                              {/* Footer Action Row */}
                              <div className="flex items-center justify-between gap-1 border-t border-zinc-900/60 pt-1.5 mt-auto text-[9px] shrink-0">
                                {isAdminOrStaff && (detail.status === 'Enrolled' || detail.status === 'Failed' || detail.status === 'Completed' || detail.isRetake) ? (
                                  <div className="flex items-center bg-black border border-zinc-900 px-1 py-0.2 rounded text-zinc-500 hover:border-zinc-800 transition-colors font-mono text-[9px] w-16">
                                    <select
                                      value={detail.isRetake ? 'Failed' : detail.status}
                                      disabled={submitting}
                                      onChange={(e) => handleGradeStatus(detail.enrollmentId || detail.previousFailedEnrollmentId, e.target.value)}
                                      className="bg-transparent text-zinc-300 font-bold focus:outline-none cursor-pointer border-none py-0 pl-0 pr-4 select-none focus:ring-0 text-[8px] w-full"
                                    >
                                      <option className="bg-black text-zinc-350" value="Enrolled">Enroll</option>
                                      <option className="bg-black text-emerald-400" value="Completed">Pass</option>
                                      <option className="bg-black text-red-400" value="Failed">Fail</option>
                                    </select>
                                  </div>
                                ) : (
                                  <div />
                                )}

                                <div className="flex items-center gap-1 ml-auto">
                                  {detail.status === 'Eligible' && (
                                    <button
                                      onClick={() => handleEnroll(course.id, course.course_code)}
                                      disabled={submitting}
                                      className="bg-zinc-100 hover:bg-zinc-200 text-black text-[9px] font-bold px-2 py-0.8 rounded transition-all cursor-pointer whitespace-nowrap uppercase tracking-wider font-mono border-none"
                                    >
                                      {detail.isRetake ? 'Retake' : 'Enroll'}
                                    </button>
                                  )}

                                  {detail.status === 'Failed' && (
                                    <div className="flex items-center gap-1 justify-end">
                                      {reenrollOpenId === course.id ? (
                                        <div className="flex items-center gap-1 bg-zinc-950 border border-zinc-900 p-0.5 rounded font-mono text-[8px] uppercase tracking-wider text-zinc-400">
                                          {semesters
                                            .filter(sem => !student.enrollments.some(e => e.course_id === course.id && e.enrollment_semester === sem))
                                            .slice(0, 2)
                                            .map((sem) => (
                                              <button
                                                key={sem}
                                                type="button"
                                                onClick={() => {
                                                  handleEnroll(course.id, course.course_code, sem)
                                                  setReenrollOpenId(null)
                                                }}
                                                className="bg-black hover:bg-zinc-900 hover:text-white border border-zinc-800 text-zinc-350 text-[8px] font-bold px-1 py-0.5 rounded transition-colors cursor-pointer"
                                              >
                                                {sem.split(' ')[0]}
                                              </button>
                                            ))
                                          }
                                          <button
                                            type="button"
                                            onClick={() => setReenrollOpenId(null)}
                                            className="text-zinc-500 hover:text-zinc-300 font-bold px-0.5 text-[8px] border-none bg-transparent cursor-pointer"
                                          >
                                            [x]
                                          </button>
                                        </div>
                                      ) : (
                                        <button
                                          type="button"
                                          onClick={() => setReenrollOpenId(course.id)}
                                          disabled={submitting}
                                          className="bg-red-950/40 hover:bg-red-900/40 text-red-400 border border-red-900/50 text-[9px] font-bold px-2 py-0.8 rounded transition-all cursor-pointer whitespace-nowrap uppercase tracking-wider font-mono"
                                        >
                                          Re-enroll
                                        </button>
                                      )}
                                    </div>
                                  )}

                                  {detail.status === 'Enrolled' && (
                                    <button
                                      onClick={() => handleDisenroll(detail.enrollmentId, course.course_code)}
                                      disabled={submitting}
                                      className="p-1 text-zinc-500 hover:text-red-400 hover:bg-red-950/20 rounded border border-zinc-900 hover:border-red-900/30 transition-all cursor-pointer"
                                      title="Cancel Registration"
                                    >
                                      <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
                                        <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142.022.312a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                                      </svg>
                                    </button>
                                  )}

                                  {detail.status === 'Locked' && (
                                    <div 
                                      className="p-1 text-zinc-600 border border-zinc-900 rounded bg-zinc-950" 
                                      title={`Locked: Requires completing ${detail.missingPrereqs.join(', ')}`}
                                    >
                                      <svg className="w-3.5 h-3.5 text-amber-500/50 animate-pulse" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
                                        <path strokeLinecap="round" strokeLinejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                                      </svg>
                                    </div>
                                  )}
                                </div>
                              </div>
                            </div>
                          )
                        })}
                      </div>
                    </div>
                  </div>
                )}

              </div>
            )}
          </div>
        )}

        {/* Footer actions bar */}
        <div className="flex justify-end border-t border-zinc-900 pt-4 mt-4 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-zinc-950 hover:bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-white text-xs font-mono font-bold rounded transition-all cursor-pointer uppercase"
          >
            Close Portal
          </button>
        </div>

      </div>
    </div>
  )
}
