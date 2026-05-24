from flask import Flask
from flask_cors import CORS
from datetime import date
from backend.config import Config
from backend.extensions import db
from backend.models import User, Student, Program, Course, Enrollment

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
        admin_user = User(
            username='admin',
            role='admin',
            date_of_birth=date(1990, 1, 1),
            contact_number='+63 900 111 2222',
            address='Admin Headquarters, Manila'
        )
        admin_user.set_password('admin123')
        db.session.add(admin_user)
        db.session.commit()
        print("Default admin user created.")

    # Seed default staff user
    if User.query.filter_by(username='staff').first() is None:
        staff_user = User(
            username='staff',
            role='staff',
            date_of_birth=date(1988, 5, 20),
            contact_number='+63 911 222 3333',
            address='Faculty Office, Manila'
        )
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
            student_id=alex.id,
            date_of_birth=date(2004, 5, 15),
            contact_number='+63 912 345 6789',
            address='123 Academic Dr, Quezon City',
            guardian_name='Maria Rivera',
            guardian_contact='+63 998 765 4321'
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
        get_c('CS-102').prerequisite_courses.append(get_c('CS-101'))
        get_c('MATH-102').prerequisite_courses.append(get_c('MATH-101'))
        get_c('ENG-102').prerequisite_courses.append(get_c('ENG-101'))
        get_c('NSTP-2').prerequisite_courses.append(get_c('NSTP-1'))
        get_c('PATHFIT-2').prerequisite_courses.append(get_c('PATHFIT-1'))
        get_c('CS-201').prerequisite_courses.append(get_c('CS-102'))
        get_c('CS-203').prerequisite_courses.append(get_c('MATH-101'))
        get_c('CS-202').prerequisite_courses.append(get_c('CS-201'))
        get_c('CS-204').prerequisite_courses.append(get_c('CS-201'))
        get_c('CS-301').prerequisite_courses.append(get_c('CS-202'))
        get_c('CS-303').prerequisite_courses.append(get_c('CS-202'))
        get_c('CS-302').prerequisite_courses.append(get_c('CS-303'))
        get_c('CS-304').prerequisite_courses.append(get_c('CS-301'))
        get_c('CS-401').prerequisite_courses.append(get_c('CS-202'))
        get_c('CS-401').prerequisite_courses.append(get_c('CS-203'))
        get_c('CS-403').prerequisite_courses.append(get_c('CS-303'))
        get_c('CS-402').prerequisite_courses.append(get_c('CS-304'))
        get_c('CS-404').prerequisite_courses.append(get_c('CS-403'))

        # Add BSIT Prerequisites
        get_c('IT-102').prerequisite_courses.append(get_c('IT-101'))
        get_c('IT-NSTP-2').prerequisite_courses.append(get_c('IT-NSTP-1'))
        get_c('IT-PATHFIT-2').prerequisite_courses.append(get_c('IT-PATHFIT-1'))
        get_c('IT-201').prerequisite_courses.append(get_c('IT-102'))
        get_c('IT-203').prerequisite_courses.append(get_c('IT-102'))
        get_c('IT-202').prerequisite_courses.append(get_c('IT-201'))
        get_c('IT-204').prerequisite_courses.append(get_c('IT-104'))
        get_c('IT-301').prerequisite_courses.append(get_c('IT-104'))
        get_c('IT-303').prerequisite_courses.append(get_c('IT-203'))
        get_c('IT-302').prerequisite_courses.append(get_c('IT-303'))
        get_c('IT-304').prerequisite_courses.append(get_c('IT-202'))
        get_c('IT-401').prerequisite_courses.append(get_c('IT-302'))
        get_c('IT-402').prerequisite_courses.append(get_c('IT-401'))

        db.session.commit()
        print("Database initialized & seeded with standard academic courses & degree programs.")

    # Seed mock completed enrollments for default student (Alex Rivera, Student ID 1)
    alex = Student.query.filter_by(email='alex@aegis.com').first()
    if alex and Enrollment.query.filter_by(student_id=alex.id).first() is None:
        cs101 = Course.query.filter_by(course_code='CS-101').first()
        math101 = Course.query.filter_by(course_code='MATH-101').first()
        eng101 = Course.query.filter_by(course_code='ENG-101').first()
        nstp1 = Course.query.filter_by(course_code='NSTP-1').first()
        pathfit1 = Course.query.filter_by(course_code='PATHFIT-1').first()
        
        if cs101 and math101 and eng101 and nstp1 and pathfit1:
            db.session.add(Enrollment(student_id=alex.id, course_id=cs101.id, status='Completed', grade='A', enrollment_semester='Fall 2026'))
            db.session.add(Enrollment(student_id=alex.id, course_id=math101.id, status='Completed', grade='B', enrollment_semester='Fall 2026'))
            db.session.add(Enrollment(student_id=alex.id, course_id=eng101.id, status='Completed', grade='A', enrollment_semester='Fall 2026'))
            db.session.add(Enrollment(student_id=alex.id, course_id=nstp1.id, status='Completed', grade='A', enrollment_semester='Fall 2026'))
            db.session.add(Enrollment(student_id=alex.id, course_id=pathfit1.id, status='Completed', grade='A', enrollment_semester='Fall 2026'))
            db.session.commit()
            print("Default student completed enrollments seeded successfully.")

# ==========================================
# APPLICATION FACTORY
# ==========================================

def create_app():
    app = Flask(__name__)
    app.config.from_object(Config)

    # Enable CORS for frontend communications
    CORS(app)

    # Bind extensions
    db.init_app(app)

    # Register decoupled blueprint routes
    from backend.routes.auth import auth_bp
    from backend.routes.students import students_bp
    from backend.routes.academic import academic_bp
    from backend.routes.users import users_bp

    app.register_blueprint(auth_bp)
    app.register_blueprint(students_bp)
    app.register_blueprint(academic_bp)
    app.register_blueprint(users_bp)

    # Non-destructive DB tables check & bootstrap initialization
    with app.app_context():
        db.create_all()
        seed_database()

    return app

app = create_app()

if __name__ == '__main__':
    app.run(debug=True, host='0.0.0.0', port=5000)
