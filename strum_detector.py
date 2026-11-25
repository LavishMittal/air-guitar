"""Detect vertical wrist or horizontal fingertip strum movements."""


class StrumDetector:
    def __init__(self, line_y=0.65, margin=0.06, cooldown_ms=350):
        self.line_y = line_y
        self.margin = margin
        self.cooldown_ms = cooldown_ms
        self.armed = False
        self.previous = None
        self.last_strum_ms = -cooldown_ms

    def update(self, wrist_y, timestamp_ms):
        # Losing the hand must not turn its later reappearance into a strum.
        if wrist_y is None:
            self.armed = False
            self.previous = None
            return False

        if self.previous is not None:
            elapsed = timestamp_ms - self.previous[1]
            if elapsed <= 0 or elapsed > 250:
                self.armed = False
                self.previous = None

        if wrist_y < self.line_y - self.margin:
            self.armed = True

        strummed = False
        if self.armed and wrist_y > self.line_y + self.margin:
            if self.previous is not None:
                old_y, old_time = self.previous
                speed = (wrist_y - old_y) / ((timestamp_ms - old_time) / 1000)
                strummed = (speed >= 0.25 and
                            timestamp_ms - self.last_strum_ms >= self.cooldown_ms)
            self.armed = False
            if strummed:
                self.last_strum_ms = timestamp_ms

        self.previous = (wrist_y, timestamp_ms)
        return strummed


class FingerStrumDetector:
    """Detect sensitive horizontal motion near a floating right-index string."""

    def __init__(self, margin=0.018, cooldown_ms=300):
        self.margin = margin
        self.cooldown_ms = cooldown_ms
        self.anchor_x = None
        self.previous = None
        self.last_strum_ms = -cooldown_ms
        self.candidate_side = 0
        self.candidate_frames = 0
        self.confirmed_side = 0

    def update(self, index_x, timestamp_ms):
        if index_x is None:
            self.anchor_x = None
            self.previous = None
            self.candidate_side = 0
            self.candidate_frames = 0
            self.confirmed_side = 0
            return False

        if self.previous is None:
            self.previous = (index_x, timestamp_ms)
            self.anchor_x = index_x
            return False

        old_x, old_time = self.previous
        elapsed = timestamp_ms - old_time
        self.previous = (index_x, timestamp_ms)
        if elapsed <= 0 or elapsed > 250:
            self.anchor_x = index_x
            self.candidate_side = 0
            self.candidate_frames = 0
            self.confirmed_side = 0
            return False

        if self.anchor_x is None:
            self.anchor_x = index_x

        displacement = index_x - self.anchor_x
        if abs(displacement) < self.margin:
            side = 0
        elif displacement > 0:
            side = 1
        else:
            side = -1

        if side == self.candidate_side:
            self.candidate_frames += 1
        else:
            self.candidate_side = side
            self.candidate_frames = 1

        if side == 0:
            return False

        if self.candidate_frames < 2:
            return False

        if timestamp_ms - self.last_strum_ms < self.cooldown_ms:
            return False

        if side != self.confirmed_side:
            self.confirmed_side = side
            self.last_strum_ms = timestamp_ms
            return True
        return False
