from django.core.management.base import BaseCommand
from django.contrib.auth.hashers import make_password
from tenants.db_context import configure_tenant_database, reset_current_tenant_db, set_current_tenant_db
from tenants.models import Tenant
from erp.models import Course, ErpRole, ErpUser, Subject

DEMO_ERP_USERS = [
    ('superadmin', 'IT Head (Super Admin)', ErpRole.SUPER_ADMIN, 'IT & Systems', 'IT Head'),
    ('principal', 'College Admin (Principal)', ErpRole.COLLEGE_ADMIN, 'Administration', 'Principal'),
    ('examctrl', 'Exam Controller', ErpRole.EXAM_CONTROLLER, 'Examination Cell', 'Controller of Examinations'),
    ('accounts', 'Accounts Officer', ErpRole.ACCOUNTS_OFFICER, 'Accounts', 'Accounts Officer'),
    ('faculty1', 'Dr. S. Panda (Faculty)', ErpRole.FACULTY, 'Computer Science', 'Associate Professor'),
    ('office1', 'Office Staff', ErpRole.OFFICE_STAFF, 'Front Office', 'Head Clerk'),
    ('warden1', 'Hostel Warden', ErpRole.HOSTEL_WARDEN, 'Hostel', 'Warden'),
    ('placement1', 'Placement Officer', ErpRole.PLACEMENT_OFFICER, 'Training & Placement', 'TPO'),
    ('student1', 'Demo Student (2026001)', ErpRole.STUDENT, 'Computer Science', 'B.Sc. Honours'),
]


class Command(BaseCommand):
    help = 'Seed Phase 1 ERP demo users (9 roles) and sample courses/subjects for a tenant.'

    def add_arguments(self, parser):
        parser.add_argument('--slug', default='our-college')

    def handle(self, *args, **options):
        tenant = Tenant.objects.using('default').get(slug=options['slug'])
        alias = f'tenant_{tenant.pk}'
        configure_tenant_database(alias, tenant.database_name)
        tok = set_current_tenant_db(alias)
        try:
            for uname, fname, role, dept, desig in DEMO_ERP_USERS:
                ErpUser.objects.get_or_create(
                    username=uname,
                    defaults={
                        'full_name': fname,
                        'role': role,
                        'department': dept,
                        'designation': desig,
                        'roll_or_emp_id': uname.upper(),
                        'password_hash': make_password('erp123'),
                    },
                )
            c1, _ = Course.objects.get_or_create(code='BSC-CS', defaults={'name': 'B.Sc. (Hons) Computer Science', 'stream': 'Science', 'level': 'UG', 'duration_years': 3, 'intake_seats': 60})
            c2, _ = Course.objects.get_or_create(code='BA-ENG', defaults={'name': 'B.A. (Hons) English', 'stream': 'Arts', 'level': 'UG', 'duration_years': 3, 'intake_seats': 120})
            Subject.objects.get_or_create(code='CS-101', defaults={'course': c1, 'name': 'Programming in C', 'semester': 1, 'credits': 4, 'faculty_username': 'faculty1'})
            Subject.objects.get_or_create(code='ENG-101', defaults={'course': c2, 'name': 'British Poetry & Drama', 'semester': 1, 'credits': 4, 'faculty_username': 'faculty1'})
            self.stdout.write(self.style.SUCCESS(f'Seeded 9 ERP role accounts (password: erp123) and sample courses for {tenant.slug}.'))
        finally:
            reset_current_tenant_db(tok)
