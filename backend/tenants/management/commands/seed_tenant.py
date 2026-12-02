import json
from pathlib import Path
from django.core.management import BaseCommand, CommandError, call_command
from tenants.models import Tenant
from tenants.db_context import configure_tenant_database, set_current_tenant_db, reset_current_tenant_db
from cms.models import Notice, Department, Page, MenuSection, Hostel, HostelRoomType, HostelFeeHead, HostelFee, HostelMessMenu, HostelNotice

NIRF_PAGE_CONTENT = json.dumps({
    'version': 1,
    'template': 'nirf',
    'blocks': [
        {'id': 'nirf-hero', 'type': 'hero', 'title': 'NIRF', 'subtitle': 'National Institutional Ranking Framework', 'buttonText': 'Visit NIRF India', 'link': 'https://www.nirfindia.org'},
        {'id': 'nirf-heading-1', 'type': 'heading', 'title': 'About NIRF'},
        {'id': 'nirf-text-1', 'type': 'text', 'text': "The National Institutional Ranking Framework (NIRF) is an annual ranking system introduced by India's Ministry of Education in 2015 to rank institutions of higher education across the country. Institutions submit verified data each year, which is independently assessed to produce category-wise rankings (overall, university, college, engineering, management, and more)."},
        {'id': 'nirf-heading-2', 'type': 'heading', 'title': 'How Institutions Are Ranked'},
        {'id': 'nirf-list-1', 'type': 'list', 'title': 'The 5 NIRF Parameters', 'items': [
            'Teaching, Learning & Resources (TLR)',
            'Research and Professional Practice (RP)',
            'Graduation Outcomes (GO)',
            'Outreach and Inclusivity (OI)',
            'Perception (PR)',
        ]},
        {'id': 'nirf-documents-1', 'type': 'documents', 'title': 'NIRF Reports & Submissions', 'documentsCategory': 'nirf'},
    ],
})

class Command(BaseCommand):
    help = 'Migrate and seed initial data (notices, departments, pages, menu sections) for a tenant database.'

    def add_arguments(self, parser):
        parser.add_argument('--slug', required=True, help='Tenant slug')
        parser.add_argument('--fixture', help='Path to JSON fixture file')
        parser.add_argument('--overwrite', action='store_true', help='Overwrite existing items')

    def handle(self, *args, **options):
        slug = options['slug'].strip().lower()
        tenant = Tenant.objects.using('default').filter(slug=slug, is_active=True).first()
        if not tenant:
            raise CommandError(f'Tenant with slug "{slug}" not found in central registry.')

        alias = f'tenant_{tenant.pk}'
        configure_tenant_database(alias, tenant.database_name)
        self.stdout.write(f'Ensuring migrations are applied to {tenant.database_name}...')
        call_command('migrate', database=alias, interactive=False, verbosity=1)

        fixture_path = options.get('fixture')
        if not fixture_path:
            default_fix = Path(__file__).resolve().parent.parent.parent.parent / 'fixtures' / 'initial_college_data.json'
            if default_fix.exists():
                fixture_path = str(default_fix)

        if fixture_path and Path(fixture_path).exists():
            self.stdout.write(f'Loading data from fixture: {fixture_path}')
            call_command('tenant_data_backup', 'import', slug=slug, file=fixture_path, overwrite=options.get('overwrite', False))
            self.stdout.write(self.style.SUCCESS(f'Successfully initialized and ready: {slug} ({tenant.database_name})'))
            return

        token = set_current_tenant_db(alias)
        try:
            # Seed departments if empty
            if not Department.objects.using(alias).exists():
                depts = [
                    {'name': 'Physics', 'slug': 'physics', 'faculty': 'Faculty of Science', 'programmes': ['B.Sc.', 'M.Sc.', 'Ph.D.']},
                    {'name': 'Chemistry', 'slug': 'chemistry', 'faculty': 'Faculty of Science', 'programmes': ['B.Sc.', 'M.Sc.', 'Ph.D.']},
                    {'name': 'Mathematics', 'slug': 'mathematics', 'faculty': 'Faculty of Science', 'programmes': ['B.Sc.', 'M.Sc.', 'Ph.D.']},
                    {'name': 'English', 'slug': 'english', 'faculty': 'Faculty of Arts', 'programmes': ['B.A.', 'M.A.', 'Ph.D.']},
                    {'name': 'History', 'slug': 'history', 'faculty': 'Faculty of Arts', 'programmes': ['B.A.', 'M.A.']},
                    {'name': 'Commerce', 'slug': 'commerce', 'faculty': 'Faculty of Commerce', 'programmes': ['B.Com.', 'M.Com.']},
                ]
                for d in depts:
                    Department.objects.using(alias).create(**d)
                self.stdout.write(self.style.SUCCESS('Seeded 6 departments.'))

            # Seed notices if empty
            if not Notice.objects.using(alias).exists():
                notices_data = [
                    {'title': 'Online Examination Form Fill-up — Semester Examination', 'category': 'examination'},
                    {'title': 'Admission open for undergraduate programmes 2026–27', 'category': 'admission'},
                    {'title': 'Academic Calendar for the session 2026–27 released', 'category': 'general'},
                    {'title': 'Walk-in interview for guest faculty positions', 'category': 'recruitment'},
                    {'title': 'Inter-college cultural festival — registration notice', 'category': 'event'},
                    {'title': 'Tender notice for campus laboratory equipment', 'category': 'tender'},
                    {'title': 'UG second semester results published', 'category': 'result'},
                ]
                for n in notices_data:
                    Notice.objects.using(alias).create(**n)
                self.stdout.write(self.style.SUCCESS('Seeded 7 notices.'))

            # Seed menu sections if empty
            if not MenuSection.objects.using(alias).exists():
                sections_data = [
                    {'title': 'Home', 'slug': 'home', 'link': '/', 'sort_order': 1},
                    {'title': 'About Us', 'slug': 'about', 'link': '/about/overview', 'sort_order': 2},
                    {'title': 'Administration', 'slug': 'administration', 'link': '/administration/overview', 'sort_order': 3},
                    {'title': 'Academics', 'slug': 'academics', 'link': '/academics/overview', 'sort_order': 4},
                    {'title': 'Admission', 'slug': 'admission', 'link': '/admission/ug', 'sort_order': 5},
                    {'title': 'Examination', 'slug': 'examination', 'link': '/examination', 'sort_order': 6},
                    {'title': 'NAAC', 'slug': 'naac', 'link': '/naac', 'sort_order': 7},
                    {'title': 'IQAC', 'slug': 'iqac', 'link': '/iqac', 'sort_order': 8},
                    {'title': 'R&D', 'slug': 'research', 'link': '/research', 'sort_order': 9},
                    {'title': 'Extn. Activities', 'slug': 'extension-activities', 'link': '/extension-activities', 'sort_order': 10},
                    {'title': 'Library', 'slug': 'library', 'link': '/library', 'sort_order': 11},
                    {'title': 'Alumni Cell', 'slug': 'alumni', 'link': '/alumni', 'sort_order': 12},
                    {'title': 'Cells and Centers', 'slug': 'cells-centers', 'link': '/cells-centers', 'sort_order': 13},
                    {'title': 'NIRF', 'slug': 'nirf', 'link': '/more/nirf', 'sort_order': 14},
                    {'title': 'OPAC', 'slug': 'opac', 'link': '/more/opac', 'sort_order': 15},
                    {'title': 'RTI', 'slug': 'rti', 'link': '/more/rti', 'sort_order': 16},
                    {'title': 'Recruitment', 'slug': 'recruitment', 'link': '/more/recruitment', 'sort_order': 17},
                    {'title': 'Endowments', 'slug': 'endowments', 'link': '/more/endowments', 'sort_order': 18},
                    {'title': 'Facilities', 'slug': 'facilities', 'link': '/more/facilities', 'sort_order': 19},
                    {'title': 'Centralized Facilities', 'slug': 'centralized-facilities', 'link': '/more/centralized-facilities', 'sort_order': 20},
                    {'title': 'International', 'slug': 'international', 'link': '/more/international', 'sort_order': 21},
                    {'title': 'Sports Council', 'slug': 'sports', 'link': '/more/sports', 'sort_order': 22},
                    {'title': 'RUSA', 'slug': 'rusa', 'link': '/more/rusa', 'sort_order': 23},
                    {'title': 'OTG Monitoring', 'slug': 'otg-monitoring', 'link': '/more/otg-monitoring', 'sort_order': 24},
                    {'title': 'NAD', 'slug': 'nad', 'link': '/more/nad', 'sort_order': 25},
                    {'title': 'ABC', 'slug': 'abc', 'link': '/more/abc', 'sort_order': 26},
                    {'title': 'Samarth Portal', 'slug': 'samarth-portal', 'link': '/more/samarth-portal', 'sort_order': 27},
                    {'title': 'E-Office', 'slug': 'e-office', 'link': '/more/e-office', 'sort_order': 28},
                    {'title': 'Notices', 'slug': 'notices', 'link': '/notices', 'sort_order': 29},
                ]
                for s in sections_data:
                    MenuSection.objects.using(alias).create(**s)
                self.stdout.write(self.style.SUCCESS(f'Seeded {len(sections_data)} menu bar sections.'))

            # Seed sample pages if empty
            if not Page.objects.using(alias).exists():
                pages_data = [
                    {'title': 'About Our College', 'slug': 'overview', 'section': 'about', 'show_in_dropdown': True, 'content': 'Welcome to Our College. Dedicated to excellence in higher education and research.'},
                    {'title': 'Vision and Mission', 'slug': 'vision-mission', 'section': 'about', 'show_in_dropdown': True, 'content': 'Our vision is to provide quality higher education fostering research and innovation.'},
                    {'title': 'Administration Overview', 'slug': 'administration-overview', 'section': 'administration', 'show_in_dropdown': False, 'content': 'Leadership, governance, statutory bodies, and administrative offices of Our College.'},
                    {'title': 'Academics Overview', 'slug': 'academics-overview', 'section': 'academics', 'show_in_dropdown': False, 'content': 'Explore academic programmes, faculties, departments, syllabus, and academic calendar.'},
                    {'title': 'Admissions Overview', 'slug': 'admission-overview', 'section': 'admission', 'show_in_dropdown': False, 'content': 'Undergraduate, Postgraduate, and Ph.D. admission guidelines, eligibility, and schedules.'},
                    {'title': 'Examination Cell', 'slug': 'examination-overview', 'section': 'examination', 'show_in_dropdown': False, 'content': 'Examination schedules, notifications, rules, results, and student portal.'},
                    {'title': 'NAAC Accreditation', 'slug': 'naac', 'section': 'naac', 'show_in_dropdown': False, 'content': 'NAAC accreditation status, SSR reports, and institutional quality benchmarks.'},
                    {'title': 'Internal Quality Assurance Cell (IQAC)', 'slug': 'iqac', 'section': 'iqac', 'show_in_dropdown': False, 'content': 'IQAC composition, AQAR reports, quality initiatives, and meeting minutes.'},
                    {'title': 'Research & Development (R&D)', 'slug': 'research', 'section': 'research', 'show_in_dropdown': False, 'content': 'Research projects, publications, grants, and innovation cell activities.'},
                    {'title': 'Extension Activities', 'slug': 'extension-activities', 'section': 'extension-activities', 'show_in_dropdown': False, 'content': 'NCC, NSS, Youth Red Cross (YRC), and community outreach programmes.'},
                    {'title': 'Central Library', 'slug': 'library', 'section': 'library', 'show_in_dropdown': False, 'content': 'Central library resources, e-journals, digital repository, and reading rooms.'},
                    {'title': 'Alumni Cell', 'slug': 'alumni', 'section': 'alumni', 'show_in_dropdown': False, 'content': 'Alumni association, notable graduates, events, and registration.'},
                    {'title': 'Cells and Centers', 'slug': 'cells-centers', 'section': 'cells-centers', 'show_in_dropdown': False, 'content': 'Specialized academic, career guidance, grievance redressal, and welfare cells.'},
                    {'title': 'NIRF Ranking & Data', 'slug': 'nirf', 'section': 'nirf', 'show_in_dropdown': False, 'content': NIRF_PAGE_CONTENT},
                    {'title': 'OPAC Library Catalogue', 'slug': 'opac', 'section': 'opac', 'show_in_dropdown': False, 'content': 'Online Public Access Catalogue for searching library books and journals.'},
                    {'title': 'Right to Information (RTI)', 'slug': 'rti', 'section': 'rti', 'show_in_dropdown': False, 'content': 'Statutory RTI disclosures, Public Information Officers, and guidelines.'},
                    {'title': 'Recruitment & Careers', 'slug': 'recruitment', 'section': 'recruitment', 'show_in_dropdown': False, 'content': 'Faculty and non-teaching staff recruitment notifications and application forms.'},
                    {'title': 'Endowments & Scholarships', 'slug': 'endowments', 'section': 'endowments', 'show_in_dropdown': False, 'content': 'Student scholarships, endowments, prizes, and financial assistance.'},
                    {'title': 'Campus Facilities', 'slug': 'facilities', 'section': 'facilities', 'show_in_dropdown': False, 'content': 'Classrooms, laboratories, auditorium, hostels, and campus amenities.'},
                    {'title': 'Centralized Facilities', 'slug': 'centralized-facilities', 'section': 'centralized-facilities', 'show_in_dropdown': False, 'content': 'Central instrumentation, computer center, and shared research facilities.'},
                    {'title': 'International Relations', 'slug': 'international', 'section': 'international', 'show_in_dropdown': False, 'content': 'International collaborations, MoUs, and exchange programmes.'},
                    {'title': 'Sports Council', 'slug': 'sports', 'section': 'sports', 'show_in_dropdown': False, 'content': 'Sports facilities, athletic events, tournaments, and achievements.'},
                    {'title': 'RUSA Projects & Grants', 'slug': 'rusa', 'section': 'rusa', 'show_in_dropdown': False, 'content': 'Rashtriya Uchchatar Shiksha Abhiyan (RUSA) infrastructure and academic grants.'},
                    {'title': 'OTG Monitoring', 'slug': 'otg-monitoring', 'section': 'otg-monitoring', 'show_in_dropdown': False, 'content': 'On-the-ground monitoring reports and compliance dashboards.'},
                    {'title': 'National Academic Depository (NAD)', 'slug': 'nad', 'section': 'nad', 'show_in_dropdown': False, 'content': 'Digital academic awards and certificate verification via NAD.'},
                    {'title': 'Academic Bank of Credits (ABC)', 'slug': 'abc', 'section': 'abc', 'show_in_dropdown': False, 'content': 'ABC registration, credit transfer, and NEP 2020 compliance details.'},
                    {'title': 'Samarth Portal', 'slug': 'samarth-portal', 'section': 'samarth-portal', 'show_in_dropdown': False, 'content': 'e-Governance suite for student, faculty, and administrative services.'},
                    {'title': 'e-Office Portal', 'slug': 'e-office', 'section': 'e-office', 'show_in_dropdown': False, 'content': 'Digital file movement and paperless office portal for staff.'},
                ]
                for p in pages_data:
                    Page.objects.using(alias).create(**p)
                self.stdout.write(self.style.SUCCESS(f'Seeded {len(pages_data)} initial content pages.'))

            # Seed hostel data if empty
            if not Hostel.objects.using(alias).exists():
                common_facilities = ['24x7 Security', 'Wi-Fi Internet', 'Study Hall', 'Indoor Games Room', 'Laundry Service', 'RO Drinking Water', 'Power Backup']
                hostels_data = [
                    {
                        'name': 'Boys Hostel A', 'slug': 'boys-hostel-a', 'hostel_type': 'boys', 'capacity': 200,
                        'location': 'North Campus, Block C',
                        'warden_name': 'Mr. Ramesh Kumar', 'warden_phone': '+91 98765 43210', 'warden_email': 'warden.boys@ourcollege.ac.in',
                        'description': 'A well-maintained residential facility for male students, located within walking distance of the main academic block.',
                        'facilities': common_facilities,
                        'rules_text': 'Residents must sign the attendance register daily. Campus entry is restricted after 10:00 PM on weekdays. Ragging of any kind is strictly prohibited and will lead to immediate expulsion from the hostel.',
                        'admission_process': 'Submit the hostel admission form along with a copy of the admission receipt and two passport-size photographs to the warden\'s office.',
                        'important_dates': 'Hostel admission applications open in the last week of June and close by mid-July each academic year.',
                        'payment_instructions': 'Hostel fees can be paid online through the student portal or via demand draft in favour of "Our College Hostel Fund".',
                        'bank_details': 'Account Name: Our College Hostel Fund\nBank: State Bank of India\nAccount No.: 1234567890\nIFSC: SBIN0001234',
                        'is_published': True, 'sort_order': 1,
                    },
                    {
                        'name': 'Girls Hostel B', 'slug': 'girls-hostel-b', 'hostel_type': 'girls', 'capacity': 150,
                        'location': 'South Campus, Block D',
                        'warden_name': 'Mrs. Sunita Patel', 'warden_phone': '+91 98765 11223', 'warden_email': 'warden.girls@ourcollege.ac.in',
                        'description': 'A secure residential facility for female students, offering a supportive environment close to the library and academic blocks.',
                        'facilities': common_facilities + ['CCTV Surveillance'],
                        'rules_text': 'Residents must sign the attendance register daily. Campus entry is restricted after 9:00 PM on weekdays. Visitors are permitted only in the designated common area during visiting hours.',
                        'admission_process': 'Submit the hostel admission form along with a copy of the admission receipt and two passport-size photographs to the warden\'s office.',
                        'important_dates': 'Hostel admission applications open in the last week of June and close by mid-July each academic year.',
                        'payment_instructions': 'Hostel fees can be paid online through the student portal or via demand draft in favour of "Our College Hostel Fund".',
                        'bank_details': 'Account Name: Our College Hostel Fund\nBank: State Bank of India\nAccount No.: 1234567890\nIFSC: SBIN0001234',
                        'is_published': True, 'sort_order': 2,
                    },
                ]
                hostels_by_slug = {}
                for h in hostels_data:
                    hostels_by_slug[h['slug']] = Hostel.objects.using(alias).create(**h)
                self.stdout.write(self.style.SUCCESS(f'Seeded {len(hostels_data)} hostels.'))

                room_types_by_hostel = {}
                for hslug, category, seats, is_ac, bathroom in [
                    ('boys-hostel-a', 'single', 1, False, 'attached'),
                    ('girls-hostel-b', 'double', 2, False, 'common'),
                ]:
                    rt = HostelRoomType.objects.using(alias).create(
                        hostel=hostels_by_slug[hslug], category=category, seats_per_room=seats,
                        is_ac=is_ac, bathroom_type=bathroom, room_count=40, vacant_count=6, is_published=True,
                    )
                    room_types_by_hostel[hslug] = rt
                self.stdout.write(self.style.SUCCESS('Seeded hostel room types.'))

                fee_heads_data = [
                    {'name': 'Admission Fee', 'slug': 'admission-fee', 'fee_type': 'one_time', 'frequency': 'one_time', 'sort_order': 1},
                    {'name': 'Room Rent', 'slug': 'room-rent', 'fee_type': 'recurring', 'frequency': 'term', 'sort_order': 2},
                    {'name': 'Mess Charges', 'slug': 'mess-charges', 'fee_type': 'recurring', 'frequency': 'monthly', 'sort_order': 3},
                    {'name': 'Caution Deposit', 'slug': 'caution-deposit', 'fee_type': 'refundable', 'frequency': 'one_time', 'sort_order': 4},
                ]
                fee_heads_by_slug = {}
                for fh in fee_heads_data:
                    fee_heads_by_slug[fh['slug']] = HostelFeeHead.objects.using(alias).create(**fh)
                self.stdout.write(self.style.SUCCESS(f'Seeded {len(fee_heads_data)} hostel fee heads.'))

                fee_amounts = {'admission-fee': 5000, 'room-rent': 15000, 'mess-charges': 3500, 'caution-deposit': 5000}
                fee_count = 0
                for hslug, rt in room_types_by_hostel.items():
                    for head_slug, amount in fee_amounts.items():
                        HostelFee.objects.using(alias).create(
                            hostel=hostels_by_slug[hslug], room_type=rt, fee_head=fee_heads_by_slug[head_slug],
                            academic_year='2026-2027', category='general', amount=amount, is_active=True,
                        )
                        fee_count += 1
                self.stdout.write(self.style.SUCCESS(f'Seeded {fee_count} hostel fee rows.'))

                mess_cycle = {
                    'breakfast': 'Bread, Butter/Jam, Boiled Eggs, Tea/Coffee',
                    'lunch': 'Rice, Dal, Mixed Vegetable Curry, Curd, Salad',
                    'snacks': 'Tea/Coffee, Biscuits or Samosa',
                    'dinner': 'Chapati, Paneer/Vegetable Curry, Rice, Dal',
                }
                days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
                mess_count = 0
                for hostel_obj in hostels_by_slug.values():
                    for day in days:
                        for meal, items in mess_cycle.items():
                            HostelMessMenu.objects.using(alias).create(hostel=hostel_obj, day=day, meal=meal, items=items)
                            mess_count += 1
                self.stdout.write(self.style.SUCCESS(f'Seeded {mess_count} hostel mess menu rows.'))

                notices_data = [
                    {'hostel': hostels_by_slug['boys-hostel-a'], 'title': 'Boys Hostel A — Provisional Selection List 2026-27', 'notice_type': 'selection_list', 'academic_year': '2026-2027', 'description': 'Provisional list of selected candidates for Boys Hostel A. Report to the warden\'s office with original documents within 7 days.'},
                    {'hostel': hostels_by_slug['girls-hostel-b'], 'title': 'Girls Hostel B — Waiting List 2026-27', 'notice_type': 'waiting_list', 'academic_year': '2026-2027', 'description': 'Waiting list candidates for Girls Hostel B will be contacted as vacancies arise.'},
                    {'hostel': None, 'title': 'Hostel Fee Payment Deadline Extended', 'notice_type': 'general', 'academic_year': '2026-2027', 'description': 'The deadline for hostel fee payment for all hostels has been extended by two weeks.'},
                ]
                for n in notices_data:
                    HostelNotice.objects.using(alias).create(**n)
                self.stdout.write(self.style.SUCCESS(f'Seeded {len(notices_data)} hostel notices.'))

            self.stdout.write(self.style.SUCCESS(f'Successfully initialized and ready: {slug} ({tenant.database_name})'))
        finally:
            reset_current_tenant_db(token)
