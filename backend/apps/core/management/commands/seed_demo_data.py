"""
Seeds a minimal, idempotent set of demo accounts mirroring src/data/users.ts
and src/data/members.ts, so the API can be exercised end-to-end without a
full UI. Fixed-identity demo credentials are intentionally used here (not
the random-password production provisioning path in
accounts.services.ensure_student_user_for_member) — this command is for
local development/demos only; see import_real_catalogue (Phase 2+) for
real go-live data entry.

Further entity seeding (books, loans, fines, reservations, requests,
notices matching src/data/seedConfig.ts's SEED_COUNTS) is layered on in
later phases once those apps' models/services exist.
"""
from django.core.management.base import BaseCommand
from django.db import transaction

from apps.accounts.models import User
from apps.core.choices import Role
from apps.members.models import Member, MemberDepartment

DEMO_STAFF_ACCOUNTS = [
    {"username": "admin", "password": "admin123", "name": "System Administrator", "role": Role.ADMIN},
    {"username": "librarian", "password": "librarian123", "name": "Chief Librarian", "role": Role.LIBRARIAN},
    {"username": "staff", "password": "staff123", "name": "Circulation Staff", "role": Role.STAFF},
    {"username": "principal", "password": "principal123", "name": "College Principal", "role": Role.PRINCIPAL},
]

DEMO_MEMBER = {
    "member_id": "MEM-1001",
    "name": "Demo Student",
    "roll_number": "2026001",
    "department": MemberDepartment.SCIENCE,
    "academic_year": "2025-26",
    "email": "demo.student@example.com",
    "phone": "9876543210",
}

DEMO_STUDENT_PASSWORD = "student123"


class Command(BaseCommand):
    help = "Seeds demo staff/admin/student accounts for a tenant."

    def add_arguments(self, parser):
        parser.add_argument("--slug", default="our-college", help="Tenant slug (default: our-college)")

    def handle(self, *args, **options):
        from tenants.models import Tenant
        from tenants.db_context import configure_tenant_database, reset_current_tenant_db, set_current_tenant_db

        tenant = Tenant.objects.using("default").get(slug=options["slug"])
        alias = f"tenant_{tenant.pk}"
        configure_tenant_database(alias, tenant.database_name)
        tok = set_current_tenant_db(alias)
        try:
            with transaction.atomic(using=alias):
                self._seed(options)
        finally:
            reset_current_tenant_db(tok)

    def _seed(self, options):
        for account in DEMO_STAFF_ACCOUNTS:
            user, created = User.objects.get_or_create(
                username=account["username"],
                defaults={
                    "name": account["name"],
                    "role": account["role"],
                },
            )
            if created:
                user.set_password(account["password"])
                user.save(update_fields=["password"])
                self.stdout.write(self.style.SUCCESS(f"Created {account['role']} account '{account['username']}'."))
            else:
                self.stdout.write(f"'{account['username']}' already exists, skipping.")

            # Ensure staff user has a linked library Member record so they can borrow books
            if not user.member:
                dept = (
                    MemberDepartment.ADMINISTRATION
                    if account["role"] in [Role.ADMIN, Role.PRINCIPAL]
                    else (MemberDepartment.LIBRARY if account["role"] == Role.LIBRARIAN else MemberDepartment.GENERAL)
                )
                member_rec, _ = Member.objects.get_or_create(
                    roll_number=account["username"],
                    defaults={
                        "member_id": f"MEM-{account['username'].upper()}",
                        "name": account["name"],
                        "role": account["role"],
                        "department": dept,
                        "email": f"{account['username']}@pscollege.ac.in",
                        "phone": "9876543210",
                    },
                )
                user.member = member_rec
                user.save(update_fields=["member"])

        member, created = Member.objects.get_or_create(
            roll_number=DEMO_MEMBER["roll_number"],
            defaults={k: v for k, v in DEMO_MEMBER.items() if k != "roll_number"},
        )
        if created:
            self.stdout.write(self.style.SUCCESS(f"Created demo member '{member.member_id}'."))
        else:
            self.stdout.write(f"Member '{member.roll_number}' already exists, skipping.")

        student_user, created = User.objects.get_or_create(
            member=member,
            defaults={
                "username": member.roll_number,
                "name": member.name,
                "role": Role.STUDENT,
                "email": member.email,
                "phone": member.phone,
            },
        )
        if created:
            student_user.set_password(DEMO_STUDENT_PASSWORD)
            student_user.save(update_fields=["password"])
            self.stdout.write(self.style.SUCCESS(f"Created demo student login '{student_user.username}'."))
        else:
            self.stdout.write(f"Student login for '{member.roll_number}' already exists, skipping.")

        # Seed sample demo reservations if none exist
        from apps.circulation.models import Reservation, ReservationStatus
        from apps.catalogue.models import Book
        from apps.circulation.services import issue_book, reserve_book, return_book
        from django.utils import timezone
        from datetime import timedelta

        if Reservation.objects.count() == 0:
            books = list(Book.objects.filter(total_copies=1)[:3])
            m1 = Member.objects.filter(member_id="MEM-1001").first()
            m2, _ = Member.objects.get_or_create(
                roll_number="2026002",
                defaults={
                    "member_id": "MEM-1003",
                    "name": "Rahul Sahoo",
                    "department": MemberDepartment.SCIENCE,
                    "academic_year": "2025-26",
                    "email": "rahul.sahoo@pscollege.ac.in",
                    "phone": "9876543211",
                },
            )
            m3, _ = Member.objects.get_or_create(
                roll_number="2026003",
                defaults={
                    "member_id": "MEM-1004",
                    "name": "Priya Nayak",
                    "department": MemberDepartment.ARTS,
                    "academic_year": "2025-26",
                    "email": "priya.nayak@pscollege.ac.in",
                    "phone": "9876543212",
                },
            )
            if m1 and m2 and len(books) >= 2:
                b1 = books[0]
                if b1.available_copies > 0:
                    issue_book(member=m1, book=b1)
                reserve_book(member=m2, book=b1)
                if m3:
                    reserve_book(member=m3, book=b1)

                b2 = books[1]
                if b2.available_copies > 0:
                    l2 = issue_book(member=m2, book=b2)
                    reserve_book(member=m1, book=b2)
                    if l2.ok:
                        return_book(loan=l2.data)

                if len(books) >= 3 and m3:
                    b3 = books[2]
                    today = timezone.localdate()
                    Reservation.objects.create(
                        member=m3,
                        book=b3,
                        queue_position=1,
                        status=ReservationStatus.FULFILLED,
                        reserved_date=today - timedelta(days=10),
                        ready_date=today - timedelta(days=6),
                        expiry_date=today - timedelta(days=4),
                    )
                self.stdout.write(self.style.SUCCESS("Seeded demo reservations."))

        self.stdout.write(self.style.SUCCESS("Demo data seed complete."))
