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
