using System;
using System.Collections.Generic;
using System.Linq;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.SceneManagement;

namespace Oyunbilgi.Avci.Editor
{
    // Explicit Editor/batchmode check: runs the actual C# geometry and combat math, not a
    // screenshot or a JavaScript approximation. It does not replace the device playtest.
    public static class CombatChecks
    {
        static void Check(bool ok,string message) { if(!ok) throw new Exception(message); }
        [MenuItem("Oyunbilgi/Savaş sunumu testleri")]
        public static void Run()
        {
            Check(CombatRules.InSector(Vector3.forward, new Vector3(0,2,2.6f),2.85f,72f),"forward inside");
            Check(!CombatRules.InSector(Vector3.forward, Vector3.back,2.85f,72f),"behind outside");
            Check(!CombatRules.InSector(Vector3.forward, Vector3.forward*2.86f,2.85f,72f),"range outside");
            Check(CombatRules.InSector(Vector3.forward,Quaternion.AngleAxis(70,Vector3.up)*Vector3.forward*2,2.85f,72f),"sector inside");
            Check(!CombatRules.InSector(Vector3.forward,Quaternion.AngleAxis(74,Vector3.up)*Vector3.forward*2,2.85f,72f),"sector outside");
            Check(CombatRules.BladeHalfAngle(3)>CombatRules.BladeHalfAngle(1),"heavy sector");
            Vector3 v=Vector3.right*7.8f;
            Vector3 full=CombatRules.RecoilDisplacement(v,.2f), split=Vector3.zero;
            for(int i=0;i<12;i++) { split+=CombatRules.RecoilDisplacement(v,.2f/12); v*=CombatRules.RecoilDecay(.2f/12); }
            Check((full-split).magnitude<.0001f,"recoil frame independence");

            // Sınıflar: veri tutarlılığı ve arkadan vuruş yayı.
            Check(PlayerClasses.All.Length==3 && PlayerClasses.All.Select(c=>c.id).Distinct().Count()==3,"three distinct classes");
            Check(PlayerClasses.Savasci.maxHp>PlayerClasses.Suikastci.maxHp && PlayerClasses.Suikastci.maxHp>PlayerClasses.Buyucu.maxHp,"class health order");
            Check(PlayerClasses.Buyucu.maxMana>0 && PlayerClasses.Savasci.maxMana==0 && PlayerClasses.Suikastci.maxMana==0,"only mage uses mana");
            Check(PlayerClasses.All.All(c=>c.combo.Length==3 && c.combo.All(a=>a.Length>0) && c.evadeClip.Length>0),"class clip lists");
            Check(PlayerClass.Create(PlayerClasses.Savasci) is WarriorClass && PlayerClass.Create(PlayerClasses.Buyucu) is MageClass && PlayerClass.Create(PlayerClasses.Suikastci) is AssassinClass,"class factory");
            Check(CombatRules.IsBehind(Vector3.forward,Vector3.back),"backstab from behind");
            Check(!CombatRules.IsBehind(Vector3.forward,Vector3.forward) && !CombatRules.IsBehind(Vector3.forward,Vector3.right),"no backstab from front or side");
            Check(CombatRules.BladeHalfAngle(6)>CombatRules.BladeHalfAngle(3) && CombatRules.BladeHalfAngle(4)>CombatRules.BladeHalfAngle(1),"warrior arc wider");
            Check(CombatRules.IsHeavy(3) && CombatRules.IsHeavy(6) && !CombatRules.IsHeavy(4),"heavy combo codes");

            // Seviye ödülü: her zaman 3 farklı yetenek + 1 element; dolan kart bir daha sunulmaz.
            var rng=new System.Random(7);
            for(int run=0;run<200;run++)
            {
                var ups=new RunUpgrades();
                for(int lv=2;lv<40;lv++)
                {
                    var o=ups.Offer(lv,n=>rng.Next(n)).options;
                    Check(o.Length==4 && o.Take(3).All(x=>x.kind=="yetenek") && o[3].kind=="element","3 skills + 1 element");
                    Check(o.Select(x=>x.id).Distinct().Count()==4 && o.All(x=>x.rank<x.max),"distinct, not maxed");
                    ups.Take(o[rng.Next(4)]);
                }
            }
            Check(EnemyKinds.All.Select(k=>k.brain).Distinct().Count()==5,"five enemy behaviours");
            Check(ForgeGear.ChampionDrop(0)==null && ForgeGear.ChampionDrop(4)==null,"bounded champion relics");
            var loadout = new GearLoadout();
            for(int i=1;i<=3;i++) { var gear=ForgeGear.ChampionDrop(i); Check(gear.rarity=="legendary","legendary slot"); loadout.Equip(gear); }
            Check(loadout.weapon.damage>ForgeGear.Void.damage && loadout.armor.health>ForgeGear.Guard.health &&
                loadout.charm.spirit>ForgeGear.Night.spirit,"legendary stat progression");
            Check(Regions.All.All(x=>x.boss.Scripted && x.boss.patterns.Any(a=>a.phase==2)),"every boss has a second phase");
            Check(BossBrain.InZone(Vector3.zero,3f,6f,Vector3.forward*4f) &&
                !BossBrain.InZone(Vector3.zero,3f,6f,Vector3.forward*2f),"boss inner safe zone");

            var shader=Shader.Find("Oyunbilgi/CombatVertex");
            Check(shader && shader.isSupported,"combat shader unavailable");
            var material=new Material(shader);
            var scene=EditorSceneManager.NewPreviewScene();
            Mesh mesh=null;
            try
            {
                var fx=NewObject("Fx",scene).AddComponent<CombatPresentation>();
                fx.Init(material,true);
                var hero=NewObject("Hero",scene).AddComponent<Hunter>();
                var enemy=NewObject("Enemy",scene).AddComponent<Skeleton>();
                enemy.transform.position=Vector3.forward*2;
                var enemies=new List<Skeleton> { enemy };
                var champion=NewObject("Champion",scene).AddComponent<Skeleton>();
                var model=NewObject("Champion model",scene); model.transform.SetParent(champion.transform,false);
                var game=NewObject("Game",scene).AddComponent<AvciGame>();
                champion.Init(game,model,false,EnemyKinds.Gulyabani,true); champion.Activate(42f);
                Check(champion.Champion && !champion.elite && champion.maxHp>=145f,"champion is not the boss");
                Check(champion.Essence==7 && champion.Telegraphed,"champion reward and warning");
                fx.RenderFrame(hero,enemies,0);
                mesh=fx.GetComponent<MeshFilter>().sharedMesh;
                int baseline=mesh.vertexCount;
                Check(baseline>0 && baseline<500,"contact shadow geometry");
                fx.Slash(Vector3.zero,Vector3.forward,3,3,"void");
                fx.RenderFrame(hero,enemies,.025f);
                Check(mesh.vertexCount>baseline,"slash geometry");
                Check(mesh.colors.Any(c=>c.b>1.2f && c.b>c.r && c.a>.1f),"epic weapon tint");
                fx.RenderFrame(hero,enemies,.5f);
                Check(mesh.vertexCount==baseline,"effect expiry");
                for(int i=0;i<200;i++) fx.Impact(Vector3.zero,Vector3.forward,true);
                fx.RenderFrame(hero,enemies,.02f);
                Check(mesh.vertexCount<=baseline+16*(5*4+6*3),"low-tier impact budget"); // 5 kıvılcım + 6 üçgenlik ışık diski
                fx.ReducedMotion=true;
                fx.RenderFrame(hero,enemies,.02f);
                Check(mesh.vertexCount==baseline,"reduced motion removes secondary effects");
                Check(fx.GetComponent<MeshFilter>().sharedMesh==mesh,"mesh reused");
                Debug.Log("COMBAT_CHECKS_OK: sector, recoil, classes, shader, shadows, slash tint, expiry, budget, reduced motion");
            }
            finally
            {
                EditorSceneManager.ClosePreviewScene(scene);
                if(mesh) UnityEngine.Object.DestroyImmediate(mesh);
                UnityEngine.Object.DestroyImmediate(material);
            }
        }
        static GameObject NewObject(string name,Scene scene)
        {
            var go=new GameObject(name);
            SceneManager.MoveGameObjectToScene(go,scene);
            return go;
        }
    }
}
