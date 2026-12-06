"""A conservative local qualification gate for experimental gesture mappings."""

class Qualification:
    def __init__(self, target):
        self.target = target
        self.neutral = True
        self.since = None
        self.last = None
        self.trials = 0
        self.rejected = False
        self.await_release = False

    def update(self, observations, time, has_hand):
        if not has_hand or self.last is not None and time-self.last>.25:
            self.since = None
        self.last = time
        if not has_hand:
            return "Show one hand, or the two hands required by the selected gesture."
        matches = self.target in observations
        if self.await_release:
            if matches:
                return "Release the pose before the next trial."
            self.await_release = False
        if self.neutral:
            if matches:
                self.since = None
                self.rejected = True
                return "The target appeared during neutral movement. Relax your hand and hold neutral again."
            if self.since is None:
                self.since = time
            if time-self.since >= .7:
                self.neutral = False
                self.since = None
            else:
                return "Hold a neutral hand for the control sample."
        elif matches:
            if self.since is None:
                self.since = time
            # Trajectory detectors already require a multi-frame window.
            moving = any(word in self.target.casefold() for word in ("swipe","circle","two-hand","then","double"))
            if moving or time-self.since>=.12:
                self.trials += 1
                self.await_release = True
                self.neutral = True
                self.since = None
                if self.trials>=3:
                    return "Three isolated trials passed. This candidate can be mapped for this session."
                return f"Trial {self.trials} of 3 passed. Release and return to neutral."
        else:
            self.since = None
        return f"Perform {self.target.lower()} - trial {self.trials+1} of 3."

