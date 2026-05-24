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


class Program(db.Model):
    __tablename__ = 'programs'
    id = db.Column(db.Integer, primary_key=True)
    code = db.Column(db.String(20), unique=True, nullable=False)
    name = db.Column(db.String(100), nullable=False)

    def to_dict(self):
        return {
            'id': self.id,
            'code': self.code,
            'name': self.name
        }


class Student(db.Model):
    __tablename__ = 'students'
    id = db.Column(db.Integer, primary_key=True)
    first_name = db.Column(db.String(50), nullable=False)
    last_name = db.Column(db.String(50), nullable=False)
    email = db.Column(db.String(120), unique=True, nullable=False)
    date_of_birth = db.Column(db.Date, nullable=False)
    enrollment_date = db.Column(db.Date, nullable=False)
    program_id = db.Column(db.Integer, db.ForeignKey('programs.id', ondelete='SET NULL'), nullable=True)
    
    address = db.Column(db.String(255), nullable=True)
    contact_number = db.Column(db.String(30), nullable=True)
    guardian_name = db.Column(db.String(100), nullable=True)
    guardian_contact = db.Column(db.String(30), nullable=True)
    
    program = db.relationship('Program', backref=db.backref('students', lazy='dynamic'))
    # Configure cascading deletes: if a student is deleted, their enrollment records are also purged
    enrollments = db.relationship('Enrollment', backref='student', cascade='all, delete-orphan')

    def to_dict(self):
        return {
            'id': self.id,
            'first_name': self.first_name,
            'last_name': self.last_name,
            'email': self.email,
            'date_of_birth': self.date_of_birth.strftime('%Y-%m-%d'),
            'enrollment_date': self.enrollment_date.strftime('%Y-%m-%d'),
            'program_id': self.program_id,
            'program': self.program.to_dict() if self.program else None,
            'address': self.address,
            'contact_number': self.contact_number,
            'guardian_name': self.guardian_name,
            'guardian_contact': self.guardian_contact
        }


# Many-to-many self-referencing relationship for course prerequisites
prerequisites = db.Table('prerequisites',
    db.Column('course_id', db.Integer, db.ForeignKey('courses.id', ondelete='CASCADE'), primary_key=True),
    db.Column('prerequisite_id', db.Integer, db.ForeignKey('courses.id', ondelete='CASCADE'), primary_key=True)
)


class Course(db.Model):
    __tablename__ = 'courses'
    id = db.Column(db.Integer, primary_key=True)
    course_code = db.Column(db.String(20), unique=True, nullable=False)
    course_name = db.Column(db.String(100), nullable=False)
    credits = db.Column(db.Integer, nullable=False)
    program_id = db.Column(db.Integer, db.ForeignKey('programs.id', ondelete='SET NULL'), nullable=True)
    year = db.Column(db.Integer, nullable=False, default=1)
    semester = db.Column(db.Integer, nullable=False, default=1)
    is_minor = db.Column(db.Boolean, nullable=False, default=False)

    program = db.relationship('Program', backref=db.backref('courses', lazy='dynamic'))
    prerequisite_courses = db.relationship(
        'Course',
        secondary=prerequisites,
        primaryjoin=(prerequisites.c.course_id == id),
        secondaryjoin=(prerequisites.c.prerequisite_id == id),
        backref=db.backref('dependent_courses', lazy='dynamic')
    )
    
    enrollments = db.relationship('Enrollment', backref='course', cascade='all, delete-orphan')

    def to_dict(self):
        return {
            'id': self.id,
            'course_code': self.course_code,
            'course_name': self.course_name,
            'credits': self.credits,
            'program_id': self.program_id,
            'year': self.year,
            'semester': self.semester,
            'is_minor': self.is_minor,
            'prerequisites': [p.course_code for p in self.prerequisite_courses]
        }


class Enrollment(db.Model):
    __tablename__ = 'enrollments'
    id = db.Column(db.Integer, primary_key=True)
    student_id = db.Column(db.Integer, db.ForeignKey('students.id'), nullable=False)
    course_id = db.Column(db.Integer, db.ForeignKey('courses.id'), nullable=False)
    enrollment_semester = db.Column(db.String(20), nullable=False)
    status = db.Column(db.String(20), nullable=False, default='Enrolled') # Enrolled, Completed, Failed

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
            'status': self.status,
            'course': self.course.to_dict() if self.course else None
        }

# ==========================================
# DATABASE SEEDING
# ==========================================

def seed_database():
    """Seed the database with standard admin, staff, and student users, programs, and curriculum if empty."""
    # Seed default programs
    bscs = Program.query.filter_by(code='BSCS').first()
    if bscs is None:
        bscs = Program(code='BSCS', name='Bachelor of Science in Computer Science')
        db.session.add(bscs)
    
    bsit = Program.query.filter_by(code='BSIT').first()
    if bsit is None:
        bsit = Program(code='BSIT', name='Bachelor of Science in Information Technology')
        db.session.add(bsit)
    
    db.session.commit()

    # Query programs to get correct IDs
    bscs = Program.query.filter_by(code='BSCS').first()
    bsit = Program.query.filter_by(code='BSIT').first()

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
                enrollment_date=date.today(),
                program_id=bscs.id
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

    # Seed mock courses and curriculums for BSCS and BSIT
    if Course.query.first() is None:
        # BSCS Courses
        bscs_courses = [
            # Year 1 Sem 1
            Course(course_code='CS-101', course_name='Introduction to Computer Science', credits=3, program_id=bscs.id, year=1, semester=1),
            Course(course_code='MATH-101', course_name='College Algebra', credits=3, program_id=bscs.id, year=1, semester=1),
            Course(course_code='ENG-101', course_name='Reading & Writing Skills', credits=3, program_id=bscs.id, year=1, semester=1),
            Course(course_code='NSTP-1', course_name='National Service Training Program I', credits=3, program_id=bscs.id, year=1, semester=1, is_minor=True),
            Course(course_code='PATHFIT-1', course_name='Movement Competency Training', credits=2, program_id=bscs.id, year=1, semester=1, is_minor=True),
            
            # Year 1 Sem 2
            Course(course_code='CS-102', course_name='Computer Programming I', credits=3, program_id=bscs.id, year=1, semester=2),
            Course(course_code='MATH-102', course_name='Calculus I', credits=3, program_id=bscs.id, year=1, semester=2),
            Course(course_code='ENG-102', course_name='Technical Writing', credits=3, program_id=bscs.id, year=1, semester=2),
            Course(course_code='NSTP-2', course_name='National Service Training Program II', credits=3, program_id=bscs.id, year=1, semester=2, is_minor=True),
            Course(course_code='PATHFIT-2', course_name='Fitness Training', credits=2, program_id=bscs.id, year=1, semester=2, is_minor=True),
            
            # Year 2 Sem 1
            Course(course_code='CS-201', course_name='Computer Programming II', credits=3, program_id=bscs.id, year=2, semester=1),
            Course(course_code='CS-203', course_name='Discrete Mathematics', credits=3, program_id=bscs.id, year=2, semester=1),
            
            # Year 2 Sem 2
            Course(course_code='CS-202', course_name='Data Structures & Algorithms', credits=3, program_id=bscs.id, year=2, semester=2),
            Course(course_code='CS-204', course_name='Database Systems', credits=3, program_id=bscs.id, year=2, semester=2),
            
            # Year 3 Sem 1
            Course(course_code='CS-301', course_name='Operating Systems', credits=3, program_id=bscs.id, year=3, semester=1),
            Course(course_code='CS-303', course_name='Software Engineering', credits=3, program_id=bscs.id, year=3, semester=1),
            
            # Year 3 Sem 2
            Course(course_code='CS-302', course_name='Web Development', credits=3, program_id=bscs.id, year=3, semester=2),
            Course(course_code='CS-304', course_name='Computer Networks', credits=3, program_id=bscs.id, year=3, semester=2),
            
            # Year 4 Sem 1
            Course(course_code='CS-401', course_name='Artificial Intelligence', credits=3, program_id=bscs.id, year=4, semester=1),
            Course(course_code='CS-403', course_name='Thesis I', credits=3, program_id=bscs.id, year=4, semester=1),
            
            # Year 4 Sem 2
            Course(course_code='CS-402', course_name='Cloud Computing', credits=3, program_id=bscs.id, year=4, semester=2),
            Course(course_code='CS-404', course_name='Thesis II', credits=3, program_id=bscs.id, year=4, semester=2),
        ]

        # BSIT Courses
        bsit_courses = [
            # Year 1 Sem 1
            Course(course_code='IT-101', course_name='Introduction to IT', credits=3, program_id=bsit.id, year=1, semester=1),
            Course(course_code='IT-MATH-101', course_name='College Algebra for IT', credits=3, program_id=bsit.id, year=1, semester=1),
            Course(course_code='IT-ENG-101', course_name='Reading & Writing Skills', credits=3, program_id=bsit.id, year=1, semester=1),
            Course(course_code='IT-NSTP-1', course_name='National Service Training Program I', credits=3, program_id=bsit.id, year=1, semester=1, is_minor=True),
            Course(course_code='IT-PATHFIT-1', course_name='Movement Competency Training', credits=2, program_id=bsit.id, year=1, semester=1, is_minor=True),
            
            # Year 1 Sem 2
            Course(course_code='IT-102', course_name='IT Programming', credits=3, program_id=bsit.id, year=1, semester=2),
            Course(course_code='IT-104', course_name='Networking Basics', credits=3, program_id=bsit.id, year=1, semester=2),
            Course(course_code='IT-NSTP-2', course_name='National Service Training Program II', credits=3, program_id=bsit.id, year=1, semester=2, is_minor=True),
            Course(course_code='IT-PATHFIT-2', course_name='Fitness Training', credits=2, program_id=bsit.id, year=1, semester=2, is_minor=True),
            
            # Year 2 Sem 1
            Course(course_code='IT-201', course_name='Systems Analysis & Design', credits=3, program_id=bsit.id, year=2, semester=1),
            Course(course_code='IT-203', course_name='Database Management', credits=3, program_id=bsit.id, year=2, semester=1),
            
            # Year 2 Sem 2
            Course(course_code='IT-202', course_name='Web Systems', credits=3, program_id=bsit.id, year=2, semester=2),
            Course(course_code='IT-204', course_name='Information Security', credits=3, program_id=bsit.id, year=2, semester=2),
            
            # Year 3 Sem 1
            Course(course_code='IT-301', course_name='Network Administration', credits=3, program_id=bsit.id, year=3, semester=1),
            Course(course_code='IT-303', course_name='System Integration', credits=3, program_id=bsit.id, year=3, semester=1),
            
            # Year 3 Sem 2
            Course(course_code='IT-302', course_name='Enterprise Systems', credits=3, program_id=bsit.id, year=3, semester=2),
            Course(course_code='IT-304', course_name='Mobile Applications', credits=3, program_id=bsit.id, year=3, semester=2),
            
            # Year 4 Sem 1
            Course(course_code='IT-401', course_name='Capstone Project I', credits=3, program_id=bsit.id, year=4, semester=1),
            Course(course_code='IT-403', course_name='IT Elective 1', credits=3, program_id=bsit.id, year=4, semester=1),
            
            # Year 4 Sem 2
            Course(course_code='IT-402', course_name='Capstone Project II', credits=3, program_id=bsit.id, year=4, semester=2),
            Course(course_code='IT-404', course_name='IT Elective 2', credits=3, program_id=bsit.id, year=4, semester=2),
        ]

        # Save all courses first
        all_courses = bscs_courses + bsit_courses
        for c in all_courses:
            db.session.add(c)
        db.session.commit()

        # Helper to query courses by code
        def get_c(code):
            return Course.query.filter_by(course_code=code).first()

        # Add BSCS Prerequisites
        # CS-102 requires CS-101
        get_c('CS-102').prerequisite_courses.append(get_c('CS-101'))
        # MATH-102 requires MATH-101
        get_c('MATH-102').prerequisite_courses.append(get_c('MATH-101'))
        # ENG-102 requires ENG-101
        get_c('ENG-102').prerequisite_courses.append(get_c('ENG-101'))
        # NSTP-2 requires NSTP-1
        get_c('NSTP-2').prerequisite_courses.append(get_c('NSTP-1'))
        # PATHFIT-2 requires PATHFIT-1
        get_c('PATHFIT-2').prerequisite_courses.append(get_c('PATHFIT-1'))
        # CS-201 requires CS-102
        get_c('CS-201').prerequisite_courses.append(get_c('CS-102'))
        # CS-203 requires MATH-101
        get_c('CS-203').prerequisite_courses.append(get_c('MATH-101'))
        # CS-202 requires CS-201
        get_c('CS-202').prerequisite_courses.append(get_c('CS-201'))
        # CS-204 requires CS-201
        get_c('CS-204').prerequisite_courses.append(get_c('CS-201'))
        # CS-301 requires CS-202
        get_c('CS-301').prerequisite_courses.append(get_c('CS-202'))
        # CS-303 requires CS-202
        get_c('CS-303').prerequisite_courses.append(get_c('CS-202'))
        # CS-302 requires CS-303
        get_c('CS-302').prerequisite_courses.append(get_c('CS-303'))
        # CS-304 requires CS-301
        get_c('CS-304').prerequisite_courses.append(get_c('CS-301'))
        # CS-401 requires CS-202 and CS-203
        get_c('CS-401').prerequisite_courses.append(get_c('CS-202'))
        get_c('CS-401').prerequisite_courses.append(get_c('CS-203'))
        # CS-403 requires CS-303
        get_c('CS-403').prerequisite_courses.append(get_c('CS-303'))
        # CS-402 requires CS-304
        get_c('CS-402').prerequisite_courses.append(get_c('CS-304'))
        # CS-404 requires CS-403
        get_c('CS-404').prerequisite_courses.append(get_c('CS-403'))

        # Add BSIT Prerequisites
        # IT-102 requires IT-101
        get_c('IT-102').prerequisite_courses.append(get_c('IT-101'))
        # IT-NSTP-2 requires IT-NSTP-1
        get_c('IT-NSTP-2').prerequisite_courses.append(get_c('IT-NSTP-1'))
        # IT-PATHFIT-2 requires IT-PATHFIT-1
        get_c('IT-PATHFIT-2').prerequisite_courses.append(get_c('IT-PATHFIT-1'))
        # IT-201 requires IT-102
        get_c('IT-201').prerequisite_courses.append(get_c('IT-102'))
        # IT-203 requires IT-102
        get_c('IT-203').prerequisite_courses.append(get_c('IT-102'))
        # IT-202 requires IT-201
        get_c('IT-202').prerequisite_courses.append(get_c('IT-201'))
        # IT-204 requires IT-104
        get_c('IT-204').prerequisite_courses.append(get_c('IT-104'))
        # IT-301 requires IT-104
        get_c('IT-301').prerequisite_courses.append(get_c('IT-104'))
        # IT-303 requires IT-203
        get_c('IT-303').prerequisite_courses.append(get_c('IT-203'))
        # IT-302 requires IT-303
        get_c('IT-302').prerequisite_courses.append(get_c('IT-303'))
        # IT-304 requires IT-202
        get_c('IT-304').prerequisite_courses.append(get_c('IT-202'))
        # IT-401 requires IT-302
        get_c('IT-401').prerequisite_courses.append(get_c('IT-302'))
        # IT-402 requires IT-401
        get_c('IT-402').prerequisite_courses.append(get_c('IT-401'))

        db.session.commit()
        print("Database initialized & seeded with standard academic courses & degree programs.")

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
    student.address = data.get('address', '').strip() if data.get('address') else None
    student.contact_number = data.get('contact_number', '').strip() if data.get('contact_number') else None
    student.guardian_name = data.get('guardian_name', '').strip() if data.get('guardian_name') else None
    student.guardian_contact = data.get('guardian_contact', '').strip() if data.get('guardian_contact') else None
    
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


@app.route('/api/programs', methods=['GET'])
@token_required
def get_programs():
    """Retrieve list of available degree programs."""
    programs = Program.query.all()
    return jsonify([p.to_dict() for p in programs])


@app.route('/api/programs/<int:program_id>/curriculum', methods=['GET'])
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


@app.route('/api/enrollments/<int:id>', methods=['PUT'])
@token_required
def update_enrollment(id):
    """Modify enrollment status (admin and staff only)."""
    if g.current_user.role not in ['admin', 'staff']:
        return jsonify({
            'error': 'Forbidden',
            'message': 'Access denied. Only administrators or staff can update enrollment grades/status.'
        }), 403
        
    enrollment = Enrollment.query.get_or_404(id)
    data = request.json or {}
    status = data.get('status')
    
    if not status or status not in ['Enrolled', 'Completed', 'Failed']:
        return jsonify({
            'error': 'Validation Error',
            'message': "Status must be 'Enrolled', 'Completed', or 'Failed'."
        }), 400
        
    enrollment.status = status
    db.session.commit()
    return jsonify(enrollment.to_dict())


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
    # Verify database schema by executing test queries, and drop/recreate if there's any mismatch
    try:
        inspector = db.inspect(db.engine)
        if 'programs' not in inspector.get_table_names() or 'courses' not in inspector.get_table_names():
            raise Exception("Programs or Courses table is missing.")
        # Perform test queries to trigger exceptions if column definitions differ
        Course.query.first()
        Student.query.first()
        Enrollment.query.first()
    except Exception as e:
        print("Database schema mismatch detected. Recreating database...", e)
        db.drop_all()
    
    # Construct SQLite database tables if they do not exist
    db.create_all()
    # Populate initial course list and programs
    seed_database()

if __name__ == '__main__':
    app.run(debug=True, host='0.0.0.0', port=5000)
