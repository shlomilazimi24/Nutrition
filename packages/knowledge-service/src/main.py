from fastapi import FastAPI, HTTPException
from pydantic import BaseModel
from typing import Optional
import chromadb
import pandas as pd
import os

app = FastAPI(title="Nutrition Agent — Knowledge Service", version="0.1.0")

CHROMA_PATH = os.getenv("CHROMA_PATH", "./chroma")
DATA_PATH = os.getenv("DATA_PATH", "../../data")

chroma_client = chromadb.PersistentClient(path=CHROMA_PATH)
collection = chroma_client.get_or_create_collection("nutrition_research")

# Load MET compendium at startup
met_df: Optional[pd.DataFrame] = None

@app.on_event("startup")
def load_compendium():
    global met_df
    csv_path = os.path.join(DATA_PATH, "compendium.csv")
    if os.path.exists(csv_path):
        met_df = pd.read_csv(csv_path)
        print(f"[knowledge-service] Loaded {len(met_df)} MET entries")
    else:
        print("[knowledge-service] compendium.csv not found — MET lookups will be unavailable")


# ── Search endpoint ──────────────────────────────────────────────────────────

class SearchRequest(BaseModel):
    query: str
    n_results: int = 5

@app.post("/search")
def search(req: SearchRequest):
    """Semantic search over vectorized PubMed abstracts and ISSN protocols."""
    results = collection.query(
        query_texts=[req.query],
        n_results=req.n_results
    )
    return {
        "results": [
            {
                "text": doc,
                "metadata": meta,
                "distance": dist
            }
            for doc, meta, dist in zip(
                results["documents"][0],
                results["metadatas"][0],
                results["distances"][0]
            )
        ]
    }


# ── MET lookup endpoint ──────────────────────────────────────────────────────

@app.get("/met/lookup")
def met_lookup(activity: str):
    """Look up MET value by activity name from the Compendium of Physical Activities."""
    if met_df is None:
        raise HTTPException(status_code=503, detail="Compendium not loaded")

    # Case-insensitive partial match
    mask = met_df.apply(lambda row: row.astype(str).str.contains(activity, case=False).any(), axis=1)
    matches = met_df[mask].head(5)

    if matches.empty:
        raise HTTPException(status_code=404, detail=f"No MET value found for: {activity}")

    return {"matches": matches.to_dict(orient="records")}


# ── Health check ─────────────────────────────────────────────────────────────

@app.get("/health")
def health():
    return {"status": "ok", "met_entries": len(met_df) if met_df is not None else 0}
