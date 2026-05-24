from datetime import datetime, date, timedelta
from flask import Blueprint, request, jsonify, g, current_app
import jwt
from backend.extensions import db
from backend.models import User, Student
from backend.middleware.auth_middleware import token_required

auth_bp = Blueprint('auth', __name__)

@auth_bp.route('/api/auth/register', methods=['POST'])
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
    dob = None
    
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
        student_id=student_id,
        date_of_birth=dob
    )
    new_user.set_password(password)
    
    db.session.add(new_user)
    db.session.commit()
    
    token = jwt.encode({
        'user_id': new_user.id,
        'exp': datetime.utcnow() + timedelta(hours=24)
    }, current_app.config['SECRET_KEY'], algorithm='HS256')
    
    return jsonify({
        'message': 'User registered successfully',
        'token': token,
        'user': new_user.to_dict()
    }), 201


@auth_bp.route('/api/auth/login', methods=['POST'])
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
    }, current_app.config['SECRET_KEY'], algorithm='HS256')
    
    return jsonify({
        'token': token,
        'user': user.to_dict()
    })


@auth_bp.route('/api/auth/me', methods=['GET'])
@token_required
def get_me():
    return jsonify(g.current_user.to_dict())
