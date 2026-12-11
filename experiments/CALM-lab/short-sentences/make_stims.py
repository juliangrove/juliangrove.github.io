import sys, json, re, collections
import openpyxl

src, out = sys.argv[1], sys.argv[2]
wb = openpyxl.load_workbook(src)

def rows_of(name):
    rows = list(wb[name].iter_rows(values_only=True))
    hdr = rows[0]
    return [dict(zip(hdr, r)) for r in rows[1:] if any(c is not None for c in r)]

def clean(s):
    return re.sub(r"\s+", " ", s).strip() if isinstance(s, str) else s

data = rows_of("All_trials")

# Cross-check All_trials against the per-version sheets
versions = [f"{l}{r}" for l in range(1, 6) for r in "abc"]
for v in versions:
    a = [(d["Item ID"], d["Sentence stem"], d["Comprehension question"]) for d in data if d["Version"] == v]
    b = [(d["Item ID"], d["Sentence stem"], d["Comprehension question"]) for d in rows_of(v)]
    assert a == b, f"sheet {v} differs from All_trials"

# Adverbial codes
adv_code = {}
for r in list(wb["Adverbials"].iter_rows(values_only=True))[1:]:
    if r[0]:
        adv_code[clean(r[2])] = (r[0], r[1])

# Fix: C4-19 question was not rotated with the pronoun
fixes = 0
for d in data:
    if d["Item ID"] == "C4-19" and d["Comprehension question"] == "Did it make a sound?" and d["Subject pronoun"] != "it":
        d["Comprehension question"] = f"Did {d['Subject pronoun']} make a sound?"
        fixes += 1
print("C4-19 questions fixed:", fixes)

def js_obj(o):
    return "{" + ", ".join(f"{k}: {json.dumps(v, ensure_ascii=False)}" for k, v in o.items()) + "}"

# Fillers (identical across versions; take them from 1a)
fillers = []
for d in data:
    if d["Version"] == "1a" and d["Trial type"] == "filler":
        adv = clean(d["Adverbial 1"])
        fillers.append({
            "item": d["Item ID"], "verb": d["Verb"],
            "pronoun": d["Subject pronoun"], "object": d["Object"],
            "adverbial": adv, "adverbialCode": adv_code[adv][0], "adverbialType": adv_code[adv][1],
            "sentence": f"{clean(d['Sentence stem'])} {adv}.",
            "question": clean(d["Comprehension question"]) or "",
            "answer": d["Answer"] or "",
        })
assert len(fillers) == 25

# 45 lists: version x adverbial slot
lists = []
for v in versions:
    crit = [d for d in data if d["Version"] == v and d["Trial type"] == "critical"]
    assert len(crit) == 27
    for slot in (1, 2, 3):
        label = f"{v}-{slot}"
        items = []
        for d in crit:
            adv = clean(d[f"Adverbial {slot}"])
            items.append({
                "list": label, "version": v, "baseList": str(d["List"]),
                "rotation": d["Pronoun rotation"], "adverbialSlot": slot,
                "item": d["Item ID"], "verb": d["Verb"],
                "animacyRank": d["Animacy rank"], "animacyScore": d["Animacy score"],
                "group": d["Group"], "pronoun": d["Subject pronoun"],
                "adverbial": adv, "adverbialCode": adv_code[adv][0], "adverbialType": adv_code[adv][1],
                "sentence": f"{clean(d['Sentence stem'])} {adv}.",
                "question": clean(d["Comprehension question"]) or "",
                "answer": d["Answer"] or "",
            })
        lists.append((label, items))

# Practice trials from the Instructions sheet
practice = []
ins = list(wb["Instructions"].iter_rows(values_only=True))
start = next(i for i, r in enumerate(ins) if r[0] == "Sentence") + 1
for r in ins[start:]:
    if r[0]:
        practice.append({
            "item": f"P{len(practice)+1}", "sentence": clean(r[0]),
            "expected": clean(r[1]), "feedback": clean(r[2]),
            "question": clean(r[3]) or "", "answer": r[4] or "",
        })
assert len(practice) == 3

with open(out, "w") as f:
    f.write("// Generated from Kim_135_stimuli_15_lists_revised.xlsx by make_stims.py.\n")
    f.write("// 45 lists = 15 versions (1a-5c) x 3 adverbial slots. List \"1a-2\" is\n")
    f.write("// version 1a with Adverbial 2 on every critical item. lists[0] is list 1 (\"1a-1\").\n")
    f.write("// Correction vs. the workbook: C4-19 question rotated with the pronoun in 4b/4c.\n\n")
    f.write("var lists = [\n")
    for i, (label, items) in enumerate(lists):
        f.write(f"  [ // list {i+1}: {label}\n")
        f.write(",\n".join("    " + js_obj(o) for o in items))
        f.write("\n  ]" + ("," if i < len(lists) - 1 else "") + "\n")
    f.write("];\n\n")
    f.write("// The same 25 fillers for every participant (Adverbial 1).\nvar fillers = [\n")
    f.write(",\n".join("  " + js_obj(o) for o in fillers))
    f.write("\n];\n\n")
    f.write("// Practice trials, shown in this order before the main task.\nvar practice = [\n")
    f.write(",\n".join("  " + js_obj(o) for o in practice))
    f.write("\n];\n")

print("lists:", len(lists), "fillers:", len(fillers), "practice:", len(practice))
