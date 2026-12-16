"""
Vercel Serverless Entry Point.
Vercel automatically imports `app` from api/index.py and routes all requests here.
"""
from backend.app import create_app

app = create_app()
