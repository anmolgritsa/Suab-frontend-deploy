import re

src = open(
    r"C:\Users\Anmol Bajpai\dev\Suab-frontendd\src\i18n\translations.js",
    encoding="utf-8",
).read()

for m in re.finditer(r"^\s*back:\s*[\"'](.+?)[\"']", src, re.M):
    start = max(0, m.start() - 500)
    ctx = src[start : m.start()]
    langs = re.findall(r"^export const (\w+)", ctx, re.M)
    print(repr(m.group(1)), "| nearest export:", langs[-1] if langs else "?")

print()
print("exports:", re.findall(r"^export const (\w+)", src, re.M))
