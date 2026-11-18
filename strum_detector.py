"""Detect downward wrist movements; coordinates are fractions of image height."""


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
