"""Original 9.2 detail layers and the Dawn relic set. No imported media.
All geometry uses the existing joint table; legendary attachments remain rigid at the
named sockets, and the normal/rare/epic variants are untouched.
"""
from forge_kit import shell, tube, ellipsoid, finish, join, loft, PI, block
from hero_parts import J, blade, armor_variant, charm_variant, ring
import warrior_parts as W
import mage_parts as G

def rigid(part, bone):
    part["bone"] = bone
    return part

def class_detail(M, cls):
    out = []
    # Three recognisable class motifs: chevron plates, faceted mask, celestial collar.
    for k, side in ((-1,"r"),(1,"l")):
        a = J["lowerarm."+side]
        points = [(a[0]+k*.022,1.17,.062),(a[0]+k*.038,1.10,.076),(a[0]+k*.046,1.035,.05)]
        accent = "bronze" if cls != "mage" else "soul"
        strip = finish(tube("Engraved bracer ridge",points,[.009,.014,.006],8,M[accent]),subsurf=1)
        out.append(rigid(strip,"lowerarm."+side))
        for j in range(3):
            out.append(rigid(ellipsoid("Riveted bracer", (a[0]+k*(.023+j*.005),1.165-j*.040,.071),(.009,.009,.006),M["bronze"],8,6),"lowerarm."+side))
    if cls == "hunter":
        # Angular layered cheek armour, leaving the hood and lower face intact.
        for k in (-1,1):
            cheek = finish(tube("Hood cheek trim",[(k*.078,1.72,.092),(k*.092,1.64,.104),(k*.055,1.565,.112)],[.012,.009,.006],8,M["bronze"]),subsurf=1)
            out.append(rigid(cheek,"head"))
        out.append(rigid(ellipsoid("Hood clasp",(0,1.51,.12),(.033,.028,.013),M["steel"],12,8),"chest"))
    elif cls == "warrior":
        for k in (-1,1):
            out.append(rigid(finish(tube("Helm crest edge",[(k*.028,1.78,.02),(k*.045,1.72,.11),(k*.06,1.63,.124)],[.012,.010,.006],8,M["bronze"]),subsurf=1),"head"))
        for h in (1.2,1.3,1.4):
            for k in (-1,1):
                out.append(rigid(ellipsoid("Cuirass rivet",(k*.092,h,.151),(.008,.009,.005),M["bronze"],8,6),"chest"))
    else:
        for k in (-1,1):
            out.append(rigid(finish(tube("Celestial hood braid",[(k*.06,1.78,.058),(k*.102,1.66,.10),(k*.12,1.52,.078)],[.007,.012,.008],8,M["bronze"]),subsurf=1),"head"))
            out.append(rigid(ellipsoid("Collar jewel",(k*.17,1.40,.12),(.021,.027,.012),M["soul"],12,8),"chest"))
    return out

def legendary(M, cls, body):
    out=[]
    if cls == "warrior":
        out += [W.sword(M,"weapon_dawn","edge","bronze",1.06), W.shield(M,"weapon_dawn","bronze","ember","steel",.58)]
    elif cls == "mage":
        out += [G.staff(M,"weapon_dawn","bronze","ember","edge",1.82),G.focus(M,"weapon_dawn","ember","bronze",.058)]
    else:
        out += [blade(M,"weapon_dawn",s,.78,.053,"edge","ember",1.5,True) for s in ("r","l")]
    out += armor_variant(M,"armor_dawn","bronze","ember",True,body)
    out += charm_variant(M,"charm_dawn","ember")
    # Add a shoulder crest on each plate, along the same named gear prefix and bone.
    for k,side in ((-1,"r"),(1,"l")):
        a=J["upperarm."+side]
        crest=finish(tube("Dawn shoulder crest",[(a[0]+k*.045,a[1]+.07,.07),(a[0]+k*.12,a[1]+.15,.035),(a[0]+k*.17,a[1]+.22,-.015)],[.028,.02,.004],10,M["edge"]),subsurf=1)
        crest.name="armor_dawn_crest_"+side
        crest["bone"]="upperarm."+side;crest["gear"]="armor_dawn"
        out.append(crest)
    return out
