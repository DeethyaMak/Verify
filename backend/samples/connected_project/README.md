# Connected project sample

Three small Python files that import each other, for trying project-wide analysis.
Upload all three together (File upload, select the files in `pkg/`).

Seeded on purpose:
- `report.py` `percent` ignores that `safe_div` can return `None` (a cross-file bug).
- `report.py` `summary` calls `safe_div` with one argument instead of two.
- `report.py` and `helpers.py` import each other (a circular import).

Try it without the UI:

```bash
cd backend/samples/connected_project
curl -F "files=@pkg/calc.py;filename=pkg/calc.py" \
     -F "files=@pkg/report.py;filename=pkg/report.py" \
     -F "files=@pkg/helpers.py;filename=pkg/helpers.py" \
     http://127.0.0.1:8123/review/project | jq
```
