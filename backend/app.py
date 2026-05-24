from flask import Flask, request, jsonify
from flask_sqlalchemy import SQLAlchemy
from flask_cors import CORS
from datetime import datetime, date
import os

app = Flask(__name__)
# Enable CORS for all origins, allowing the React frontend to communicate seamlessly
CORS(app)

# SQLite database setup
basedir = os.path.abspath(os.path.dirname(__file__))
app.config['SQLALCHEMY_DATABASE_URI'] = 'sqlite:///' + os.path.join(basedir, 'enrollment.db')
app.config['SQLALCHEMY_TRACK_MODIFICATIONS'] = False

db = SQLAlchemy(app)

# ==========================================
# DATABASE MODELS
# ==========================================

class Student(db.Model):
    __tablename__ = 'students'
    id = db.Column(db.Integer, primary_key=True)
    first_name = db.Column(db.String(50), nullable=False)
    last_name = db.Column(db.String(50), nullable=False)
    email = db.Column(db.String(120), unique=True, nullable=False)
    date_of_birth = db.Column(db.Date, nullable=False)
    enrollment_date = db.Column(db.Date, nullable=False)
    
    # Configure cascading deletes: if a student is deleted, their enrollment records are also purged
    enrollments = db.relationship('Enrollment', backref='student', cascade='all, delete-orphan')

    def to_dict(self):
        return {
            'id': self.id,
            'first_name': self.first_name,
            'last_name': self.last_name,
            'email': self.email,
            'date_of_birth': self.date_of_birth.strftime('%Y-%m-%d'),
            'enrollment_date': self.enrollment_date.strftime('%Y-%m-%d')
        }


class Course(db.Model):
    __tablename__ = 'courses'
    id = db.Column(db.Integer, primary_key=True)
    course_code = db.Column(db.String(20), unique=True, nullable=False)
    course_name = db.Column(db.String(100), nullable=False)
    credits = db.Column(db.Integer, nullable=False)
    
    enrollments = db.relationship('Enrollment', backref='course', cascade='all, delete-orphan')

    def to_dict(self):
        return {
            'id': self.id,
            'course_code': self.course_code,
            'course_name': self.course_name,
            'credits': self.credits
        }


class Enrollment(db.Model):
    __tablename__ = 'enrollments'
    id = db.Column(db.Integer, primary_key=True)
    student_id = db.Column(db.Integer, db.ForeignKey('students.id'), nullable=False)
    course_id = db.Column(db.Integer, db.ForeignKey('courses.id'), nullable=False)
    enrollment_semester = db.Column(db.String(20), nullable=False)

    # Unique constraint prevents double-enrollment of a student in the same course during the same semester
    __table_args__ = (
        db.UniqueConstraint('student_id', 'course_id', 'enrollment_semester', name='_student_course_semester_uc'),
    )

    def to_dict(self):
        return {
            'id': self.id,
            'student_id': self.student_id,
            'course_id': self.course_id,
            'enrollment_semester': self.enrollment_semester,
            'course': self.course.to_dict() if self.course else None
        }

# ==========================================
# DATABASE SEEDING
# ==========================================

def seed_database():
    """Seed the database with pre-configured mock courses if the Course table is empty."""
    if Course.query.first() is None:
        default_courses = [
            Course(course_code='CS-101', course_name='Introduction to Computer Science', credits=4),
            Course(course_code='CS-201', course_name='Data Structures & Algorithms', credits=4),
            Course(course_code='CS-302', course_name='Web Development with React & Flask', credits=3),
            Course(course_code='MATH-151', course_name='Calculus I', credits=4),
            Course(course_code='PHYS-201', course_name='University Physics I', credits=4),
            Course(course_code='ENG-102', course_name='Academic Writing & Composition', credits=3),
        ]
        db.session.bulk_save_objects(default_courses)
        db.session.commit()
        print("Database initialized & seeded with standard academic courses.")

# ==========================================
# REST API ENDPOINTS
# ==========================================

@app.route('/api/students', methods=['GET'])
def get_students():
    """Retrieve lists of all students."""
    students = Student.query.all()
    return jsonify([student.to_dict() for student in students])


@app.route('/api/students/<int:id>', methods=['GET'])
def get_student_details(id):
    """Retrieve detailed profile of a single student along with their registered courses."""
    student = Student.query.get_or_404(id)
    enrollments = Enrollment.query.filter_by(student_id=id).all()
    
    student_data = student.to_dict()
    student_data['enrollments'] = [enrollment.to_dict() for enrollment in enrollments]
    return jsonify(student_data)


@app.route('/api/students', methods=['POST'])
def create_student():
    """Add a new student profile after input validation."""
    data = request.json or {}
    
    # Validation checks
    required_fields = ['first_name', 'last_name', 'email', 'date_of_birth', 'enrollment_date']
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
    try:
        dob = datetime.strptime(data['date_of_birth'], '%Y-%m-%d').date()
        enroll_date = datetime.strptime(data['enrollment_date'], '%Y-%m-%d').date()
    except ValueError:
        return jsonify({
            'error': 'Date Format Error',
            'message': 'Invalid date format. Please use YYYY-MM-DD.'
        }), 400
        
    if dob > date.today():
        return jsonify({
            'error': 'Validation Error',
            'message': 'Date of birth cannot be in the future.'
        }), 400
        
    new_student = Student(
        first_name=data['first_name'].strip(),
        last_name=data['last_name'].strip(),
        email=data['email'].strip(),
        date_of_birth=dob,
        enrollment_date=enroll_date
    )
    
    db.session.add(new_student)
    db.session.commit()
    return jsonify(new_student.to_dict()), 201


@app.route('/api/students/<int:id>', methods=['PUT'])
def update_student(id):
    """Modify details of an existing student profile."""
    student = Student.query.get_or_404(id)
    data = request.json or {}
    
    # Validation checks
    required_fields = ['first_name', 'last_name', 'email', 'date_of_birth', 'enrollment_date']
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
    try:
        dob = datetime.strptime(data['date_of_birth'], '%Y-%m-%d').date()
        enroll_date = datetime.strptime(data['enrollment_date'], '%Y-%m-%d').date()
    except ValueError:
        return jsonify({
            'error': 'Date Format Error',
            'message': 'Invalid date format. Please use YYYY-MM-DD.'
        }), 400
        
    if dob > date.today():
        return jsonify({
            'error': 'Validation Error',
            'message': 'Date of birth cannot be in the future.'
        }), 400
        
    student.first_name = data['first_name'].strip()
    student.last_name = data['last_name'].strip()
    student.email = data['email'].strip()
    student.date_of_birth = dob
    student.enrollment_date = enroll_date
    
    db.session.commit()
    return jsonify(student.to_dict())


@app.route('/api/students/<int:id>', methods=['DELETE'])
def delete_student(id):
    """Remove student profile (cascades to wipe enrollment associations)."""
    student = Student.query.get_or_404(id)
    db.session.delete(student)
    db.session.commit()
    return jsonify({
        'message': f"Student '{student.first_name} {student.last_name}' successfully removed from the database."
    })


@app.route('/api/courses', methods=['GET'])
def get_courses():
    """Retrieve helper list of all available courses for dropdown selectors."""
    courses = Course.query.all()
    return jsonify([course.to_dict() for course in courses])


@app.route('/api/enrollments', methods=['POST'])
def enroll_student():
    """Create enrollment binding for a student and course in a specific semester."""
    data = request.json or {}
    student_id = data.get('student_id')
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


@app.route('/api/enrollments/<int:id>', methods=['DELETE'])
def remove_enrollment(id):
    """Disenroll/remove a course registration association."""
    enrollment = Enrollment.query.get_or_404(id)
    db.session.delete(enrollment)
    db.session.commit()
    return jsonify({
        'message': 'Course registration has been successfully cancelled.'
    })


# ==========================================
# BOOTSTRAPPING
# ==========================================

with app.app_context():
    # Construct SQLite database tables if they do not exist
    db.create_all()
    # Populate initial course list
    seed_database()

if __name__ == '__main__':
    app.run(debug=True, host='0.0.0.0', port=5000)
