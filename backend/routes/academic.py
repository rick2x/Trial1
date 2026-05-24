from flask import Blueprint, request, jsonify, g
from backend.extensions import db
from backend.models import Program, Course, Enrollment, Student
from backend.middleware.auth_middleware import token_required

academic_bp = Blueprint('academic', __name__)

@academic_bp.route('/api/programs', methods=['GET'])
@token_required
def get_programs():
    """Retrieve list of available degree programs."""
    programs = Program.query.all()
    return jsonify([p.to_dict() for p in programs])


@academic_bp.route('/api/programs/<int:program_id>/curriculum', methods=['GET'])
@token_required
def get_program_curriculum(program_id):
    """Retrieve curriculum categorized by year and semester for a program."""
    program = Program.query.get_or_404(program_id)
    courses = Course.query.filter_by(program_id=program_id).all()
    
    # Group courses by year and semester
    curriculum = {}
    for y in range(1, 5):
        curriculum[f"Year {y}"] = {
            "Semester 1": [],
            "Semester 2": []
        }
        
    for course in courses:
        y_key = f"Year {course.year}"
        s_key = f"Semester {course.semester}"
        if y_key in curriculum and s_key in curriculum[y_key]:
            curriculum[y_key][s_key].append(course.to_dict())
            
    return jsonify({
        'program': program.to_dict(),
        'curriculum': curriculum
    })


@academic_bp.route('/api/courses', methods=['GET'])
@token_required
def get_courses():
    """Retrieve helper list of all available courses for dropdown selectors."""
    courses = Course.query.all()
    return jsonify([course.to_dict() for course in courses])


@academic_bp.route('/api/enrollments', methods=['POST'])
@token_required
def enroll_student():
    """Create enrollment binding for a student and course in a specific semester."""
    data = request.json or {}
    student_id = data.get('student_id')
    
    if g.current_user.role == 'student' and g.current_user.student_id != student_id:
        return jsonify({
            'error': 'Forbidden',
            'message': 'Access denied. You can only enroll yourself in courses.'
        }), 403
        
    course_id = data.get('course_id')
    semester = data.get('enrollment_semester')
    
    if not student_id or not course_id or not semester:
        return jsonify({
            'error': 'Parameters Error',
            'message': 'student_id, course_id, and enrollment_semester are required.'
        }), 400
        
    # Verify student exists
    student = Student.query.get(student_id)
    if not student:
        return jsonify({
            'error': 'Not Found',
            'message': f"Student with ID '{student_id}' does not exist."
        }), 404
        
    # Verify course exists
    course = Course.query.get(course_id)
    if not course:
        return jsonify({
            'error': 'Not Found',
            'message': f"Course with ID '{course_id}' does not exist."
        }), 404
        
    # Check if student has already completed this course
    completed_enrollment = Enrollment.query.filter_by(
        student_id=student_id,
        course_id=course_id,
        status='Completed'
    ).first()
    if completed_enrollment:
        return jsonify({
            'error': 'Already Completed',
            'message': f"You have already successfully completed {course.course_code} ({course.course_name})."
        }), 400

    # Check if student is already actively enrolled in this course in any semester
    active_enrollment = Enrollment.query.filter_by(
        student_id=student_id,
        course_id=course_id,
        status='Enrolled'
    ).first()
    if active_enrollment:
        return jsonify({
            'error': 'Already Enrolled',
            'message': f"You are already actively enrolled in {course.course_code} ({course.course_name}) for the {active_enrollment.enrollment_semester} semester."
        }), 400

    # Prerequisite check: from 1st year 2nd semester onwards
    is_y1s2_or_above = course.year > 1 or (course.year == 1 and course.semester >= 2)
    if is_y1s2_or_above and course.prerequisite_courses:
        # Get all student's completed course IDs
        completed_enrollments = Enrollment.query.filter_by(
            student_id=student_id,
            status='Completed'
        ).all()
        completed_course_ids = {e.course_id for e in completed_enrollments}
        
        # Check if all prerequisites are in completed_course_ids
        missing_prereqs = []
        for prereq in course.prerequisite_courses:
            if prereq.id not in completed_course_ids:
                missing_prereqs.append(f"{prereq.course_code} ({prereq.course_name})")
                
        if missing_prereqs:
            return jsonify({
                'error': 'Prerequisite Requirement Unfulfilled',
                'message': f"Cannot enroll in {course.course_code}. The following prerequisite subjects must be completed first: {', '.join(missing_prereqs)}."
            }), 400

    # Unique constraint check: is the student already registered for this class this term?
    existing_enrollment = Enrollment.query.filter_by(
        student_id=student_id,
        course_id=course_id,
        enrollment_semester=semester
    ).first()
    if existing_enrollment:
        return jsonify({
            'error': 'Duplicate Enrollment',
            'message': f"{student.first_name} is already registered in {course.course_code} ({course.course_name}) for the {semester} semester."
        }), 400
        
    new_enrollment = Enrollment(
        student_id=student_id,
        course_id=course_id,
        enrollment_semester=semester.strip()
    )
    
    db.session.add(new_enrollment)
    db.session.commit()
    return jsonify(new_enrollment.to_dict()), 201


@academic_bp.route('/api/enrollments/<int:id>', methods=['PUT'])
@token_required
def update_enrollment(id):
    """Modify enrollment status and grade (admin and staff only)."""
    if g.current_user.role not in ['admin', 'staff']:
        return jsonify({
            'error': 'Forbidden',
            'message': 'Access denied. Only administrators or staff can update enrollment grades/status.'
        }), 403
        
    enrollment = Enrollment.query.get_or_404(id)
    data = request.json or {}
    status = data.get('status')
    grade = data.get('grade')
    
    if not status or status not in ['Enrolled', 'Completed', 'Failed']:
        return jsonify({
            'error': 'Validation Error',
            'message': "Status must be 'Enrolled', 'Completed', or 'Failed'."
        }), 400
        
    enrollment.status = status
    
    # Process grade assignment
    if status == 'Completed':
        enrollment.grade = (grade.strip().upper() if grade else 'A')
    elif status == 'Failed':
        enrollment.grade = 'F'
    else:
        enrollment.grade = None # Reset if back to enrolled
        
    db.session.commit()
    return jsonify(enrollment.to_dict())


@academic_bp.route('/api/enrollments/<int:id>', methods=['DELETE'])
@token_required
def remove_enrollment(id):
    """Disenroll/remove a course registration association."""
    enrollment = Enrollment.query.get_or_404(id)
    
    if g.current_user.role == 'student' and g.current_user.student_id != enrollment.student_id:
        return jsonify({
            'error': 'Forbidden',
            'message': 'Access denied. You can only cancel your own course enrollments.'
        }), 403
        
    db.session.delete(enrollment)
    db.session.commit()
    return jsonify({
        'message': 'Course registration has been successfully cancelled.'
    })
