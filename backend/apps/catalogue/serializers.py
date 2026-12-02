from django.db import models
from rest_framework import serializers

from .models import Book, BookCopy, BookImage, BookImageType, CopyStatus


class BookCopySerializer(serializers.ModelSerializer):
    bookId = serializers.PrimaryKeyRelatedField(source="book", read_only=True)
    accessionNumber = serializers.CharField(source="accession_number", read_only=True)
    copyNumber = serializers.IntegerField(source="copy_number", read_only=True)
    statusReason = serializers.CharField(source="status_reason", required=False, allow_null=True, allow_blank=True)
    statusChangedDate = serializers.DateTimeField(source="status_changed_date", read_only=True)
    shelfLocation = serializers.CharField(source="shelf_location", required=False, allow_null=True)
    addedDate = serializers.DateField(source="added_date", read_only=True)

    class Meta:
        model = BookCopy
        fields = [
            "id",
            "barcode",
            "bookId",
            "accessionNumber",
            "copyNumber",
            "status",
            "statusReason",
            "statusChangedDate",
            "shelfLocation",
            "addedDate",
        ]


class CopyStatusUpdateSerializer(serializers.Serializer):
    status = serializers.ChoiceField(choices=CopyStatus.choices)
    reason = serializers.CharField(required=False, allow_blank=True, allow_null=True)


class BookImageSerializer(serializers.ModelSerializer):
    bookId = serializers.PrimaryKeyRelatedField(source="book", read_only=True)
    imageUrl = serializers.SerializerMethodField()
    imageType = serializers.CharField(source="image_type")

    class Meta:
        model = BookImage
        fields = [
            "id",
            "bookId",
            "imageUrl",
            "imageType",
            "caption",
            "order",
            "created_at",
        ]

    def get_imageUrl(self, obj):
        if not obj.image:
            return None
        request = self.context.get("request")
        if request:
            return request.build_absolute_uri(obj.image.url)
        return obj.image.url


class BookSerializer(serializers.ModelSerializer):
    accessionNumber = serializers.CharField(source="accession_number")
    dateOfPurchase = serializers.DateField(source="date_of_purchase", required=False, allow_null=True)
    totalCopies = serializers.IntegerField(source="total_copies", min_value=1)
    availableCopies = serializers.IntegerField(source="available_copies", read_only=True)
    shelfLocation = serializers.CharField(source="shelf_location")
    libraryUseOnly = serializers.BooleanField(source="library_use_only", required=False, default=False)
    coverImage = serializers.ImageField(source="cover_image", required=False, allow_null=True)
    backCoverImage = serializers.ImageField(source="back_cover_image", required=False, allow_null=True)
    images = serializers.SerializerMethodField()
    acquisitionDate = serializers.DateField(source="acquisition_date", required=False, allow_null=True)
    acquisitionSource = serializers.CharField(
        source="acquisition_source", required=False, allow_null=True, allow_blank=True
    )
    subject = serializers.CharField(max_length=255, required=False, allow_null=True, allow_blank=True)
    addedDate = serializers.DateField(source="added_date", read_only=True)
    status = serializers.CharField(read_only=True)
    price = serializers.DecimalField(max_digits=10, decimal_places=2, required=False, allow_null=True, min_value=0, coerce_to_string=False)
    isRetired = serializers.BooleanField(source="is_retired", required=False)

    class Meta:
        model = Book
        fields = [
            "id",
            "accessionNumber",
            "title",
            "author",
            "category",
            "classification",
            "department",
            "dateOfPurchase",
            "price",
            "subject",
            "isbn",
            "publisher",
            "edition",
            "totalCopies",
            "availableCopies",
            "shelfLocation",
            "status",
            "libraryUseOnly",
            "isRetired",
            "coverImage",
            "backCoverImage",
            "images",
            "acquisitionDate",
            "acquisitionSource",
            "addedDate",
        ]

    def get_images(self, obj):
        request = self.context.get("request")
        items = []

        if obj.cover_image:
            try:
                url = request.build_absolute_uri(obj.cover_image.url) if request else obj.cover_image.url
            except Exception:
                url = ""
            if url:
                items.append({
                    "id": "front-cover",
                    "imageUrl": url,
                    "imageType": "front",
                    "caption": "Front Page",
                    "order": 0,
                })

        if obj.back_cover_image:
            try:
                url = request.build_absolute_uri(obj.back_cover_image.url) if request else obj.back_cover_image.url
            except Exception:
                url = ""
            if url:
                items.append({
                    "id": "back-cover",
                    "imageUrl": url,
                    "imageType": "back",
                    "caption": "Back Page",
                    "order": 1,
                })

        for img in obj.images.all():
            try:
                url = request.build_absolute_uri(img.image.url) if request else img.image.url
            except Exception:
                url = ""
            items.append({
                "id": str(img.id),
                "imageUrl": url,
                "imageType": img.image_type,
                "caption": img.caption or "Other Page",
                "order": img.order,
            })
        return items

    def _save_other_images(self, book):
        request = self.context.get("request")
        if not request:
            return

        deleted_ids = []
        data = getattr(request, "data", None)
        if data:
            if hasattr(data, "getlist"):
                deleted_ids = data.getlist("deletedImageIds") or data.getlist("deletedImageIds[]")
            if not deleted_ids and "deletedImageIds" in data:
                val = data.get("deletedImageIds")
                if isinstance(val, list):
                    deleted_ids = val
                elif isinstance(val, str) and val.strip():
                    deleted_ids = [val.strip()]

        if deleted_ids:
            if "back-cover" in deleted_ids:
                book.back_cover_image = None
                book.save(update_fields=["back_cover_image"])
            if "front-cover" in deleted_ids:
                book.cover_image = None
                book.save(update_fields=["cover_image"])
            book.images.filter(id__in=[i for i in deleted_ids if i not in ("front-cover", "back-cover")]).delete()

        files = []
        req_files = getattr(request, "FILES", None)
        if req_files:
            if hasattr(req_files, "getlist"):
                files = (
                    req_files.getlist("otherImages")
                    or req_files.getlist("other_images")
                    or req_files.getlist("otherImages[]")
                    or req_files.getlist("images")
                    or req_files.getlist("images[]")
                )

        if files:
            start_idx = 0
            if not book.cover_image:
                book.cover_image = files[0]
                book.save(update_fields=["cover_image"])
                start_idx += 1
            if not book.back_cover_image and len(files) > start_idx:
                book.back_cover_image = files[start_idx]
                book.save(update_fields=["back_cover_image"])
                start_idx += 1

            remaining_files = files[start_idx:]
            if remaining_files:
                current_max_order = book.images.aggregate(m=models.Max("order"))["m"] or 1
                new_images = [
                    BookImage(
                        book=book,
                        image=file,
                        image_type=BookImageType.OTHER,
                        order=current_max_order + idx + 1,
                    )
                    for idx, file in enumerate(remaining_files)
                ]
                BookImage.objects.bulk_create(new_images)

    def validate(self, attrs):
        if "subject" in attrs and attrs["subject"] is not None:
            attrs["subject"] = attrs["subject"].strip() or None
        return attrs

    def create(self, validated_data):
        from .services import create_book

        total_copies = validated_data.pop("total_copies", 1)
        result = create_book(total_copies=total_copies, **validated_data)
        if not result.ok:
            raise serializers.ValidationError({"detail": result.error})
        book = result.data
        self._save_other_images(book)
        return book

    def update(self, instance, validated_data):
        from .services import update_book

        result = update_book(book=instance, **validated_data)
        if not result.ok:
            raise serializers.ValidationError({"detail": result.error})
        book = result.data
        self._save_other_images(book)
        return book
