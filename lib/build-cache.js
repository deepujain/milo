export const CACHE_DIRS=new Set(['target','node_modules','.venv','venv','.tox','.gradle','.next','.repair','.repair-tools','.pulsar','.mypy_cache','.pytest_cache','.ruff_cache','__pycache__','.cache']);
// Agent scratch and repair tools may hold saved work; only rebuildable dependency/cache folders are automatic.
export const REBUILDABLE_DIRS=new Set([...CACHE_DIRS].filter(n=>!['.repair','.repair-tools','.pulsar'].includes(n)));
