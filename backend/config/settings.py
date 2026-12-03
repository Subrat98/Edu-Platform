import os
from pathlib import Path
from datetime import timedelta
import dj_database_url
from dotenv import load_dotenv
from corsheaders.defaults import default_headers

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")
SECRET_KEY = os.getenv('DJANGO_SECRET_KEY', 'dev-only-change-this-secret-key')
DEBUG = os.getenv('DJANGO_DEBUG', '1') == '1'
ALLOWED_HOSTS = os.getenv('DJANGO_ALLOWED_HOSTS', 'localhost,127.0.0.1').split(',')
INSTALLED_APPS = [
    'django.contrib.admin','django.contrib.auth','django.contrib.contenttypes','django.contrib.sessions','django.contrib.messages','django.contrib.staticfiles',
    'corsheaders','rest_framework','rest_framework_simplejwt','django_filters','tenants','cms','erp',
    'apps.core','apps.accounts','apps.catalogue','apps.members','apps.circulation',
    'apps.notices','apps.journals','apps.librarysettings','apps.notifications','apps.reports',
]
MIDDLEWARE = ['django.middleware.security.SecurityMiddleware','corsheaders.middleware.CorsMiddleware','django.contrib.sessions.middleware.SessionMiddleware','django.middleware.common.CommonMiddleware','django.middleware.csrf.CsrfViewMiddleware','django.contrib.auth.middleware.AuthenticationMiddleware','tenants.middleware.TenantResolutionMiddleware','django.contrib.messages.middleware.MessageMiddleware','django.middleware.clickjacking.XFrameOptionsMiddleware']
ROOT_URLCONF = 'config.urls'
TEMPLATES = [{'BACKEND':'django.template.backends.django.DjangoTemplates','DIRS':[],'APP_DIRS':True,'OPTIONS':{'context_processors':['django.template.context_processors.debug','django.template.context_processors.request','django.contrib.auth.context_processors.auth','django.contrib.messages.context_processors.messages']}}]
WSGI_APPLICATION = 'config.wsgi.application'
DATABASES = {
    'default': dj_database_url.config(
        default=(
            f"postgres://{os.getenv('TENANT_DB_USER', 'college_platform')}:"
            f"{os.getenv('TENANT_DB_PASSWORD', '')}@"
            f"{os.getenv('TENANT_DB_HOST', '127.0.0.1')}:"
            f"{os.getenv('TENANT_DB_PORT', '5432')}/"
            f"{os.getenv('CENTRAL_DB_NAME', 'college_platform_central')}"
        ),
        conn_max_age=600,
    )
}
# Tenant databases are PostgreSQL databases created by the create_tenant command.
TENANT_DB_USER = os.getenv('TENANT_DB_USER', '')
TENANT_DB_PASSWORD = os.getenv('TENANT_DB_PASSWORD', '')
TENANT_DB_HOST = os.getenv('TENANT_DB_HOST', '127.0.0.1')
TENANT_DB_PORT = os.getenv('TENANT_DB_PORT', '5432')
TENANT_BASE_DOMAIN = os.getenv('TENANT_BASE_DOMAIN', '')
DATABASE_ROUTERS = ['tenants.router.TenantDatabaseRouter']
AUTH_PASSWORD_VALIDATORS = [{'NAME':'django.contrib.auth.password_validation.UserAttributeSimilarityValidator'},{'NAME':'django.contrib.auth.password_validation.MinimumLengthValidator'},{'NAME':'django.contrib.auth.password_validation.CommonPasswordValidator'},{'NAME':'django.contrib.auth.password_validation.NumericPasswordValidator'}]
LANGUAGE_CODE='en-us'; TIME_ZONE='Asia/Kolkata'; USE_I18N=True; USE_TZ=True
STATIC_URL='static/'; STATIC_ROOT=BASE_DIR/'staticfiles'; MEDIA_URL='/media/'; MEDIA_ROOT=BASE_DIR/'media'
DEFAULT_AUTO_FIELD='django.db.models.BigAutoField'
CORS_ALLOW_HEADERS = (
    *default_headers,
    "x-tenant-slug",
)
CORS_ALLOW_CREDENTIALS = True
CORS_ALLOWED_ORIGINS=os.getenv('CORS_ALLOWED_ORIGINS','http://localhost:5173,http://127.0.0.1:5173').split(',')
REST_FRAMEWORK={'DEFAULT_AUTHENTICATION_CLASSES':('tenants.auth.TenantOrLmsJWTAuthentication',),'DEFAULT_PERMISSION_CLASSES':('tenants.permissions.TenantStaffOrPublicRead',),'DEFAULT_PAGINATION_CLASS':'rest_framework.pagination.PageNumberPagination','PAGE_SIZE':10}
SIMPLE_JWT={'ACCESS_TOKEN_LIFETIME':timedelta(minutes=30),'REFRESH_TOKEN_LIFETIME':timedelta(days=1)}
JWT_REFRESH_COOKIE_NAME = 'lms_refresh_token'
JWT_REFRESH_COOKIE_PATH = '/api/lms/auth/'
