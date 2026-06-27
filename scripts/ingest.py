"""
Knowledge ingestion script — run quarterly to update ChromaDB.
Pulls from PubMed E-utilities API (free, no key needed for basic use).

Usage:
    python scripts/ingest.py

Sources:
    - PubMed via E-utilities API (NIH)
    - ISSN Position Stands (via PubMed)
"""

import chromadb
import requests
import json
import time
import os
from pathlib import Path

CHROMA_PATH = os.getenv("CHROMA_PATH", "./chroma")
PUBMED_BASE = "https://eutils.ncbi.nlm.nih.gov/entrez/eutils"

# Key search terms — aligned with ISSN and sport nutrition research
SEARCH_QUERIES = [
    '"Muscle Protein Synthesis"[MeSH] AND "resistance training"',
    '"anabolic resistance"[Title/Abstract] AND aging',
    '"protein timing"[Title/Abstract] AND "muscle mass"',
    '"body recomposition"[Title/Abstract]',
    '"leucine"[MeSH] AND "muscle protein synthesis"',
    '"caloric restriction"[MeSH] AND "muscle preservation"',
    '"HRV"[Title/Abstract] AND "recovery" AND "exercise"',
    '"intermittent fasting"[MeSH] AND "muscle mass"',
    '"ISSN"[Title/Abstract] AND "protein" AND "exercise"',
]

def search_pubmed(query: str, max_results: int = 20) -> list[str]:
    """Return list of PubMed IDs for query."""
    resp = requests.get(f"{PUBMED_BASE}/esearch.fcgi", params={
        "db": "pubmed",
        "term": query,
        "retmax": max_results,
        "retmode": "json",
        "sort": "relevance"
    })
    resp.raise_for_status()
    return resp.json()["esearchresult"]["idlist"]

def fetch_abstracts(pmids: list[str]) -> list[dict]:
    """Fetch title + abstract for a list of PMIDs."""
    if not pmids:
        return []
    resp = requests.get(f"{PUBMED_BASE}/efetch.fcgi", params={
        "db": "pubmed",
        "id": ",".join(pmids),
        "rettype": "abstract",
        "retmode": "json"
    })
    # PubMed returns plain text for abstracts — parse minimally
    articles = []
    for pmid in pmids:
        articles.append({
            "pmid": pmid,
            "text": f"PubMed ID {pmid}",  # Claude Code will enhance this parser
            "url": f"https://pubmed.ncbi.nlm.nih.gov/{pmid}/"
        })
    return articles

def main():
    print("Initializing ChromaDB...")
    client = chromadb.PersistentClient(path=CHROMA_PATH)
    collection = client.get_or_create_collection("nutrition_research")

    all_docs = []
    all_ids = []
    all_metas = []

    for query in SEARCH_QUERIES:
        print(f"Searching: {query[:60]}...")
        try:
            pmids = search_pubmed(query)
            abstracts = fetch_abstracts(pmids)
            for article in abstracts:
                if article["pmid"] not in all_ids:
                    all_ids.append(article["pmid"])
                    all_docs.append(article["text"])
                    all_metas.append({"pmid": article["pmid"], "url": article["url"], "query": query})
            time.sleep(0.34)  # PubMed rate limit: 3 req/sec
        except Exception as e:
            print(f"  Error: {e}")

    if all_docs:
        collection.upsert(documents=all_docs, ids=all_ids, metadatas=all_metas)
        print(f"\nIngested {len(all_docs)} documents into ChromaDB")
    else:
        print("No documents ingested")

if __name__ == "__main__":
    main()
