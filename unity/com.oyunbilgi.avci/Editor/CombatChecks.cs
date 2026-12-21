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
                Check(mesh.vertexCount<=baseline+16*5*4,"low-tier impact budget");
                fx.ReducedMotion=true;
                fx.RenderFrame(hero,enemies,.02f);
                Check(mesh.vertexCount==baseline,"reduced motion removes secondary effects");
                Check(fx.GetComponent<MeshFilter>().sharedMesh==mesh,"mesh reused");
                Debug.Log("COMBAT_CHECKS_OK: sector, recoil, shader, shadows, slash tint, expiry, budget, reduced motion");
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
