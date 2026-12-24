"""Authored key poses for Forge characters (degrees, intrinsic XYZ, glTF joint space).

Copied from scripts/generate-avci-forge.py so the Blender pipeline keeps the exact
clip names, durations and impact timing used by the Unity runtime.
"""
import math
import numpy as np
PI = math.pi


def v(a):
    return np.asarray(a, dtype=float)


def idle(t):
    s=math.sin(2*PI*t)
    return {"spine":(2+s*1.6,0,0),"chest":(-1-s*1.1,s*2,0),"head":(0,-s*3,0),"cape":(s*3,0,s*1.5),"_bob":.005*s,
            "upperarm.l":(3,0,-4),"upperarm.r":(3,0,4),"lowerarm.l":(-13,0,0),"lowerarm.r":(-13,0,0)}
def run(t,amp=1):
    a=math.sin(t*2*PI);b=math.cos(t*2*PI);q=abs(a)
    p={"hips":(3,0,4*a),"spine":(9,-4*a,-3*a),"chest":(3,8*a,0),"head":(-6,-5*a,0),"cape":(14+6*b,0,5*a),"_bob":.018+q*.025}
    for s,k in (("l",1),("r",-1)):
        p["thigh."+s]=(k*a*43*amp,0,2*k)
        p["shin."+s]=(max(0,k*b)*62*amp+7,0,0)
        p["foot."+s]=(-k*a*18-8,0,0)
        p["upperarm."+s]=(-k*a*34*amp-5,0,-k*5)
        p["lowerarm."+s]=(-52-17*k*b,0,0)
        p["hand."+s]=(-7,0,k*5)
    return p
def keypose(t,keys):
    # Piecewise smoothstep between explicitly authored anticipation, impact and recovery poses.
    for (a,p),(b,q) in zip(keys,keys[1:]):
        if t<=b+1e-7:
            k=max(0,min(1,(t-a)/(b-a))); k=k*k*(3-2*k); result={}
            for name in set(p)|set(q):
                x=p.get(name,0 if name=="_bob" else (0,0,0));y=q.get(name,0 if name=="_bob" else (0,0,0))
                result[name]=float(x+(y-x)*k) if name=="_bob" else tuple(v(x)+(v(y)-v(x))*k)
            return result
    return keys[-1][1]
def swing(t,which):
    k=1 if which!=1 else -1
    wind={"spine":(-7,-48*k,-8*k),"chest":(0,-18*k,0),"upperarm.r":(-52,-30*k,45),"lowerarm.r":(-80,0,0),"upperarm.l":(-48,30*k,-42),"lowerarm.l":(-63,0,0),"cape":(4,20*k,8*k)}
    hit={"spine":(8,46*k,10*k),"chest":(5,18*k,0),"upperarm.r":(-93,25*k,-12),"lowerarm.r":(-13,0,0),"upperarm.l":(-77,-25*k,20),"lowerarm.l":(-19,0,0),"cape":(14,-23*k,-7*k)}
    if which==2:
        wind.update({"spine":(-14,0,0),"upperarm.r":(-149,0,18),"upperarm.l":(-149,0,-18),"lowerarm.r":(-41,0,0),"lowerarm.l":(-41,0,0)})
        hit.update({"spine":(17,0,0),"upperarm.r":(-52,0,10),"upperarm.l":(-52,0,-10),"lowerarm.r":(-10,0,0),"lowerarm.l":(-10,0,0)})
    return keypose(t,[(0,idle(0)),(.16,wind),(.32,hit),(.55,hit),(1,idle(0))])
def dodge(t):
    return keypose(t,[(0,idle(0)),(.25,{"hips":(24,0,0),"spine":(35,0,0),"thigh.l":(-38,0,0),"thigh.r":(28,0,0),"shin.l":(66,0,0),"shin.r":(35,0,0),"cape":(45,0,5),"_bob":-.27}),(.60,{"hips":(42,0,0),"spine":(24,0,0),"thigh.l":(12,0,0),"thigh.r":(-38,0,0),"shin.l":(35,0,0),"shin.r":(50,0,0),"cape":(38,0,0),"_bob":-.19}),(1,idle(0))])
def death(t):
    return keypose(t,[(0,idle(0)),(.22,{"hips":(-17,0,8),"spine":(-20,0,10),"upperarm.r":(-36,0,43),"upperarm.l":(-22,0,-43),"_bob":-.13}),(.72,{"hips":(-75,0,17),"spine":(-14,0,0),"thigh.l":(18,0,0),"thigh.r":(6,0,0),"shin.l":(25,0,0),"_bob":-.75}),(1,{"hips":(-90,0,15),"spine":(0,0,0),"upperarm.r":(-10,0,45),"upperarm.l":(18,0,-40),"thigh.l":(5,0,0),"_bob":-.80})])
def spell(t):
    return keypose(t,[(0,idle(0)),(.3,{"chest":(-8,0,0),"upperarm.l":(-105,0,-16),"upperarm.r":(-81,0,16),"lowerarm.l":(-52,0,0),"lowerarm.r":(-52,0,0)}),(.52,{"spine":(8,0,0),"upperarm.r":(-96,0,5),"upperarm.l":(-96,0,-5),"lowerarm.l":(-5,0,0),"lowerarm.r":(-5,0,0)}),(1,idle(0))])
def enemy_swing(t,which):
    # The game applies damage on the windup boundary at normalized clip time .58.
    u=.32*t/.58 if t<=.58 else .32+.68*(t-.58)/.42
    return swing(u,which)

CHEER = lambda t: keypose(t, [(0, idle(0)), (.4, {"upperarm.r": (-138, 0, 25), "upperarm.l": (-138, 0, -25), "head": (-10, 0, 0)}), (1, idle(0))])
HERO_HIT = lambda t: keypose(t, [(0, idle(0)), (.4, {"spine": (-18, 0, 8)}), (1, idle(0))])

# (name, seconds, pose(t), loop)
CLIPS = {
    "hero": [
        ("Idle", 2.4, idle, True), ("Running_A", .68, run, True), ("Walking_A", .95, lambda t: run(t, .52), True),
        ("Dualwield_Melee_Attack_Slice", .52, lambda t: swing(t, 0), False),
        ("Dualwield_Melee_Attack_Chop", .58, lambda t: swing(t, 1), False),
        ("Dualwield_Melee_Attack_Stab", .64, lambda t: swing(t, 2), False),
        ("Dodge_Forward", .42, dodge, False), ("Spellcast_Shoot", .66, spell, False),
        ("Death_A", .9, death, False), ("Cheer", 1.15, CHEER, False), ("Hit_A", .36, HERO_HIT, False),
    ],
}


# ---------------- horde enemies ----------------
# Same clip names for every enemy (Skeleton.cs); contact stays at 58 % of each attack clip.

def _layer(base, extra):
    out = dict(base)
    for name, value in extra.items():
        if name == "_bob":
            out[name] = out.get(name, 0) + value
        else:
            out[name] = tuple(v(out.get(name, (0, 0, 0))) + v(value))
    return out


def gallop(t, amp=1):
    """Hortlak: bounding run, both arms reach together and the torso pumps."""
    a, b = math.sin(2 * PI * t), math.cos(2 * PI * t)
    p = {"hips": (8 + 9 * b, 0, 3 * a), "spine": (6 - 10 * b, 0, 0), "chest": (-5 * b, 5 * a, 0), "head": (-14 + 6 * b, 0, 0), "_bob": .03 + .07 * abs(a)}
    for s, k in (("l", 1), ("r", -1)):
        lag = math.sin(2 * PI * t + k * .45)
        p["thigh." + s] = (lag * 50 * amp, 0, 2 * k)
        p["shin." + s] = (max(0, math.cos(2 * PI * t + k * .45)) * 58 * amp + 6, 0, 0)
        p["foot." + s] = (-lag * 20, 0, 0)
        p["upperarm." + s] = (-20 - lag * -46 * amp, 0, -k * 8)
        p["lowerarm." + s] = (-24 - 22 * b, 0, 0)
        p["hand." + s] = (-10 * b, 0, 0)
    return p


def lumber(t, amp=1):
    """Gulyabani: heavy side-to-side stomp."""
    p = run(t, .62 * amp)
    a = math.sin(2 * PI * t)
    return _layer(p, {"hips": (0, 0, 7 * a), "spine": (-3, 0, -6 * a), "head": (4, 0, 0), "_bob": .03 * abs(math.cos(2 * PI * t)),
                      "upperarm.r": (-16, 0, 12), "upperarm.l": (6, 0, -14)})


def glide(t, amp=1):
    """Cazi: hovers, robe trailing; legs barely move."""
    a, b = math.sin(2 * PI * t), math.cos(2 * PI * t)
    return {"hips": (9, 3 * a, 2 * b), "spine": (4 + 2 * a, 0, 0), "head": (-10, 4 * b, 0), "_bob": .10 + .035 * a,
            "thigh.l": (10 + 4 * a, 0, 0), "thigh.r": (13 - 4 * a, 0, 0), "shin.l": (14, 0, 0), "shin.r": (18, 0, 0),
            "upperarm.r": (-24 + 3 * a, 0, 14), "lowerarm.r": (-34, 0, 0), "upperarm.l": (10 + 6 * b, 0, -30), "lowerarm.l": (-30, 0, 0)}


def waddle(t, amp=1):
    """Kor Ceset: hurried, unstable waddle with raised arms."""
    p = run(t, .55 * amp)
    a = math.sin(2 * PI * t)
    return _layer(p, {"hips": (0, 0, 11 * a), "spine": (-6, 0, -7 * a), "head": (0, 0, 9 * a),
                      "upperarm.l": (-28, 0, -34 - 8 * a), "upperarm.r": (-28, 0, 34 - 8 * a)})


def pounce(t):
    """Hortlak attack: crouch, then both claws rake forward at contact."""
    return keypose(t, [(0, idle(0)), (.40, {"hips": (-14, 0, 0), "spine": (-10, 0, 0), "head": (-16, 0, 0), "_bob": -.16, "thigh.l": (-34, 0, 0), "thigh.r": (-26, 0, 0), "shin.l": (58, 0, 0), "shin.r": (48, 0, 0),
                                                "upperarm.l": (34, 0, -30), "upperarm.r": (34, 0, 30), "lowerarm.l": (-70, 0, 0), "lowerarm.r": (-70, 0, 0)}),
                       (.58, {"hips": (24, 0, 0), "spine": (10, 0, 0), "head": (-26, 0, 0), "_bob": .10, "thigh.l": (34, 0, 0), "thigh.r": (18, 0, 0), "upperarm.l": (-96, 0, 6), "upperarm.r": (-96, 0, -6), "lowerarm.l": (-8, 0, 0), "lowerarm.r": (-8, 0, 0)}),
                       (.75, {"hips": (16, 0, 0), "upperarm.l": (-60, 0, 10), "upperarm.r": (-60, 0, -10)}), (1, idle(0))])


def hex_cast(t):
    """Cazi attack: staff raised, release at contact."""
    return keypose(t, [(0, glide(0)), (.42, {"spine": (-12, 10, 0), "head": (-8, 0, 0), "_bob": .20, "upperarm.r": (-150, 0, 14), "lowerarm.r": (-22, 0, 0), "upperarm.l": (-40, 0, -46), "lowerarm.l": (-40, 0, 0)}),
                       (.58, {"spine": (16, -8, 0), "_bob": .08, "upperarm.r": (-84, 0, 0), "lowerarm.r": (-6, 0, 0), "upperarm.l": (-86, 0, -8), "lowerarm.l": (-10, 0, 0)}), (1, glide(0))])


def swell(t):
    """Kor Ceset fuse: shakes and arches open until it bursts."""
    k = min(1, t / .58)
    s = math.sin(t * 2 * PI * 11) * k
    return {"hips": (0, 0, 4 * s), "spine": (-20 * k, 6 * s, 5 * s), "chest": (-14 * k, 0, 0), "head": (-26 * k, 0, 8 * s), "_bob": .03 * k,
            "upperarm.l": (-40 * k, 0, -78 * k), "upperarm.r": (-40 * k, 0, 78 * k), "lowerarm.l": (-20 * k, 0, 0), "lowerarm.r": (-20 * k, 0, 0)}


SPAWN = lambda t: keypose(t, [(0, {"hips": (35, 0, 0), "_bob": -.36}), (.7, idle(0)), (1, idle(0))])
STAGGER = lambda t: keypose(t, [(0, idle(0)), (.4, {"spine": (-15, 0, -8)}), (1, idle(0))])


def _enemy(move, light, heavy, stride=.75):
    return [("Running_C", stride, move, True), ("Walking_D_Skeletons", 1.0, lambda t: move(t, .55), True),
            ("1H_Melee_Attack_Chop", .82, light, False), ("2H_Melee_Attack_Chop", 1.17, heavy, False),
            ("Death_C_Skeletons", 1.12, death, False), ("Spawn_Ground_Skeletons", .65, SPAWN, False),
            ("Taunt", 1.15, spell, False), ("Hit_A", .35, STAGGER, False)]


CLIPS.update({
    "hortlak": _enemy(gallop, pounce, pounce, .52),
    "gulyabani": _enemy(lumber, lambda t: enemy_swing(t, 0), lambda t: enemy_swing(t, 2), .95),
    "cazi": _enemy(glide, hex_cast, hex_cast, 1.6),
    "kor-ceset": _enemy(waddle, swell, swell, .60),
})

# Ascendant class motion: anticipation, contact at .32, follow-through and recovery.
# Base gait clips are retained for backward compatibility, class attack names are
# precisely the first alternatives used by Unity PlayerClasses.
def warrior_cut(t, backhand=False, bash=False):
    k=-1 if backhand else 1
    guard={"spine":(4,0,0),"upperarm.l":(-42,0,-22),"lowerarm.l":(-86,0,0),
           "upperarm.r":(-20,0,23),"lowerarm.r":(-30,0,0)}
    wind=dict(guard,spine=(-8,-38*k,-5*k),chest=(1,-24*k,0))
    wind.update({"upperarm.r":(-52,-38*k,60*k),"lowerarm.r":(-82,0,0),"hand.r":(5,22*k,0)})
    hit=dict(guard,spine=(12,48*k,7*k),chest=(7,19*k,0))
    hit.update({"upperarm.r":(-100,28*k,-17*k),"lowerarm.r":(-8,0,0),"hand.r":(0,-20*k,0)})
    follow=dict(hit,spine=(7,56*k,4*k));follow.update({"upperarm.r":(-76,45*k,-8*k)})
    if bash:
        wind=dict(guard,spine=(-11,-12,0));wind.update({"upperarm.l":(-40,0,-44),"lowerarm.l":(-102,0,0)})
        hit=dict(guard,spine=(18,20,0));hit.update({"upperarm.l":(-91,0,-8),"lowerarm.l":(-12,0,0)})
        follow=dict(hit,spine=(12,10,0))
    return keypose(t,[(0,guard),(.18,wind),(.32,hit),(.46,follow),(.8,guard),(1,guard)])

def block_pose(t):
    guard={"spine":(7,0,0),"upperarm.l":(-76,0,-5),"lowerarm.l":(-100,0,0),
           "upperarm.r":(-34,0,26),"lowerarm.r":(-56,0,0)}
    return keypose(t,[(0,idle(0)),(.12,guard),(.80,guard),(1,idle(0))])

def staff_cast(t,nova=False):
    prep={"spine":(-10,-17,0),"chest":(-8,12,0),"upperarm.r":(-126,0,22),"lowerarm.r":(-44,0,0),"upperarm.l":(-58,0,-42),"lowerarm.l":(-72,0,0)}
    impact={"spine":(11,15,4),"upperarm.r":(-84,0,8),"lowerarm.r":(-12,0,0),"upperarm.l":(-105,0,-21),"lowerarm.l":(-8,0,0),"cape":(24,12,8)}
    if nova:
        prep.update({"upperarm.l":(-142,0,-15),"spine":(-18,0,0)})
        impact.update({"upperarm.r":(-86,0,66),"upperarm.l":(-86,0,-66),"spine":(16,0,0)})
    return keypose(t,[(0,idle(0)),(.19,prep),(.32,impact),(.52,impact),(.86,idle(0)),(1,idle(0))])

def shadow_step(t):
    return keypose(t,[(0,idle(0)),(.22,{"hips":(22,0,0),"spine":(42,0,0),"upperarm.r":(35,0,18),"upperarm.l":(35,0,-18),"_bob":-.13}),
                      (.55,{"hips":(10,0,0),"spine":(25,0,0),"upperarm.r":(-74,0,35),"upperarm.l":(-74,0,-35),"_bob":-.05,"cape":(52,0,0)}),(1,idle(0))])

def blink(t):
    return keypose(t,[(0,idle(0)),(.18,{"spine":(-15,0,0),"upperarm.r":(-130,0,10),"upperarm.l":(-110,0,-18)}),(.42,{"spine":(15,0,0),"upperarm.r":(-80,0,34),"upperarm.l":(-85,0,-34),"cape":(23,0,0)}),(1,idle(0))])

# A faster sampling grid retains the short change between impact and follow through.
CLIPS["warrior-ascendant"] = CLIPS["hero"] + [
    ("Sword_Attack_Slash",.68,lambda t: warrior_cut(t),False),
    ("Sword_Attack_Backhand",.68,lambda t: warrior_cut(t,True),False),
    ("Shield_Bash",.70,lambda t: warrior_cut(t,bash=True),False),
    ("Block",.68,block_pose,False)]
CLIPS["mage-ascendant"] = CLIPS["hero"] + [
    ("Staff_Cast_Missile",.64,staff_cast,False),
    ("Staff_Cast_Nova",.70,lambda t: staff_cast(t,True),False),
    ("Teleport",.45,blink,False)]
CLIPS["hunter-ascendant"] = CLIPS["hero"] + [("Shadow_Step",.42,shadow_step,False)]
