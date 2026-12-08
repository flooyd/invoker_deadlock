"""Prepare one exported Dota hero folder for Deadlock's resource compiler.

Usage: python -I prepare_hero.py <content models dir> <hero> [--force-materials]

  <content models dir> is ~/modlock-tools/content/citadel_addons/invoker/models/heroes
  <hero> is a folder in it, as Source 2 Viewer exported it (puck, brewmaster, ...)

It never edits the exported files. It writes, next to them:

  <base>_full.vmdl   the base model with every body part merged in (a prop draws
                     one model), and with the pose-driven lean layers stripped
  <unit>_full.vmdl   the same stripping for separate units (Brewmaster's spirits,
                     Forge Spirit), only when a unit needs it
  materials          Deadlock pbr.vfx vmats + PNGs for every material the meshes
                     use, through tools/dota-export (skipped when one exists)
  .prepared.json     what to compile, and each model's sequences

Classifying the exported .vmdl files:
  base   <hero>.vmdl, else the one with the most animations
  part   no animations, and bones shared with the base (head, wings, cape, weapon)
  unit   its own animations (summons, spirits): compiled as its own model
  prop   anything else (a mug, a spike): compiled as its own model

Why strip layers: Dota layers pose-parameter blends (the `turn` lean, Brewmaster's
idle_to_run) over its run cycles. A prop never sets pose parameters, so they rest
at their minimum and the hero runs tilted (NOTES.md, "Run tilt").
"""
import json, pathlib, re, subprocess, sys

# SEPARATE: models named like a body part that are units of their own, never
# merged into the hero. Witch Doctor's Death Ward is witchdoctor_ward: named
# after the base and on (almost) its bones, so the rules below took it for a
# part and the ward stood inside him.
SEPARATE = {"witchdoctor_ward", "beastmaster_beast", "beastmaster_bird"}

# BORROWED: hero model -> {variant: [parts from other folders, relative to models/heroes/]}.
BORROWED = {
    "tiny_04": {"tiny_04_tree": ["tiny_01/tiny_01_tree.vmdl"]},
}


def bracket_end(text, start):
    """Index of the bracket closing the one at text[start] ('[' or '{'), skipping strings."""
    open_c = text[start]
    close_c = {"[": "]", "{": "}"}[open_c]
    depth, i, in_str = 0, start, False
    while i < len(text):
        c = text[i]
        if in_str:
            if c == "\\":
                i += 1
            elif c == '"':
                in_str = False
        elif c == '"':
            in_str = True
        elif c == open_c:
            depth += 1
        elif c == close_c:
            depth -= 1
            if depth == 0:
                return i
        i += 1
    raise ValueError("unbalanced brackets")

def children_span(text, class_name):
    """(start, end) of the children list of the first node of class_name: text[start] is '['."""
    m = re.search(r'_class = "%s"\s*children =\s*\[' % re.escape(class_name), text)
    if not m:
        return None
    start = m.end() - 1
    return start, bracket_end(text, start)

def blocks(text, class_name):
    """Every {...} node of class_name, as (start, end) spans."""
    out = []
    for m in re.finditer(r'_class = "%s"' % re.escape(class_name), text):
        start = text.rfind("{", 0, m.start())
        out.append((start, bracket_end(text, start)))
    return out

def field(block, name):
    m = re.search(r'\b%s = "([^"]*)"' % name, block)
    return m.group(1) if m else None

def info(path):
    t = path.read_text(encoding="utf-8")
    return {
        "path": path,
        "text": t,
        "anims": len(re.findall(r'_class = "AnimFile"', t)),
        # Lower case: exports differ in case (bicep_l vs bicep_L) and bones match by name regardless.
        "bones": {b.lower() for b in re.findall(r'_class = "Bone"\s*name = "([^"]+)"', t)},
        "meshes": len(re.findall(r'_class = "RenderMeshFile"', t)),
    }

# Activities for a restored animation, by a word in its name, when no sibling
# model has the same animation (restore_animations).
ACTIVITY_WORDS = [
    # The Earth spirit's two casts, as the Windows export (Source 2 Viewer) tagged them.
    ("thunder_clap", "ACT_DOTA_CAST_ABILITY_1"), ("castboulder", "ACT_DOTA_CAST_ABILITY_2"),
    ("idle", "ACT_DOTA_IDLE"), ("run", "ACT_DOTA_RUN"), ("attack", "ACT_DOTA_ATTACK"),
    ("die", "ACT_DOTA_DIE"), ("death", "ACT_DOTA_DIE"), ("spawn", "ACT_DOTA_SPAWN"),
    ("despawn", "ACT_DOTA_DESPAWN"), ("disabled", "ACT_DOTA_DISABLED"), ("flail", "ACT_DOTA_FLAIL"),
]
LOOPING_WORDS = ("idle", "run", "disabled", "flail", "capture")

def restore_animations(m, folder, stems):
    """
    restore_animations rebuilds an empty AnimationList from the model's own
    animation .dmx files, or returns None. The exporter (VRF 20.1.7467) writes
    Brewmaster's Earth spirit with no animations listed though its 14 .dmx are
    there; without them this script took it for a body part (NOTES.md,
    Releases). Each file <stem>_<name>.dmx becomes sequence <name>, as Source 2
    Viewer named them; activity and looping come from a sibling model's
    animation of the same name (the Void spirit's earthspirit_*), else from
    words in the name.
    """
    text, stem = m["text"], m["path"].stem
    if m["anims"] or '_class = "AnimationList"' not in text:
        return None
    meshes = {f.split("/")[-1].lower() for _, f in meshes_and_lods(text)[0] if f}
    longer = [o for o in stems if o != stem and o.startswith(stem + "_")]
    files = sorted(
        p for p in folder.glob(f"{stem}_*.dmx")
        if p.name.lower() not in meshes
        and not any(p.stem.startswith(o + "_") for o in longer)
        and not re.search(r"_lod\d+$", p.stem)
    )
    files = [p for p in files if b"DmeVertexData" not in p.read_bytes()[:4_000_000]]
    if not files:
        return None
    known = {}
    for other in folder.glob("*.vmdl"):
        if other.stem == stem or other.stem.endswith("_full"):
            continue
        t = other.read_text(encoding="utf-8")
        for s0, e0 in blocks(t, "AnimFile"):
            b = t[s0:e0]
            known.setdefault((field(b, "name") or "").lower(), (field(b, "activity_name") or "", bool(re.search(r"\blooping = true", b))))
    # The folder the export names its files by (models/heroes/<hero>), from its own meshes.
    mesh_files = [f for _, f in meshes_and_lods(text)[0] if f and "/" in f]
    if not mesh_files:
        return None
    rel_dir = mesh_files[0].rsplit("/", 1)[0]
    entries = []
    for p in files:
        name = p.stem[len(stem) + 1:]
        activity, looping = known.get(name.lower(), (None, None))
        low = name.lower()
        if activity is None:
            activity = next((a for w, a in ACTIVITY_WORDS if re.search(rf"(^|_|[a-z]){w}", low)), "")
            looping = any(w in low for w in LOOPING_WORDS)
        entries.append(
            "\t\t\t\t\t\t\t{\n"
            '\t\t\t\t\t\t\t\t_class = "AnimFile"\n'
            f'\t\t\t\t\t\t\t\tname = "{name}"\n'
            f'\t\t\t\t\t\t\t\tsource_filename = "{rel_dir}/{p.name}"\n'
            "\t\t\t\t\t\t\t\tfade_in_time = 0.2\n\t\t\t\t\t\t\t\tfade_out_time = 0.2\n"
            f"\t\t\t\t\t\t\t\tlooping = {'true' if looping else 'false'}\n"
            "\t\t\t\t\t\t\t\tdelta = false\n\t\t\t\t\t\t\t\tworldSpace = false\n\t\t\t\t\t\t\t\thidden = false\n"
            f'\t\t\t\t\t\t\t\tactivity_name = "{activity}"\n'
            "\t\t\t\t\t\t\t\tactivity_weight = 1\n"
            "\t\t\t\t\t\t\t},\n"
        )
    restored, n = re.subn(
        r'(_class = "AnimationList"\s*children =\s*\[\s*\{\s*_class = "Folder"\s*children = )\[\s*\]',
        lambda mm: mm.group(1) + "\n\t\t\t\t\t\t[\n" + "".join(entries) + "\t\t\t\t\t\t]",
        text, count=1,
    )
    return restored if n else None

def meshes_and_lods(text):
    """A model's render meshes [(name, filename)] and its LOD groups [[mesh names]]."""
    meshes = []
    for s, e in blocks(text, "RenderMeshFile"):
        b = text[s:e]
        meshes.append((field(b, "name"), field(b, "filename")))
    lods = []
    for s, e in blocks(text, "LODGroup"):
        lods.append(re.findall(r'mesh_name = "([^"]+)"', text[s:e]))
    return meshes, lods

def strip_pose_layers(text):
    """Drop AnimAddLayer entries that add a blend driven by a pose parameter."""
    pose_blends = set()
    for cls in ("1DBlend", "2DBlend"):
        for s, e in blocks(text, cls):
            b = text[s:e]
            if re.search(r'\bposeParam[XY]? = "[^"]+"', b):
                pose_blends.add(field(b, "name"))
    dropped = []
    # Older decompilers (ValveResourceFormat 20.x, tools/dota-export export-model)
    # write the blend as a plain delta AnimFile and lose the poseParam, so match
    # the lean layers by name too. Puck's "wings" layer is not one and stays.
    lean_name = re.compile(r"turn|lean|_pose$", re.I)

    def drop(m):
        if m.group(1) in pose_blends or lean_name.search(m.group(1)):
            dropped.append(m.group(1))
            return ""
        return m.group(0)

    text = re.sub(r'[ \t]*\{\s*_class = "AnimAddLayer"\s*anim_name = "([^"]+)"\s*\},?[ \t]*\r?\n', drop, text)
    return text, dropped

def strip_econ_events(text):
    """Drop animation events that spawn cosmetic particles (particles/econ/).

    Dota fires them only while the matching cosmetic is equipped (Juggernaut's
    attacks name the TI8 sword's slash). A prop has no cosmetics and fires
    every event, and the mod doesn't import econ particles, so each swing drew
    red error X's (seen 2026-12-01).
    """
    spans = [(st, en) for st, en in blocks(text, "AnimEvent") if 'resource:"particles/econ/' in text[st:en]]
    for st, en in reversed(spans):
        # Take the whole line the event sits on, and its trailing comma.
        line_start = text.rfind("\n", 0, st) + 1
        stop = en + 1
        if stop < len(text) and text[stop] == ",":
            stop += 1
        nl = text.find("\n", stop)
        stop = len(text) if nl < 0 else nl + 1
        text = text[:line_start] + text[stop:]
    return text, len(spans)

def clean_model(text):
    """strip_econ_events then strip_pose_layers: (text, what was dropped)."""
    text, econ = strip_econ_events(text)
    text, dropped = strip_pose_layers(text)
    return text, dropped + ([f"{econ} econ particle events"] if econ else [])

def merge_parts(base_text, parts):
    """The base model's text with each part's meshes added to its mesh list and LOD groups."""
    span = children_span(base_text, "RenderMeshList")
    if span is None:
        raise ValueError("base model has no RenderMeshList")
    base_lods = blocks(base_text, "LODGroup")
    add_meshes, add_lods = [], [[] for _ in base_lods]
    for part in parts:
        stem = part["path"].stem
        meshes, lods = meshes_and_lods(part["text"])
        names = {name: f"{stem}__{name}" for name, _ in meshes}
        for name, filename in meshes:
            add_meshes.append(
                "\t\t\t\t\t{\n"
                '\t\t\t\t\t\t_class = "RenderMeshFile"\n'
                f'\t\t\t\t\t\tname = "{names[name]}"\n'
                f'\t\t\t\t\t\tfilename = "{filename}"\n'
                "\t\t\t\t\t},\n"
            )
        # A mesh no LOD group names (Invoker's dress) is drawn at every LOD.
        listed = {n for group in lods for n in group}
        everywhere = [name for name, _ in meshes if name not in listed]
        lods = [group for group in lods if group] or [[]]
        for i in range(len(base_lods)):
            group = lods[min(i, len(lods) - 1)] + everywhere
            add_lods[i] += [names[n] for n in group if n in names]

    # Insert from the end of the file backwards so earlier spans stay valid.
    edits = [(span[1], "".join(add_meshes))]
    for (s, e), refs in zip(base_lods, add_lods):
        m = re.search(r"mesh_references =\s*\[", base_text[s:e])
        list_end = bracket_end(base_text, s + m.end() - 1)
        edits.append((list_end, "".join(
            "\t\t\t\t\t\t\t{\n" f'\t\t\t\t\t\t\t\tmesh_name = "{r}"\n' "\t\t\t\t\t\t\t},\n" for r in refs)))
    text = base_text
    for at, insert in sorted(edits, reverse=True):
        line_start = text.rfind("\n", 0, at) + 1
        text = text[:line_start] + insert + text[line_start:]
    return text

def sequences(text):
    out = []
    for s, e in blocks(text, "AnimFile"):
        b = text[s:e]
        name = field(b, "name")
        if not name or name.startswith("@"):
            continue  # raw source animations ("@run"), not meant to be played
        out.append({
            "name": name,
            "activity": field(b, "activity_name") or "",
            "looping": bool(re.search(r"\blooping = true", b)),
            # Hidden sequences (Brewmaster's Run_anim) still compile and play by name.
            "hidden": bool(re.search(r"\bhidden = true", b)),
        })
    return out

def materials(folder, models, content_root):
    """Every .vmat the models' meshes (dmx) and remaps (vmdl) name."""
    found = set()
    for m in models:
        found |= set(re.findall(r'"(materials/[^"]+\.vmat)"', m["text"]))
        for _, filename in meshes_and_lods(m["text"])[0]:
            dmx = content_root / filename
            if dmx.exists():
                found |= {x.decode() for x in re.findall(rb"materials/[\w/.\-]+\.vmat", dmx.read_bytes())}
    return sorted(found)

def main():
    models_dir = pathlib.Path(sys.argv[1])
    hero = sys.argv[2]
    force = "--force-materials" in sys.argv
    folder = models_dir / hero
    # .../citadel_addons/invoker: two up from models/heroes, or given (a lane
    # creep folder sits deeper, under models/creeps/lane_creeps).
    if "--content-root" in sys.argv:
        content_root = pathlib.Path(sys.argv[sys.argv.index("--content-root") + 1])
    else:
        content_root = models_dir.parent.parent
    here = pathlib.Path(__file__).resolve().parent
    exporter = here.parent / "tools" / "dota-export" / "bin" / ("dota-export.exe" if sys.platform == "win32" else "dota-export")

    found = [info(p) for p in sorted(folder.glob("*.vmdl")) if not p.stem.endswith("_full")]
    stems = [m["path"].stem for m in found]
    for m in found:
        restored = restore_animations(m, folder, stems)
        if restored:
            m["text"], m["restored"] = restored, True
            m["anims"] = len(re.findall(r'_class = "AnimFile"', restored))
            print(f"{m['path'].name}: restored {m['anims']} animations the export left out")
    if not found:
        sys.exit(f"no .vmdl files in {folder}")
    base = next((m for m in found if m["path"].stem == hero), None) or max(found, key=lambda m: m["anims"])
    parts, units, props = [], [], []
    variant = re.compile(r"arcana|persona|refit|immortal|deathsim|pedestal|diretide|_original\b|_alt\b|ti\d|_hat_fx\b", re.I)
    for m in found:
        if m is base:
            continue
        # A part rides the base skeleton: no animations of its own and some bones in common
        # (items add their own cloth or chain bones, which merge fine, as Invoker's cape shows).
        # Cosmetic variants (an arcana's back, a "refit" duplicate of a default
        # part) are not part of the default hero: merging them doubles pieces.
        if variant.search(m["path"].stem):
            props.append(m)
            continue
        if m["path"].stem in SEPARATE:
            (units if m["anims"] > 0 else props).append(m)
            continue
        # A part may carry an animation or two of its own when it rides only the
        # base's bones (Pudge's cleaver has its throw); units bring a skeleton.
        # A part named after the base that brings (almost) no bones of its own
        # is a body part even with a full set of animations: Tiny's head
        # animates itself (run, idle, ...) on the body's skeleton.
        named_part = m["path"].stem.startswith(base["path"].stem + "_") and len(m["bones"] - base["bones"]) <= 2
        if m["meshes"] and m["bones"] & base["bones"] and (
            m["anims"] == 0 or (m["anims"] <= 2 and m["bones"] <= base["bones"]) or named_part
        ):
            parts.append(m)
        elif m["anims"] > 0:
            units.append(m)
        else:
            props.append(m)

    missing = [f for m in found for _, f in meshes_and_lods(m["text"])[0] if f and not (content_root / f).exists()]
    if missing:
        print("warning: meshes the export is missing:", ", ".join(sorted(set(missing))[:8]))

    compile_list, catalogue = [], {}

    full_text, dropped = clean_model(merge_parts(base["text"], parts) if parts else base["text"])
    full = folder / f"{base['path'].stem}_full.vmdl"
    full.write_text(full_text, encoding="utf-8")
    compile_list.append(full)
    catalogue[base["path"].stem] = {"kind": "hero", "file": full, "text": full_text}
    print(f"{full.name}: base {base['path'].name} + parts {[p['path'].stem for p in parts]}; stripped layers {sorted(set(dropped))}")

    # Variants that borrow a part from another folder. Dota attaches some parts
    # to whichever model is in play: Tiny's one tree rides every Tiny size, and
    # Tree Grab swaps to the hero holding it.
    borrowed_parts = []
    for variant, paths in BORROWED.get(base["path"].stem, {}).items():
        extra = []
        for rel_path in paths:
            src = folder.parent / rel_path
            if not src.exists():
                print(f"warning: {variant} needs {rel_path}; build that hero first (node assets/build.mjs {rel_path.split('/')[0]} --no-scaffold)")
                break
            extra.append(info(src))
        else:
            text, _ = clean_model(merge_parts(base["text"], parts + extra))
            target = folder / f"{variant}_full.vmdl"
            target.write_text(text, encoding="utf-8")
            compile_list.append(target)
            catalogue[variant] = {"kind": "hero", "file": target, "text": text}
            borrowed_parts += extra
            print(f"{target.name}: {base['path'].stem} + borrowed {paths}")

    for m in units + props:
        text, dropped = clean_model(m["text"])
        target = m["path"]
        if dropped or m.get("restored"):
            target = folder / f"{m['path'].stem}_full.vmdl"
            target.write_text(text, encoding="utf-8")
        compile_list.append(target)
        kind = "unit" if m in units else "prop"
        catalogue[m["path"].stem] = {"kind": kind, "file": target, "text": text}
        print(f"{target.name}: {kind}" + (f"; stripped layers {sorted(set(dropped))}" if dropped else ""))

    mats = materials(folder, [base] + parts + units + props + borrowed_parts, content_root)
    if mats:
        if not exporter.exists():
            sys.exit(f"{exporter} is missing: build it with  dotnet build -c Release -o tools/dota-export/bin  (assets/build.mjs does)")
        args = [str(exporter), "convert", str(content_root)] + (["--force"] if force else []) + mats
        result = subprocess.run(args, capture_output=True, text=True)
        print(result.stdout.rstrip())
        if result.returncode not in (0, 2):
            sys.exit(f"dota-export failed: {result.stderr}")

    rel = lambda p: p.relative_to(content_root).as_posix()
    manifest = {
        "hero": hero,
        "compile": [rel(p) for p in compile_list],
        "models": {
            name: {"kind": c["kind"], "resource": rel(c["file"]), "sequences": sequences(c["text"])}
            for name, c in catalogue.items()
        },
    }
    (folder / ".prepared.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    print(f"wrote {folder / '.prepared.json'}")

if __name__ == "__main__":
    main()
