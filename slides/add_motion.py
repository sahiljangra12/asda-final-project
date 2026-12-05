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

def autoplay(spid):
    """Timing that starts the video as soon as the slide appears (and keeps click-to-replay)."""
    return ('<p:timing><p:tnLst><p:par><p:cTn id="1" dur="indefinite" restart="never" nodeType="tmRoot"><p:childTnLst>'
            '<p:seq concurrent="1" nextAc="seek"><p:cTn id="2" dur="indefinite" nodeType="mainSeq"><p:childTnLst>'
            '<p:par><p:cTn id="3" fill="hold"><p:stCondLst><p:cond delay="indefinite"/><p:cond evt="onBegin" delay="0"><p:tn val="2"/></p:cond></p:stCondLst><p:childTnLst>'
            '<p:par><p:cTn id="4" fill="hold"><p:stCondLst><p:cond delay="0"/></p:stCondLst><p:childTnLst>'
            '<p:par><p:cTn id="5" presetID="1" presetClass="mediacall" presetSubtype="0" fill="hold" nodeType="afterEffect"><p:stCondLst><p:cond delay="0"/></p:stCondLst><p:childTnLst>'
            f'<p:cmd type="call" cmd="playFrom(0.0)"><p:cBhvr><p:cTn id="6" dur="10000" fill="hold"/><p:tgtEl><p:spTgt spid="{spid}"/></p:tgtEl></p:cBhvr></p:cmd>'
            '</p:childTnLst></p:cTn></p:par></p:childTnLst></p:cTn></p:par></p:childTnLst></p:cTn></p:par>'
            '</p:childTnLst></p:cTn><p:prevCondLst><p:cond evt="onPrev" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:prevCondLst>'
            '<p:nextCondLst><p:cond evt="onNext" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:nextCondLst></p:seq>'
            f'<p:video><p:cMediaNode vol="80000"><p:cTn id="7" fill="hold" display="0"><p:stCondLst><p:cond delay="indefinite"/></p:stCondLst></p:cTn><p:tgtEl><p:spTgt spid="{spid}"/></p:tgtEl></p:cMediaNode></p:video>'
            '</p:childTnLst></p:cTn></p:par></p:tnLst></p:timing>')

def static_number(xml, label):
    """Replace the automatic slide-number field by fixed text so hidden pop-out slides do not make the numbers jump."""
    return re.sub(r'<a:fld [^>]*type="slidenum">.*?</a:fld>', f'<a:r><a:rPr lang="en-US"/><a:t>{label}</a:t></a:r>', xml, flags=re.S)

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
    if 'name="popout' in xml:                                   # hidden pop-out slide
        xml = xml.replace("<p:sld ", '<p:sld show="0" ', 1)
        clip = re.search(r'<p:pic>\s*<p:nvPicPr>\s*<p:cNvPr id="(\d+)" name="clip ', xml)
        add = TRANSITION + (autoplay(clip.group(1)) if clip else "")
        i = xml.rfind("</p:clrMapOvr>") + len("</p:clrMapOvr>")
        return xml[:i] + add + xml[i:], 0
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
    n_anim = n_pop = visible = 0
    with zipfile.ZipFile(path) as zin, zipfile.ZipFile(tmp, "w", zipfile.ZIP_DEFLATED) as zout:
        slides = sorted((n for n in zin.namelist() if re.fullmatch(r"ppt/slides/slide\d+\.xml", n)), key=lambda n: int(re.search(r"(\d+)", n).group(1)))
        new = {}
        for name in slides:
            xml = zin.read(name).decode("utf8")
            pop = 'name="popout' in xml
            visible += 0 if pop else 1; n_pop += pop
            xml = static_number(xml, "" if pop else str(visible))
            xml, k = process(xml); n_anim += k
            new[name] = xml.encode("utf8")
        for item in zin.infolist():
            zout.writestr(item, new.get(item.filename, zin.read(item.filename)))
    shutil.move(tmp, path)
    print(f"motion: fades on every slide, {n_anim} shapes build on click, {n_pop} hidden pop-out slides")

if __name__ == "__main__":
    main(sys.argv[1])
