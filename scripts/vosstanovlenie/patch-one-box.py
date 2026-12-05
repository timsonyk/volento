"""Применяет заплатку «одна коробка» к указанному файлу расчёта."""
import sys

путь = sys.argv[1]
s = open(путь, encoding="utf-8").read()

НАЧАЛО = "const places = items.flatMap((item) => {"
if "__одна_коробка" in s:
    print("уже применено")
    raise SystemExit(0)
if НАЧАЛО not in s:
    print("якорь не найден")
    raise SystemExit(1)

i = s.index(НАЧАЛО)
к = s.index("\n    });", i)
конец = к + len("\n    });")

замена = """const __одна_коробка = items.flatMap((item) => {
        const weight = item.variant?.weight ?? apishipOptions.default_product_weight;
        const height = item.variant?.height ?? apishipOptions.default_product_height;
        const length = item.variant?.length ?? apishipOptions.default_product_length;
        const width = item.variant?.width ?? apishipOptions.default_product_width;
        return Array.from({ length: item.quantity }, () => ({ height, length, width, weight }));
    });
    const __стороны = __одна_коробка.map((e) => [e.height, e.width, e.length].sort((a, b) => a - b));
    const places = __одна_коробка.length === 0 ? [] : [{
        height: __стороны.reduce((s, d) => s + d[0], 0),
        length: Math.max(...__стороны.map((d) => d[1])),
        width: Math.max(...__стороны.map((d) => d[2])),
        weight: __одна_коробка.reduce((s, e) => s + e.weight, 0),
    }];"""

open(путь, "w", encoding="utf-8").write(s[:i] + замена + s[конец:])
print("заплатка применена")