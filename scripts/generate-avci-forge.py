#!/usr/bin/env python3
"""Original articulated dark-fantasy character assets; deterministic glTF 2.0.
No third-party meshes, textures or animations. Coordinates: metres, Y up, +Z front.
Armor is articulated with skin weights; metal/leather/cloth geometry is authored below.
"""
import io, json, math, struct
from collections import defaultdict
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parents[1] / "public/avci/models/forge"
OUT.mkdir(parents=True, exist_ok=True)
PI = math.pi

def v(a): return np.asarray(a, dtype=float)
def unit(a):
    a=v(a); return a/max(np.linalg.norm(a), 1e-12)

class Model:
    def __init__(self, name):
        self.name=name
        self.g={"asset":{"version":"2.0","generator":"Oyunbilgi Forge / original procedural mesh art"},
                "scene":0,"scenes":[{"nodes":[]}],"nodes":[],"meshes":[],"skins":[],"animations":[],
                "materials":[],"accessors":[],"bufferViews":[],"buffers":[{}]}
        self.buf=bytearray(); self.textures={}; self.joints=[]; self.pos={}; self.ids={}; self.parents={}; self.parts=defaultdict(list); self.mats={}
    def node(self,name,parent=None,**kw):
        i=len(self.g["nodes"]); self.g["nodes"].append({"name":name,**kw})
        if parent is None: self.g["scenes"][0]["nodes"].append(i)
        else: self.g["nodes"][parent].setdefault("children",[]).append(i)
        return i
    def joint(self,name,pos,parent=None):
        p=v(pos); delta=p-(self.pos[parent] if parent else 0)
        i=self.node(name,self.ids.get(parent),translation=delta.tolist())
        self.ids[name]=i; self.pos[name]=p; self.parents[name]=parent; self.joints.append(name)
    def texture(self, kind):
        # Original repeatable microdetail. Embedded PNG, no external texture downloads.
        if kind in self.textures:return self.textures[kind]
        size=128; rng=np.random.default_rng({"metal":319,"cloth":731,"bone":901}[kind])
        y,x=np.mgrid[:size,:size]; fine=rng.normal(0, 5 if kind=="metal" else 8,(size,size))
        coarse=12*np.sin(x*.25+y*.17)+7*np.cos(x*.09-y*.27)
        if kind=="cloth": base=220+fine+coarse+8*np.sin(x*PI/2)+8*np.sin(y*PI/2)
        elif kind=="bone": base=222+fine+coarse*1.25
        else: base=225+fine+coarse*.75+4*np.sin(y*.95)
        img=Image.fromarray(np.clip(base,120,252).astype("uint8"),"L").convert("RGB")
        draw=ImageDraw.Draw(img)
        if kind=="metal":
            for _ in range(43):
                a,b=map(int,rng.integers(0,size,2));length=int(rng.integers(3,17))
                shade=int(rng.integers(152,236));draw.line((a,b,a+length,b+int(rng.integers(-2,3))),fill=(shade,)*3,width=1)
        bin=io.BytesIO();img.save(bin,format="PNG",optimize=True)
        while len(self.buf)%4:self.buf.append(0)
        data=bin.getvalue();offset=len(self.buf);self.buf+=data
        view=len(self.g["bufferViews"]);self.g["bufferViews"].append({"buffer":0,"byteOffset":offset,"byteLength":len(data)})
        images=self.g.setdefault("images",[]);images.append({"name":kind+" microdetail","bufferView":view,"mimeType":"image/png"})
        self.g.setdefault("samplers",[{"magFilter":9729,"minFilter":9987,"wrapS":10497,"wrapT":10497}])
        textures=self.g.setdefault("textures",[]);idx=len(textures);textures.append({"sampler":0,"source":len(images)-1})
        self.textures[kind]=idx;return idx
    def mat(self,name,c,metal=0,rough=.65,emit=None,double=False):
        # color is linear glTF PBR base color; emission is intentionally restrained.
        m={"name":"forge_"+name,"pbrMetallicRoughness":{"baseColorFactor":[*c,1],"metallicFactor":metal,"roughnessFactor":rough}}
        if name in ("steel","dark","edge","bronze","bone","leather","cloth"):
            kind="metal" if name in ("steel","dark","edge","bronze") else ("bone" if name=="bone" else "cloth")
            m["pbrMetallicRoughness"]["baseColorTexture"]={"index":self.texture(kind)}
        if emit: m["emissiveFactor"]=emit
        if double: m["doubleSided"]=True
        self.mats[name]=len(self.g["materials"]); self.g["materials"].append(m)
    def add(self,bone,mat,verts,faces,weapon=None):
        # Store model-space geometry; attached weapon is emitted as an unskinned socket mesh.
        self.parts[(mat,weapon)].append((bone,np.asarray(verts,dtype=float),np.asarray(faces,dtype=np.int64)))
    def acc(self,arr,typ,target=None,bounds=False):
        a=np.ascontiguousarray(arr)
        while len(self.buf)%4:self.buf.append(0)
        offset=len(self.buf); data=a.tobytes(); self.buf+=data
        vi=len(self.g["bufferViews"]); entry={"buffer":0,"byteOffset":offset,"byteLength":len(data)}
        if target:entry["target"]=target
        self.g["bufferViews"].append(entry)
        ct={np.dtype("<f4"):5126,np.dtype("<u2"):5123,np.dtype("uint8"):5121}[a.dtype]
        ac={"bufferView":vi,"componentType":ct,"count":len(a),"type":typ}
        if bounds:
            ac["min"]=np.min(a,axis=0).reshape(-1).tolist();ac["max"]=np.max(a,axis=0).reshape(-1).tolist()
        self.g["accessors"].append(ac);return len(self.g["accessors"])-1
    def surface(self,bone,mat,a,b,rings,n=12,weapon=None,twist=0):
        a,b=v(a),v(b);axis=unit(b-a);ref=v((0,0,1)) if abs(axis[2])<.9 else v((0,1,0))
        u=unit(np.cross(axis,ref));w=np.cross(axis,u)
        verts=[];face=[]
        for t,rx,rz in rings:
            for j in range(n):
                th=2*PI*j/n+twist
                verts.append(a+(b-a)*t+rx*math.cos(th)*u+rz*math.sin(th)*w)
        for k in range(len(rings)-1):
            for j in range(n):
                a0=k*n+j;a1=k*n+(j+1)%n;b0=a0+n;b1=a1+n
                face.extend([(a0,a1,b0),(a1,b1,b0)])
        # closed ends, outward winding
        verts.extend([a+(b-a)*rings[0][0],a+(b-a)*rings[-1][0]])
        c0=len(verts)-2;c1=c0+1;last=(len(rings)-1)*n
        for j in range(n):face.extend([(c0,(j+1)%n,j),(c1,last+j,last+(j+1)%n)])
        self.add(bone,mat,verts,face,weapon)
    def plate(self,bone,mat,c,outline,depth,weapon=None):
        # Beveled plate with a forged raised center. Outline in XY, front is +Z.
        c=v(c); p=np.array(outline,dtype=float)
        area=np.sum(p[:,0]*np.roll(p[:,1],-1)-p[:,1]*np.roll(p[:,0],-1))
        if area<0:p=p[::-1]
        mid=p.mean(axis=0); n=len(p);verts=[];f=[]
        for factor,z in ((.94,-depth*.43),(1.,0),(.82,depth*.48)):
            for x,y in mid+(p-mid)*factor:verts.append(c+v((x,y,z)))
        for k in range(2):
            for i in range(n):
                a=k*n+i;b=k*n+(i+1)%n;f.extend([(a,b,a+n),(b,b+n,a+n)])
        verts.extend([c+v((*mid,-depth*.43)),c+v((*mid,depth*.64))])
        for i in range(n):f.extend([(3*n,(i+1)%n,i),(3*n+1,2*n+i,2*n+(i+1)%n)])
        self.add(bone,mat,verts,f,weapon)
    def oval(self,bone,mat,c,r,n=12,steps=8,weapon=None):
        c=v(c);rx,ry,rz=r
        rings=[((1-math.cos(i*PI/steps))/2, max(.001,rx*math.sin(i*PI/steps)),max(.001,rz*math.sin(i*PI/steps))) for i in range(steps+1)]
        self.surface(bone,mat,c-v((0,ry,0)),c+v((0,ry,0)),rings,n,weapon)
    def rod(self,bone,mat,a,b,r1,r2=None,n=10,weapon=None):
        r2=r1 if r2 is None else r2
        self.surface(bone,mat,a,b,[(0,.72*r1,.72*r1),(.13,r1,r1),(.84,r2,r2),(1,.70*r2,.70*r2)],n,weapon)
    def strip(self,bone,mat,points,width,depth=None,n=8):
        # Polished decorative raised ridges, studs, or rib curves.
        for a,b in zip(points,points[1:]):self.rod(bone,mat,a,b,width,depth or width,n)
    def gem(self,bone,mat,c,r,weapon=None):
        self.oval(bone,mat,c,r,6,4,weapon)
    def blade(self,bone,variant,side,length,width,metal,accent):
        # Along +Z from a hand socket in the bind pose. Four-sided beveled cross-section.
        p=self.pos[bone]; x,y,z=p
        self.rod(bone,"leather",(x,y,z-.085),(x,y,z+.085),width*.39,n=10,weapon=variant)
        self.rod(bone,accent,(x-width*1.6,y,z+.085),(x+width*1.6,y,z+.085),width*.25,n=8,weapon=variant)
        self.gem(bone,accent,(x,y,z-.102),(width*.43,width*.43,width*.40),variant)
        sections=[(0,width*.63),(length*.08,width),(length*.48,width*.83),(length*.78,width*.48),(length,.002)]
        vertices=[]; faces=[]
        for t,w in sections:
            cx=x+side*(t/length)**2*width*.90; zz=z+.102+t
            vertices.extend([(cx-w,y,zz),(cx,y+width*.27,zz),(cx+w,y,zz),(cx,y-width*.27,zz)])
        for k in range(len(sections)-1):
            for j in range(4):
                a=k*4+j;b=k*4+(j+1)%4;faces.extend([(a,b,a+4),(b,b+4,a+4)])
        faces.extend([(0,2,1),(0,3,2),(16,17,18),(16,18,19)])
        self.add(bone,metal,vertices,faces,variant)
        # Raised fuller in contrasting metal, not a baked texture.
        self.rod(bone,accent,(x,y+width*.26,z+.14),(x+side*.28*width,y+width*.24,z+.102+length*.61),width*.081, width*.045,6,variant)
    def rig(self):
        self.joint("root",(0,0,0))
        self.joint("hips",(0,.91,0),"root")
        self.joint("spine",(0,1.01,0),"hips")
        self.joint("chest",(0,1.26,0),"spine")
        self.joint("head",(0,1.59,0),"chest")
        self.joint("cape",(0,1.49,-.14),"chest")
        for sign,s in [(-1,"r"),(1,"l")]:
            self.joint("upperarm."+s,(sign*.205,1.46,0),"chest")
            self.joint("lowerarm."+s,(sign*.305,1.215,0),"upperarm."+s)
            self.joint("hand."+s,(sign*.355,.965,.015),"lowerarm."+s)
            self.joint("thigh."+s,(sign*.105,.91,0),"hips")
            self.joint("shin."+s,(sign*.105,.49,0),"thigh."+s)
            self.joint("foot."+s,(sign*.105,.095,0),"shin."+s)
    def build(self):
        # One skinned mesh containing material primitives; each vertex weighted to an articulated joint.
        primitives=[]
        for (mat,weapon),parts in self.parts.items():
            if weapon is not None:continue
            primitives.append(self.primitive(mat,parts,True))
        ix=len(self.g["meshes"]);self.g["meshes"].append({"name":"Articulated body","primitives":primitives})
        bind=[]
        for name in self.joints:
            m=np.eye(4,dtype=np.float32);m[:3,3]=-self.pos[name];bind.append(m.T.ravel())
        ib=self.acc(np.array(bind,dtype="<f4"),"MAT4")
        self.g["skins"].append({"name":"Forge skeleton","joints":[self.ids[n] for n in self.joints],"inverseBindMatrices":ib,"skeleton":self.ids["root"]})
        self.node("Forge body",mesh=ix,skin=0)
        # The interchangeable weapons are rigid meshes under the hand joints.
        weapons=defaultdict(list)
        for (mat,variant),parts in self.parts.items():
            if variant is None:continue
            bybone=defaultdict(list)
            for part in parts:bybone[part[0]].append(part)
            for bone,items in bybone.items():weapons[(variant,bone)].append(self.primitive(mat,items,False,bone))
        for (variant,bone),prims in weapons.items():
            i=len(self.g["meshes"]);self.g["meshes"].append({"name":variant+"."+bone,"primitives":prims})
            self.node(variant+"_"+bone,self.ids[bone],mesh=i)
    def influence(self,bone,point,mat):
        # Rigid plates and bone remain rigid. Flexible leather/cape/cowl vertices
        # blend at joint seams to avoid the hard separation of multipart toys.
        j=self.joints.index(bone)
        if mat not in ("leather","cloth"):return [j,0,0,0],[1,0,0,0]
        adjacent=[]
        if bone.startswith("upperarm."):adjacent.append(("lowerarm."+bone[-1],.12))
        elif bone.startswith("lowerarm."):adjacent.extend([(self.parents[bone],.095),("hand."+bone[-1],.085)])
        elif bone.startswith("thigh."):adjacent.append(("shin."+bone[-1],.13))
        elif bone.startswith("shin."):adjacent.extend([(self.parents[bone],.12),("foot."+bone[-1],.10)])
        elif bone=="cape":
            w=max(0,min(.62,(point[1]-1.29)/.20*.62))
            return [j,self.joints.index("chest"),0,0],[1-w,w,0,0]
        elif bone=="head" and mat=="cloth":
            w=max(0,min(.54,(1.67-point[1])/.16*.54))
            return [j,self.joints.index("chest"),0,0],[1-w,w,0,0]
        elif bone=="spine":adjacent.append(("chest",.15))
        weights=[(max(0,.45*(1-np.linalg.norm(point-self.pos[b])/radius)),b) for b,radius in adjacent]
        w,b=max(weights,default=(0,bone))
        return [j,self.joints.index(b),0,0],[1-w,w,0,0]

    def primitive(self,mat,parts,skin,bone=None):
        positions=[];triangles=[];joints=[];weights=[];start=0
        for b,verts,faces in parts:
            positions.extend(verts if skin else verts-self.pos[bone]);triangles.extend(faces+start)
            if skin:
                for point in verts:
                    ji,wi=self.influence(b,point,mat);joints.append(ji);weights.append(wi)
            start+=len(verts)
        p=np.array(positions,dtype="<f4");f=np.array(triangles,dtype=np.int64)
        assert len(p)<65536
        normals=np.zeros_like(p); cross=np.cross(p[f[:,1]]-p[f[:,0]],p[f[:,2]]-p[f[:,0]])
        for k in range(3):np.add.at(normals,f[:,k],cross)
        normals/=np.maximum(np.linalg.norm(normals,axis=1,keepdims=True),1e-9)
        uv=np.column_stack(((p[:,0]+.31*p[:,2])*3.6,p[:,1]*3.6+.19*p[:,2])).astype("<f4")
        attrs={"POSITION":self.acc(p,"VEC3",34962,True),"NORMAL":self.acc(normals.astype("<f4"),"VEC3",34962),"TEXCOORD_0":self.acc(uv,"VEC2",34962)}
        if skin:
            attrs["JOINTS_0"]=self.acc(np.array(joints,dtype="uint8"),"VEC4",34962)
            # Normalized two-joint influences on flexible seams.
            attrs["WEIGHTS_0"]=self.acc(np.array(weights,dtype="<f4"),"VEC4",34962)
        return {"attributes":attrs,"indices":self.acc(f.astype("<u2").ravel(),"SCALAR",34963),"material":self.mats[mat]}
    def clip(self,name,duration,pose,loop=False):
        frames=round(duration*24)+1; times=np.linspace(0,duration,frames,dtype="<f4")
        ti=self.acc(times,"SCALAR",bounds=True); samplers=[];channels=[]
        poses=[pose(i/(frames-1)) for i in range(frames)]
        for bone in self.joints:
            angles=np.array([p.get(bone,(0,0,0)) for p in poses])
            if bone=="root":continue
            values=np.array([quat(*a) for a in angles],dtype="<f4")
            # Keep quaternion sign continuity for interpolation.
            for i in range(1,len(values)):
                if np.dot(values[i-1],values[i])<0:values[i]*=-1
            o=self.acc(values,"VEC4")
            samplers.append({"input":ti,"output":o,"interpolation":"LINEAR"})
            channels.append({"sampler":len(samplers)-1,"target":{"node":self.ids[bone],"path":"rotation"}})
        # Small vertical body displacement, always local; engine owns world locomotion.
        bob=np.array([self.pos["hips"]+v((0,p.get("_bob",0),0)) for p in poses],dtype="<f4")
        if True:  # Explicit reset prevents legs/hips retaining the previous clip pose.
            o=self.acc(bob,"VEC3");samplers.append({"input":ti,"output":o,"interpolation":"LINEAR"})
            channels.append({"sampler":len(samplers)-1,"target":{"node":self.ids["hips"],"path":"translation"}})
        self.g["animations"].append({"name":name,"samplers":samplers,"channels":channels})
    def save(self,path):
        self.g["buffers"][0]["byteLength"]=len(self.buf)
        js=json.dumps(self.g,separators=(",",":"),ensure_ascii=False).encode()
        js+=b" "*((-len(js))%4);self.buf+=b"\0"*((-len(self.buf))%4)
        total=12+8+len(js)+8+len(self.buf)
        path.write_bytes(struct.pack("<4sII",b"glTF",2,total)+struct.pack("<I4s",len(js),b"JSON")+js+struct.pack("<I4s",len(self.buf),b"BIN\0")+self.buf)
        print(path.name, round(total/1024), "KiB",len(self.g["animations"]),"clips",sum(a["count"] for a in self.g["accessors"] if a["type"]=="SCALAR" and a["componentType"]==5123)//3,"triangles")

def quat(x,y,z):
    # Intrinsic XYZ degrees. Explicit multiplication keeps animation deterministic.
    x,y,z=[math.radians(n)/2 for n in (x,y,z)]
    a,b,c,d,e,f=math.sin(x),math.cos(x),math.sin(y),math.cos(y),math.sin(z),math.cos(z)
    return (a*d*f-b*c*e,b*c*f+a*d*e,b*d*e-a*c*f,b*d*f+a*c*e)

def palette(m,kind):
    m.mat("leather",(.047,.034,.03),.0,.89)
    m.mat("cloth",(.12,.018,.026) if kind=="hero" else (.055,.09,.075),.02,.92,double=True)
    m.mat("dark",(.065,.074,.081),.70,.66)
    m.mat("steel",(.20,.235,.265),.72,.53)
    m.mat("edge",(.39,.43,.45),.77,.43)
    m.mat("bronze",(.30,.145,.056),.66,.56)
    m.mat("bone",(.51,.46,.34),.03,.83)
    m.mat("black",(.009,.014,.016),.05,.88)
    m.mat("soul",(.06,.56,.58),.25,.38,(.05,.65,.7))
    m.mat("ember",(.72,.18,.035),.55,.28,(.8,.13,.02))
    m.mat("void",(.22,.12,.56),.62,.31,(.19,.06,.60))

def cape(m,color):
    # Sculpted textile, actual draped surface with scalloped bottom; angled rearward.
    rows=10;cols=16;verts=[];faces=[]
    for j in range(rows+1):
        t=j/rows
        for i in range(cols+1):
            u=i/cols*2-1;w=.21+.15*t
            y=1.48-1.03*t+.12*(abs(u)**2)*t+.038*math.cos(u*10)*t*t
            z=-.17-.19*t-.09*math.cos(u*PI)*t+.035*math.cos(u*PI*5)*t
            verts.append((u*w,y,z))
    for j in range(rows):
        for i in range(cols):
            a=j*(cols+1)+i;faces.extend([(a,a+cols+1,a+1),(a+1,a+cols+1,a+cols+2)])
    m.add("cape",color,verts,faces)
    for sign in (-1,1):
        m.strip("cape","bronze",[(sign*(.21+.15*t),1.48-1.03*t+.12*t,-.17-.19*t+.09*t+.035*math.cos(5*PI)*t) for t in np.linspace(0,1,9)],.005,n=5)

def armored_body(m,boss=False):
    # Fitted multi-layer torso rather than a large block; separate pelvis, abdomen, breastplate.
    m.surface("hips","leather",(0,.79,0),(0,1.05,0),[(0,.12,.10),(.17,.17,.12),(.65,.18,.12),(1,.15,.105)],16)
    m.surface("spine","leather",(0,.98,0),(0,1.31,0),[(0,.145,.103),(.3,.16,.12),(.8,.186,.124),(1,.183,.12)],16)
    m.surface("chest","dark",(0,1.16,0),(0,1.54,0),[(0,.16,.105),(.14,.175,.13),(.51,.214,.15),(.78,.221,.137),(1,.145,.10)],16)
    # Curved ribbed cuirass, raised breastplate sides and bronze center ridge.
    for sign in (-1,1):
        m.plate("chest","steel",(sign*.105,1.375,.111),[(sign*x,y) for x,y in [(-.105,.089),(.035,.124),(.109,.065),(.082,-.066),(-.010,-.118),(-.105,-.077)]],.073)
        m.strip("chest","bronze",[(sign*.006,1.25,.143),(sign*.132,1.29,.151),(sign*.197,1.41,.105),(sign*.145,1.49,.114)],.012,n=7)
        for k in range(3):
            m.plate("spine","dark",(sign*.093,1.04+k*.055,.111),[(sign*x,y) for x,y in [(-.088,.022),(.064,.028),(.083,-.017),(-.052,-.031)]],.034)
            m.strip("spine","edge",[(sign*.022,1.05+k*.055,.128),(sign*.091,1.045+k*.055,.138),(sign*.15,1.035+k*.055,.102)],.007,n=6)
    m.gem("chest","bronze",(0,1.415,.166),(.046,.067,.017))
    m.gem("chest","soul" if not boss else "ember",(0,1.415,.183),(.025,.042,.013))
    m.surface("hips","dark",(0,.96,0),(0,1.045,0),[(0,.174,.132),(.18,.188,.144),(.82,.188,.144),(1,.174,.132)],16)
    m.gem("hips","bronze",(0,1.005,.151),(.065,.046,.025))
    for side in (-1,1):
        x=side*.14
        m.oval("hips","steel",(x,.875,.071),(.074,.095,.064),10,6)
        m.oval("hips","cloth",(x,.796,.063),(.078,.119,.03),10,4)
    m.surface("chest","leather",(0,1.49,0),(0,1.64,0),[(0,.115,.10),(.35,.098,.089),(1,.073,.070)],14)
    cape(m,"cloth")
    for sign,s in [(-1,"r"),(1,"l")]:
        arm,fore,hand,thigh,shin,foot=[a+"."+s for a in ("upperarm","lowerarm","hand","thigh","shin","foot")]
        a,b,c=[m.pos[q] for q in (arm,fore,hand)]
        m.surface(arm,"leather",a,b,[(0,.078,.073),(.32,.077,.068),(.83,.057,.051),(1,.059,.053)],12)
        m.oval(arm,"leather",a+v((sign*.02,-.015,0)),(.092,.087,.087),12,6)
        m.plate(arm,"dark",a+v((sign*.047,.012,.059)),[(sign*x,y) for x,y in [(-.105,.02),(-.050,.095),(.058,.082),(.12,.014),(.062,-.071),(-.057,-.058)]],.12)
        m.plate(arm,"steel",a+v((sign*.055,.042,.101)),[(sign*x,y) for x,y in [(-.082,.012),(-.049,.065),(.035,.050),(.095,.015),(.037,-.039),(-.044,-.029)]],.043)
        m.rod(arm,"bronze",a+v((sign*.105,.018,.072)),a+v((sign*.07,-.05,.077)),.012,n=6)
        if boss:
            for j in range(2):m.rod(arm,"edge",a+v((sign*.10,-.01+j*.05,.055)),a+v((sign*(.20+j*.025),.13+j*.045,.04)),.04,.004,n=6)
        m.oval(fore,"leather",b,(.057,.057,.057),10,5)
        m.surface(fore,"dark",b,c,[(0,.064,.063),(.30,.075,.071),(.75,.055,.065),(1,.047,.048)],12)
        m.surface(fore,"steel",b,c,[(.16,.067,.066),(.3,.077,.072),(.42,.072,.07)],12)
        m.surface(fore,"bronze",b,c,[(.80,.058,.058),(.89,.058,.058)],12)
        m.oval(hand,"leather",c+v((0,-.025,.015)),(.052,.073,.051),10,6)
        m.oval(hand,"steel",c+v((0,-.018,.048)),(.051,.047,.019),10,4)
        h,k,f=[m.pos[q] for q in (thigh,shin,foot)]
        m.surface(thigh,"leather",h,k,[(0,.09,.092),(.30,.088,.086),(.78,.065,.064),(1,.062,.063)],14)
        m.plate(thigh,"dark",h+v((0,-.151,.078)),[(-.072,.120),(.067,.128),(.064,-.082),(0,-.151),(-.065,-.085)],.05)
        m.strip(thigh,"bronze",[h+v((0,-.045,.106)),h+v((0,-.21,.111)),h+v((0,-.33,.079))],.009,n=6)
        m.plate(shin,"steel",k+v((0,-.015,.066)),[(-.068,.037),(0,.076),(.067,.037),(.071,-.037),(0,-.075),(-.071,-.037)],.043)
        m.surface(shin,"dark",k,f,[(0,.071,.067),(.19,.078,.08),(.47,.065,.068),(.82,.052,.054),(1,.052,.054)],14)
        m.strip(shin,"edge",[k+v((0,-.065,.082)),k+v((0,-.19,.070)),k+v((0,-.32,.049))],.016,n=8)
        m.oval(foot,"leather",f+v((0,-.037,.05)),(.068,.059,.147),14,7)
        m.oval(foot,"steel",f+v((0,-.027,.13)),(.074,.049,.077),10,5)

def helmet(m,boss=False):
    # Approximately seven-and-a-half-head stature. Layered closed helmet, dark visor, angular chevrons.
    m.surface("head","dark",(0,1.555,0),(0,1.875,0),[(0,.071,.076),(.10,.092,.103),(.34,.116,.119),(.63,.114,.116),(.83,.089,.092),(1,.018,.025)],16)
    m.surface("head","steel",(0,1.62,-.016),(0,1.873,-.016),[(0,.084,.077),(.28,.105,.099),(.65,.103,.102),(.86,.060,.078),(1,.004,.015)],16)
    m.plate("head","black",(0,1.707,.112),[(-.091,.025),(-.027,.043),(0,.021),(.027,.043),(.091,.025),(.065,-.027),(-.065,-.027)],.024)
    for s in (-1,1):
        m.oval("head","dark",(s*.077,1.643,.079),(.033,.083,.049),10,5)
        m.strip("head","bronze",[(s*.004,1.824,.077),(s*.064,1.78,.105),(s*.105,1.71,.073)],.008,n=6)
        m.rod("head","ember" if boss else "soul",(s*.020,1.724,.135),(s*.077,1.731,.113),.008,.006,7)
        m.rod("head","steel",(s*.008,1.69,.137),(s*.083,1.69,.113),.013,.009,6)
        if boss:
            m.rod("head","bone",(s*.09,1.80,-.02),(s*.19,1.96,-.065),.045,.017,9)
            m.rod("head","bone",(s*.19,1.96,-.065),(s*.24,2.035,-.115),.018,.002,9)
    m.surface("head","dark",(0,1.58,.067),(0,1.687,.095),[(0,.045,.042),(.26,.075,.06),(.8,.068,.045),(1,.03,.03)],12)

def hunter_hood(m):
    # Open front cowl over the closed mask; actual textile geometry with folded edge.
    levels=[(1.51,.146,.13),(1.63,.133,.135),(1.75,.128,.127),(1.85,.106,.113),(1.925,.026,.061)]
    verts=[]; faces=[]; n=19
    for y,rx,rz in levels:
        for j in range(n):
            t=.74+(2*PI-1.48)*j/(n-1)
            verts.append((rx*math.sin(t),y-.016*math.cos(t),rz*math.cos(t)-.018))
    for k in range(len(levels)-1):
        for j in range(n-1):
            a=k*n+j;faces.extend([(a,a+1,a+n),(a+1,a+n+1,a+n)])
    top=len(verts);verts.append((0,1.926,-.018))
    for j in range(n-1):faces.append((top,(len(levels)-1)*n+j,(len(levels)-1)*n+j+1))
    m.add("head","cloth",verts,faces)
    for side in (-1,1):
        m.strip("head","bronze",[(side*(rx*math.sin(.74)),y-.016*math.cos(.74),rz*math.cos(.74)-.018) for y,rx,rz in levels],.006,n=6)
    # Asymmetric harness and buckle; readable over the distinct breastplate.
    m.strip("chest","leather",[(-.16,1.475,.105),(-.086,1.41,.161),(.022,1.344,.167),(.141,1.27,.112)],.022,n=7)
    m.gem("chest","bronze",(-.05,1.39,.186),(.032,.040,.018))
    m.plate("hips","cloth",(0,.80,.119),[(-.079,.16),(.075,.16),(.058,-.14),(-.01,-.20),(-.065,-.12)],.018)
def revenant(m):
    # Exposed original skeletal anatomy with layered ragged fabric and a small skull.
    m.surface("hips","bone",(0,.80,0),(0,1.02,0),[(0,.09,.075),(.18,.15,.095),(.6,.14,.084),(1,.105,.07)],14)
    m.surface("hips","leather",(0,.89,0),(0,.995,0),[(0,.145,.105),(.2,.16,.119),(.9,.16,.119),(1,.145,.105)],14)
    m.plate("hips","cloth",(0,.82,.103),[(-.125,.105),(.125,.105),(.105,-.13),(.02,-.21),(-.055,-.15),(-.115,-.20)],.025)
    for y in np.linspace(1.00,1.44,7):m.oval("spine" if y<1.26 else "chest","bone",(0,y,-.025),(.045,.045,.047),10,5)
    for k in range(5):
        y=1.19+k*.055;r=.13+.014*k
        for side in (-1,1):
            m.strip("chest","bone",[(0,y,-.025),(side*r*.68,y+.025,-.044),(side*r,y-.005,.015),(side*r*.65,y-.035,.087),(side*.025,y-.024,.077)],.019,n=7)
    m.rod("chest","bone",(0,1.18,.082),(0,1.45,.075),.025,.033,10)
    m.oval("chest","cloth",(0,1.43,-.067),(.19,.069,.09),12,5)
    m.rod("chest","bone",(0,1.46,0),(0,1.61,0),.042,.039,10)
    m.oval("head","bone",(0,1.722,-.015),(.092,.113,.099),16,9)
    m.oval("head","bone",(0,1.635,.05),(.078,.057,.079),12,6)
    for s in (-1,1):
        m.plate("head","black",(s*.044,1.719,.080),[(s*x,y) for x,y in [(-.033,.006),(-.011,.029),(.027,.025),(.036,-.006),(.016,-.026),(-.018,-.023)]],.018)
        m.gem("head","soul",(s*.045,1.719,.095),(.011,.012,.005))
        m.oval("head","bone",(s*.062,1.658,.076),(.037,.030,.03),9,5)
        m.rod("head","bone",(s*.071,1.631,.07),(s*.057,1.589,.068),.018,.015,n=7)
    m.oval("head","black",(0,1.683,.104),(.017,.028,.01),8,5)
    for j in range(7):m.rod("head","bone",((j-3)*.016,1.613,.112),((j-3)*.016,1.587,.109),.008,.007,n=6)
    for sign,s in [(-1,"r"),(1,"l")]:
        arm,fore,hand,thigh,shin,foot=[a+"."+s for a in ("upperarm","lowerarm","hand","thigh","shin","foot")]
        for a,b,r in ((arm,fore,.043),(fore,hand,.034),(thigh,shin,.051),(shin,foot,.04)):
            p,q=m.pos[a],m.pos[b]
            m.surface(a,"bone",p,q,[(0,r*1.3,r*1.14),(.14,r,r),(.5,r*.64,r*.72),(.84,r,r),(1,r*1.15,r)],11)
            m.oval(b,"bone",q,(r*1.12,r*1.06,r*1.13),10,5)
        m.oval(arm,"dark",m.pos[arm]+v((sign*.025,.008,0)),(.091,.068,.09),10,5)
        m.oval(fore,"leather",m.pos[fore]+v((sign*.029,-.115,0)),(.052,.075,.052),10,5)
        m.oval(hand,"bone",m.pos[hand]+v((0,-.025,.02)),(.044,.054,.043),10,5)
        m.oval(foot,"bone",m.pos[foot]+v((0,-.038,.065)),(.056,.045,.111),10,5)
    m.blade("hand.r","enemy_weapon",-1,.59,.054,"dark","bronze")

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
def animations(m,kind):
    if kind=="hero":
        m.clip("Idle",2.4,idle,True);m.clip("Running_A",.68,run,True);m.clip("Walking_A",.95,lambda t:run(t,.52),True)
        for i,n in enumerate(("Dualwield_Melee_Attack_Slice","Dualwield_Melee_Attack_Chop","Dualwield_Melee_Attack_Stab")):m.clip(n,.52+.06*i,lambda t,i=i:swing(t,i))
        m.clip("Dodge_Forward",.42,dodge);m.clip("Spellcast_Shoot",.66,spell)
        m.clip("Death_A",.9,death)
        m.clip("Cheer",1.15,lambda t:keypose(t,[(0,idle(0)),(.4,{"upperarm.r":(-138,0,25),"upperarm.l":(-138,0,-25),"head":(-10,0,0)}),(1,idle(0))]))
        m.clip("Hit_A",.36,lambda t:keypose(t,[(0,idle(0)),(.4,{"spine":(-18,0,8)}),(1,idle(0))]))
    else:
        m.clip("Running_C",.75,lambda t:run(t,.82),True);m.clip("Walking_D_Skeletons",1.0,lambda t:run(t,.45),True)
        m.clip("1H_Melee_Attack_Chop",.82,lambda t:enemy_swing(t,0));m.clip("2H_Melee_Attack_Chop",1.17,lambda t:enemy_swing(t,2))
        m.clip("Death_C_Skeletons",1.12,death)
        m.clip("Spawn_Ground_Skeletons",.65,lambda t:keypose(t,[(0,{"hips":(35,0,0),"_bob":-.36}),(.7,idle(0)),(1,idle(0))]))
        m.clip("Taunt",1.15,spell);m.clip("Hit_A",.35,lambda t:keypose(t,[(0,idle(0)),(.4,{"spine":(-15,0,-8)}),(1,idle(0))]))

for kind in ("hero","revenant","guardian"):
    m=Model(kind);m.rig();palette(m,kind)
    if kind=="revenant":revenant(m)
    else:
        armored_body(m,kind=="guardian");helmet(m,kind=="guardian")
        if kind=="hero":
            hunter_hood(m)
            # The runtime chooses one pair; all three are actual distinct mesh silhouettes.
            for variant,length,width,metal,accent in (("weapon_iron",.55,.055,"steel","bronze"),("weapon_ember",.69,.068,"edge","ember"),("weapon_void",.78,.079,"void","soul")):
                for sign,s in [(-1,"r"),(1,"l")]:m.blade("hand."+s,variant,sign,length,width,metal,accent)
            # Separate actual meshes under joints, hidden until equipped.
            for name,metal,accent,width in (("armor_ward","steel","bronze",.115),("armor_guard","dark","soul",.145)):
                for sign,side in ((-1,"r"),(1,"l")):
                    a=m.pos["upperarm."+side]
                    m.plate("upperarm."+side,metal,a+v((sign*.066,.052,.06)),[(sign*x,y) for x,y in [(-.095,.018),(-.045,.092),(.045,.08),(width,.022),(.063,-.061),(-.058,-.037)]],.13,name)
                    m.rod("upperarm."+side,accent,a+v((sign*.12,.06,.103)),a+v((sign*(.21 if name=="armor_guard" else .14),.15,.077)),.025,.004,7,name)
                    if name=="armor_guard":
                        m.plate("upperarm."+side,"steel",a+v((sign*.073,-.033,.088)),[(sign*x,y) for x,y in [(-.068,.055),(.091,.035),(.115,-.025),(.028,-.063),(-.066,-.034)]],.055,name)
                m.gem("chest",accent,(0,1.415,.204),(.040,.052,.020),name)
            for name,mat in (("charm_soul","soul"),("charm_night","void")):
                m.gem("spine","bronze",(0,1.135,.155),(.045,.052,.018),name)
                m.gem("spine",mat,(0,1.135,.176),(.028,.038,.014),name)
        else:m.blade("hand.r","enemy_weapon",-1,.90,.105,"steel","ember")
    m.build();animations(m,kind);m.save(OUT/(kind+".glb"))
