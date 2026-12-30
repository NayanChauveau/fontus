"""Local development database: one Postgres in docker compose, as in the other sites of the kit.

No Supabase CLI: `pnpm db:start` runs the same pinned Postgres image as production and CI, bound to
127.0.0.1 only, and the SQL migrations live in migrations/ (copied to /app/migrations in the ops
image, unchanged).
"""
import json
from pathlib import Path
import unittest

ROOT = Path(__file__).resolve().parents[1]
PG_IMAGE = 'postgres:18.7-alpine@sha256:b6972e1115a4ff8eba5d7f7d19184926d1e16d7d1136ae1e1a7ebf286da0f015'
LOCAL_URL = 'postgresql://fontus:fontus_local_only@127.0.0.1:5437/fontus_dev'
MIGRATIONS = [
    '20260902120000_network_cache.sql',
    '20260902130000_analyses_cache.sql',
    '20260902140000_parameters.sql',
    '20260902160000_norms.sql',
    '20260902170000_hardening.sql',
    '20261226120000_samples_per_network.sql',
]


def read(name):
    return (ROOT / name).read_text(encoding='utf-8')


class LocalDatabaseTest(unittest.TestCase):
    def test_compose_runs_the_pinned_postgres_on_loopback(self):
        compose = read('docker-compose.yml')
        self.assertIn(f'image: {PG_IMAGE}', compose)
        self.assertIn("- '127.0.0.1:5437:5432'", compose)
        self.assertIn('- pgdata18:/var/lib/postgresql', compose)
        self.assertIn("pg_isready -U fontus -d fontus_dev", compose)
        self.assertRegex(compose, r'(?m)^volumes:\n(\s+#.*\n)*\s+pgdata18:')

    def test_ci_production_and_local_pin_the_same_image(self):
        self.assertIn(PG_IMAGE, read('.github/workflows/ci.yml'))
        self.assertIn(PG_IMAGE, read('docker-compose.prod.yml'))

    def test_env_example_points_at_the_local_postgres(self):
        self.assertIn(f'DATABASE_URL={LOCAL_URL}', read('.env.example'))

    def test_scripts_start_stop_and_migrate_the_local_postgres(self):
        scripts = json.loads(read('package.json'))['scripts']
        self.assertEqual(scripts['db:start'], 'docker compose up -d --wait postgres')
        self.assertEqual(scripts['db:stop'], 'docker compose stop postgres')
        self.assertIn('MIGRATIONS_DIR=migrations', scripts['db:migrate'])
        self.assertIn('scripts/run-migrations.mjs', scripts['db:migrate'])

    def test_no_supabase_cli_left(self):
        package = json.loads(read('package.json'))
        self.assertFalse([name for name in package['scripts'] if 'supabase' in name])
        self.assertNotIn('supabase', package.get('devDependencies', {}))
        self.assertNotIn('supabase', package.get('dependencies', {}))
        self.assertNotIn('supabase', package.get('pnpm', {}).get('onlyBuiltDependencies', []))
        self.assertNotRegex(read('pnpm-workspace.yaml'), r'(?m)^\s+supabase:')
        self.assertFalse((ROOT / 'supabase').exists())

    def test_migrations_keep_their_files_and_order(self):
        self.assertEqual(sorted(p.name for p in (ROOT / 'migrations').glob('*.sql')), MIGRATIONS)


if __name__ == '__main__':
    unittest.main()
