#!/usr/bin/env python3
"""Build OCHAGWU World Weather MSIX (Microsoft Store update package) on Linux.

Usage: python3 scripts/build-msix.py [version]   e.g. 1.7.0.0
Identity/publisher/display name are taken byte-identical from the
previously submitted package (OCHAGWUWorldWeather_1.6.0.0_x64.msix); only the version changes and the
payload exe is builds/OchagwuWorldWeather.exe. Produces builds/OCHAGWUWorldWeather_<version>_x64.msix
(unsigned -- Microsoft Store re-signs on submission; sign locally only
for sideload testing). Same pattern as ochagwu-bible/scripts/build-msix.py.
"""
import base64, hashlib, os, re, sys, zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
VERSION = sys.argv[1] if len(sys.argv) > 1 else "1.7.0.0"
EXE = os.path.join(ROOT, "builds", "OchagwuWorldWeather.exe")
SRC_MSIX = os.path.join(ROOT, "builds", "OCHAGWUWorldWeather_1.6.0.0_x64.msix")
ASSETS = ["LockScreenLogo.png", "Square150x150Logo.png", "Square310x310Logo.png",
          "Square44x44Logo.png", "StoreLogo.png", "Wide310x150Logo.png"]

CONTENT_TYPES = '''<?xml version="1.0" encoding="utf-8"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/vnd.ms-appx.manifest+xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="exe" ContentType="application/x-msdownload"/></Types>
'''

def blockmap(files):
    # files: {arcname: bytes}; 64 KiB blocks, SHA-256, base64 (AppxBlockMap v1)
    out = ['<?xml version="1.0" encoding="utf-8"?>',
           '<BlockMap xmlns="http://schemas.microsoft.com/appx/2010/blockmap" '
           'HashMethod="http://www.w3.org/2001/04/xmlenc#sha256">']
    for name in sorted(files):
        data = files[name]
        out.append(f'<File Name="{name.replace("/", chr(92))}" Size="{len(data)}">')
        for i in range(0, max(len(data), 1), 65536):
            h = base64.b64encode(hashlib.sha256(data[i:i+65536]).digest()).decode()
            out.append(f'<Block Hash="{h}"/>')
        out.append('</File>')
    out.append('</BlockMap>')
    return "\n".join(out)

def main():
    with zipfile.ZipFile(SRC_MSIX) as z:
        manifest = z.read("AppxManifest.xml").decode("utf-8")
        assets = {f"Assets/{a}": z.read(f"Assets/{a}") for a in ASSETS}
    manifest, n = re.subn(r'(<Identity[^>]*Version=")[^"]+(")',
                          r"\g<1>" + VERSION + r"\g<2>", manifest, count=1)
    assert n == 1, "Identity Version not found in source manifest"
    files = {"AppxManifest.xml": manifest.encode(), "OchagwuWorldWeather.exe": open(EXE, "rb").read()}
    files.update(assets)
    files["AppxBlockMap.xml"] = blockmap(files).encode()
    out = os.path.join(ROOT, "builds", f"OCHAGWUWorldWeather_{VERSION}_x64.msix")
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("[Content_Types].xml", CONTENT_TYPES)
        for name in sorted(files):
            z.writestr(name, files[name])
    print(out, os.path.getsize(out))

if __name__ == "__main__":
    main()
