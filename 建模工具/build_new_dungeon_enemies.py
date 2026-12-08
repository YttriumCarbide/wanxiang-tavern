"""Export authored voxel models for the three new dungeons."""

import json
from pathlib import Path

import build_realms as atelier
from build_realms import Model


def main():
    root = Path(__file__).resolve().parents[1]
    source = root / "万象异境-体素模型/新副本怪物"
    atelier.OUT = root / "万象异境-体素模型/新副本怪物"
    manifest = json.loads((source / "new-dungeon-enemies.json").read_text(encoding="utf-8"))
    for enemy in manifest:
        filename = source / f"{enemy['portrait']}.json"
        definition = json.loads(filename.read_text(encoding="utf-8"))
        model = Model(definition["name"])
        for block in definition["blocks"]:
            group = block["group"]
            model.box(
                block["x"] - block["w"] / 2,
                block["y"],
                block["z"] - block["d"] / 2,
                block["w"],
                block["h"],
                block["d"],
                block["color"].lstrip("#"),
                group,
                glow=group in {"Core", "Eyes", "Glow", "Runes", "Wisp_Orbit", "Dragonhusk_Core"},
            )
        model.finish(
            definition["model"],
            source="万象酒馆-Demo/tools/new-dungeon-voxel-shapes.mjs",
            metadata={
                "enemyId": definition["id"],
                "tier": definition["tier"],
                "nonVoxel": False,
                "sourceBlocks": f"万象异境-体素模型/新副本怪物/{filename.name}",
                "portrait": f"万象酒馆-Demo/assets/portraits/{definition['portrait']}.svg",
                "displayPlinth": False,
            },
        )


if __name__ == "__main__":
    main()
