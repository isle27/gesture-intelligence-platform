import math
import unittest
from qualification import Qualification
from candidates import CATALOG, trajectory
from unittest.mock import patch
import ctypes

from advanced import feature, predict, profile_data
from types import SimpleNamespace as Point
from gestures import Discrete, Pinch
from windows_actions import Input, WindowsActions, Status, shortcut


class GestureTests(unittest.TestCase):
    def test_pinching_requires_release_and_confirmation(self):
        pinch = Pinch()
        self.assertFalse(pinch.update(.2, .0))
        self.assertFalse(pinch.update(.45, .1))
        self.assertFalse(pinch.update(.22, .2))
        self.assertTrue(pinch.update(.22, .30))
        self.assertTrue(pinch.update(.33, .31))
        self.assertFalse(pinch.update(.42, .35))

    def test_commands_require_neutral_and_do_not_repeat(self):
        gate = Discrete()
        mappings = {"Victory": "Play/pause"}
        def event(label, t, score=.95):
            return gate.update(label, score, mappings, t)
        self.assertIsNone(event("Victory", 0))
        self.assertIsNone(event("Victory", .3))
        self.assertIsNone(event("None", .5))
        self.assertIsNone(event("None", .7))
        self.assertIsNone(event("Victory", .8))
        self.assertEqual(event("Victory", 1.), "Play/pause")
        self.assertIsNone(event("Victory", 2.))
        gate.reset()
        self.assertIsNone(event("Victory", 3.))


class ProfileTests(unittest.TestCase):
    def test_features_are_translation_and_scale_invariant(self):
        points = [Point(x=.3 + .005*i, y=.4 + .009*i, z=0) for i in range(21)]
        moved = [Point(x=p.x * 2 + .1, y=p.y * 2 - .2, z=0) for p in points]
        self.assertEqual(len(feature(points, 1.4, "Right")), 63)
        for a, b in zip(feature(points, 1.4, "Right"), feature(moved, 1.4, "Right")):
            self.assertAlmostEqual(a, b)

    def test_holdout_exclusion_and_unknown_rejection(self):
        def row(label, value, session):
            return {"label": label, "session": session, "feature": [value] * 63}
        data = {"version": 1, "method": 1, "holdout": "test",
                "examples": [row("Fist", 0., "train"), row("Palm", 1., "train"), row("Palm", .2, "test")]}
        train, test, method = profile_data(data)
        self.assertEqual((len(train), len(test)), (2, 1))
        self.assertEqual(predict(train, test[0]["feature"], method), "Fist")
        self.assertEqual(predict(train, [.5] * 63, method), "None")


class CandidateTests(unittest.TestCase):
    def test_catalog_has_no_duplicate_identifiers_and_is_locked(self):
        ids = {item.id for item in CATALOG}
        self.assertEqual(len(ids), len(CATALOG))
        self.assertTrue(all("locked" in item.validation for item in CATALOG))

    def test_swipes_require_time_and_follow_display_axes(self):
        for dx, dy, name in [(1,0,"right"), (0,-1,"up"), (-1,1,"down-left")]:
            samples = [(i*.06, .05*dx*i, .05*dy*i) for i in range(6)]
            self.assertEqual(trajectory(samples,.1), "Swipe " + name)
            self.assertIsNone(trajectory(samples[:3],.1))

    def test_circle_requires_closed_coherent_trajectory(self):
        points = [(i*.04, .18*math.cos(i*math.tau/20), .18*math.sin(i*math.tau/20)) for i in range(21)]
        self.assertEqual(trajectory(points,.1), "Clockwise circle")
        self.assertIsNone(trajectory([(i*.04, .03*(i%2), 0) for i in range(18)],.1))


class QualificationTests(unittest.TestCase):
    def test_requires_three_separate_neutral_control_samples(self):
        check=Qualification("Index pinch")
        for trial in range(3):
            start=trial*2.
            for i in range(8):
                check.update((),start+i*.105,True)
            check.update(("Index pinch",),start+.9,True)
            check.update(("Index pinch",),start+1.04,True)
            self.assertEqual(check.trials,trial+1)
            check.update(("Index pinch",),start+1.09,True)
        self.assertFalse(check.rejected)

    def test_neutral_candidate_sets_rejection_flag(self):
        check=Qualification("Index pinch")
        check.update(("Index pinch",),0.,True)
        self.assertTrue(check.rejected)
        self.assertEqual(check.trials,0)


class WindowsContractTests(unittest.TestCase):
    def test_abi_and_noninteractive_desktop(self):
        self.assertEqual(ctypes.sizeof(Input), 40 if ctypes.sizeof(ctypes.c_void_p) == 8 else 28)
        with patch("windows_actions.ordinary_desktop", return_value=False), patch("windows_actions.send") as send:
            self.assertEqual(WindowsActions().execute("Left down").status, Status.UNSUPPORTED)
            send.assert_not_called()

    def test_release_only_held_button(self):
        actions = WindowsActions()
        with patch("windows_actions.ordinary_desktop", return_value=True), patch("windows_actions.send", return_value=1) as send:
            self.assertTrue(actions.release())
            send.assert_not_called()
            self.assertEqual(actions.execute("Left down").status, Status.DELIVERED)
            self.assertTrue(actions.release())
            self.assertEqual([call.args[0][0].data.mouse.flags for call in send.call_args_list], [2, 4])

    def test_partial_shortcut_releases_injected_keys(self):
        with patch("windows_actions.send", side_effect=[1, 1]) as send:
            with self.assertRaises(OSError):
                shortcut(0x11, 0x43)
            release = send.call_args.args[0][0].data.key
            self.assertEqual(release.key, 0x11)
            self.assertEqual(release.flags, 2)


if __name__ == "__main__":
    unittest.main()
