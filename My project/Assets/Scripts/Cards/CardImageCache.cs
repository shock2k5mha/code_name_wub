using System;
using System.Collections;
using System.Collections.Generic;
using System.IO;
using System.Security.Cryptography;
using System.Text;
using UnityEngine;
using UnityEngine.Networking;

namespace ProjectInfinity.Cards
{
    /// <summary>Downloads and caches card face textures (uvsultra.online preview URLs).</summary>
    public class CardImageCache : MonoBehaviour
    {
        static CardImageCache _instance;
        readonly Dictionary<string, Texture2D> _cache = new();
        readonly Dictionary<string, List<Action<Texture2D>>> _pending = new();
        readonly Queue<string> _editQueue = new();
        bool _editPump;
        Texture2D _fallback;
        Texture2D _cardBack;

        public static CardImageCache Instance
        {
            get
            {
                if (_instance != null) return _instance;
                var existing = FindAnyObjectByType<CardImageCache>();
                if (existing != null)
                {
                    _instance = existing;
                    return _instance;
                }

                var go = new GameObject("CardImageCache");
                _instance = go.AddComponent<CardImageCache>();
                if (Application.isPlaying)
                    DontDestroyOnLoad(go);
                return _instance;
            }
        }

        public Texture2D CardBack
        {
            get
            {
                if (_cardBack == null) _cardBack = MakeSolid(new Color(0.12f, 0.14f, 0.22f), "CardBack");
                return _cardBack;
            }
        }

        public Texture2D Fallback
        {
            get
            {
                if (_fallback == null) _fallback = MakeSolid(new Color(0.25f, 0.26f, 0.28f), "CardFallback");
                return _fallback;
            }
        }

        public void Request(string imageUrl, Action<Texture2D> onReady)
        {
            if (string.IsNullOrEmpty(imageUrl))
            {
                onReady?.Invoke(Fallback);
                return;
            }

            if (_cache.TryGetValue(imageUrl, out var hit) && hit != null)
            {
                onReady?.Invoke(hit);
                return;
            }

            var fromDisk = LoadFromDisk(imageUrl);
            if (fromDisk != null)
            {
                _cache[imageUrl] = fromDisk;
                onReady?.Invoke(fromDisk);
                return;
            }

            if (!Application.isPlaying)
            {
                // Never busy-wait the editor. Show fallback now; fill in when disk appears / play mode.
                onReady?.Invoke(Fallback);
                EnqueueEditFetch(imageUrl, onReady);
                return;
            }

            if (!_pending.TryGetValue(imageUrl, out var waiters))
            {
                waiters = new List<Action<Texture2D>>();
                _pending[imageUrl] = waiters;
                StartCoroutine(DownloadAsync(imageUrl));
            }
            if (onReady != null) waiters.Add(onReady);
        }

        /// <summary>Load only — no network. Used by editor setup after external prefetch.</summary>
        public Texture2D TryLoadCached(string imageUrl)
        {
            if (string.IsNullOrEmpty(imageUrl)) return Fallback;
            if (_cache.TryGetValue(imageUrl, out var hit) && hit != null) return hit;
            var disk = LoadFromDisk(imageUrl);
            if (disk != null)
            {
                _cache[imageUrl] = disk;
                return disk;
            }
            return null;
        }

        public void PrefetchFromDisk(IEnumerable<string> urls)
        {
            foreach (var url in urls)
            {
                if (string.IsNullOrEmpty(url) || _cache.ContainsKey(url)) continue;
                var tex = LoadFromDisk(url);
                if (tex != null) _cache[url] = tex;
            }
        }

        void EnqueueEditFetch(string url, Action<Texture2D> onReady)
        {
            if (!_pending.TryGetValue(url, out var waiters))
            {
                waiters = new List<Action<Texture2D>>();
                _pending[url] = waiters;
                _editQueue.Enqueue(url);
            }
            if (onReady != null) waiters.Add(onReady);

            if (_editPump) return;
            _editPump = true;
#if UNITY_EDITOR
            UnityEditor.EditorApplication.update += EditPump;
#endif
        }

#if UNITY_EDITOR
        void EditPump()
        {
            // One non-blocking poll step per editor update.
            if (_editQueue.Count == 0)
            {
                UnityEditor.EditorApplication.update -= EditPump;
                _editPump = false;
                return;
            }

            var url = _editQueue.Peek();
            // If an external tool already wrote the file, load it.
            var tex = LoadFromDisk(url);
            if (tex == null)
            {
                // Kick a single async editor download without freezing.
                _editQueue.Dequeue();
                StartEditorDownload(url);
                return;
            }

            _editQueue.Dequeue();
            Complete(url, tex);
        }

        void StartEditorDownload(string url)
        {
            var req = UnityWebRequestTexture.GetTexture(url);
            var op = req.SendWebRequest();
            void Cont()
            {
                if (!op.isDone) return;
                UnityEditor.EditorApplication.update -= Cont;
                Texture2D tex = Fallback;
                if (req.result == UnityWebRequest.Result.Success)
                {
                    tex = DownloadHandlerTexture.GetContent(req);
                    tex.name = "CardFace";
                    WriteDisk(url, tex);
                }
                else
                {
                    Debug.LogWarning("CardImageCache editor download failed: " + url + " — " + req.error);
                }
                req.Dispose();
                Complete(url, tex);
            }
            UnityEditor.EditorApplication.update += Cont;
        }
#endif

        void Complete(string url, Texture2D tex)
        {
            _cache[url] = tex;
            if (_pending.TryGetValue(url, out var waiters))
            {
                _pending.Remove(url);
                foreach (var cb in waiters) cb?.Invoke(tex);
            }
        }

        IEnumerator DownloadAsync(string url)
        {
            using var req = UnityWebRequestTexture.GetTexture(url);
            yield return req.SendWebRequest();

            Texture2D tex = Fallback;
            if (req.result == UnityWebRequest.Result.Success)
            {
                tex = DownloadHandlerTexture.GetContent(req);
                tex.name = "CardFace";
                WriteDisk(url, tex);
            }
            else
            {
                Debug.LogWarning("CardImageCache download failed: " + url + " — " + req.error);
            }

            Complete(url, tex);
        }

        Texture2D LoadFromDisk(string url)
        {
            var disk = DiskPath(url);
            if (!File.Exists(disk)) return null;
            try
            {
                var bytes = File.ReadAllBytes(disk);
                if (bytes == null || bytes.Length < 32) return null;
                var tex = new Texture2D(2, 2, TextureFormat.RGB24, false);
                if (!tex.LoadImage(bytes)) return null;
                tex.name = "CardFace";
                return tex;
            }
            catch
            {
                return null;
            }
        }

        static void WriteDisk(string url, Texture2D tex)
        {
            try
            {
                var path = DiskPath(url);
                var dir = Path.GetDirectoryName(path);
                if (!string.IsNullOrEmpty(dir)) Directory.CreateDirectory(dir);
                File.WriteAllBytes(path, tex.EncodeToJPG(85));
            }
            catch (Exception e)
            {
                Debug.LogWarning("CardImageCache disk write failed: " + e.Message);
            }
        }

        public static string DiskPath(string url)
        {
            return Path.Combine(Application.persistentDataPath, "CardFaces", StableHash(url) + ".jpg");
        }

        public static string StableHash(string url)
        {
            using var sha = SHA1.Create();
            var bytes = sha.ComputeHash(Encoding.UTF8.GetBytes(url));
            var sb = new StringBuilder(bytes.Length * 2);
            foreach (var b in bytes) sb.Append(b.ToString("x2"));
            return sb.ToString();
        }

        static Texture2D MakeSolid(Color c, string name)
        {
            var t = new Texture2D(4, 4, TextureFormat.RGB24, false);
            var px = new Color[16];
            for (int i = 0; i < px.Length; i++) px[i] = c;
            t.SetPixels(px);
            t.Apply();
            t.name = name;
            return t;
        }
    }
}
