import importlib.util
import json
import tempfile
import time
import unittest
from pathlib import Path
from unittest.mock import patch

path = Path(__file__).resolve().parents[1] / "infra" / "job-watch.py"
spec = importlib.util.spec_from_file_location("watch", path)
watch = importlib.util.module_from_spec(spec)
spec.loader.exec_module(watch)


class MonitorTest(unittest.TestCase):
    def test_stalled_loop_is_detected_in_running_container(self):
        now = time.time()

        def fake_run(args, source=None):
            if source:
                return "Takvim bildirimi"
            role = args[2].removeprefix("faleyna_uat-").removesuffix("-1")
            return "\n".join(f"faleyna-pulse-{job} {now - (limit + 1 if job == 'calendar' else 0)}"
                             for job, limit in watch.PULSES[role].items())

        with patch.object(watch, "run", side_effect=fake_run):
            issues = watch.snapshot(set())
        self.assertIn("generation/calendar", issues)
        self.assertIn("DB/Takvim bildirimi", issues)
        self.assertNotIn("generation/generation", issues)

    def test_mail_outage_retains_incident_and_recovery_without_repeats(self):
        with tempfile.TemporaryDirectory(dir=Path(__file__).parent) as tmp, patch.object(watch, "STATE", Path(tmp)/"state"), \
                patch.object(watch, "snapshot", side_effect=[["worker/maintenance"], [], [], []]), \
                patch.object(watch, "send", side_effect=[ConnectionError(), None]) as send:
            with self.assertRaises(ConnectionError):
                watch.main()
            self.assertEqual(len(json.loads(watch.STATE.read_text())["events"]), 1)
            watch.main()
            body = send.call_args.args[1]
            self.assertIn("Sorun", body)
            self.assertIn("normale döndü", body)
            watch.main()
            watch.main()
            self.assertEqual(send.call_count, 2)


if __name__ == "__main__":
    unittest.main()
