#!/bin/bash
cd "$(dirname "$0")/maia-boom-harmony"
echo "=========================================="
echo "  Avvio di Maia Boom Harmony 22..."
echo "  (Non chiudere questa finestra finché usi l'app)"
echo "=========================================="
(sleep 2 && open "http://localhost:5173") &
npm run dev -- --port 5173
