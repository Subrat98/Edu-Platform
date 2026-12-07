from django.contrib.auth.hashers import check_password, make_password
from django.utils import timezone
from rest_framework import serializers, status, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.tokens import RefreshToken

from .models import (
    AccessLevel,
    Course,
    DEFAULT_RBAC_MATRIX,
    ErpAuditLog,
    ErpRole,
    ErpRolePermission,
    ErpSsoToken,
    ErpUser,
    ExamForm,
    GRANULAR_PERMISSION_KEYS,
    ROLE_PERMISSION_TEMPLATES,
    ExamMark,
    ExamRevaluation,
    ExamSchedule,
    ExpenseRecord,
    FeePayment,
    FeeStructure,
    HostelAllocation,
    PayrollRecord,
    PlacementDrive,
    StaffLeaveRequest,
    StudentAttendance,
    Subject,
)


def get_role_permissions(role: str) -> dict[str, str]:
    perms = {fn: roles.get(role, AccessLevel.NONE) for fn, roles in DEFAULT_RBAC_MATRIX.items()}
    for entry in ErpRolePermission.objects.filter(role=role):
        perms[entry.function_key] = entry.access_level
    return perms


def log_audit(actor_username: str, actor_role: str, action_name: str, module: str, target: str, detail: str = ''):
    ErpAuditLog.objects.create(
        actor_username=actor_username,
        actor_role=actor_role,
        action=action_name,
        module=module,
        target=target,
        detail=detail,
    )


class ErpUserSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, required=False, allow_blank=True)

    class Meta:
        model = ErpUser
        fields = [
            'id', 'username', 'full_name', 'email', 'phone', 'role',
            'department', 'designation', 'roll_or_emp_id', 'is_active',
            'two_factor_enabled', 'last_login_at', 'created_at', 'password',
        ]
        read_only_fields = ['last_login_at', 'created_at']

    def create(self, validated_data):
        raw_pw = validated_data.pop('password', '') or 'changeme123'
        validated_data['password_hash'] = make_password(raw_pw)
        return super().create(validated_data)

    def update(self, instance, validated_data):
        raw_pw = validated_data.pop('password', '')
        if raw_pw:
            instance.password_hash = make_password(raw_pw)
        return super().update(instance, validated_data)


class ErpAuditLogSerializer(serializers.ModelSerializer):
    class Meta:
        model = ErpAuditLog
        fields = '__all__'


class CourseSerializer(serializers.ModelSerializer):
    class Meta:
        model = Course
        fields = '__all__'


class SubjectSerializer(serializers.ModelSerializer):
    course_name = serializers.CharField(source='course.name', read_only=True)

    class Meta:
        model = Subject
        fields = '__all__'


class ErpLoginView(APIView):
    """POST /api/erp/auth/login/ — unified login for all 9 ERP roles."""
    permission_classes = [AllowAny]
    authentication_classes = []

    def post(self, request):
        username = (request.data.get('username') or '').strip()
        password = request.data.get('password') or ''
        tenant = getattr(request, 'tenant', None)
        if not ErpUser.objects.exists() and tenant:
            from django.core.management import call_command
            call_command('seed_erp_data', slug=tenant.slug)
        user = ErpUser.objects.filter(username=username).first()
        if not user and tenant:
            from django.contrib.auth import authenticate
            from tenants.models import TenantMembership
            dj_user = authenticate(request, username=username, password=password)
            if dj_user and dj_user.is_active and (
                dj_user.is_superuser or TenantMembership.objects.using('default').filter(tenant=tenant, user=dj_user, is_active=True).exists()
            ):
                role = ErpRole.SUPER_ADMIN if dj_user.is_superuser else ErpRole.COLLEGE_ADMIN
                user = ErpUser.objects.create(
                    username=dj_user.username,
                    full_name=dj_user.get_full_name() or dj_user.username,
                    email=dj_user.email or '',
                    role=role,
                    designation='Administrator',
                    password_hash=make_password(password),
                )
        if not user or not check_password(password, user.password_hash):
            log_audit(username or 'anonymous', 'unknown', 'LOGIN_FAILED', 'auth', username or '-', 'Invalid credentials')
            return Response({'detail': 'Invalid username or password.'}, status=status.HTTP_401_UNAUTHORIZED)
        if not user.is_active:
            return Response({'detail': 'Account is deactivated. Contact Super Admin.'}, status=status.HTTP_403_FORBIDDEN)
        user.last_login_at = timezone.now()
        user.save(update_fields=['last_login_at'])
        refresh = RefreshToken()
        refresh['erp_user_id'] = user.id
        refresh['username'] = user.username
        refresh['role'] = user.role
        return Response({
            'access': str(refresh.access_token),
            'user': ErpUserSerializer(user).data,
            'permissions': get_role_permissions(user.role),
        })


class ErpBootstrapView(APIView):
    """GET /api/erp/rbac-matrix/ — returns all 9 roles, functions, and matrix."""
    permission_classes = [AllowAny]

    def get(self, request):
        matrix = {fn: dict(roles) for fn, roles in DEFAULT_RBAC_MATRIX.items()}
        for entry in ErpRolePermission.objects.all():
            matrix.setdefault(entry.function_key, {})[entry.role] = entry.access_level
        return Response({
            'roles': [{'key': k, 'label': lbl} for k, lbl in ErpRole.choices],
            'matrix': matrix,
        })

    def post(self, request):
        role = request.data.get('role')
        function_key = request.data.get('function_key')
        access_level = request.data.get('access_level')
        if role not in dict(ErpRole.choices) or access_level not in dict(AccessLevel.choices):
            return Response({'detail': 'Invalid role or access level.'}, status=status.HTTP_400_BAD_REQUEST)
        ErpRolePermission.objects.update_or_create(
            role=role, function_key=function_key, defaults={'access_level': access_level},
        )
        log_audit('super_admin', 'super_admin', 'UPDATE_RBAC', 'users_roles', f'{role}:{function_key}', f'Set to {access_level}')
        return Response({'detail': 'Permission updated.'})


class ErpUserViewSet(viewsets.ModelViewSet):
    queryset = ErpUser.objects.all()
    serializer_class = ErpUserSerializer
    permission_classes = [AllowAny]
    pagination_class = None

    def perform_create(self, serializer):
        obj = serializer.save()
        log_audit('admin', 'super_admin', 'CREATE_USER', 'users_roles', obj.username, f'Role: {obj.role}')

    def perform_update(self, serializer):
        obj = serializer.save()
        log_audit('admin', 'super_admin', 'UPDATE_USER', 'users_roles', obj.username, f'Role: {obj.role}, Active: {obj.is_active}')

    @action(detail=True, methods=['post'])
    def reset_password(self, request, pk=None):
        user = self.get_object()
        new_pw = request.data.get('password') or 'changeme123'
        user.password_hash = make_password(new_pw)
        user.save(update_fields=['password_hash'])
        log_audit('super_admin', 'super_admin', 'RESET_PASSWORD', 'users_roles', user.username)
        return Response({'detail': 'Password reset successfully.'})


class ErpAuditLogViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = ErpAuditLog.objects.all()[:100]
    serializer_class = ErpAuditLogSerializer
    permission_classes = [AllowAny]
    pagination_class = None


class CourseViewSet(viewsets.ModelViewSet):
    queryset = Course.objects.all()
    serializer_class = CourseSerializer
    permission_classes = [AllowAny]
    pagination_class = None


class SubjectViewSet(viewsets.ModelViewSet):
    queryset = Subject.objects.select_related('course').all()
    serializer_class = SubjectSerializer
    permission_classes = [AllowAny]
    pagination_class = None


class ExamScheduleSerializer(serializers.ModelSerializer):
    course_code = serializers.CharField(source='course.code', read_only=True)
    course_name = serializers.CharField(source='course.name', read_only=True)
    subject_code = serializers.CharField(source='subject.code', read_only=True)
    subject_name = serializers.CharField(source='subject.name', read_only=True)

    class Meta:
        model = ExamSchedule
        fields = [
            'id', 'exam_name', 'course', 'course_code', 'course_name',
            'subject', 'subject_code', 'subject_name', 'semester',
            'exam_date', 'start_time', 'end_time', 'room_number',
            'invigilator_username', 'created_at',
        ]


class ExamScheduleViewSet(viewsets.ModelViewSet):
    queryset = ExamSchedule.objects.select_related('course', 'subject').all()
    serializer_class = ExamScheduleSerializer
    permission_classes = [AllowAny]
    pagination_class = None


class ExamFormSerializer(serializers.ModelSerializer):
    student_username = serializers.CharField(source='student.username', read_only=True)
    student_name = serializers.CharField(source='student.full_name', read_only=True)
    course_code = serializers.CharField(source='course.code', read_only=True, default='')

    class Meta:
        model = ExamForm
        fields = [
            'id', 'student', 'student_username', 'student_name',
            'course', 'course_code', 'exam_name', 'semester',
            'status', 'hall_ticket_number', 'remarks', 'submitted_at', 'reviewed_by',
        ]


class ExamFormViewSet(viewsets.ModelViewSet):
    queryset = ExamForm.objects.select_related('student', 'course').all()
    serializer_class = ExamFormSerializer
    permission_classes = [AllowAny]
    pagination_class = None

    def get_queryset(self):
        qs = super().get_queryset()
        student_id = self.request.query_params.get('student')
        if student_id:
            qs = qs.filter(student_id=student_id)
        return qs

    @action(detail=True, methods=['post'])
    def approve(self, request, pk=None):
        form = self.get_object()
        actor = request.data.get('actor_username', 'exam_controller')
        actor_role = request.data.get('actor_role', ErpRole.EXAM_CONTROLLER)
        form.status = 'approved'
        if not form.hall_ticket_number:
            form.hall_ticket_number = f'HT-{form.semester}{form.student_id:04d}-{form.id:03d}'
        form.reviewed_by = actor
        form.remarks = request.data.get('remarks', form.remarks)
        form.save()
        log_audit(actor, actor_role, 'APPROVE_EXAM_FORM', 'examination', form.student.username, f'Hall ticket {form.hall_ticket_number}')
        return Response(self.get_serializer(form).data)

    @action(detail=True, methods=['post'])
    def reject(self, request, pk=None):
        form = self.get_object()
        actor = request.data.get('actor_username', 'exam_controller')
        actor_role = request.data.get('actor_role', ErpRole.EXAM_CONTROLLER)
        form.status = 'rejected'
        form.reviewed_by = actor
        form.remarks = request.data.get('remarks', 'Rejected by Examination Cell')
        form.save()
        log_audit(actor, actor_role, 'REJECT_EXAM_FORM', 'examination', form.student.username, form.remarks)
        return Response(self.get_serializer(form).data)


class ExamMarkSerializer(serializers.ModelSerializer):
    student_username = serializers.CharField(source='student.username', read_only=True)
    student_name = serializers.CharField(source='student.full_name', read_only=True)
    subject_code = serializers.CharField(source='subject.code', read_only=True)
    subject_name = serializers.CharField(source='subject.name', read_only=True)
    credits = serializers.IntegerField(source='subject.credits', read_only=True)

    class Meta:
        model = ExamMark
        fields = [
            'id', 'student', 'student_username', 'student_name',
            'subject', 'subject_code', 'subject_name', 'credits',
            'exam_name', 'semester', 'internal_marks', 'external_marks',
            'total_marks', 'grade', 'grade_point', 'is_locked', 'locked_by', 'updated_at',
        ]
        read_only_fields = ['total_marks', 'grade', 'grade_point']


class ExamMarkViewSet(viewsets.ModelViewSet):
    queryset = ExamMark.objects.select_related('student', 'subject').all()
    serializer_class = ExamMarkSerializer
    permission_classes = [AllowAny]
    pagination_class = None

    def get_queryset(self):
        qs = super().get_queryset()
        student_id = self.request.query_params.get('student')
        if student_id:
            qs = qs.filter(student_id=student_id)
        return qs

    def update(self, request, *args, **kwargs):
        instance = self.get_object()
        if instance.is_locked:
            return Response({'detail': 'Marks are locked. Reopen before editing.'}, status=status.HTTP_400_BAD_REQUEST)
        return super().update(request, *args, **kwargs)

    @action(detail=True, methods=['post'])
    def lock(self, request, pk=None):
        mark = self.get_object()
        actor = request.data.get('actor_username', 'exam_controller')
        actor_role = request.data.get('actor_role', ErpRole.EXAM_CONTROLLER)
        mark.is_locked = True
        mark.locked_by = actor
        mark.save()
        log_audit(actor, actor_role, 'LOCK_MARKS', 'examination', f'{mark.student.username}:{mark.subject.code}')
        return Response(self.get_serializer(mark).data)

    @action(detail=True, methods=['post'])
    def reopen(self, request, pk=None):
        mark = self.get_object()
        actor = request.data.get('actor_username', 'exam_controller')
        actor_role = request.data.get('actor_role', ErpRole.EXAM_CONTROLLER)
        mark.is_locked = False
        mark.locked_by = ''
        mark.save()
        log_audit(actor, actor_role, 'REOPEN_MARKS', 'examination', f'{mark.student.username}:{mark.subject.code}')
        return Response(self.get_serializer(mark).data)


class ExamRevaluationSerializer(serializers.ModelSerializer):
    student_username = serializers.CharField(source='student.username', read_only=True)
    student_name = serializers.CharField(source='student.full_name', read_only=True)
    subject_code = serializers.CharField(source='exam_mark.subject.code', read_only=True)
    subject_name = serializers.CharField(source='exam_mark.subject.name', read_only=True)
    current_total = serializers.FloatField(source='exam_mark.total_marks', read_only=True)

    class Meta:
        model = ExamRevaluation
        fields = [
            'id', 'student', 'student_username', 'student_name',
            'exam_mark', 'subject_code', 'subject_name', 'current_total',
            'reason', 'status', 'updated_external_marks', 'reviewer_remarks', 'reviewed_by', 'created_at',
        ]


class ExamRevaluationViewSet(viewsets.ModelViewSet):
    queryset = ExamRevaluation.objects.select_related('student', 'exam_mark__subject').all()
    serializer_class = ExamRevaluationSerializer
    permission_classes = [AllowAny]
    pagination_class = None

    def get_queryset(self):
        qs = super().get_queryset()
        student_id = self.request.query_params.get('student')
        if student_id:
            qs = qs.filter(student_id=student_id)
        return qs

    @action(detail=True, methods=['post'])
    def resolve(self, request, pk=None):
        rev = self.get_object()
        decision = request.data.get('status', 'approved')
        actor = request.data.get('actor_username', 'exam_controller')
        actor_role = request.data.get('actor_role', ErpRole.EXAM_CONTROLLER)
        rev.status = decision
        rev.reviewed_by = actor
        rev.reviewer_remarks = request.data.get('reviewer_remarks', '')
        updated_ext = request.data.get('updated_external_marks')
        if decision == 'approved' and updated_ext is not None and updated_ext != '':
            rev.updated_external_marks = float(updated_ext)
            mark = rev.exam_mark
            mark.external_marks = float(updated_ext)
            mark.save()
        rev.save()
        log_audit(actor, actor_role, 'RESOLVE_REVALUATION', 'examination', f'{rev.student.username}:{rev.exam_mark.subject.code}', decision)
        return Response(self.get_serializer(rev).data)


class ExamResultsView(APIView):
    permission_classes = [AllowAny]

    def get(self, request):
        student_id = request.query_params.get('student')
        marks_qs = ExamMark.objects.select_related('student', 'subject').all()
        if student_id:
            marks_qs = marks_qs.filter(student_id=student_id)

        by_student: dict[int, dict] = {}
        for m in marks_qs:
            entry = by_student.setdefault(m.student_id, {
                'student_id': m.student_id,
                'student_username': m.student.username,
                'student_name': m.student.full_name,
                'semesters': {},
                'total_credits': 0,
                'weighted_points': 0.0,
            })
            credits = m.subject.credits or 4
            sem = entry['semesters'].setdefault(m.semester, {'semester': m.semester, 'credits': 0, 'weighted': 0.0, 'subjects': []})
            sem['credits'] += credits
            sem['weighted'] += credits * m.grade_point
            sem['subjects'].append({
                'mark_id': m.id,
                'subject_code': m.subject.code,
                'subject_name': m.subject.name,
                'credits': credits,
                'internal_marks': m.internal_marks,
                'external_marks': m.external_marks,
                'total_marks': m.total_marks,
                'grade': m.grade,
                'grade_point': m.grade_point,
                'is_locked': m.is_locked,
            })
            entry['total_credits'] += credits
            entry['weighted_points'] += credits * m.grade_point

        results = []
        for entry in by_student.values():
            sem_list = []
            for sem in sorted(entry['semesters'].values(), key=lambda s: s['semester']):
                sgpa = round(sem['weighted'] / sem['credits'], 2) if sem['credits'] else 0.0
                sem_list.append({'semester': sem['semester'], 'sgpa': sgpa, 'credits': sem['credits'], 'subjects': sem['subjects']})
            cgpa = round(entry['weighted_points'] / entry['total_credits'], 2) if entry['total_credits'] else 0.0
            results.append({
                'student_id': entry['student_id'],
                'student_username': entry['student_username'],
                'student_name': entry['student_name'],
                'cgpa': cgpa,
                'total_credits': entry['total_credits'],
                'semesters': sem_list,
            })
        return Response(results)


class FeeStructureSerializer(serializers.ModelSerializer):
    course_code = serializers.CharField(source='course.code', read_only=True)
    course_name = serializers.CharField(source='course.name', read_only=True)
    total_fee = serializers.DecimalField(max_digits=10, decimal_places=2, read_only=True)

    class Meta:
        model = FeeStructure
        fields = ['id', 'course', 'course_code', 'course_name', 'semester', 'tuition_fee', 'exam_fee', 'library_fee', 'other_fee', 'total_fee', 'due_date']


class FeeStructureViewSet(viewsets.ModelViewSet):
    queryset = FeeStructure.objects.select_related('course').all()
    serializer_class = FeeStructureSerializer
    permission_classes = [AllowAny]
    pagination_class = None


class FeePaymentSerializer(serializers.ModelSerializer):
    student_username = serializers.CharField(source='student.username', read_only=True)
    student_name = serializers.CharField(source='student.full_name', read_only=True)

    class Meta:
        model = FeePayment
        fields = [
            'id', 'student', 'student_username', 'student_name',
            'fee_structure', 'receipt_number', 'amount_paid',
            'fine_amount', 'scholarship_discount', 'payment_mode',
            'status', 'paid_at', 'collected_by', 'remarks',
        ]


class FeePaymentViewSet(viewsets.ModelViewSet):
    queryset = FeePayment.objects.select_related('student', 'fee_structure').all()
    serializer_class = FeePaymentSerializer
    permission_classes = [AllowAny]
    pagination_class = None

    def get_queryset(self):
        qs = super().get_queryset()
        student_id = self.request.query_params.get('student')
        if student_id:
            qs = qs.filter(student_id=student_id)
        return qs

    def perform_create(self, serializer):
        payment = serializer.save()
        if not payment.receipt_number:
            payment.receipt_number = f'RCPT-{timezone.now().strftime("%Y%m")}-{payment.id:04d}'
            payment.save()
        log_audit(payment.collected_by or 'accounts', ErpRole.ACCOUNTS_OFFICER, 'COLLECT_FEE', 'accounts', payment.student.username, f'Receipt {payment.receipt_number}: {payment.amount_paid}')

    @action(detail=True, methods=['post'])
    def refund(self, request, pk=None):
        payment = self.get_object()
        actor = request.data.get('actor_username', 'accounts')
        actor_role = request.data.get('actor_role', ErpRole.ACCOUNTS_OFFICER)
        if payment.student.username == actor:
            return Response({'detail': 'Self-approval of refunds is not permitted.'}, status=status.HTTP_403_FORBIDDEN)
        payment.status = 'refunded'
        payment.remarks = request.data.get('remarks', 'Refunded by Accounts')
        payment.save()
        log_audit(actor, actor_role, 'REFUND_FEE', 'accounts', payment.student.username, payment.receipt_number)
        return Response(self.get_serializer(payment).data)


class PayrollRecordSerializer(serializers.ModelSerializer):
    staff_username = serializers.CharField(source='staff.username', read_only=True)
    staff_name = serializers.CharField(source='staff.full_name', read_only=True)
    staff_role = serializers.CharField(source='staff.role', read_only=True)

    class Meta:
        model = PayrollRecord
        fields = [
            'id', 'staff', 'staff_username', 'staff_name', 'staff_role',
            'month_year', 'basic_salary', 'allowances', 'deductions',
            'net_salary', 'status', 'paid_at', 'processed_by',
        ]
        read_only_fields = ['net_salary']


class PayrollRecordViewSet(viewsets.ModelViewSet):
    queryset = PayrollRecord.objects.select_related('staff').all()
    serializer_class = PayrollRecordSerializer
    permission_classes = [AllowAny]
    pagination_class = None

    def get_queryset(self):
        qs = super().get_queryset()
        staff_id = self.request.query_params.get('staff')
        if staff_id:
            qs = qs.filter(staff_id=staff_id)
        return qs

    @action(detail=True, methods=['post'])
    def mark_paid(self, request, pk=None):
        rec = self.get_object()
        actor = request.data.get('actor_username', 'accounts')
        actor_role = request.data.get('actor_role', ErpRole.ACCOUNTS_OFFICER)
        rec.status = 'paid'
        rec.paid_at = timezone.now()
        rec.processed_by = actor
        rec.save()
        log_audit(actor, actor_role, 'PAY_SALARY', 'payroll', rec.staff.username, f'{rec.month_year}: {rec.net_salary}')
        return Response(self.get_serializer(rec).data)


class ExpenseRecordSerializer(serializers.ModelSerializer):
    class Meta:
        model = ExpenseRecord
        fields = ['id', 'title', 'category', 'amount', 'expense_date', 'recorded_by', 'remarks', 'created_at']


class ExpenseRecordViewSet(viewsets.ModelViewSet):
    queryset = ExpenseRecord.objects.all()
    serializer_class = ExpenseRecordSerializer
    permission_classes = [AllowAny]
    pagination_class = None


class FinancialSummaryView(APIView):
    permission_classes = [AllowAny]

    def get(self, request):
        from django.db.models import Sum
        total_fees = FeePayment.objects.filter(status__in=['paid', 'partial']).aggregate(s=Sum('amount_paid'))['s'] or 0
        total_payroll = PayrollRecord.objects.filter(status='paid').aggregate(s=Sum('net_salary'))['s'] or 0
        total_expenses = ExpenseRecord.objects.aggregate(s=Sum('amount'))['s'] or 0
        return Response({
            'total_fees_collected': float(total_fees),
            'total_payroll_paid': float(total_payroll),
            'total_expenses': float(total_expenses),
            'net_balance': float(total_fees) - float(total_payroll) - float(total_expenses),
        })


class StudentAttendanceSerializer(serializers.ModelSerializer):
    student_username = serializers.CharField(source='student.username', read_only=True)
    student_name = serializers.CharField(source='student.full_name', read_only=True)
    subject_code = serializers.CharField(source='subject.code', read_only=True)

    class Meta:
        model = StudentAttendance
        fields = ['id', 'student', 'student_username', 'student_name', 'subject', 'subject_code', 'date', 'status', 'marked_by']


class StudentAttendanceViewSet(viewsets.ModelViewSet):
    queryset = StudentAttendance.objects.select_related('student', 'subject').all()
    serializer_class = StudentAttendanceSerializer
    permission_classes = [AllowAny]
    pagination_class = None

    def get_queryset(self):
        qs = super().get_queryset()
        student_id = self.request.query_params.get('student')
        if student_id:
            qs = qs.filter(student_id=student_id)
        return qs


class StaffLeaveRequestSerializer(serializers.ModelSerializer):
    staff_username = serializers.CharField(source='staff.username', read_only=True)
    staff_name = serializers.CharField(source='staff.full_name', read_only=True)
    staff_role = serializers.CharField(source='staff.role', read_only=True)

    class Meta:
        model = StaffLeaveRequest
        fields = ['id', 'staff', 'staff_username', 'staff_name', 'staff_role', 'leave_type', 'start_date', 'end_date', 'reason', 'status', 'reviewed_by', 'created_at']


class StaffLeaveRequestViewSet(viewsets.ModelViewSet):
    queryset = StaffLeaveRequest.objects.select_related('staff').all()
    serializer_class = StaffLeaveRequestSerializer
    permission_classes = [AllowAny]
    pagination_class = None

    def get_queryset(self):
        qs = super().get_queryset()
        staff_id = self.request.query_params.get('staff')
        if staff_id:
            qs = qs.filter(staff_id=staff_id)
        return qs

    @action(detail=True, methods=['post'])
    def review(self, request, pk=None):
        leave = self.get_object()
        actor = request.data.get('actor_username', '')
        actor_role = request.data.get('actor_role', ErpRole.COLLEGE_ADMIN)
        if leave.staff.username == actor:
            return Response({'detail': 'Self-approval of leave requests is not permitted.'}, status=status.HTTP_403_FORBIDDEN)
        decision = request.data.get('status', 'approved')
        leave.status = decision
        leave.reviewed_by = actor
        leave.save()
        log_audit(actor, actor_role, 'REVIEW_LEAVE', 'staff_leave', leave.staff.username, decision)
        return Response(self.get_serializer(leave).data)


class HostelAllocationSerializer(serializers.ModelSerializer):
    student_username = serializers.CharField(source='student.username', read_only=True)
    student_name = serializers.CharField(source='student.full_name', read_only=True)

    class Meta:
        model = HostelAllocation
        fields = ['id', 'student', 'student_username', 'student_name', 'hostel_name', 'room_number', 'bed_number', 'monthly_fee', 'status', 'allocated_by', 'allocated_at']


class HostelAllocationViewSet(viewsets.ModelViewSet):
    queryset = HostelAllocation.objects.select_related('student').all()
    serializer_class = HostelAllocationSerializer
    permission_classes = [AllowAny]
    pagination_class = None

    def get_queryset(self):
        qs = super().get_queryset()
        student_id = self.request.query_params.get('student')
        if student_id:
            qs = qs.filter(student_id=student_id)
        return qs


class PlacementDriveSerializer(serializers.ModelSerializer):
    applicant_count = serializers.IntegerField(source='applicants.count', read_only=True)
    applicant_ids = serializers.PrimaryKeyRelatedField(source='applicants', many=True, read_only=True)

    class Meta:
        model = PlacementDrive
        fields = ['id', 'company_name', 'role_title', 'package_lpa', 'drive_date', 'eligibility', 'applicant_count', 'applicant_ids', 'created_by', 'created_at']


class PlacementDriveViewSet(viewsets.ModelViewSet):
    queryset = PlacementDrive.objects.prefetch_related('applicants').all()
    serializer_class = PlacementDriveSerializer
    permission_classes = [AllowAny]
    pagination_class = None

    @action(detail=True, methods=['post'])
    def apply(self, request, pk=None):
        drive = self.get_object()
        student_id = request.data.get('student_id')
        student = ErpUser.objects.filter(id=student_id, role=ErpRole.STUDENT).first()
        if not student:
            return Response({'detail': 'Valid student required.'}, status=status.HTTP_400_BAD_REQUEST)
        drive.applicants.add(student)
        log_audit(student.username, student.role, 'APPLY_PLACEMENT', 'placement', drive.company_name, drive.role_title)
        return Response(self.get_serializer(drive).data)


class ErpUserPermissionsView(APIView):
    permission_classes = [AllowAny]

    def get(self, request, pk):
        user = ErpUser.objects.filter(pk=pk).first()
        if not user:
            return Response({'detail': 'User not found.'}, status=status.HTTP_404_NOT_FOUND)
        return Response({
            'user_id': user.id,
            'username': user.username,
            'role': user.role,
            'custom_permissions': user.custom_permissions or [],
            'available_keys': GRANULAR_PERMISSION_KEYS,
            'templates': ROLE_PERMISSION_TEMPLATES,
        })

    def post(self, request, pk):
        user = ErpUser.objects.filter(pk=pk).first()
        if not user:
            return Response({'detail': 'User not found.'}, status=status.HTTP_404_NOT_FOUND)
        template_key = request.data.get('template')
        if template_key and template_key in ROLE_PERMISSION_TEMPLATES:
            perms = ROLE_PERMISSION_TEMPLATES[template_key]
        else:
            perms = request.data.get('custom_permissions', [])
        user.custom_permissions = perms
        user.save(update_fields=['custom_permissions'])
        actor = request.data.get('actor_username', 'college_admin')
        actor_role = request.data.get('actor_role', ErpRole.COLLEGE_ADMIN)
        log_audit(actor, actor_role, 'UPDATE_USER_PERMISSIONS', 'rbac', user.username, f'{len(perms)} keys')
        return Response({'user_id': user.id, 'custom_permissions': user.custom_permissions})


class ErpSsoIssueView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        import secrets
        from datetime import timedelta
        user_id = request.data.get('user_id')
        college_slug = request.headers.get('X-Tenant-Slug') or request.data.get('college_slug', 'our-college')
        user = ErpUser.objects.filter(id=user_id, is_active=True).first()
        if not user:
            return Response({'detail': 'Active ERP user required.'}, status=status.HTTP_403_FORBIDDEN)
        token_str = secrets.token_urlsafe(48)
        expires_at = timezone.now() + timedelta(seconds=60)
        ErpSsoToken.objects.create(
            token=token_str,
            user=user,
            college_slug=college_slug,
            audience='library',
            expires_at=expires_at,
        )
        return Response({'token': token_str, 'expires_at': expires_at.isoformat(), 'college_slug': college_slug})


class ErpSsoVerifyView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        token_str = request.data.get('token', '')
        sso = ErpSsoToken.objects.select_related('user').filter(token=token_str, used_at__isnull=True).first()
        if not sso or sso.expires_at < timezone.now() or not sso.user.is_active:
            return Response({'detail': 'Invalid, expired, or used SSO token.'}, status=status.HTTP_401_UNAUTHORIZED)
        sso.used_at = timezone.now()
        sso.save(update_fields=['used_at'])
        u = sso.user
        return Response({
            'user_id': u.id,
            'username': u.username,
            'full_name': u.full_name,
            'email': u.email,
            'role': u.role,
            'college_slug': sso.college_slug,
            'audience': sso.audience,
            'custom_permissions': u.custom_permissions or [],
            'role_permissions': get_role_permissions(u.role),
        })
