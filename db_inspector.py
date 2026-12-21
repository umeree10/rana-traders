"""
Rana Traders — Simple Database Inspector (Works Offline with SQLite & Online with Supabase)
Run in PowerShell: python db_inspector.py
Great for quickly viewing tables or running SQL queries during demos/checks.
"""
from backend.db import db_mode_label, execute, is_postgres, query_all


def list_tables():
    if is_postgres():
        rows = query_all(
            "SELECT tablename AS name FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename"
        )
    else:
        rows = query_all(
            "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name"
        )
    return [r["name"] for r in rows]


def print_table_rows(rows):
    if not rows:
        print("  (0 rows found)")
        return
    cols = list(rows[0].keys())
    # Keep display tidy by shortening long values (like base64 images or hashes)
    widths = {c: len(c) for c in cols}
    cleaned = []
    for r in rows:
        item = {}
        for c in cols:
            val = str(r.get(c, ""))
            if len(val) > 36:
                val = val[:33] + "..."
            item[c] = val
            if len(val) > widths[c]:
                widths[c] = len(val)
        cleaned.append(item)

    header = " | ".join(c.ljust(widths[c]) for c in cols)
    print("  " + header)
    print("  " + "-" * len(header))
    for r in cleaned:
        print("  " + " | ".join(r[c].ljust(widths[c]) for c in cols))
    print(f"\n  Showing {len(cleaned)} row(s).")


def main():
    print("=" * 64)
    print("  Rana Traders — Database Table Viewer & SQL Helper")
    print(f"  Active Database: {db_mode_label()}")
    print("=" * 64)

    while True:
        print("\nOptions:")
        print("  1. Show all database tables")
        print("  2. View rows inside a table (e.g. items, orders, users)")
        print("  3. Run custom SQL query (SELECT / UPDATE / INSERT / DELETE)")
        print("  4. Exit")

        choice = input("\nChoose an option (1-4): ").strip()

        if choice == "1":
            tables = list_tables()
            print(f"\nFound {len(tables)} tables:")
            for idx, name in enumerate(tables, 1):
                cnt = query_all(f"SELECT COUNT(*) AS c FROM {name}")[0]["c"]
                print(f"  {idx:2d}. {name} ({cnt} rows)")

        elif choice == "2":
            tables = list_tables()
            tname = input("Enter table name (e.g. orders, items, users): ").strip()
            if tname not in tables:
                print(f"  Table '{tname}' not found. Pick option 1 to see exact table names.")
                continue
            rows = query_all(f"SELECT * FROM {tname} LIMIT 25")
            print(f"\n--- Table: {tname} (up to 25 rows) ---")
            print_table_rows(rows)

        elif choice == "3":
            sql = input("Enter SQL command: ").strip()
            if not sql:
                continue
            try:
                if sql.lower().startswith("select"):
                    rows = query_all(sql)
                    print_table_rows(rows)
                else:
                    changed = execute(sql)
                    print(f"  Done! Rows affected: {changed}")
            except Exception as err:
                print(f"  SQL Error: {err}")

        elif choice == "4":
            print("Goodbye!")
            break
        else:
            print("Please enter 1, 2, 3, or 4.")


if __name__ == "__main__":
    main()
