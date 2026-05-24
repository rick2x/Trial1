from datetime import datetime, date
from flask import Blueprint, request, jsonify, g
from backend.extensions import db
from backend.models import Student, Course, Enrollment, User
from backend.middleware.auth_middleware import token_required

students_bp = Blueprint('students', __name__)

@students_bp.route('/api/students', methods=['GET'])
@token_required
def get_students():
    """Retrieve lists of all students with optional search pagination."""
    if g.current_user.role == 'student':
        if g.current_user.student:
            return jsonify([g.current_user.student.to_dict()])
        else:
            return jsonify([])
            
    search = request.args.get('search', '').strip()
    page = request.args.get('page', type=int)
    per_page = request.args.get('per_page', 10, type=int)
    
    query = Student.query
    
    # Perform fuzzy search on first_name, last_name, and email
    if search:
        search_filter = f"%{search}%"
        query = query.filter(
            (Student.first_name.like(search_filter)) | 
            (Student.last_name.like(search_filter)) | 
            (Student.email.like(search_filter))
        )
        
    if page is not None:
        pagination = query.paginate(page=page, per_page=per_page, error_out=False)
        return jsonify({
            'data': [student.to_dict() for student in pagination.items],
            'total': pagination.total,
            'page': pagination.page,
            'per_page': pagination.per_page,
            'pages': pagination.pages
        })
        
    students = query.all()
    return jsonify([student.to_dict() for student in students])


@students_bp.route('/api/students/<int:id>', methods=['GET'])
@token_required
def get_student_details(id):
    """Retrieve detailed profile of a student, their enrolled courses, and live GPA calculations."""
    if g.current_user.role == 'student' and g.current_user.student_id != id:
        return jsonify({
            'error': 'Forbidden',
            'message': 'Access denied. You can only view your own student profile.'
        }), 403
        
    student = Student.query.get_or_404(id)
    enrollments = Enrollment.query.filter_by(student_id=id).all()
    
    # Calculate dynamic GPA and CGPA metrics
    GRADE_POINTS = {'A': 4.0, 'B': 3.0, 'C': 2.0, 'D': 1.0, 'F': 0.0}
    
    cgpa_points = 0.0
    cgpa_credits = 0
    
    semesters_data = {}
    
    for e in enrollments:
        if e.status in ['Completed', 'Failed'] and e.grade in GRADE_POINTS:
            credits = e.course.credits if e.course else 3
            points = GRADE_POINTS[e.grade]
            
            cgpa_points += credits * points
            cgpa_credits += credits
            
            sem = e.enrollment_semester
            if sem not in semesters_data:
                semesters_data[sem] = {'points': 0.0, 'credits': 0}
            semesters_data[sem]['points'] += credits * points
            semesters_data[sem]['credits'] += credits
            
    cgpa = round(cgpa_points / cgpa_credits, 2) if cgpa_credits > 0 else 0.0
    
    semester_gpas = {}
    for sem, vals in semesters_data.items():
        semester_gpas[sem] = round(vals['points'] / vals['credits'], 2) if vals['credits'] > 0 else 0.0
        
    student_data = student.to_dict()
    student_data['enrollments'] = [enrollment.to_dict() for enrollment in enrollments]
    student_data['cgpa'] = cgpa
    student_data['semester_gpas'] = semester_gpas
    return jsonify(student_data)


@students_bp.route('/api/students', methods=['POST'])
@token_required
def create_student():
    """Add a new student profile after input validation."""
    if g.current_user.role == 'student':
        return jsonify({
            'error': 'Forbidden',
            'message': 'Access denied. Only administrators or staff can create student profiles.'
        }), 403
        
    data = request.json or {}
    
    # Validation checks
    required_fields = ['first_name', 'last_name', 'email', 'enrollment_date']
    missing_fields = [f for f in required_fields if not data.get(f)]
    if missing_fields:
        return jsonify({
            'error': 'Validation Error',
            'message': f"Missing required fields: {', '.join(missing_fields)}"
        }), 400
        
    # Unique email constraint validation
    existing_student = Student.query.filter_by(email=data['email']).first()
    if existing_student:
        return jsonify({
            'error': 'Duplicate Entry',
            'message': f"A student with email '{data['email']}' already exists."
        }), 400
        
    # Date formatting validation
    dob = None
    dob_str = data.get('date_of_birth')
    try:
        if dob_str:
            dob = datetime.strptime(dob_str, '%Y-%m-%d').date()
        enroll_date = datetime.strptime(data['enrollment_date'], '%Y-%m-%d').date()
    except ValueError:
        return jsonify({
            'error': 'Date Format Error',
            'message': 'Invalid date format. Please use YYYY-MM-DD.'
        }), 400
        
    if dob and dob > date.today():
        return jsonify({
            'error': 'Validation Error',
            'message': 'Date of birth cannot be in the future.'
        }), 400
        
    new_student = Student(
        first_name=data['first_name'].strip(),
        last_name=data['last_name'].strip(),
        email=data['email'].strip(),
        date_of_birth=dob,
        enrollment_date=enroll_date,
        program_id=data.get('program_id'),
        address=data.get('address', '').strip() if data.get('address') else None,
        contact_number=data.get('contact_number', '').strip() if data.get('contact_number') else None,
        guardian_name=data.get('guardian_name', '').strip() if data.get('guardian_name') else None,
        guardian_contact=data.get('guardian_contact', '').strip() if data.get('guardian_contact') else None
    )
    
    db.session.add(new_student)
    db.session.commit()
    return jsonify(new_student.to_dict()), 201


@students_bp.route('/api/students/<int:id>', methods=['PUT'])
@token_required
def update_student(id):
    """Modify details of an existing student profile."""
    if g.current_user.role == 'student' and g.current_user.student_id != id:
        return jsonify({
            'error': 'Forbidden',
            'message': 'Access denied. You can only update your own student profile.'
        }), 403
        
    student = Student.query.get_or_404(id)
    data = request.json or {}
    
    # Validation checks
    required_fields = ['first_name', 'last_name', 'email', 'enrollment_date']
    missing_fields = [f for f in required_fields if not data.get(f)]
    if missing_fields:
        return jsonify({
            'error': 'Validation Error',
            'message': f"Missing required fields: {', '.join(missing_fields)}"
        }), 400
        
    # Email uniqueness check (excluding current student)
    existing_student = Student.query.filter_by(email=data['email']).first()
    if existing_student and existing_student.id != id:
        return jsonify({
            'error': 'Duplicate Entry',
            'message': f"A student with email '{data['email']}' already exists."
        }), 400
        
    # Date validation
    dob = student.date_of_birth
    dob_str = data.get('date_of_birth')
    try:
        if dob_str:
            dob = datetime.strptime(dob_str, '%Y-%m-%d').date()
        enroll_date = datetime.strptime(data['enrollment_date'], '%Y-%m-%d').date()
    except ValueError:
        return jsonify({
            'error': 'Date Format Error',
            'message': 'Invalid date format. Please use YYYY-MM-DD.'
        }), 400
        
    if dob_str and dob > date.today():
        return jsonify({
            'error': 'Validation Error',
            'message': 'Date of birth cannot be in the future.'
        }), 400
        
    old_program_id = student.program_id
    new_program_id = data.get('program_id')
    if new_program_id:
        new_program_id = int(new_program_id)
        
    student.first_name = data['first_name'].strip()
    student.last_name = data['last_name'].strip()
    student.email = data['email'].strip()
    student.date_of_birth = dob
    student.enrollment_date = enroll_date
    student.program_id = new_program_id
    
    if 'address' in data:
        student.address = data.get('address', '').strip() if data.get('address') else None
    if 'contact_number' in data:
        student.contact_number = data.get('contact_number', '').strip() if data.get('contact_number') else None
    if 'guardian_name' in data:
        student.guardian_name = data.get('guardian_name', '').strip() if data.get('guardian_name') else None
    if 'guardian_contact' in data:
        student.guardian_contact = data.get('guardian_contact', '').strip() if data.get('guardian_contact') else None
    
    # Sync updated demographics to linked User model if exists
    user = User.query.filter_by(student_id=student.id).first()
    if user:
        user.date_of_birth = student.date_of_birth
        user.address = student.address
        user.contact_number = student.contact_number
        user.guardian_name = student.guardian_name
        user.guardian_contact = student.guardian_contact
    
    # Course Shifting Crediting Engine
    if old_program_id and new_program_id and old_program_id != new_program_id:
        # Shift occurred!
        # Fetch all student's Completed enrollments under the old program
        completed_enrollments = Enrollment.query.filter_by(
            student_id=id,
            status='Completed'
        ).all()
        
        # Fetch all courses of the new program
        new_courses = Course.query.filter_by(program_id=new_program_id).all()
        
        # Equivalency mapping
        SHIFT_EQUIVALENTS = {
            'NSTP-1': 'IT-NSTP-1',
            'IT-NSTP-1': 'NSTP-1',
            'NSTP-2': 'IT-NSTP-2',
            'IT-NSTP-2': 'NSTP-2',
            'PATHFIT-1': 'IT-PATHFIT-1',
            'IT-PATHFIT-1': 'PATHFIT-1',
            'PATHFIT-2': 'IT-PATHFIT-2',
            'IT-PATHFIT-2': 'PATHFIT-2',
            'MATH-101': 'IT-MATH-101',
            'IT-MATH-101': 'MATH-101',
            'ENG-101': 'IT-ENG-101',
            'IT-ENG-101': 'ENG-101',
        }
        
        for new_course in new_courses:
            # Check if student already has a Completed enrollment for this course
            already_credited = Enrollment.query.filter_by(
                student_id=id,
                course_id=new_course.id,
                status='Completed'
            ).first()
            if already_credited:
                continue
                
            # Look for equivalent completed enrollment from the old program
            is_equivalent = False
            for old_enroll in completed_enrollments:
                old_code = old_enroll.course.course_code
                if (old_code == new_course.course_code or
                    SHIFT_EQUIVALENTS.get(old_code) == new_course.course_code or
                    old_enroll.course.course_name.lower().strip() == new_course.course_name.lower().strip()):
                    is_equivalent = True
                    break
            
            if is_equivalent:
                # Create credited enrollment
                credited_enroll = Enrollment(
                    student_id=id,
                    course_id=new_course.id,
                    status='Completed',
                    enrollment_semester='Credited'
                )
                db.session.add(credited_enroll)
                
    db.session.commit()
    return jsonify(student.to_dict())


@students_bp.route('/api/students/<int:id>', methods=['DELETE'])
@token_required
def delete_student(id):
    """Remove student profile (cascades to wipe enrollment associations)."""
    if g.current_user.role != 'admin':
        return jsonify({
            'error': 'Forbidden',
            'message': 'Access denied. Only administrators can delete student profiles.'
        }), 403
        
    student = Student.query.get_or_404(id)
    db.session.delete(student)
    db.session.commit()
    return jsonify({
        'message': f"Student '{student.first_name} {student.last_name}' successfully removed from the database."
    })
