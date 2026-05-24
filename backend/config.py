import os

basedir = os.path.abspath(os.path.dirname(__file__))

class Config:
    SECRET_KEY = os.environ.get('SECRET_KEY', 'aegis-enrollment-portal-super-secret-key-1337')
    SQLALCHEMY_DATABASE_URI = 'sqlite:///' + os.path.join(basedir, 'enrollment.db')
    SQLALCHEMY_TRACK_MODIFICATIONS = False
