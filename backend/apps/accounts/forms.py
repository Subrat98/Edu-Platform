"""
Django admin forms bound to our custom User model. Django's built-in
UserCreationForm/UserChangeForm hardcode Meta.model to the stock auth.User,
so they must be subclassed (not reused directly) whenever AUTH_USER_MODEL
is swapped — otherwise the django-admin "add user" page breaks.
"""
from django.contrib.auth.forms import UserChangeForm as DjangoUserChangeForm
from django.contrib.auth.forms import UserCreationForm as DjangoUserCreationForm

from .models import User


class UserCreationForm(DjangoUserCreationForm):
    class Meta(DjangoUserCreationForm.Meta):
        model = User
        fields = ("username", "name", "role")


class UserChangeForm(DjangoUserChangeForm):
    class Meta(DjangoUserChangeForm.Meta):
        model = User
        fields = "__all__"
