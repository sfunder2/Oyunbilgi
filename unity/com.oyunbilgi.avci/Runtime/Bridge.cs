// Unity ile web sayfası arasındaki köprü.
// Sorular, cevap kontrolü ve XP sitedeki sunucuda kalır: Unity yalnızca "soru sor" der ve sonucu alır.
using System;
using System.Globalization;
using UnityEngine;
#if UNITY_WEBGL && !UNITY_EDITOR
using System.Runtime.InteropServices;
#endif

namespace Oyunbilgi.Avci
{
    public class Bridge : MonoBehaviour
    {
        public const string ObjectName = "OyunBridge";
        public static Bridge I { get; private set; }

        public event Action<bool, float> QuizDone;
        public event Action<string> HtmlAction;

#if UNITY_WEBGL && !UNITY_EDITOR
        [DllImport("__Internal")] static extern void OyunReady();
        [DllImport("__Internal")] static extern void OyunHud(string json);
        [DllImport("__Internal")] static extern void OyunAsk(string theme);
        [DllImport("__Internal")] static extern void OyunEvent(string name, string data);
#else
        static void OyunReady() => Debug.Log("[Köprü] hazır");
        static void OyunHud(string json) { }
        static void OyunEvent(string name, string data) => Debug.Log($"[Köprü] {name}: {data}");
        // Editörde sayfa yok: soruyu doğru cevaplanmış say.
        static void OyunAsk(string theme) => I.Invoke(nameof(EditorAnswer), 0.2f);
        void EditorAnswer() => OnQuizResult("1|0.75");
#endif

        void Awake()
        {
            I = this;
            gameObject.name = ObjectName;
        }

        public void Ready() => OyunReady();
        public void Hud(string json) => OyunHud(json);
        public void Ask(string theme) => OyunAsk(theme);
        public void Event(string name, string data = "") => OyunEvent(name, data ?? "");

        // Sayfa çağırır: unityInstance.SendMessage('OyunBridge', 'OnQuizResult', '1|0.8')
        public void OnQuizResult(string s)
        {
            var parts = (s ?? "").Split('|');
            bool ok = parts.Length > 0 && parts[0] == "1";
            float speed = 0f;
            if (parts.Length > 1) float.TryParse(parts[1], NumberStyles.Float, CultureInfo.InvariantCulture, out speed);
            QuizDone?.Invoke(ok, Mathf.Clamp01(speed));
        }

        // Sayfa çağırır: bilgi, iksir, takla, durdur, devam, yeniden
        public void OnHtmlAction(string action) => HtmlAction?.Invoke(action ?? "");
    }
}
