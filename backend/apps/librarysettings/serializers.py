from rest_framework import serializers

from apps.librarysettings.models import LibrarySettings


class LibrarySettingsSerializer(serializers.ModelSerializer):
    loanPeriodDays = serializers.IntegerField(source="loan_period_days", min_value=1, max_value=90)
    maxConcurrentLoans = serializers.IntegerField(source="max_concurrent_loans", min_value=1, max_value=10)
    maxRenewalsPerLoan = serializers.IntegerField(source="max_renewals_per_loan", min_value=0, max_value=5)
    finePerDay = serializers.DecimalField(
        source="fine_per_day", max_digits=6, decimal_places=2, min_value=0, max_value=100
    )
    maxFinePerBook = serializers.DecimalField(
        source="max_fine_per_book", max_digits=8, decimal_places=2, min_value=0, max_value=5000
    )
    blockFineThreshold = serializers.DecimalField(
        source="block_fine_threshold", max_digits=8, decimal_places=2, min_value=0, max_value=10000
    )
    blockOverdueDays = serializers.IntegerField(source="block_overdue_days", min_value=1, max_value=90)
    reservationHoldDays = serializers.IntegerField(source="reservation_hold_days", min_value=1, max_value=14)
    dueReminderLeadDays = serializers.IntegerField(source="due_reminder_lead_days", min_value=1, max_value=14)
    academicYear = serializers.CharField(source="academic_year", max_length=20)
    collegeName = serializers.CharField(source="college_name", max_length=255)
    collegeAddress = serializers.CharField(source="college_address", max_length=255, required=False, allow_blank=True)
    collegePhone = serializers.CharField(source="college_phone", max_length=50, required=False, allow_blank=True)
    collegeAltPhone = serializers.CharField(source="college_alt_phone", max_length=50, required=False, allow_blank=True)
    collegeEmail = serializers.EmailField(source="college_email", required=False, allow_blank=True)
    libraryEmail = serializers.EmailField(source="library_email", required=False, allow_blank=True)
    officeHours = serializers.CharField(source="office_hours", max_length=100, required=False, allow_blank=True)
    workingHours = serializers.SerializerMethodField()

    class Meta:
        model = LibrarySettings
        fields = [
            "loanPeriodDays",
            "maxConcurrentLoans",
            "maxRenewalsPerLoan",
            "finePerDay",
            "maxFinePerBook",
            "blockFineThreshold",
            "blockOverdueDays",
            "reservationHoldDays",
            "dueReminderLeadDays",
            "workingHours",
            "academicYear",
            "collegeName",
            "collegeAddress",
            "collegePhone",
            "collegeAltPhone",
            "collegeEmail",
            "libraryEmail",
            "officeHours",
        ]

    def get_workingHours(self, obj):
        return {
            "open": obj.working_hours_open.strftime("%H:%M"),
            "close": obj.working_hours_close.strftime("%H:%M"),
        }

    def validate(self, attrs):
        working_hours = self.initial_data.get("workingHours")
        if working_hours:
            from datetime import datetime

            try:
                attrs["working_hours_open"] = datetime.strptime(working_hours["open"], "%H:%M").time()
                attrs["working_hours_close"] = datetime.strptime(working_hours["close"], "%H:%M").time()
            except (KeyError, ValueError) as exc:
                raise serializers.ValidationError({"workingHours": "Expected {open: 'HH:MM', close: 'HH:MM'}."}) from exc
        return attrs

    def update(self, instance, validated_data):
        for field, value in validated_data.items():
            setattr(instance, field, value)
        instance.save()
        return instance
