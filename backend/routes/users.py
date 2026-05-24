from datetime import datetime, date
from flask import Blueprint, request, jsonify, g
from backend.extensions import db
from backend.models import User, Student
from backend.middleware.auth_middleware import token_required


users_bp = Blueprint('users', __name__)

@users_bp.route('/api/users', methods=['GET'])
@token_required
def get_users():
    """Retrieve lists of all user credentials with search and pagination (admin only)."""
    if g.current_user.role != 'admin':
        return jsonify({
            'error': 'Forbidden',
            'message': 'Access denied. Only administrators can view user credentials.'
        }), 403
        
    search = request.args.get('search', '').strip()
    page = request.args.get('page', type=int)
    per_page = request.args.get('per_page', 10, type=int)
    
    query = User.query
    
    # Perform fuzzy search on username, role, or linked student first/last name
    if search:
        search_filter = f"%{search}%"
        query = query.outerjoin(Student, User.student_id == Student.id).filter(
            (User.username.like(search_filter)) |
            (User.role.like(search_filter)) |
            (Student.first_name.like(search_filter)) |
            (Student.last_name.like(search_filter))
        )
        
    if page is not None:
        pagination = query.paginate(page=page, per_page=per_page, error_out=False)
        res_list = []
        for user in pagination.items:
            u_dict = user.to_dict()
            if user.student:
                u_dict['student_name'] = f"{user.student.first_name} {user.student.last_name}"
            else:
                u_dict['student_name'] = None
            res_list.append(u_dict)
            
        return jsonify({
            'data': res_list,
            'total': pagination.total,
            'page': pagination.page,
            'per_page': pagination.per_page,
            'pages': pagination.pages
        })
        
    users = query.all()
    res_list = []
    for user in users:
        u_dict = user.to_dict()
        if user.student:
            u_dict['student_name'] = f"{user.student.first_name} {user.student.last_name}"
        else:
            u_dict['student_name'] = None
        res_list.append(u_dict)
    return jsonify(res_list)


@users_bp.route('/api/users', methods=['POST'])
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
    
    # Profile details
    dob_str = data.get('date_of_birth', '')
    contact_number = data.get('contact_number', '').strip() or None
    address = data.get('address', '').strip() or None
    guardian_name = data.get('guardian_name', '').strip() or None
    guardian_contact = data.get('guardian_contact', '').strip() or None
    
    dob = None
    if dob_str:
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
            
    if student_id and role == 'student':
        student = Student.query.get(student_id)
        if student:
            if not dob:
                dob = student.date_of_birth
            if not contact_number:
                contact_number = student.contact_number
            if not address:
                address = student.address
            if not guardian_name:
                guardian_name = student.guardian_name
            if not guardian_contact:
                guardian_contact = student.guardian_contact
            
            # Keep both in lockstep
            student.date_of_birth = dob
            student.contact_number = contact_number
            student.address = address
            student.guardian_name = guardian_name
            student.guardian_contact = guardian_contact

    new_user = User(
        username=username,
        role=role,
        is_suspended=is_suspended,
        student_id=student_id if role == 'student' else None,
        date_of_birth=dob,
        contact_number=contact_number,
        address=address,
        guardian_name=guardian_name if role == 'student' else None,
        guardian_contact=guardian_contact if role == 'student' else None
    )
    new_user.set_password(password)
    
    db.session.add(new_user)
    db.session.commit()
    
    return jsonify(new_user.to_dict()), 201


@users_bp.route('/api/users/<int:user_id>', methods=['PUT'])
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

    # Profile details updates
    dob_str = data.get('date_of_birth', '')
    contact_number = data.get('contact_number', '')
    address = data.get('address', '')
    guardian_name = data.get('guardian_name', '')
    guardian_contact = data.get('guardian_contact', '')
    
    dob = None
    if dob_str:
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

    user.username = username
    user.role = role
    user.is_suspended = is_suspended
    user.student_id = student_id if role == 'student' else None
    
    # Save profile fields
    user.date_of_birth = dob
    user.contact_number = contact_number.strip() if contact_number else None
    user.address = address.strip() if address else None
    
    if role == 'student':
        user.guardian_name = guardian_name.strip() if guardian_name else None
        user.guardian_contact = guardian_contact.strip() if guardian_contact else None
    else:
        user.guardian_name = None
        user.guardian_contact = None

    # Sync updated demographics to linked Student model if exists
    if user.student_id:
        student = Student.query.get(user.student_id)
        if student:
            student.date_of_birth = user.date_of_birth
            student.address = user.address
            student.contact_number = user.contact_number
            student.guardian_name = user.guardian_name
            student.guardian_contact = user.guardian_contact
            
    if password:
        if len(password) < 6:
            return jsonify({
                'error': 'Validation Error',
                'message': 'Password must be at least 6 characters.'
            }), 400
        user.set_password(password)
        
    db.session.commit()
    return jsonify(user.to_dict())


@users_bp.route('/api/users/<int:user_id>', methods=['DELETE'])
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
