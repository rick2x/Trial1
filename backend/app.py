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
    is_suspended = db.Column(db.Boolean, nullable=False, default=False)
    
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
            'student_id': self.student_id,
            'is_suspended': self.is_suspended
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
            if current_user.is_suspended:
                return jsonify({
                    'error': 'Forbidden',
                    'message': 'This account has been suspended. Please contact the administrator.'
                }), 403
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
        
    if user.is_suspended:
        return jsonify({
            'error': 'Forbidden',
            'message': 'This account has been suspended. Please contact the administrator.'
        }), 403
        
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
# USER CREDENTIALS MANAGEMENT ENDPOINTS (ADMIN ONLY)
# ==========================================

@app.route('/api/users', methods=['GET'])
@token_required
def get_users():
    """Retrieve lists of all user credentials (admin only)."""
    if g.current_user.role != 'admin':
        return jsonify({
            'error': 'Forbidden',
            'message': 'Access denied. Only administrators can view user credentials.'
        }), 403
        
    users = User.query.all()
    res_list = []
    for user in users:
        u_dict = user.to_dict()
        if user.student:
            u_dict['student_name'] = f"{user.student.first_name} {user.student.last_name}"
        else:
            u_dict['student_name'] = None
        res_list.append(u_dict)
    return jsonify(res_list)


@app.route('/api/users', methods=['POST'])
@token_required
def create_user():
    """Create a new user credential (admin only)."""
    if g.current_user.role != 'admin':
        return jsonify({
            'error': 'Forbidden',
            'message': 'Access denied. Only administrators can create user credentials.'
        }), 403
        
    data = request.json or {}
    username = data.get('username', '').strip()
    password = data.get('password', '')
    role = data.get('role', 'student').strip()
    is_suspended = data.get('is_suspended', False)
    student_id = data.get('student_id')
    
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
        
    if role not in ['admin', 'staff', 'student']:
        return jsonify({
            'error': 'Validation Error',
            'message': 'Invalid role.'
        }), 400
        
    existing_user = User.query.filter_by(username=username).first()
    if existing_user:
        return jsonify({
            'error': 'Duplicate Entry',
            'message': 'Username already exists.'
        }), 400
        
    if student_id:
        existing_student_user = User.query.filter_by(student_id=student_id).first()
        if existing_student_user:
            return jsonify({
                'error': 'Validation Error',
                'message': 'The selected student already has a user account linked.'
            }), 400
            
    new_user = User(
        username=username,
        role=role,
        is_suspended=is_suspended,
        student_id=student_id if role == 'student' else None
    )
    new_user.set_password(password)
    
    db.session.add(new_user)
    db.session.commit()
    
    return jsonify(new_user.to_dict()), 201


@app.route('/api/users/<int:user_id>', methods=['PUT'])
@token_required
def update_user(user_id):
    """Modify details of an existing user credential (admins can modify any; users can modify themselves)."""
    user = User.query.get_or_404(user_id)
    
    # Allow self-editing OR admin editing
    if g.current_user.role != 'admin' and g.current_user.id != user.id:
        return jsonify({
            'error': 'Forbidden',
            'message': 'Access denied. You can only modify your own user credentials.'
        }), 403
        
    data = request.json or {}
    username = data.get('username', '').strip()
    password = data.get('password', '')
    
    # Restrict settings if not admin
    if g.current_user.role != 'admin':
        role = user.role
        is_suspended = user.is_suspended
        student_id = user.student_id
    else:
        role = data.get('role', user.role).strip()
        is_suspended = data.get('is_suspended', user.is_suspended)
        student_id = data.get('student_id', user.student_id)
        
    if not username:
        return jsonify({
            'error': 'Validation Error',
            'message': 'Username is required.'
        }), 400
        
    if g.current_user.role == 'admin':
        if role not in ['admin', 'staff', 'student']:
            return jsonify({
                'error': 'Validation Error',
                'message': 'Invalid role.'
            }), 400
            
        if student_id:
            existing_student_user = User.query.filter_by(student_id=student_id).first()
            if existing_student_user and existing_student_user.id != user_id:
                return jsonify({
                    'error': 'Validation Error',
                    'message': 'The selected student already has a user account linked.'
                }), 400
                
        # Lockout protection: check if suspending last active admin
        if user.role == 'admin' and is_suspended:
            active_admins = User.query.filter_by(role='admin', is_suspended=False).count()
            if active_admins <= 1 and not user.is_suspended:
                return jsonify({
                    'error': 'Lockout Protection',
                    'message': 'Cannot suspend the only active administrator account.'
                }), 400
                
        # Lockout protection: check if changing role of last active admin
        if user.role == 'admin' and role != 'admin':
            active_admins = User.query.filter_by(role='admin', is_suspended=False).count()
            if active_admins <= 1:
                return jsonify({
                    'error': 'Lockout Protection',
                    'message': 'Cannot change the role of the only active administrator account.'
                }), 400

    existing_user = User.query.filter_by(username=username).first()
    if existing_user and existing_user.id != user_id:
        return jsonify({
            'error': 'Duplicate Entry',
            'message': 'Username already exists.'
        }), 400

    user.username = username
    user.role = role
    user.is_suspended = is_suspended
    user.student_id = student_id if role == 'student' else None
    
    if password:
        if len(password) < 6:
            return jsonify({
                'error': 'Validation Error',
                'message': 'Password must be at least 6 characters.'
            }), 400
        user.set_password(password)
        
    db.session.commit()
    return jsonify(user.to_dict())


@app.route('/api/users/<int:user_id>', methods=['DELETE'])
@token_required
def delete_user(user_id):
    """Remove user credential (admin only)."""
    if g.current_user.role != 'admin':
        return jsonify({
            'error': 'Forbidden',
            'message': 'Access denied. Only administrators can delete user credentials.'
        }), 403
        
    user = User.query.get_or_404(user_id)
    
    # Lockout protection: do not allow deleting the last active admin
    if user.role == 'admin':
        active_admins = User.query.filter_by(role='admin', is_suspended=False).count()
        if active_admins <= 1:
            return jsonify({
                'error': 'Lockout Protection',
                'message': 'Cannot delete the only active administrator account.'
            }), 400
            
    db.session.delete(user)
    db.session.commit()
    return jsonify({
        'message': f"User account '{user.username}' successfully deleted."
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
