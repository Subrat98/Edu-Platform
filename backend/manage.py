#!/usr/bin/env python
import glob, os, sys


def use_local_libpq():
    """On Windows, let psycopg use the libpq.dll from a local PostgreSQL install.

    psycopg-binary's bundled DLL can be blocked by Windows Application Control
    (Smart App Control). Pointing psycopg at PostgreSQL's own libpq avoids that.
    Set PG_BIN to override the folder that is searched for.
    """
    if os.name != 'nt':
        return
    candidates = [os.environ['PG_BIN']] if os.environ.get('PG_BIN') else sorted(
        glob.glob(r'C:\Program Files\PostgreSQL\*\bin'), reverse=True,
        key=lambda p: [int(x) if x.isdigit() else 0 for x in os.path.basename(os.path.dirname(p)).split('.')])
    for pg_bin in candidates:
        if os.path.isfile(os.path.join(pg_bin, 'libpq.dll')):
            os.environ['PATH'] = pg_bin + os.pathsep + os.environ.get('PATH', '')
            os.environ.setdefault('PSYCOPG_IMPL', 'python')
            return


if __name__ == '__main__':
    use_local_libpq()
    os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'config.settings')
    from django.core.management import execute_from_command_line
    execute_from_command_line(sys.argv)
