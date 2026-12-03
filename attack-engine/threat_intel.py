"""Read-only MITRE ATLAS technique catalog with an explicit local sync."""
from __future__ import annotations

import json
import re
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import httpx
import yaml
from fastapi import APIRouter, HTTPException

router = APIRouter(prefix="/threat-intel", tags=["Threat Intelligence"])
_DATA_FILE = Path(__file__).resolve().parent / "knowledge" / "atlas_techniques.json"
_RAW_BASE = "https://raw.githubusercontent.com/mitre-atlas/atlas-data/main/dist"


def _read_catalog() -> dict[str, Any]:
    if not _DATA_FILE.exists():
        return {"source": "MITRE ATLAS", "version": None, "synced_at": None, "techniques": []}
    try:
        return json.loads(_DATA_FILE.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        raise HTTPException(status_code=500, detail="Cached MITRE ATLAS catalog is unreadable") from exc


@router.get("")
def get_catalog() -> dict[str, Any]:
    """Return the last explicitly synced catalog; this endpoint never contacts the network."""
    return _read_catalog()


@router.post("/sync")
async def sync_catalog() -> dict[str, Any]:
    """Fetch official ATLAS metadata and replace the local cache after validation."""
    try:
        async with httpx.AsyncClient(timeout=30, follow_redirects=True) as client:
            # The latest files are small pointer files; resolve both pointers before loading YAML.
            root_pointer = (await client.get(f"{_RAW_BASE}/ATLAS-latest.yaml")).raise_for_status().text.strip()
            if not re.fullmatch(r"v6/ATLAS-latest\.yaml", root_pointer):
                raise ValueError("Unexpected MITRE ATLAS release pointer")
            version_pointer = (await client.get(f"{_RAW_BASE}/{root_pointer}")).raise_for_status().text.strip()
            if not re.fullmatch(r"ATLAS-[0-9]{4}\.[0-9]{2}(?:\.[0-9]+)?\.yaml", version_pointer):
                raise ValueError("Unexpected MITRE ATLAS version pointer")
            raw = (await client.get(f"{_RAW_BASE}/v6/{version_pointer}")).raise_for_status().text

        document = yaml.safe_load(raw)
        if not isinstance(document, dict) or not isinstance(document.get("techniques"), dict):
            raise ValueError("MITRE ATLAS document has an unexpected structure")
        techniques = []
        for technique_id, item in document["techniques"].items():
            if not isinstance(item, dict) or not str(technique_id).startswith("AML.T"):
                continue
            name = item.get("name")
            if not isinstance(name, str) or not name.strip():
                continue
            techniques.append({
                "id": technique_id,
                "name": name.strip(),
                "description": str(item.get("description", "")).strip(),
                "modified": item.get("modified-date"),
                "platforms": item.get("platforms", []),
                "url": f"https://atlas.mitre.org/techniques/{technique_id}",
            })
        if not techniques:
            raise ValueError("MITRE ATLAS document contained no techniques")

        collection = document.get("collection") or {}
        catalog = {
            "source": "MITRE ATLAS",
            "source_url": "https://github.com/mitre-atlas/atlas-data",
            "version": collection.get("version"),
            "synced_at": datetime.now(timezone.utc).isoformat(),
            "techniques": sorted(techniques, key=lambda entry: entry["id"]),
        }
        _DATA_FILE.parent.mkdir(parents=True, exist_ok=True)
        _DATA_FILE.write_text(json.dumps(catalog, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        return catalog
    except (httpx.HTTPError, ValueError, yaml.YAMLError, OSError) as exc:
        raise HTTPException(status_code=502, detail=f"MITRE ATLAS sync failed: {exc}") from exc
