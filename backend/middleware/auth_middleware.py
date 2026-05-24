from functools import wraps
from flask import request, jsonify, g, current_app
import jwt
from backend.models import User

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
            data = jwt.decode(token, current_app.config['SECRET_KEY'], algorithms=["HS256"])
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
