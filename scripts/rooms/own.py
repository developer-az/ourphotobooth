"""A portable cream console against a folding oak screen."""
from kit import box, plain, glow
from station import finish


def build(station):
    wood = plain("oak", (0.36, 0.17, 0.082), 0.46, mottled=0.18, bump=0.0001)
    cream = plain("ivory", (0.85, 0.72, 0.53), 0.31, coat=0.25)
    for i in range(-23, 24):
        x = i * 0.056
        box("slat", (x - 0.028, -1.15, 0), (x + 0.028, -1.08, 2.5), wood, 0.006)
    box("desk", (-1.25, -1.08, 0.58), (1.25, -0.40, 0.62), cream, 0.012)
    box("bounce", (-2, 1.3, 0), (2, 1.4, 3), cream)
    box("skylight", (-1, -1, 2.4), (1, 1, 2.43), glow("soft light", (1, .86, .69), 2))
    station(finish(cream, (0.16, 0.34, 0.26)))
    return {"camera": {}}
