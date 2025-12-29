CREDIT_RATE_PER_MINUTE = 1

DEPTH_MULTIPLIER = {
    "brief": 0.8,
    "standard": 1.0,
    "deep": 1.4,
}


def estimate_credits(total_minutes: int, depth: str) -> int:
    minutes = total_minutes if isinstance(total_minutes, (int, float)) else 0
    multiplier = DEPTH_MULTIPLIER.get(depth, 1.0)
    raw = minutes * CREDIT_RATE_PER_MINUTE * multiplier
    return max(1, int(raw + 0.999))
