"""Shared effective-access helper for multi-tenant RBAC."""

ALL_MODULE_KEYS = [
    'menu-sections',
    'pages',
    'departments',
    'notices',
    'hostels',
    'gallery',
    'contact-messages',
    'documents',
    'erp',
    'library',
]


def get_effective_permissions(tenant, user=None) -> dict:
    """Return effective permissions = enabled for college AND granted to user.

    Superusers get full access. Missing or malformed permission data fails
    closed (empty resources/actions/sections = NO access).
    """
    if user is not None and getattr(user, 'is_superuser', False):
        return {
            'resources': list(ALL_MODULE_KEYS),
            'actions': {
                k: {'read': True, 'create': True, 'edit': True, 'delete': True}
                for k in ALL_MODULE_KEYS
            },
            'sections': None,  # superuser sees all sections
        }

    raw = getattr(tenant, 'permissions', None)
    if not isinstance(raw, dict):
        return {'resources': [], 'actions': {}, 'sections': []}

    resources = raw.get('resources')
    actions = raw.get('actions')
    sections = raw.get('sections')

    safe_resources = [str(r) for r in resources] if isinstance(resources, list) else []
    safe_actions = actions if isinstance(actions, dict) else {}
    safe_sections = [str(s) for s in sections] if isinstance(sections, list) else []

    return {
        'resources': safe_resources,
        'actions': safe_actions,
        'sections': safe_sections,
    }


def has_module_access(tenant, user, module_key: str) -> bool:
    """Server-side check: True iff user is superuser or module is enabled for tenant."""
    if user is not None and getattr(user, 'is_superuser', False):
        return True
    if tenant is None or not getattr(tenant, 'is_active', True):
        return False
    eff = get_effective_permissions(tenant, user)
    return module_key in eff['resources']
