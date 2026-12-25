"""把 src/ 組成單檔 index.html。用法：python3 build.py

src/data.json 是唯一的資料來源（rows／rows85 每列為
[日期索引, 時, 類別, 張數, 藥袋, 調劑計算單數, 調劑總分鐘, 候藥計算單數, 候藥總分鐘]）。
"""
import base64, hashlib, json, pathlib

HERE = pathlib.Path(__file__).resolve().parent
SRC = HERE / "src"


def columns(rows):
    """改成欄位陣列：日期索引存差分、分鐘存 ×10 整數，體積較小也較快解析。"""
    i = [r[0] for r in rows]
    out = {"i": [i[0]] + [b - a for a, b in zip(i, i[1:])]}
    for name, k in (("h", 1), ("c", 2), ("n", 3), ("b", 4), ("nd", 5), ("nw", 7)):
        out[name] = [r[k] for r in rows]
    for name, k in (("td", 6), ("tw", 8)):
        out[name] = [round(r[k] * 10) for r in rows]
    return out


def tag(id_, obj):
    text = json.dumps(obj, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
    text = text.replace("<", "\\u003c")  # 資料內的文字不可能提早結束 script 標籤
    return f'<script type="application/json" id="{id_}">{text}</script>'


data = json.loads((SRC / "data.json").read_text("utf-8"))
rows, rows85 = data.pop("rows"), data.pop("rows85")
js = "\n" + (SRC / "app.js").read_text("utf-8")
digest = base64.b64encode(hashlib.sha256(js.encode()).digest()).decode()
# 只允許執行這一段程式；不連任何外部主機。style 需 unsafe-inline 是因為圖表用 style 屬性上色
csp = (f"default-src 'none'; script-src 'sha256-{digest}'; style-src 'unsafe-inline'; "
       "img-src data:; base-uri 'none'; form-action 'none'")
html = (SRC / "template.html").read_text("utf-8")
for key, value in (
    ("@@CSP@@", csp),
    ("@@CSS@@", (SRC / "style.css").read_text("utf-8")),
    ("@@DATA@@", "\n".join([tag("data-core", data), tag("data-rows", columns(rows)), tag("data-rows85", columns(rows85))])),
    ("@@JS@@", js),
):
    assert html.count(key) == 1, key
    html = html.replace(key, value)
(HERE / "index.html").write_text(html, "utf-8", newline="\n")
print(f"index.html {len(html.encode()) / 1e6:.2f} MB")
