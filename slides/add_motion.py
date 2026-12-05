"""Add click-by-click builds and a fade transition to the deck (pptxgenjs cannot write animations).

Shapes named "g2 ...", "g3 ...", "g4 ..." appear on clicks 1, 2, 3 (group g1 is visible from the start),
so each method slide builds in the order: why -> formulation -> assumptions -> result.
Usage: python slides/add_motion.py slides/Hillstrom_Presentation.pptx
"""
import re, sys, zipfile, shutil, tempfile, os

def effect(spid, ids, first):
    a, b, c = next(ids), next(ids), next(ids)
    return (f'<p:par><p:cTn id="{a}" presetID="10" presetClass="entr" presetSubtype="0" fill="hold" nodeType="{"clickEffect" if first else "withEffect"}">'
            f'<p:stCondLst><p:cond delay="0"/></p:stCondLst><p:childTnLst>'
            f'<p:set><p:cBhvr><p:cTn id="{b}" dur="1" fill="hold"><p:stCondLst><p:cond delay="0"/></p:stCondLst></p:cTn>'
            f'<p:tgtEl><p:spTgt spid="{spid}"/></p:tgtEl><p:attrNameLst><p:attrName>style.visibility</p:attrName></p:attrNameLst></p:cBhvr>'
            f'<p:to><p:strVal val="visible"/></p:to></p:set>'
            f'<p:animEffect transition="in" filter="fade"><p:cBhvr><p:cTn id="{c}" dur="400"/><p:tgtEl><p:spTgt spid="{spid}"/></p:tgtEl></p:cBhvr></p:animEffect>'
            f'</p:childTnLst></p:cTn></p:par>')

def timing(groups):
    ids = iter(range(3, 10_000))
    clicks = ""
    for g in sorted(groups):
        a, b = next(ids), next(ids)
        inner = "".join(effect(sp, ids, i == 0) for i, sp in enumerate(groups[g]))
        clicks += (f'<p:par><p:cTn id="{a}" fill="hold"><p:stCondLst><p:cond delay="indefinite"/></p:stCondLst><p:childTnLst>'
                   f'<p:par><p:cTn id="{b}" fill="hold"><p:stCondLst><p:cond delay="0"/></p:stCondLst><p:childTnLst>{inner}</p:childTnLst></p:cTn></p:par>'
                   f'</p:childTnLst></p:cTn></p:par>')
    bld = "".join(f'<p:bldP spid="{sp}" grpId="0"/>' for g in sorted(groups) for sp in groups[g] if sp in timing.text_ids)
    return ('<p:timing><p:tnLst><p:par><p:cTn id="1" dur="indefinite" restart="never" nodeType="tmRoot"><p:childTnLst>'
            '<p:seq concurrent="1" nextAc="seek"><p:cTn id="2" dur="indefinite" nodeType="mainSeq"><p:childTnLst>'
            + clicks +
            '</p:childTnLst></p:cTn><p:prevCondLst><p:cond evt="onPrev" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:prevCondLst>'
            '<p:nextCondLst><p:cond evt="onNext" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:nextCondLst></p:seq>'
            '</p:childTnLst></p:cTn></p:par></p:tnLst>' + (f'<p:bldLst>{bld}</p:bldLst>' if bld else '') + '</p:timing>')

TRANSITION = '<p:transition spd="med"><p:fade/></p:transition>'

def process(xml):
    if "<p:timing" in xml or "<p:transition" in xml:
        return xml, 0
    # pptxgenjs can reuse a shape id (tables); animation targets need unique ids
    seen, nxt = set(), max((int(i) for i in re.findall(r'<p:cNvPr id="(\d+)"', xml)), default=1) + 1
    def uniq(m):
        nonlocal nxt
        i = m.group(1)
        if i in seen:
            i = str(nxt); nxt += 1
        seen.add(i)
        return f'<p:cNvPr id="{i}"'
    xml = re.sub(r'<p:cNvPr id="(\d+)"', uniq, xml)
    groups = {}
    timing.text_ids = set()
    for m in re.finditer(r'<p:(sp|graphicFrame|pic)><p:nv\w+><p:cNvPr id="(\d+)" name="([^"]*)"', xml):
        g = re.match(r"(g[2-9]) ", m.group(3))
        if not g:
            continue
        groups.setdefault(g.group(1), []).append(m.group(2))
        if m.group(1) == "sp" and "<p:txBody>" in xml[m.end(): xml.find("</p:sp>", m.end())]:
            timing.text_ids.add(m.group(2))
    add = TRANSITION + (timing(groups) if groups else "")
    i = xml.rfind("</p:clrMapOvr>")
    i = i + len("</p:clrMapOvr>") if i >= 0 else xml.rfind("</p:cSld>") + len("</p:cSld>")
    return xml[:i] + add + xml[i:], sum(len(v) for v in groups.values())

def main(path):
    tmp = tempfile.mktemp(suffix=".pptx")
    n_anim = 0
    with zipfile.ZipFile(path) as zin, zipfile.ZipFile(tmp, "w", zipfile.ZIP_DEFLATED) as zout:
        for item in zin.infolist():
            data = zin.read(item.filename)
            if re.fullmatch(r"ppt/slides/slide\d+\.xml", item.filename):
                xml, k = process(data.decode("utf8")); n_anim += k; data = xml.encode("utf8")
            zout.writestr(item, data)
    shutil.move(tmp, path)
    print(f"motion: fade transitions on every slide, {n_anim} shapes build on click")

if __name__ == "__main__":
    main(sys.argv[1])
