"""Loaded by every Python started while a run records what its tests read (reads.py puts this folder on PYTHONPATH)."""
import importlib.util
import os

if os.environ.get('TEST_READS'):
    _spec = importlib.util.spec_from_file_location('_test_reads', os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'reads.py'))
    _reads = importlib.util.module_from_spec(_spec)
    _spec.loader.exec_module(_reads)
    _reads.child()
