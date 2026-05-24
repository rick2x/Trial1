from datetime import datetime, date
import bcrypt
from backend.extensions import db


# Many-to-many self-referencing relationship for course prerequisites
prerequisites = db.Table('prerequisites',
    db.Column('course_id', db.Integer, db.ForeignKey('courses.id', ondelete='CASCADE'), primary_key=True),
    db.Column('prerequisite_id', db.Integer, db.ForeignKey('courses.id', ondelete='CASCADE'), primary_key=True)
)

class User(db.Model):
    __tablename__ = 'users'
    id = db.Column(db.Integer, primary_key=True)
    username = db.Column(db.String(50), unique=True, nullable=False)
    password_hash = db.Column(db.String(255), nullable=False)
    role = db.Column(db.String(20), nullable=False, default='student')
    student_id = db.Column(db.Integer, db.ForeignKey('students.id', ondelete='SET NULL'), nullable=True)
    is_suspended = db.Column(db.Boolean, nullable=False, default=False)
    
    # Profile fields (admin, staff, student)
    date_of_birth = db.Column(db.Date, nullable=True)
    contact_number = db.Column(db.String(30), nullable=True)
    address = db.Column(db.String(255), nullable=True)
    
    # Guardian details (student role only)
    guardian_name = db.Column(db.String(100), nullable=True)
    guardian_contact = db.Column(db.String(30), nullable=True)
    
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
            'is_suspended': self.is_suspended,
            'date_of_birth': self.date_of_birth.strftime('%Y-%m-%d') if self.date_of_birth else None,
            'contact_number': self.contact_number,
            'address': self.address,
            'guardian_name': self.guardian_name,
            'guardian_contact': self.guardian_contact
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
    date_of_birth = db.Column(db.Date, nullable=True)
    enrollment_date = db.Column(db.Date, nullable=False)
    program_id = db.Column(db.Integer, db.ForeignKey('programs.id', ondelete='SET NULL'), nullable=True)
    
    address = db.Column(db.String(255), nullable=True)
    contact_number = db.Column(db.String(30), nullable=True)
    guardian_name = db.Column(db.String(100), nullable=True)
    guardian_contact = db.Column(db.String(30), nullable=True)
    
    program = db.relationship('Program', backref=db.backref('students', lazy='dynamic'))
    enrollments = db.relationship('Enrollment', backref='student', cascade='all, delete-orphan')

    def to_dict(self):
        user = self.user
        return {
            'id': self.id,
            'first_name': self.first_name,
            'last_name': self.last_name,
            'email': self.email,
            'date_of_birth': (user.date_of_birth.strftime('%Y-%m-%d') if (user and user.date_of_birth) else None) or (self.date_of_birth.strftime('%Y-%m-%d') if self.date_of_birth else None),
            'enrollment_date': self.enrollment_date.strftime('%Y-%m-%d'),
            'program_id': self.program_id,
            'program': self.program.to_dict() if self.program else None,
            'address': (user.address if user else None) or self.address,
            'contact_number': (user.contact_number if user else None) or self.contact_number,
            'guardian_name': (user.guardian_name if user else None) or self.guardian_name,
            'guardian_contact': (user.guardian_contact if user else None) or self.guardian_contact
        }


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
    grade = db.Column(db.String(2), nullable=True) # A, B, C, D, F, or None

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
            'grade': self.grade,
            'course': self.course.to_dict() if self.course else None
        }


