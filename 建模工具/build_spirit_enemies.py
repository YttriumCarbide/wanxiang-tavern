"""Export reset legacy spirits and 12 elemental/abundant spirit enemies."""

import json
import shutil
from pathlib import Path

from build_realms import Model


def main():
    root = Path(__file__).resolve().parents[1]
    source = root / "万象异境-体素模型/元素灵体"
    files = sorted(source.glob("*.json"))
    if len(files) != 18:
        raise ValueError(f"Expected 18 spirit enemy JSON files, found {len(files)}")
    for filename in files:
        data = json.loads(filename.read_text(encoding="utf-8"))
        model = Model(data["name"])
        for block in data["blocks"]:
            model.box(
                block["x"] - block["w"] / 2,
                block["y"],
                block["z"] - block["d"] / 2,
                block["w"],
                block["h"],
                block["d"],
                block["color"].lstrip("#"),
                block["group"],
                glow=block["group"].startswith("Light_"),
            )
        model.finish(
            data["model"],
            source="万象酒馆-Demo/tools/build-spirit-enemies.mjs",
            metadata={
                "enemyId": data["id"],
                "sourceBlocks": "万象异境-体素模型/元素灵体/" + filename.name,
                "portrait": "万象酒馆-Demo/assets/portraits/" + data["portrait"] + ".svg",
                "displayPlinth": False,
            },
        )

    early_dir = root / "万象异境-体素模型/早期敌人"
    if early_dir.exists():
        shutil.copy2(root / "万象酒馆-Demo/assets/pebble.glb", early_dir / "pebble.glb")
        shutil.copy2(source / "pebble.json", early_dir / "pebble.json")


if __name__ == "__main__":
    main()
