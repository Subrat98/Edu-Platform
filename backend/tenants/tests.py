from types import SimpleNamespace
from django.test import SimpleTestCase

from .permissions_helper import ALL_MODULE_KEYS, get_effective_permissions, has_module_access


class EffectivePermissionsTests(SimpleTestCase):
    def test_superuser_gets_full_access(self):
        tenant = SimpleNamespace(is_active=True, permissions={})
        user = SimpleNamespace(is_superuser=True)
        eff = get_effective_permissions(tenant, user)
        self.assertEqual(eff['resources'], ALL_MODULE_KEYS)
        self.assertTrue(has_module_access(tenant, user, 'erp'))
        self.assertTrue(has_module_access(tenant, user, 'library'))

    def test_sub_user_with_both_erp_and_library(self):
        tenant = SimpleNamespace(
            is_active=True,
            permissions={'resources': ['notices', 'erp', 'library'], 'actions': {'erp': {'read': True}}, 'sections': ['home']},
        )
        user = SimpleNamespace(is_superuser=False)
        eff = get_effective_permissions(tenant, user)
        self.assertIn('erp', eff['resources'])
        self.assertIn('library', eff['resources'])
        self.assertTrue(has_module_access(tenant, user, 'erp'))
        self.assertTrue(has_module_access(tenant, user, 'library'))

    def test_sub_user_with_only_library(self):
        tenant = SimpleNamespace(is_active=True, permissions={'resources': ['library'], 'actions': {}, 'sections': []})
        user = SimpleNamespace(is_superuser=False)
        self.assertFalse(has_module_access(tenant, user, 'erp'))
        self.assertTrue(has_module_access(tenant, user, 'library'))

    def test_missing_or_malformed_permissions_fail_closed(self):
        tenant = SimpleNamespace(is_active=True, permissions=None)
        user = SimpleNamespace(is_superuser=False)
        eff = get_effective_permissions(tenant, user)
        self.assertEqual(eff, {'resources': [], 'actions': {}, 'sections': []})
        self.assertFalse(has_module_access(tenant, user, 'erp'))
        self.assertFalse(has_module_access(tenant, user, 'library'))
