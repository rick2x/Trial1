from flask import Flask, request, jsonify, g
from flask_sqlalchemy import SQLAlchemy
from flask_cors import CORS
from datetime import datetime, date, timedelta
import os
import bcrypt
import jwt
from functools import wraps

app = Flask(__name__)
# Enable CORS for all origins, allowing the React frontend to communicate seamlessly
CORS(app)

app.config['SECRET_KEY'] = os.environ.get('SECRET_KEY', 'aegis-enrollment-portal-super-secret-key-1337')

# SQLite database setup
basedir = os.path.abspath(os.path.dirname(__file__))
app.config['SQLALCHEMY_DATABASE_URI'] = 'sqlite:///' + os.path.join(basedir, 'enrollment.db')
app.config['SQLALCHEMY_TRACK_MODIFICATIONS'] = False

db = SQLAlchemy(app)

# ==========================================
# DATABASE MODELS
# ==========================================

class User(db.Model):
    __tablename__ = 'users'
    id = db.Column(db.Integer, primary_key=True)
    username = db.Column(db.String(50), unique=True, nullable=False)
    password_hash = db.Column(db.String(255), nullable=False)
    role = db.Column(db.String(20), nullable=False, default='student')
    student_id = db.Column(db.Integer, db.ForeignKey('students.id', ondelete='SET NULL'), nullable=True)
    
    student = db.relationship('Student', backref=db.backref('user', uselist=False))

    def set_password(self, password):
        self.password_hash = bcrypt.hashpw(password.encode('utf-8'), bcrypt.gensalt()).decode('utf-8')

    def check_password(self, password):
        return bcrypt.checkpw(password.encode('utf-8'), self.password_hash.encode('utf-8'))

    def to_dict(self):
        return {
            'id': self.id,
            'username': self.username,
            'role': self.role,
            'student_id': self.student_id
        }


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
    """Seed the database with standard admin, staff, and student users and mock courses if empty."""
    # Seed default admin user
    if User.query.filter_by(username='admin').first() is None:
        admin_user = User(username='admin', role='admin')
        admin_user.set_password('admin123')
        db.session.add(admin_user)
        db.session.commit()
        print("Default admin user created.")

    # Seed default staff user
    if User.query.filter_by(username='staff').first() is None:
        staff_user = User(username='staff', role='staff')
        staff_user.set_password('staff123')
        db.session.add(staff_user)
        db.session.commit()
        print("Default staff user created.")

    # Seed a default student profile and user
    if User.query.filter_by(username='student').first() is None:
        # Check if there is already a student profile with email alex@aegis.com
        alex = Student.query.filter_by(email='alex@aegis.com').first()
        if alex is None:
            alex = Student(
                first_name='Alex',
                last_name='Rivera',
                email='alex@aegis.com',
                date_of_birth=date(2004, 5, 15),
                enrollment_date=date.today()
            )
            db.session.add(alex)
            db.session.commit()
            print("Default student profile created.")
            
        student_user = User(
            username='student',
            role='student',
            student_id=alex.id
        )
        student_user.set_password('student123')
        db.session.add(student_user)
        db.session.commit()
        print("Default student user created.")

    # Seed mock courses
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
# AUTHENTICATION DECORATOR & ENDPOINTS
# ==========================================

def token_required(f):
    @wraps(f)
    def decorated(*args, **kwargs):
        token = None
        if 'Authorization' in request.headers:
            auth_header = request.headers['Authorization']
            try:
                token = auth_header.split(" ")[1]
            except IndexError:
                return jsonify({
                    'error': 'Unauthorized',
                    'message': 'Token is missing or malformed'
                }), 401
        
        if not token:
            return jsonify({
                'error': 'Unauthorized',
                'message': 'Token is missing'
            }), 401
            
        try:
            data = jwt.decode(token, app.config['SECRET_KEY'], algorithms=["HS256"])
            current_user = User.query.filter_by(id=data['user_id']).first()
            if not current_user:
                return jsonify({
                    'error': 'Unauthorized',
                    'message': 'Invalid token - User does not exist'
                }), 401
            g.current_user = current_user
        except jwt.ExpiredSignatureError:
            return jsonify({
                'error': 'Unauthorized',
                'message': 'Token has expired'
            }), 401
        except jwt.InvalidTokenError:
            return jsonify({
                'error': 'Unauthorized',
                'message': 'Invalid token'
            }), 401
            
        return f(*args, **kwargs)
    return decorated


@app.route('/api/auth/register', methods=['POST'])
def register():
    data = request.json or {}
    username = data.get('username', '').strip()
    password = data.get('password', '')
    role = data.get('role', 'student').strip()
    
    if not username or not password:
        return jsonify({
            'error': 'Validation Error',
            'message': 'Username and password are required.'
        }), 400
        
    if len(password) < 6:
        return jsonify({
            'error': 'Validation Error',
            'message': 'Password must be at least 6 characters.'
        }), 400
        
    existing_user = User.query.filter_by(username=username).first()
    if existing_user:
        return jsonify({
            'error': 'Duplicate Entry',
            'message': 'Username already exists.'
        }), 400
        
    student_id = None
    
    # If the role is student, create a student profile
    if role == 'student':
        first_name = data.get('first_name', '').strip()
        last_name = data.get('last_name', '').strip()
        email = data.get('email', username).strip() # fallback to username if email not explicit
        dob_str = data.get('date_of_birth', '')
        
        if not first_name or not last_name or not dob_str:
            return jsonify({
                'error': 'Validation Error',
                'message': 'For student registration; first_name, last_name, and date_of_birth are required.'
            }), 400
            
        # Email unique check
        existing_student = Student.query.filter_by(email=email).first()
        if existing_student:
            return jsonify({
                'error': 'Duplicate Entry',
                'message': f"A student with email '{email}' already exists."
            }), 400
            
        try:
            dob = datetime.strptime(dob_str, '%Y-%m-%d').date()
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
            first_name=first_name,
            last_name=last_name,
            email=email,
            date_of_birth=dob,
            enrollment_date=date.today()
        )
        db.session.add(new_student)
        db.session.commit()
        student_id = new_student.id
        
    new_user = User(
        username=username,
        role=role,
        student_id=student_id
    )
    new_user.set_password(password)
    
    db.session.add(new_user)
    db.session.commit()
    
    token = jwt.encode({
        'user_id': new_user.id,
        'exp': datetime.utcnow() + timedelta(hours=24)
    }, app.config['SECRET_KEY'], algorithm='HS256')
    
    return jsonify({
        'message': 'User registered successfully',
        'token': token,
        'user': new_user.to_dict()
    }), 201


@app.route('/api/auth/login', methods=['POST'])
def login():
    data = request.json or {}
    username = data.get('username', '').strip()
    password = data.get('password', '')
    
    if not username or not password:
        return jsonify({
            'error': 'Validation Error',
            'message': 'Username and password are required.'
        }), 400
        
    user = User.query.filter_by(username=username).first()
    if not user or not user.check_password(password):
        return jsonify({
            'error': 'Unauthorized',
            'message': 'Invalid username or password.'
        }), 401
        
    token = jwt.encode({
        'user_id': user.id,
        'exp': datetime.utcnow() + timedelta(hours=24)
    }, app.config['SECRET_KEY'], algorithm='HS256')
    
    return jsonify({
        'token': token,
        'user': user.to_dict()
    })


@app.route('/api/auth/me', methods=['GET'])
@token_required
def get_me():
    return jsonify(g.current_user.to_dict())


# ==========================================
# REST API ENDPOINTS
# ==========================================

@app.route('/api/students', methods=['GET'])
@token_required
def get_students():
    """Retrieve lists of all students."""
    if g.current_user.role == 'student':
        if g.current_user.student:
            return jsonify([g.current_user.student.to_dict()])
        else:
            return jsonify([])
            
    students = Student.query.all()
    return jsonify([student.to_dict() for student in students])


@app.route('/api/students/<int:id>', methods=['GET'])
@token_required
def get_student_details(id):
    """Retrieve detailed profile of a single student along with their registered courses."""
    if g.current_user.role == 'student' and g.current_user.student_id != id:
        return jsonify({
            'error': 'Forbidden',
            'message': 'Access denied. You can only view your own student profile.'
        }), 403
        
    student = Student.query.get_or_404(id)
    enrollments = Enrollment.query.filter_by(student_id=id).all()
    
    student_data = student.to_dict()
    student_data['enrollments'] = [enrollment.to_dict() for enrollment in enrollments]
    return jsonify(student_data)


@app.route('/api/students', methods=['POST'])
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
@token_required
def delete_student(id):
    """Remove student profile (cascades to wipe enrollment associations)."""
    if g.current_user.role == 'student':
        return jsonify({
            'error': 'Forbidden',
            'message': 'Access denied. Only administrators or staff can delete student profiles.'
        }), 403
        
    student = Student.query.get_or_404(id)
    db.session.delete(student)
    db.session.commit()
    return jsonify({
        'message': f"Student '{student.first_name} {student.last_name}' successfully removed from the database."
    })


@app.route('/api/courses', methods=['GET'])
@token_required
def get_courses():
    """Retrieve helper list of all available courses for dropdown selectors."""
    courses = Course.query.all()
    return jsonify([course.to_dict() for course in courses])


@app.route('/api/enrollments', methods=['POST'])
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
