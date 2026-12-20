import sys
from pathlib import Path

# backend folder ko import path mein daalo, taaki `import main` chale
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
