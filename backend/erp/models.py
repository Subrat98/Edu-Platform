from django.db import models


class ErpRole(models.TextChoices):
    SUPER_ADMIN = 'super_admin', 'Super Admin'
    COLLEGE_ADMIN = 'college_admin', 'College Admin'
    EXAM_CONTROLLER = 'exam_controller', 'Exam Controller'
    ACCOUNTS_OFFICER = 'accounts_officer', 'Accounts Officer'
    FACULTY = 'faculty', 'Faculty'
    OFFICE_STAFF = 'office_staff', 'Office Staff'
    HOSTEL_WARDEN = 'hostel_warden', 'Hostel Warden'
    PLACEMENT_OFFICER = 'placement_officer', 'Placement Officer'
    STUDENT = 'student', 'Student'


class AccessLevel(models.TextChoices):
    FULL = 'F', 'Full Control'
    EDIT = 'E', 'Add and Edit'
    VIEW = 'V', 'View'
    OWN = 'O', 'Own Records Only'
    NONE = '-', 'No Access'


# Exact Role-Based Access Matrix from the College Management System Requirements
DEFAULT_RBAC_MATRIX = {
    'users_roles': {'super_admin': 'F', 'college_admin': 'V'},
    'system_audit': {'super_admin': 'F', 'college_admin': 'V'},
    'courses_subjects': {'super_admin': 'F', 'college_admin': 'F', 'exam_controller': 'V', 'accounts_officer': 'V', 'faculty': 'V', 'office_staff': 'V', 'student': 'V'},
    'admissions': {'super_admin': 'V', 'college_admin': 'F', 'accounts_officer': 'V', 'office_staff': 'E', 'student': 'O'},
    'student_profiles': {'super_admin': 'V', 'college_admin': 'F', 'exam_controller': 'V', 'accounts_officer': 'V', 'faculty': 'V', 'office_staff': 'E', 'student': 'O'},
    'student_attendance': {'super_admin': 'V', 'college_admin': 'V', 'exam_controller': 'V', 'faculty': 'E', 'office_staff': 'V', 'student': 'O'},
    'timetable': {'super_admin': 'V', 'college_admin': 'F', 'exam_controller': 'V', 'faculty': 'V', 'office_staff': 'V', 'student': 'V'},
    'study_material': {'super_admin': 'V', 'college_admin': 'V', 'faculty': 'E', 'student': 'V'},
    'exam_schedule': {'super_admin': 'V', 'college_admin': 'V', 'exam_controller': 'F', 'faculty': 'V', 'office_staff': 'V', 'student': 'O'},
    'internal_marks': {'super_admin': 'V', 'college_admin': 'V', 'exam_controller': 'F', 'faculty': 'E', 'student': 'O'},
    'external_marks': {'super_admin': 'V', 'college_admin': 'V', 'exam_controller': 'F', 'faculty': 'V', 'student': 'O'},
    'fee_structure': {'super_admin': 'V', 'college_admin': 'V', 'accounts_officer': 'F', 'student': 'V'},
    'fee_payments': {'super_admin': 'V', 'college_admin': 'V', 'exam_controller': 'V', 'accounts_officer': 'F', 'office_staff': 'V', 'student': 'O'},
    'payroll': {'super_admin': 'V', 'college_admin': 'V', 'exam_controller': 'O', 'accounts_officer': 'F', 'faculty': 'O', 'office_staff': 'O', 'hostel_warden': 'O', 'placement_officer': 'O'},
    'expenses': {'super_admin': 'V', 'college_admin': 'V', 'accounts_officer': 'F'},
    'staff_records': {'super_admin': 'V', 'college_admin': 'F', 'exam_controller': 'O', 'accounts_officer': 'V', 'faculty': 'O', 'office_staff': 'O', 'hostel_warden': 'O', 'placement_officer': 'O'},
    'staff_leave': {'super_admin': 'V', 'college_admin': 'F', 'exam_controller': 'O', 'accounts_officer': 'O', 'faculty': 'O', 'office_staff': 'O', 'hostel_warden': 'O', 'placement_officer': 'O'},
    'notices': {'super_admin': 'F', 'college_admin': 'F', 'exam_controller': 'E', 'accounts_officer': 'E', 'faculty': 'E', 'office_staff': 'V', 'student': 'V'},
    'certificates': {'super_admin': 'V', 'college_admin': 'F', 'exam_controller': 'E', 'office_staff': 'E', 'student': 'O'},
    'hostel_rooms': {'college_admin': 'V', 'hostel_warden': 'F', 'student': 'O'},
    'hostel_fees': {'accounts_officer': 'F', 'hostel_warden': 'V', 'student': 'O'},
    'placement': {'college_admin': 'V', 'placement_officer': 'F', 'student': 'O'},
    'library_books': {'super_admin': 'F', 'college_admin': 'F', 'faculty': 'V', 'office_staff': 'E', 'student': 'V'},
    'library_circulation': {'super_admin': 'F', 'college_admin': 'F', 'office_staff': 'E', 'student': 'O'},
    'library_members': {'super_admin': 'F', 'college_admin': 'F', 'office_staff': 'E'},
}


class ErpUser(models.Model):
    """Role-based ERP user account stored per college tenant PostgreSQL database."""
    username = models.CharField(max_length=80, unique=True)
    full_name = models.CharField(max_length=160)
    email = models.EmailField(blank=True)
    phone = models.CharField(max_length=25, blank=True)
    role = models.CharField(max_length=30, choices=ErpRole.choices, default=ErpRole.STUDENT)
    department = models.CharField(max_length=120, blank=True)
    designation = models.CharField(max_length=120, blank=True)
    roll_or_emp_id = models.CharField(max_length=60, blank=True)
    password_hash = models.CharField(max_length=255)
    custom_permissions = models.JSONField(default=list, blank=True)
    is_active = models.BooleanField(default=True)
    two_factor_enabled = models.BooleanField(default=False)
    last_login_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['role', 'full_name']

    def __str__(self):
        return f'{self.username} ({self.get_role_display()})'


GRANULAR_PERMISSION_KEYS = [
    'home.view', 'home.edit', 'home.publish',
    'about.view', 'about.edit', 'about.publish',
    'library.search', 'library.borrow', 'library.books.manage', 'library.circulation',
    'library.fines', 'library.members', 'library.reports', 'library.settings',
    'exam.view', 'exam.schedule', 'exam.halltickets', 'exam.form.submit',
    'exam.marks.enter', 'exam.marks.verify', 'exam.results.publish', 'exam.results.own',
]

ROLE_PERMISSION_TEMPLATES = {
    'teaching_staff': ['home.view', 'about.view', 'library.search', 'library.borrow', 'exam.view', 'exam.marks.enter'],
    'library_staff': [
        'home.view', 'about.view',
        'library.search', 'library.borrow', 'library.books.manage', 'library.circulation',
        'library.fines', 'library.members', 'library.reports', 'library.settings',
    ],
    'exam_staff': ['home.view', 'about.view', 'library.search', 'library.borrow', 'exam.view', 'exam.schedule', 'exam.halltickets', 'exam.marks.verify'],
    'office_staff': ['home.view', 'home.edit', 'about.view', 'library.search', 'library.borrow', 'exam.view'],
    'other_staff': ['home.view', 'about.view', 'library.search', 'library.borrow'],
    'student': ['home.view', 'about.view', 'library.search', 'exam.form.submit', 'exam.halltickets', 'exam.results.own'],
    'visitor': ['home.view', 'about.view'],
}


class ErpSsoToken(models.Model):
    """Short-lived (<=60s), single-use signed SSO token for Library LMS."""
    token = models.CharField(max_length=128, unique=True)
    user = models.ForeignKey(ErpUser, on_delete=models.CASCADE, related_name='sso_tokens')
    college_slug = models.CharField(max_length=63)
    audience = models.CharField(max_length=40, default='library')
    expires_at = models.DateTimeField()
    used_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)


class ErpRolePermission(models.Model):
    """Editable per-role function permission override."""
    role = models.CharField(max_length=30, choices=ErpRole.choices)
    function_key = models.CharField(max_length=60)
    access_level = models.CharField(max_length=2, choices=AccessLevel.choices, default=AccessLevel.NONE)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        unique_together = ('role', 'function_key')
        ordering = ['function_key', 'role']


class ErpAuditLog(models.Model):
    """Immutable audit trail for changes to marks, fees, payroll, users, and roles."""
    actor_username = models.CharField(max_length=80)
    actor_role = models.CharField(max_length=30)
    action = models.CharField(max_length=40)
    module = models.CharField(max_length=60)
    target = models.CharField(max_length=180)
    detail = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']

class Course(models.Model):
    code = models.CharField(max_length=30, unique=True)
    name = models.CharField(max_length=160)
    stream = models.CharField(max_length=60, default='Arts')
    level = models.CharField(max_length=20, default='UG')
    duration_years = models.PositiveSmallIntegerField(default=3)
    intake_seats = models.PositiveIntegerField(default=60)
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ['level', 'name']


class Subject(models.Model):
    course = models.ForeignKey(Course, on_delete=models.CASCADE, related_name='subjects')
    code = models.CharField(max_length=30, unique=True)
    name = models.CharField(max_length=160)
    semester = models.PositiveSmallIntegerField(default=1)
    credits = models.PositiveSmallIntegerField(default=4)
    faculty_username = models.CharField(max_length=80, blank=True)

    class Meta:
        ordering = ['course', 'semester', 'code']


def compute_grade_and_points(total_marks: float) -> tuple[str, float]:
    """Return (letter_grade, grade_point_10_scale) for a 0-100 total."""
    if total_marks >= 90:
        return 'O', 10.0
    if total_marks >= 80:
        return 'A+', 9.0
    if total_marks >= 70:
        return 'A', 8.0
    if total_marks >= 60:
        return 'B+', 7.0
    if total_marks >= 50:
        return 'B', 6.0
    if total_marks >= 40:
        return 'C', 5.0
    if total_marks >= 35:
        return 'P', 4.0
    return 'F', 0.0


class ExamSchedule(models.Model):
    exam_name = models.CharField(max_length=120)
    course = models.ForeignKey(Course, on_delete=models.CASCADE, related_name='exam_schedules')
    subject = models.ForeignKey(Subject, on_delete=models.CASCADE, related_name='exam_schedules')
    semester = models.PositiveSmallIntegerField(default=1)
    exam_date = models.DateField()
    start_time = models.CharField(max_length=20, default='10:00 AM')
    end_time = models.CharField(max_length=20, default='01:00 PM')
    room_number = models.CharField(max_length=40, default='Hall-101')
    invigilator_username = models.CharField(max_length=80, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['exam_date', 'start_time']


class ExamForm(models.Model):
    STATUS_CHOICES = [
        ('pending', 'Pending'),
        ('approved', 'Approved'),
        ('rejected', 'Rejected'),
    ]
    student = models.ForeignKey(ErpUser, on_delete=models.CASCADE, related_name='exam_forms')
    course = models.ForeignKey(Course, on_delete=models.SET_NULL, null=True, blank=True)
    exam_name = models.CharField(max_length=120)
    semester = models.PositiveSmallIntegerField(default=1)
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='pending')
    hall_ticket_number = models.CharField(max_length=50, blank=True)
    remarks = models.CharField(max_length=255, blank=True)
    submitted_at = models.DateTimeField(auto_now_add=True)
    reviewed_by = models.CharField(max_length=80, blank=True)

    class Meta:
        ordering = ['-submitted_at']
        unique_together = ('student', 'exam_name', 'semester')


class ExamMark(models.Model):
    student = models.ForeignKey(ErpUser, on_delete=models.CASCADE, related_name='exam_marks')
    subject = models.ForeignKey(Subject, on_delete=models.CASCADE, related_name='exam_marks')
    exam_name = models.CharField(max_length=120)
    semester = models.PositiveSmallIntegerField(default=1)
    internal_marks = models.FloatField(default=0)
    external_marks = models.FloatField(default=0)
    total_marks = models.FloatField(default=0)
    grade = models.CharField(max_length=4, default='F')
    grade_point = models.FloatField(default=0)
    is_locked = models.BooleanField(default=False)
    locked_by = models.CharField(max_length=80, blank=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['student__username', 'semester', 'subject__code']
        unique_together = ('student', 'subject', 'exam_name', 'semester')

    def save(self, *args, **kwargs):
        self.total_marks = round(float(self.internal_marks) + float(self.external_marks), 2)
        self.grade, self.grade_point = compute_grade_and_points(self.total_marks)
        super().save(*args, **kwargs)


class ExamRevaluation(models.Model):
    STATUS_CHOICES = [
        ('pending', 'Pending'),
        ('approved', 'Approved'),
        ('rejected', 'Rejected'),
    ]
    student = models.ForeignKey(ErpUser, on_delete=models.CASCADE, related_name='revaluations')
    exam_mark = models.ForeignKey(ExamMark, on_delete=models.CASCADE, related_name='revaluations')
    reason = models.TextField()
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='pending')
    updated_external_marks = models.FloatField(null=True, blank=True)
    reviewer_remarks = models.CharField(max_length=255, blank=True)
    reviewed_by = models.CharField(max_length=80, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']


class FeeStructure(models.Model):
    course = models.ForeignKey(Course, on_delete=models.CASCADE, related_name='fee_structures')
    semester = models.PositiveSmallIntegerField(default=1)
    tuition_fee = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    exam_fee = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    library_fee = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    other_fee = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    due_date = models.DateField(null=True, blank=True)

    class Meta:
        ordering = ['course', 'semester']
        unique_together = ('course', 'semester')

    @property
    def total_fee(self):
        return self.tuition_fee + self.exam_fee + self.library_fee + self.other_fee


class FeePayment(models.Model):
    PAYMENT_MODES = [
        ('upi', 'UPI'),
        ('card', 'Card'),
        ('netbanking', 'NetBanking'),
        ('cash', 'Cash'),
        ('dd', 'Demand Draft'),
    ]
    STATUS_CHOICES = [
        ('paid', 'Paid'),
        ('partial', 'Partial'),
        ('refunded', 'Refunded'),
    ]
    student = models.ForeignKey(ErpUser, on_delete=models.CASCADE, related_name='fee_payments')
    fee_structure = models.ForeignKey(FeeStructure, on_delete=models.SET_NULL, null=True, blank=True)
    receipt_number = models.CharField(max_length=50, unique=True, blank=True)
    amount_paid = models.DecimalField(max_digits=10, decimal_places=2)
    fine_amount = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    scholarship_discount = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    payment_mode = models.CharField(max_length=20, choices=PAYMENT_MODES, default='upi')
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='paid')
    paid_at = models.DateTimeField(auto_now_add=True)
    collected_by = models.CharField(max_length=80, blank=True)
    remarks = models.CharField(max_length=255, blank=True)

    class Meta:
        ordering = ['-paid_at']


class PayrollRecord(models.Model):
    STATUS_CHOICES = [
        ('pending', 'Pending'),
        ('paid', 'Paid'),
    ]
    staff = models.ForeignKey(ErpUser, on_delete=models.CASCADE, related_name='payroll_records')
    month_year = models.CharField(max_length=20)
    basic_salary = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    allowances = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    deductions = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    net_salary = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='pending')
    paid_at = models.DateTimeField(null=True, blank=True)
    processed_by = models.CharField(max_length=80, blank=True)

    class Meta:
        ordering = ['-month_year', 'staff__username']
        unique_together = ('staff', 'month_year')

    def save(self, *args, **kwargs):
        self.net_salary = self.basic_salary + self.allowances - self.deductions
        super().save(*args, **kwargs)


class ExpenseRecord(models.Model):
    title = models.CharField(max_length=160)
    category = models.CharField(max_length=80, default='Operations')
    amount = models.DecimalField(max_digits=10, decimal_places=2)
    expense_date = models.DateField()
    recorded_by = models.CharField(max_length=80, blank=True)
    remarks = models.CharField(max_length=255, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-expense_date', '-created_at']


class StudentAttendance(models.Model):
    STATUS_CHOICES = [
        ('present', 'Present'),
        ('absent', 'Absent'),
        ('late', 'Late'),
    ]
    student = models.ForeignKey(ErpUser, on_delete=models.CASCADE, related_name='attendance_records')
    subject = models.ForeignKey(Subject, on_delete=models.CASCADE, related_name='attendance_records')
    date = models.DateField()
    status = models.CharField(max_length=16, choices=STATUS_CHOICES, default='present')
    marked_by = models.CharField(max_length=80, blank=True)

    class Meta:
        ordering = ['-date', 'student__username']
        unique_together = ('student', 'subject', 'date')


class StaffLeaveRequest(models.Model):
    STATUS_CHOICES = [
        ('pending', 'Pending'),
        ('approved', 'Approved'),
        ('rejected', 'Rejected'),
    ]
    staff = models.ForeignKey(ErpUser, on_delete=models.CASCADE, related_name='leave_requests')
    leave_type = models.CharField(max_length=40, default='Casual Leave')
    start_date = models.DateField()
    end_date = models.DateField()
    reason = models.TextField()
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='pending')
    reviewed_by = models.CharField(max_length=80, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']


class HostelAllocation(models.Model):
    student = models.ForeignKey(ErpUser, on_delete=models.CASCADE, related_name='hostel_allocations')
    hostel_name = models.CharField(max_length=120)
    room_number = models.CharField(max_length=30)
    bed_number = models.CharField(max_length=20, blank=True)
    monthly_fee = models.DecimalField(max_digits=10, decimal_places=2, default=4500)
    status = models.CharField(max_length=20, default='active')
    allocated_by = models.CharField(max_length=80, blank=True)
    allocated_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['hostel_name', 'room_number']


class PlacementDrive(models.Model):
    company_name = models.CharField(max_length=160)
    role_title = models.CharField(max_length=160)
    package_lpa = models.CharField(max_length=40, blank=True)
    drive_date = models.DateField()
    eligibility = models.CharField(max_length=200, blank=True)
    applicants = models.ManyToManyField(ErpUser, related_name='placement_drives', blank=True)
    created_by = models.CharField(max_length=80, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['drive_date', 'company_name']

