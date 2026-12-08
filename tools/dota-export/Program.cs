// dota-export reads Dota 2's pak01_dir.vpk directly (no Source 2 Viewer GUI)
// for this mod's asset pipeline. It only reads the player's own install and
// writes into ~/modlock-tools/content; nothing here is a Valve file.
//
//   dota-export list <prefix>                          files in the pak under a folder
//   dota-export cat <path>                             a file from the pak, raw (scripts/npc/npc_heroes.txt)
//   dota-export export <content root> [--force] <x.vpcf | ...>...
//                                                      decompile any resource and what it names (particles,
//                                                      materials, textures), skipping what Deadlock already has
//   dota-export material <x.vmat_c>...                 a material's shader and parameters
//   dota-export convert <content root> [--force] <materials/....vmat>...
//                                                      Dota hero material -> Deadlock vmat + PNGs
//   dota-export export-model <content root> [--force] <models/heroes/x/ | y.vmdl_c>...
//                                                      decompile models like Source 2 Viewer (.vmdl + .dmx)
//   dota-export stats <x.vtex_c | file.png>...         per-channel means, to compare textures
//   dota-export sound <x.vsnd_c> <out without extension> [--until <seconds>]
//                                                      decode a sound (voice line) to .wav or .mp3, which
//                                                      Deadlock's resourcecompiler builds into its own .vsnd;
//                                                      --until cuts it there, with a short fade (cinema lines)
//   dota-export sequences <x.vmdl_c>...               each animation's frames, fps and seconds
//   dota-export silences <x.vsnd_c> [min ms]           a sound's length and its pauses (where to cut it)
//   dota-export png <x.vtex_c> <out.png> [rgb|alpha]   decode a compiled texture (pre-baked ones that
//                                                      `export` can't decompile); alpha writes it as grey
//
// DOTA_VPK overrides the pak's path. See README.md and NOTES.md ("Materials from Dota").
using System.Globalization;
using SkiaSharp;
using SteamDatabase.ValvePak;
using ValveResourceFormat;
using ValveResourceFormat.IO;
using ValveResourceFormat.ResourceTypes;

var cmd = args.Length > 0 ? args[0] : "help";
var vpk = Environment.GetEnvironmentVariable("DOTA_VPK")
    ?? SteamPath(@"dota 2 beta\game\dota\pak01_dir.vpk");
using var pak = new Package();
pak.Read(vpk);

switch (cmd)
{
    case "list":
        foreach (var e in pak.Entries!.Values.SelectMany(x => x).Select(e => e.GetFullPath())
                     .Where(p => p.StartsWith(args[1], StringComparison.OrdinalIgnoreCase)).Order())
            Console.WriteLine(e);
        break;
    case "cat":
        {
            // cat <path>: a file's raw bytes from the pak (scripts/npc/npc_heroes.txt, ...).
            var entry = pak.FindEntry(args[1].Replace('\\', '/'));
            if (entry is null)
            {
                Console.Error.WriteLine($"MISSING {args[1]}");
                Environment.ExitCode = 2;
                break;
            }
            pak.ReadEntry(entry, out var bytes);
            using var stdout = Console.OpenStandardOutput();
            stdout.Write(bytes);
        }
        break;
    case "material":
        foreach (var path in args.Skip(1))
        {
            using var res = Load(path.EndsWith("_c") ? path : path + "_c");
            var m = (Material)res.DataBlock!;
            Console.WriteLine($"== {path}  shader {m.ShaderName}");
            foreach (var (k, v) in m.TextureParams) Console.WriteLine($"  tex   {k} = {v}");
            foreach (var (k, v) in m.IntParams) Console.WriteLine($"  int   {k} = {v}");
            foreach (var (k, v) in m.FloatParams) Console.WriteLine($"  float {k} = {v}");
            foreach (var (k, v) in m.VectorParams) Console.WriteLine($"  vec   {k} = {v}");
        }
        break;
    case "convert":
        {
            var root = args[1];
            var force = args.Contains("--force");
            var failed = 0;
            foreach (var vmat in args.Skip(2).Where(a => a != "--force"))
            {
                var line = Convert(root, vmat.Replace('\\', '/'), force);
                if (line.StartsWith("MISSING")) failed++;
                Console.WriteLine(line);
            }
            Environment.ExitCode = failed > 0 ? 2 : 0;
        }
        break;
    case "export-model":
        {
            // export-model <content root> [--force] <models/heroes/x/ | models/.../y.vmdl_c>...
            // Decompiles models the way Source 2 Viewer's "Decompile & export" does
            // (FileExtract: the .vmdl plus its mesh and animation .dmx files), so
            // assets/prepare_hero.py can take it from there.
            var root = args[1];
            var force = args.Contains("--force");
            using var loader = new GameFileLoader(pak, vpk);
            var targets = args.Skip(2).Where(a => a != "--force").Select(a => a.Replace('\\', '/')).ToList();
            var models = new List<string>();
            foreach (var t in targets)
            {
                if (t.EndsWith(".vmdl_c") || t.EndsWith(".vmdl"))
                {
                    models.Add(t.EndsWith("_c") ? t : t + "_c");
                    continue;
                }
                var folder = t.TrimEnd('/') + "/";
                // Only the folder's own models, not sub-folders (those hold morph textures, cosmetics).
                models.AddRange(pak.Entries!.Values.SelectMany(x => x).Select(e => e.GetFullPath())
                    .Where(p => p.StartsWith(folder, StringComparison.OrdinalIgnoreCase) && p.EndsWith(".vmdl_c")
                        && !p[folder.Length..].Contains('/')).Order());
            }
            if (models.Count == 0)
            {
                Console.WriteLine($"MISSING no models under {string.Join(", ", targets)}");
                Environment.ExitCode = 2;
                break;
            }
            foreach (var model in models)
            {
                var vmdl = model[..^2];
                var outPath = Path.Combine(root, vmdl);
                if (File.Exists(outPath) && !force)
                {
                    Console.WriteLine($"kept    {vmdl} (exists; --force redoes it)");
                    continue;
                }
                using var res = Load(model);
                using var content = FileExtract.Extract(res, loader);
                Directory.CreateDirectory(Path.GetDirectoryName(outPath)!);
                var vmdlText = System.Text.Encoding.UTF8.GetString(content.Data!);
                var subs = 0;
                // A mesh and an animation can share a name (Earth Spirit's head has a
                // mesh and an idle animation both called earth_spirit_head), and so a
                // file: the one written last wins, and an animation over the mesh
                // leaves the part with no geometry. The mesh keeps the name; another
                // file with it gets a suffix, and the .vmdl's source_filename (an
                // animation's reference) follows it.
                var written = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
                var subFiles = content.SubFiles.Select(sub => (name: sub.FileName.Replace('\\', '/'), bytes: sub.Extract())).ToList();
                static bool IsMesh(byte[] b) => System.Text.Encoding.ASCII.GetString(b).Contains("DmeVertexData");
                foreach (var (original, bytes) in subFiles.OrderByDescending(f => IsMesh(f.bytes)))
                {
                    var name = original;
                    if (!written.Add(name))
                    {
                        var stem = name[..^4];
                        var n = 2;
                        while (!written.Add(name = $"{stem}_{n}.dmx")) n++;
                        // Sub-files come as bare names; the .vmdl names them with their folder.
                        vmdlText = System.Text.RegularExpressions.Regex.Replace(vmdlText,
                            $"(source_filename = \"(?:[^\"]*/)?){System.Text.RegularExpressions.Regex.Escape(original)}\"",
                            m => $"{m.Groups[1].Value}{name}\"");
                        Console.WriteLine($"renamed {original} -> {name} (its name clashed with a mesh's)");
                    }
                    // Sub-file names are paths from the content root (models/heroes/x/x_base.dmx),
                    // or bare names beside the model.
                    var subPath = name.Contains('/') ? Path.Combine(root, name) : Path.Combine(Path.GetDirectoryName(outPath)!, name);
                    Directory.CreateDirectory(Path.GetDirectoryName(subPath)!);
                    File.WriteAllBytes(subPath, bytes);
                    subs++;
                }
                File.WriteAllText(outPath, vmdlText);
                Console.WriteLine($"wrote   {vmdl} (+{subs} dmx)");
            }
        }
        break;
    case "export":
        {
            // export <content root> [--force] <x.vpcf_c | x.vmat_c | ...>...
            // Decompiles any resource with FileExtract and follows what its text
            // names (child particles, materials, textures, models), so a whole
            // Dota particle system lands in the content root, ready to compile.
            var root = args[1];
            var force = args.Contains("--force");
            using var loader = new GameFileLoader(pak, vpk);
            var queue = new Queue<string>(args.Skip(2).Where(a => a != "--force").Select(a => a.Replace('\\', '/')));
            var seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            var refPattern = new System.Text.RegularExpressions.Regex(
                @"(particles|materials|models)/[\w/.\-]+?\.(vpcf|vmat|vmdl|vtex)\b");
            var missing = 0;
            // Deadlock ships much of Source 2's shared particle library (materials/particle/...).
            // Anything it already has at the same path is left to it: exporting Dota's copy
            // would shadow Deadlock's own when mounted.
            using var deadlock = new Package();
            var deadlockVpk = Environment.GetEnvironmentVariable("DEADLOCK_VPK")
                ?? SteamPath(@"Deadlock\game\citadel\pak01_dir.vpk");
            if (File.Exists(deadlockVpk)) deadlock.Read(deadlockVpk);
            while (queue.Count > 0)
            {
                var src = queue.Dequeue();
                var source = src.EndsWith("_c") ? src[..^2] : src;
                if (!seen.Add(source)) continue;
                var compiled = source + "_c";
                if (deadlock.Entries is not null && deadlock.FindEntry(compiled) is not null)
                {
                    Console.WriteLine($"deadlock {source}");
                    continue;
                }
                if (pak.FindEntry(compiled) is null)
                {
                    Console.WriteLine($"MISSING {source}");
                    missing++;
                    continue;
                }
                var outPath = Path.Combine(root, source);
                string text;
                if (File.Exists(outPath) && !force)
                {
                    text = File.ReadAllText(outPath);
                    Console.WriteLine($"kept    {source}");
                }
                else if (source.EndsWith(".vmdl"))
                {
                    // A model a particle draws: export-model does those (with its meshes).
                    Console.WriteLine($"model   {source} (export with export-model)");
                    continue;
                }
                else
                {
                    using var res = Load(compiled);
                    using var content = FileExtract.Extract(res, loader);
                    if (content.Data is null)
                    {
                        Console.WriteLine($"MISSING {source}: the decompiler gave nothing");
                        missing++;
                        continue;
                    }
                    Directory.CreateDirectory(Path.GetDirectoryName(outPath)!);
                    File.WriteAllBytes(outPath, content.Data!);
                    var subs = 0;
                    foreach (var sub in content.SubFiles)
                    {
                        var name = sub.FileName.Replace('\\', '/');
                        var subPath = name.Contains('/') ? Path.Combine(root, name) : Path.Combine(Path.GetDirectoryName(outPath)!, name);
                        Directory.CreateDirectory(Path.GetDirectoryName(subPath)!);
                        File.WriteAllBytes(subPath, sub.Extract());
                        subs++;
                    }
                    text = System.Text.Encoding.UTF8.GetString(content.Data!);
                    Console.WriteLine($"wrote   {source}" + (subs > 0 ? $" (+{subs})" : ""));
                }
                // Models bring their own pipeline (export-model); follow particles and materials.
                if (source.EndsWith(".vmdl")) continue;
                foreach (System.Text.RegularExpressions.Match m in refPattern.Matches(text))
                    if (!seen.Contains(m.Value)) queue.Enqueue(m.Value);
            }
            Environment.ExitCode = missing > 0 ? 2 : 0;
        }
        break;
    case "sequences":
        {
            // sequences <models/.../x.vmdl_c>...: each animation the model plays, with
            // its frames, fps and length in seconds (tab separated), for the catalogue
            // (scripts/seqlengths.mjs): a one-shot's length is how long it plays.
            using var loader = new GameFileLoader(pak, vpk);
            foreach (var m in args.Skip(1))
            {
                var path = m.EndsWith("_c") ? m : m + "_c";
                if (pak.FindEntry(path) == null)
                {
                    Console.WriteLine($"MISSING {path}");
                    continue;
                }
                using var res = Load(path);
                if (res.DataBlock is not Model model)
                {
                    Console.WriteLine($"MISSING {path} is not a model");
                    continue;
                }
                foreach (var a in model.GetAllAnimations(loader))
                {
                    var inv = CultureInfo.InvariantCulture;
                    Console.WriteLine($"{a.Name}	{a.FrameCount}	{a.Fps.ToString(inv)}	{a.Duration.ToString("0.###", inv)}");
                }
            }
            break;
        }
    case "decode":
        // decode <x.mp3> <out.wav>: an MP3 file as a 44.1 kHz mono WAV (to inspect levels).
        File.WriteAllBytes(args[2], Audio.Mp3ToWav(File.ReadAllBytes(args[1]), 44100));
        Console.WriteLine($"wrote   {args[2]}");
        break;
    case "sound":
        {
            // sound <x.vsnd_c> <out without extension>: the audio inside as an
            // MP3 at 44.1 kHz, the only kind Deadlock plays (all its sounds are).
            // Dota's is MP3 at 22.05 kHz (MPEG-2), and Deadlock clicks on it. A
            // WAV doesn't help: the compiler stores it as PCM16 (it needs
            // lame_enc.dll to make MP3s, which the tools lack), and Deadlock
            // clicks on that too. So: decode, resample to 44.1 kHz, and encode
            // with Windows' own MP3 encoder (Media Foundation); the compiler
            // passes an MP3 through as it is.
            using var loader = new GameFileLoader(pak, vpk);
            using var res = Load(args[1].EndsWith("_c") ? args[1] : args[1] + "_c");
            using var content = FileExtract.Extract(res, loader);
            if (content.Data is null) { Console.WriteLine($"MISSING {args[1]}: no audio"); Environment.ExitCode = 2; break; }
            var data = content.Data;
            var isWav = data.Length > 4 && data[0] == 'R' && data[1] == 'I' && data[2] == 'F' && data[3] == 'F';
            var outFile = args[2] + ".mp3";
            Directory.CreateDirectory(Path.GetDirectoryName(Path.GetFullPath(outFile))!);
            var wav = isWav ? data : Audio.Normalize(Audio.Mp3ToWav(data, 44100));
            var until = Array.IndexOf(args, "--until");
            if (until > 0 && until + 1 < args.Length)
                wav = Audio.Cut(wav, double.Parse(args[until + 1], CultureInfo.InvariantCulture));
            data = Audio.WavToMp3(wav, outFile);
            Console.WriteLine($"wrote   {outFile} ({data.Length} bytes)");
        }
        break;
    case "silences":
        {
            // silences <x.vsnd_c> [min ms]: the decoded line's length, then each
            // pause (10 ms windows under -34 dBFS RMS) at least min ms long, so a
            // line can be cut between words (sound --until).
            using var loader = new GameFileLoader(pak, vpk);
            using var res = Load(args[1].EndsWith("_c") ? args[1] : args[1] + "_c");
            using var content = FileExtract.Extract(res, loader);
            if (content.Data is null) { Console.WriteLine($"MISSING {args[1]}: no audio"); Environment.ExitCode = 2; break; }
            var wav = Audio.Mp3ToWav(content.Data, 44100);
            var minMs = args.Length > 2 ? int.Parse(args[2], CultureInfo.InvariantCulture) : 80;
            var count = (wav.Length - 44) / 2;
            const int window = 441;
            Console.WriteLine($"length  {count / 44100.0:0.000}s");
            int? quietFrom = null;
            var windows = count / window;
            for (var w = 0; w <= windows; w++)
            {
                var quiet = true;
                if (w < windows)
                {
                    double sum = 0;
                    for (var i = 0; i < window; i++) { var v = BitConverter.ToInt16(wav, 44 + 2 * (w * window + i)) / 32768.0; sum += v * v; }
                    quiet = Math.Sqrt(sum / window) < 0.02;
                }
                if (quiet && w < windows) { quietFrom ??= w; continue; }
                if (quietFrom is int q && (w - q) * 10 >= minMs)
                    Console.WriteLine($"pause   {q / 100.0:0.00}s - {w / 100.0:0.00}s ({(w - q) * 10} ms){(w == windows ? " (end)" : "")}");
                quietFrom = null;
            }
        }
        break;
    case "png":
        {
            // png <x.vtex_c> <out.png> [rgb|alpha]: rgb drops alpha, alpha writes it as grey.
            using var bmp = Decode(args[1]);
            var mode = args.Length > 3 ? args[3] : "all";
            if (mode != "all")
            {
                for (var y = 0; y < bmp.Height; y++)
                    for (var x = 0; x < bmp.Width; x++)
                    {
                        var c = bmp.GetPixel(x, y);
                        bmp.SetPixel(x, y, mode == "alpha" ? new SKColor(c.Alpha, c.Alpha, c.Alpha, 255) : new SKColor(c.Red, c.Green, c.Blue, 255));
                    }
            }
            Directory.CreateDirectory(Path.GetDirectoryName(Path.GetFullPath(args[2]))!);
            using var data = bmp.Encode(SKEncodedImageFormat.Png, 100);
            File.WriteAllBytes(args[2], data.ToArray());
            Console.WriteLine($"wrote   {args[2]} ({bmp.Width}x{bmp.Height} {mode})");
        }
        break;
    case "stats":
        foreach (var path in args.Skip(1))
        {
            using var bmp = path.EndsWith(".png") ? SKBitmap.Decode(path) : Decode(path);
            Console.WriteLine($"{Path.GetFileName(path)} {bmp.Width}x{bmp.Height} {Stats(bmp)}");
        }
        break;
    default:
        Console.WriteLine("dota-export list <prefix> | material <x.vmat_c>... | convert <content root> [--force] <vmat>... | export-model <content root> [--force] <folder|vmdl_c>... | stats <file>... | png <vtex_c> <out.png> [rgb|alpha]");
        break;
}

// Convert writes one Deadlock material (pbr.vfx) for a Dota one (hero.vfx),
// the way Invoker's were made. Channel mapping, measured against them:
//   color     g_tColor RGB              normal  g_tNormal RGB
//   metal     g_tMasks1 B               selfillum g_tMasks1 A (only when any)
//   rim       g_tMasks2 G (when any)    rough   1 - 0.5*sqrt(Masks2 R)*(0.5 + 0.5*Masks2 A)
//   trans     g_tColor A, when Dota alpha-tests or blends and the alpha has holes
// Texture files are named after the vmat minus "_color": puck_base_color.vmat
// -> puck_base_color.png, puck_base_normal.png, ...
string Convert(string root, string vmat, bool force)
{
    var outVmat = Path.Combine(root, vmat);
    if (File.Exists(outVmat) && !force) return $"kept    {vmat} (exists; --force redoes it)";
    if (pak.FindEntry(vmat + "_c") is null) return $"MISSING {vmat}: not in the Dota pak";
    using var res = Load(vmat + "_c");
    var m = (Material)res.DataBlock!;
    var dir = Path.GetDirectoryName(vmat)!.Replace('\\', '/');
    var stem = Path.GetFileNameWithoutExtension(vmat);
    var bas = stem.EndsWith("_color") ? stem[..^6] : stem;
    Directory.CreateDirectory(Path.Combine(root, dir));
    string Tex(string suffix) => $"{dir}/{bas}_{suffix}.png";

    var lines = new List<string> { "\"Layer0\"", "{" };
    void Set(string k, string v) => lines.Add($"\t\"{k}\"\t\"{v}\"");
    var wrote = new List<string>();
    var translucent = m.IntParams.GetValueOrDefault("F_TRANSLUCENT") == 1;

    using var color = Get(m, "g_tColor");
    using var normal = Get(m, "g_tNormal");
    using var masks1 = Get(m, "g_tMasks1");
    using var masks2 = Get(m, "g_tMasks2");
    var alphaHoles = color is not null && color.Pixels.Any(c => c.Alpha < 250);
    var alphaTest = m.IntParams.GetValueOrDefault("F_ALPHA_TEST") == 1 && alphaHoles;
    // A mask counts when at least 0.5% of it is lit: stray edge pixels (Invoker's hair) don't make a part glow.
    var selfIllum = masks1 is not null && Share(masks1, c => c.Alpha > 32) >= 0.005;
    var rim = masks2 is not null && Share(masks2, c => c.Green > 8) >= 0.005;

    Set("shader", "pbr.vfx");
    if (!translucent) Set("F_USE_NPR_LIGHTING", "1");
    Set("F_USE_STATUS_EFFECTS_PROXY", "1");
    if (selfIllum) Set("F_SELF_ILLUM", "1");
    if (alphaTest) Set("F_ALPHA_TEST", "1");
    if (translucent) Set("F_TRANSLUCENT", "1");

    if (color is not null)
    {
        Save(root, Map(color, c => c.WithAlpha(255)), Tex("color")); wrote.Add("color");
        Set("TextureColor1", Tex("color"));
    }
    else Set("TextureColor1", "[0.700000 0.700000 0.700000 0.000000]");
    if (normal is not null)
    {
        Save(root, Map(normal, c => c.WithAlpha(255)), Tex("normal")); wrote.Add("normal");
        Set("TextureNormal1", Tex("normal"));
    }
    if (masks2 is not null)
    {
        Save(root, Map(masks2, c => Gray(255 * (1 - 0.5 * Math.Sqrt(c.Red / 255.0) * (0.5 + 0.5 * c.Alpha / 255.0)))), Tex("rough"));
        wrote.Add("rough");
        Set("TextureRoughness1", Tex("rough"));
    }
    else Set("TextureRoughness1", "[0.800000 0.800000 0.800000 0.000000]");
    if (masks1 is not null)
    {
        Save(root, Map(masks1, c => Gray(c.Blue)), Tex("metal")); wrote.Add("metal");
        Set("TextureMetalness1", Tex("metal"));
    }
    else Set("TextureMetalness1", "[0.000000 0.000000 0.000000 0.000000]");
    if (rim)
    {
        Save(root, Map(masks2!, c => Gray(c.Green)), Tex("rim")); wrote.Add("rim");
        Set("TextureRimLightMask1", Tex("rim"));
    }
    if (selfIllum)
    {
        Save(root, Map(masks1!, c => Gray(c.Alpha)), Tex("selfillum")); wrote.Add("selfillum");
        Set("TextureSelfIllumMask1", Tex("selfillum"));
        Set("g_flSelfIllumScale1", "1.000");
        Set("g_flSelfIllumAlbedoFactor1", "1.000");
        Set("g_vSelfIllumTint1", "[1.000000 1.000000 1.000000 0.000000]");
    }
    if ((alphaTest || translucent) && color is not null)
    {
        Save(root, Map(color, c => Gray(c.Alpha)), Tex("trans")); wrote.Add("trans");
        Set("TextureTranslucency1", Tex("trans"));
        if (alphaTest)
        {
            var reference = m.FloatParams.GetValueOrDefault("g_flAlphaTestReference", 0.5f);
            Set("g_flAlphaTestReference1", reference.ToString("0.000", CultureInfo.InvariantCulture));
        }
    }
    lines.Add("}");
    File.WriteAllText(outVmat, string.Join("\n", lines) + "\n");
    return $"wrote   {vmat} ({m.ShaderName}: {string.Join(" ", wrote)})";
}

SKBitmap? Get(Material m, string param) =>
    m.TextureParams.TryGetValue(param, out var t) && pak.FindEntry(t + "_c") is not null ? Decode(t) : null;

static double Share(SKBitmap b, Func<SKColor, bool> lit)
{
    var px = b.Pixels;
    return px.Length == 0 ? 0 : px.Count(lit) / (double)px.Length;
}

static SKBitmap Map(SKBitmap src, Func<SKColor, SKColor> f)
{
    var px = src.Pixels;
    for (var i = 0; i < px.Length; i++) px[i] = f(px[i]);
    var dst = new SKBitmap(src.Width, src.Height, SKColorType.Rgba8888, SKAlphaType.Unpremul);
    dst.Pixels = px;
    return dst;
}

static SKColor Gray(double v)
{
    var b = (byte)Math.Clamp(Math.Round(v), 0, 255);
    return new SKColor(b, b, b, 255);
}

static void Save(string root, SKBitmap bmp, string rel)
{
    using (bmp)
    using (var data = bmp.Encode(SKEncodedImageFormat.Png, 100))
        File.WriteAllBytes(Path.Combine(root, rel), data.ToArray());
}

SKBitmap Decode(string path)
{
    using var res = Load(path.EndsWith("_c") ? path : path + "_c");
    return ((Texture)res.DataBlock!).GenerateBitmap();
}

static string Stats(SKBitmap b)
{
    double r = 0, g = 0, bl = 0, a = 0;
    long n = 0;
    for (var y = 0; y < b.Height; y += 4)
        for (var x = 0; x < b.Width; x += 4)
        {
            var c = b.GetPixel(x, y);
            r += c.Red; g += c.Green; bl += c.Blue; a += c.Alpha; n++;
        }
    return $"R {r / n:F1} G {g / n:F1} B {bl / n:F1} A {a / n:F1}";
}

// SteamPath is a game file in Steam's default library: Windows' Program Files,
// or ~/.local/share/Steam elsewhere. The build scripts pass the real paths in
// DOTA_VPK and DEADLOCK_VPK (scripts/platform.mjs reads Steam's libraries).
static string SteamPath(string rel)
{
    if (OperatingSystem.IsWindows())
        return Path.Combine(@"C:\Program Files (x86)\Steam\steamapps\common", rel);
    var home = Environment.GetFolderPath(Environment.SpecialFolder.UserProfile);
    return Path.Combine(home, ".local", "share", "Steam", "steamapps", "common", rel.Replace('\\', '/'));
}

Resource Load(string path)
{
    var entry = pak.FindEntry(path) ?? throw new FileNotFoundException(path);
    pak.ReadEntry(entry, out var data);
    var res = new Resource { FileName = path };
    res.Read(new MemoryStream(data));
    return res;
}


static class Audio
{
    /// <summary>WavToMp3 encodes a WAV (resampled to 44.1 kHz first if need be) to an MP3 file, and returns its bytes.</summary>
    public static byte[] WavToMp3(byte[] wav, string outFile)
    {
        if (!OperatingSystem.IsWindows())
            FfmpegToMp3(wav, outFile);
        else
            WindowsToMp3(wav, outFile);
        return Polish(outFile);
    }

    /// <summary>WindowsToMp3 encodes with Windows' own MP3 encoder (Media Foundation).</summary>
    [System.Runtime.Versioning.SupportedOSPlatform("windows")]
    static void WindowsToMp3(byte[] wav, string outFile)
    {
        NAudio.MediaFoundation.MediaFoundationApi.Startup();
        using var reader = new NAudio.Wave.WaveFileReader(new MemoryStream(wav));
        NAudio.Wave.IWaveProvider source = reader;
        if (reader.WaveFormat.SampleRate != 44100)
            source = new NAudio.Wave.MediaFoundationResampler(reader, new NAudio.Wave.WaveFormat(44100, 16, reader.WaveFormat.Channels));
        NAudio.Wave.MediaFoundationEncoder.EncodeToMp3(source, outFile, 128000);
    }

    /// <summary>FfmpegToMp3 encodes with ffmpeg's LAME (Linux and macOS): 44.1 kHz, 128 kbps CBR, no tags.</summary>
    static void FfmpegToMp3(byte[] wav, string outFile)
    {
        var tmp = Path.GetTempFileName();
        try
        {
            File.WriteAllBytes(tmp, wav);
            Ffmpeg(["-f", "wav", "-i", tmp, "-ar", "44100", "-c:a", "libmp3lame", "-b:a", "128k",
                "-write_xing", "0", "-id3v2_version", "0", "-write_id3v1", "0", "-f", "mp3", outFile], null);
        }
        finally { File.Delete(tmp); }
    }

    /// <summary>Ffmpeg runs ffmpeg with input on stdin (when given) and returns its stdout.</summary>
    static byte[] Ffmpeg(string[] args, byte[]? input)
    {
        var info = new System.Diagnostics.ProcessStartInfo("ffmpeg")
        {
            RedirectStandardInput = true, RedirectStandardOutput = true, RedirectStandardError = true, UseShellExecute = false,
        };
        foreach (var a in (string[])["-hide_banner", "-loglevel", "error", "-y", .. args]) info.ArgumentList.Add(a);
        System.Diagnostics.Process p;
        try { p = System.Diagnostics.Process.Start(info)!; }
        catch (System.ComponentModel.Win32Exception) { throw new InvalidOperationException("ffmpeg is not installed (it decodes and encodes the sounds off Windows)"); }
        using (p)
        {
            var writer = Task.Run(() =>
            {
                try { if (input is not null) p.StandardInput.BaseStream.Write(input); }
                catch (IOException) { }
                finally { p.StandardInput.Close(); }
            });
            var error = p.StandardError.ReadToEndAsync();
            using var output = new MemoryStream();
            p.StandardOutput.BaseStream.CopyTo(output);
            writer.Wait();
            p.WaitForExit();
            if (p.ExitCode != 0) throw new InvalidOperationException($"ffmpeg failed: {error.Result.Trim()}");
            return output.ToArray();
        }
    }

    /// <summary>Polish makes an encoded MP3 file start the way Deadlock's do, and returns its bytes.</summary>
    static byte[] Polish(string outFile)
    {
        // Windows writes an ID3v2 tag first; Deadlock's sounds start with audio
        // frames, so drop it (and an ID3v1 tag at the end).
        var mp3 = File.ReadAllBytes(outFile);
        var start = 0;
        if (mp3.Length > 10 && mp3[0] == 'I' && mp3[1] == 'D' && mp3[2] == '3')
            start = 10 + ((mp3[6] & 0x7f) << 21 | (mp3[7] & 0x7f) << 14 | (mp3[8] & 0x7f) << 7 | (mp3[9] & 0x7f));
        var end = mp3.Length;
        if (end - start > 128 && mp3[end - 128] == 'T' && mp3[end - 127] == 'A' && mp3[end - 126] == 'G') end -= 128;
        mp3 = mp3[start..end];
        // Start with one silent frame, as Deadlock's sounds do (theirs is a
        // Xing/LAME info frame): starting cold on a real audio frame clicked.
        // A frame of its own header and zeros decodes as silence.
        if (mp3.Length > 4 && mp3[0] == 0xff && (mp3[1] & 0xe0) == 0xe0)
        {
            int[] rates = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320];
            var bitrate = rates[mp3[2] >> 4];
            var silent = new byte[144 * bitrate * 1000 / 44100];
            silent[0] = mp3[0]; silent[1] = mp3[1]; silent[2] = (byte)(mp3[2] & ~0x02); silent[3] = mp3[3];
            mp3 = [.. silent, .. mp3];
        }
        File.WriteAllBytes(outFile, mp3);
        return mp3;
    }

    /// <summary>
    /// Normalize brings a 16-bit mono WAV (as Mp3ToWav writes it) to Deadlock's
    /// voice loudness: speech (samples above a floor) at -15 dBFS RMS, with a
    /// soft limit above -3 dBFS so peaks don't clip. Dota's lines sat 2-5 dB
    /// under Deadlock's.
    /// </summary>
    public static byte[] Normalize(byte[] wav)
    {
        var count = (wav.Length - 44) / 2;
        var x = new float[count];
        for (var i = 0; i < count; i++) x[i] = BitConverter.ToInt16(wav, 44 + 2 * i) / 32768f;
        double sum = 0; var n = 0;
        foreach (var v in x) if (Math.Abs(v) > 0.01f) { sum += v * v; n++; }
        if (n == 0) return wav;
        var rms = Math.Sqrt(sum / n);
        var gain = (float)Math.Min(Math.Pow(10, -15 / 20.0) / rms, 8);
        const float knee = 0.708f; // -3 dBFS
        var outWav = (byte[])wav.Clone();
        for (var i = 0; i < count; i++)
        {
            var v = x[i] * gain;
            var a = Math.Abs(v);
            if (a > knee) v = Math.Sign(v) * (knee + (1 - knee) * MathF.Tanh((a - knee) / (1 - knee)));
            BitConverter.GetBytes((short)Math.Clamp(v * 32767, -32767, 32767)).CopyTo(outWav, 44 + 2 * i);
        }
        return outWav;
    }

    /// <summary>
    /// Cut keeps a 16-bit mono WAV's first seconds, fading the last 40 ms out
    /// so the cut doesn't click.
    /// </summary>
    public static byte[] Cut(byte[] wav, double seconds)
    {
        var rate = BitConverter.ToInt32(wav, 24);
        var keep = Math.Min((wav.Length - 44) / 2, (int)(seconds * rate));
        var fade = Math.Min(keep, rate / 25);
        var outWav = new byte[44 + keep * 2];
        Array.Copy(wav, outWav, 44 + keep * 2);
        BitConverter.GetBytes(36 + keep * 2).CopyTo(outWav, 4);
        BitConverter.GetBytes(keep * 2).CopyTo(outWav, 40);
        for (var i = 0; i < fade; i++)
        {
            var at = 44 + 2 * (keep - fade + i);
            var v = BitConverter.ToInt16(outWav, at) * (1 - (i + 1) / (float)fade);
            BitConverter.GetBytes((short)v).CopyTo(outWav, at);
        }
        return outWav;
    }

    /// <summary>Mp3ToWav decodes an MP3 to mono 16-bit PCM at rate (linear resampling).</summary>
    public static byte[] Mp3ToWav(byte[] mp3, int rate)
    {
        if (!OperatingSystem.IsWindows())
        {
            // ffmpeg's decoder handles Dota's MPEG-2 frames; it downmixes and resamples too.
            var pcm = Ffmpeg(["-f", "mp3", "-i", "pipe:0", "-ac", "1", "-ar", rate.ToString(CultureInfo.InvariantCulture), "-f", "s16le", "pipe:1"], mp3);
            return Wav(pcm, rate);
        }
        // NAudio's Mp3FileReader decodes with Windows' own MP3 codec (ACM), which
        // handles Dota's MPEG-2 frames; NLayer stopped after ~40% of them.
        using var mpeg = new NAudio.Wave.Mp3FileReader(new MemoryStream(mp3));
        var channels = mpeg.WaveFormat.Channels;
        var samples = new List<float>();
        var buf = new byte[8192 * channels];
        int n;
        while ((n = mpeg.Read(buf, 0, buf.Length)) > 0)
            for (var i = 0; i + 2 * channels <= n; i += 2 * channels)
            {
                var sum = 0f;
                for (var c = 0; c < channels; c++) sum += BitConverter.ToInt16(buf, i + 2 * c) / 32768f;
                samples.Add(sum / channels);
            }
        var sourceRate = mpeg.WaveFormat.SampleRate;
        var ratio = (double)sourceRate / rate;
        var count = (int)(samples.Count / ratio);
        var pcm16 = new byte[count * 2];
        for (var i = 0; i < count; i++)
        {
            var at = i * ratio;
            var j = (int)at;
            var f = (float)(at - j);
            var a = samples[Math.Min(j, samples.Count - 1)];
            var b = samples[Math.Min(j + 1, samples.Count - 1)];
            var v = Math.Clamp(a + (b - a) * f, -1f, 1f);
            BitConverter.GetBytes((short)(v * 32767)).CopyTo(pcm16, 2 * i);
        }
        return Wav(pcm16, rate);
    }

    /// <summary>Wav wraps mono 16-bit PCM in a 44-byte WAV header (the layout Normalize, Cut and silences read).</summary>
    static byte[] Wav(byte[] pcm, int rate)
    {
        using var ms = new MemoryStream();
        using var w = new BinaryWriter(ms);
        w.Write("RIFF"u8); w.Write(36 + pcm.Length); w.Write("WAVE"u8);
        w.Write("fmt "u8); w.Write(16); w.Write((short)1); w.Write((short)1); w.Write(rate); w.Write(rate * 2); w.Write((short)2); w.Write((short)16);
        w.Write("data"u8); w.Write(pcm.Length);
        w.Write(pcm);
        w.Flush();
        return ms.ToArray();
    }
}
